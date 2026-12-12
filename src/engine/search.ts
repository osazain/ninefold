import {Bundle,State,Team,Action,DraftMasks} from "./types";
import {evaluate,draftSide,roleAlignedComfort} from "./valuation";
import {DRAFT_ORDER} from "../data/draftOrder";
import {roleDp} from "./roleDp";
import {hasBit,masksFromState,withBit,zobristState} from "./bitmask";

type Move=Action;
type Candidate={a:Move;s:State;v:number};
type Bound="EXACT"|"LOWER"|"UPPER";
type TTEntry={value:number;bound:Bound;turn:number;depth:number;masks:DraftMasks;move?:Move};
const sigmoid=(x:number)=>1/(1+Math.exp(-x));
const sameMasks=(a:DraftMasks,b:DraftMasks)=>a.blue===b.blue&&a.red===b.red&&a.banned===b.banned&&a.locked===b.locked;

export function solve(state:State,bundle:Bundle,blue:Team,red:Team,mode:"minimax"|"quantal"="minimax",depth=4){
  const start=performance.now(),nodeCap=4000,timeCap=6.5,maxDepth=Math.max(1,Math.min(5,depth));
  let nodes=0,aborted=false;
  const table=new Map<bigint,TTEntry>();
  const rootMasks=masksFromState(state),root:State={...state,masks:rootMasks};
  const stateHash=(s:State,d:number)=>zobristState(s.masks!,s.turn,d);
  const nextStep=(s:State)=>DRAFT_ORDER[s.turn]??"B_PICK";
  const getMoves=(s:State):Move[]=>{
    const step=nextStep(s),kind=step.endsWith("BAN")?"BAN":"PICK",side=draftSide(s.turn),masks=s.masks!;
    return bundle.champions.filter(champion=>!hasBit(masks.blue,champion.id)&&!hasBit(masks.red,champion.id)&&!hasBit(masks.banned,champion.id)&&!hasBit(masks.locked,champion.id))
      .filter(champion=>kind==="BAN"||roleOkay(side,champion.id,s,bundle,blue,red))
      .map(champion=>({champion:champion.id,kind}));
  };
  const apply=(s:State,action:Move):State=>{
    const side=draftSide(s.turn),m=s.masks!,isBan=action.kind==="BAN";
    const masks:DraftMasks={...m,blue:!isBan&&side==="blue"?withBit(m.blue,action.champion):m.blue,
      red:!isBan&&side==="red"?withBit(m.red,action.champion):m.red,banned:isBan?withBit(m.banned,action.champion):m.banned};
    return {...s,blue:!isBan&&side==="blue"?[...s.blue,action.champion]:s.blue,
      red:!isBan&&side==="red"?[...s.red,action.champion]:s.red,banned:isBan?[...s.banned,action.champion]:s.banned,
      turn:s.turn+1,masks};
  };
  const quick=(action:Move,s:State):number=>{
    const champ=bundle.champions[action.champion]!,side=draftSide(s.turn),own=side==="blue"?s.masks!.blue:s.masks!.red;
    let value=champ.roleWeights.reduce((sum,x)=>sum+x,0)*.18+champ.macroProfile[0]*.05;
    for(const [a,b,w] of bundle.synergies)if((a===action.champion&&hasBit(own,b))||(b===action.champion&&hasBit(own,a)))value+=w;
    if(action.kind==="BAN")value=champ.roleWeights.reduce((sum,x)=>sum+x,0)*.1;
    return side==="blue"?value:-value;
  };
  const ordered=(s:State):Candidate[]=>{
    const maximizing=draftSide(s.turn)==="blue",beam=s.turn===root.turn?10:6;
    return getMoves(s).map(a=>({a,s:apply(s,a),v:quick(a,s)}))
      .sort((a,b)=>maximizing?b.v-a.v:a.v-b.v).slice(0,beam)
      .map(x=>({...x,v:evaluate(x.s,bundle,blue,red).totalLogit}))
      .sort((a,b)=>maximizing?b.v-a.v:a.v-b.v);
  };
  const checkBudget=()=>{if(nodes>=nodeCap||performance.now()-start>=timeCap){aborted=true;throw new Error("SEARCH_BUDGET");}};
  function walk(s:State,d:number,alpha:number,beta:number,pv:Map<bigint,Move>):number{
    checkBudget();nodes++;
    if(d===0||s.turn>=DRAFT_ORDER.length)return evaluate(s,bundle,blue,red).totalLogit;
    const masks=s.masks!,hash=stateHash(s,d),entry=table.get(hash),maximizing=draftSide(s.turn)==="blue",quantalNode=mode==="quantal"&&!maximizing;
    const alphaOriginal=alpha,betaOriginal=beta;
    if(entry&&entry.turn===s.turn&&entry.depth===d&&sameMasks(entry.masks,masks)){
      if(entry.bound==="EXACT"){if(entry.move)pv.set(hash,entry.move);return entry.value;}
      if(!quantalNode){if(entry.bound==="LOWER")alpha=Math.max(alpha,entry.value);else beta=Math.min(beta,entry.value);if(beta<=alpha)return entry.value;}
    }
    const moves=ordered(s);
    if(!moves.length)return evaluate(s,bundle,blue,red).totalLogit;
    let value=maximizing?-Infinity:Infinity,chosen:Move|undefined;
    if(quantalNode){
      const options=moves.slice(0,Math.min(6,moves.length)),temperature=Math.max(.08,red.scout.tau);
      const weights=options.map(option=>Math.exp(Math.max(-30,Math.min(30,(-option.v+red.scout.lambdaScout*roleAlignedComfort(option.s.red,red,bundle))/temperature))));
      const total=weights.reduce((sum,x)=>sum+x,0)||1;let modal=-Infinity;value=0;
      for(let i=0;i<options.length;i++){
        const option=options[i]!,child=walk(option.s,d-1,-Infinity,Infinity,pv);
        value+=child*weights[i]!/total;if(weights[i]!>modal){modal=weights[i]!;chosen=option.a;}
      }
    }else{
      for(const move of moves){
        const child=walk(move.s,d-1,alpha,beta,pv);
        if((maximizing&&child>value)||(!maximizing&&child<value)){value=child;chosen=move.a;}
        if(maximizing)alpha=Math.max(alpha,value);else beta=Math.min(beta,value);
        if(beta<=alpha)break;
      }
    }
    if(chosen)pv.set(hash,chosen);
    const bound:Bound=value<=alphaOriginal?"UPPER":value>=betaOriginal?"LOWER":"EXACT";
    table.set(hash,{value,bound,turn:s.turn,depth:d,masks,move:chosen});
    return value;
  }

  const base=evaluate(root,bundle,blue,red),rootMoves=ordered(root),rootSide=draftSide(root.turn),rootMaximizing=rootSide==="blue";
  let best=rootMoves.map(({a,s})=>({a,s,score:evaluate(s,bundle,blue,red).totalLogit,pv:[a.champion],line:new Map<bigint,Move>()}));
  let completedDepth=0;
  for(let iteration=1;iteration<=maxDepth;iteration++){
    const current:typeof best=[];let complete=true;
    try{
      for(const move of rootMoves){
        const line=new Map<bigint,Move>(),score=walk(move.s,iteration-1,-Infinity,Infinity,line),pv=[move.a.champion];let cursor=move.s,left=iteration-1;
        while(left>0){const selected=line.get(stateHash(cursor,left));if(!selected)break;pv.push(selected.champion);cursor=apply(cursor,selected);left--;}
        current.push({a:move.a,s:move.s,score,pv,line});
      }
    }catch(error){if(!(error instanceof Error)||error.message!=="SEARCH_BUDGET")throw error;complete=false;}
    if(!complete)break;
    best=current;completedDepth=iteration;
  }
  const recommendations=best.sort((a,b)=>rootMaximizing?b.score-a.score:a.score-b.score).slice(0,5).map(item=>{
    const breakdown=evaluate(item.s,bundle,blue,red),attribution={
      comfort:breakdown.comfort-base.comfort,synergy:breakdown.synergy-base.synergy,counter:breakdown.counter-base.counter,
      flex:breakdown.flex-base.flex,macroFit:breakdown.macroFit-base.macroFit,compBalance:breakdown.compBalance-base.compBalance,
      fearlessBurn:breakdown.fearlessBurn-base.fearlessBurn,
    };
    return {champion:bundle.champions[item.a.champion]?.name??"",action:item.a,breakdown,attribution,
      gameWinProb:sigmoid(item.score),seriesWinProb:breakdown.seriesWinProb,pvLine:item.pv.map(id=>bundle.champions[id]?.name??""),score:item.score};
  });
  return {elapsedMs:performance.now()-start,nodesEvaluated:nodes,baselineGameWinProb:base.gameWinProb,baselineBreakdown:base,
    baselineSeriesWinProb:base.seriesWinProb,recommendations,mode,depth:completedDepth,cutoff:completedDepth<maxDepth||aborted};
}

function roleOkay(side:"blue"|"red",id:number,s:State,b:Bundle,blue:Team,red:Team){
  const picks=side==="blue"?s.blue:s.red,team=side==="blue"?blue:red;
  return roleDp([...picks,id],b.champions,team.playerWeights).isFeasible;
}
