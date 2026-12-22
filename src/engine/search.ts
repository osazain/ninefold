import {seriesWinProb} from "./fearlessDp";
import {Bundle,State,Team,Action,DraftMasks} from "./types";
import {evaluator,draftSide,roleAlignedComfort} from "./valuation";
import {DRAFT_ORDER} from "../data/draftOrder";
import {roleDp} from "./roleDp";
import {hasBit,masksFromState,withBit,zobristState} from "./bitmask";

type Move=Action;
// Expand the shortlist as the available pool contracts.
export const beamWidth=(remaining:number)=>remaining>42?4:remaining>26?5:6;
type Candidate={a:Move;s:State;v:number};
type Bound="EXACT"|"LOWER"|"UPPER";
type TTEntry={value:number;bound:Bound;turn:number;depth:number;masks:DraftMasks;move?:Move};
const sigmoid=(x:number)=>1/(1+Math.exp(-x));
const sameMasks=(a:DraftMasks,b:DraftMasks)=>a.blue===b.blue&&a.red===b.red&&a.banned===b.banned&&a.locked===b.locked;

export function solve(state:State,bundle:Bundle,blue:Team,red:Team,mode:"minimax"|"quantal"="minimax",depth=3,series:{blue:number;red:number;bestOf:3|5}={blue:0,red:0,bestOf:3},coach=false){
  if(!Number.isInteger(depth)||!Number.isInteger(state.turn)||state.turn<0||state.turn>DRAFT_ORDER.length)
    throw new RangeError("Invalid depth or turn");
  const start=performance.now(),nodeCap=4000,timeCap=coach?Infinity:5,maxDepth=Math.max(1,Math.min(5,depth));
  const future=Math.max(0,series.bestOf-1-series.blue-series.red);
  const {line,assess,terms}=evaluator(state,bundle,blue,red,future,series);
  const equity=(p:number)=>seriesWinProb(series.blue,series.red,series.bestOf,p);
  let nodes=0,pruned=0,aborted=false;
  const table=new Map<bigint,TTEntry>();
  const rootMasks=masksFromState({...state,masks:undefined}),root:State={...state,masks:rootMasks};
  // A fixed coach horizon determines turn from depth. Lockouts never change.
  const stateHash=(s:State,d:number)=>{
    const m=s.masks!;
    return coach ? (m.blue<<256n)|(m.red<<128n)|m.banned : zobristState(m,s.turn,d);
  };
  const nextStep=(s:State)=>DRAFT_ORDER[s.turn]??"B_PICK";
  const apply=(s:State,action:Move):State=>{
    const side=draftSide(s.turn,state.redFirst),m=s.masks!,isBan=action.kind==="BAN";
    const masks:DraftMasks={...m,blue:!isBan&&side==="blue"?withBit(m.blue,action.champion):m.blue,
      red:!isBan&&side==="red"?withBit(m.red,action.champion):m.red,banned:isBan?withBit(m.banned,action.champion):m.banned};
    return {...s,blue:!isBan&&side==="blue"?[...s.blue,action.champion]:s.blue,
      red:!isBan&&side==="red"?[...s.red,action.champion]:s.red,banned:isBan?[...s.banned,action.champion]:s.banned,
      turn:s.turn+1,masks};
  };
  const quick=(action:Move,s:State):number=>{
    const champ=bundle.champions[action.champion]!,side=draftSide(s.turn,state.redFirst),own=side==="blue"?s.masks!.blue:s.masks!.red;
    let value=champ.roleWeights.reduce((sum,x)=>sum+x,0)*.18+champ.macroProfile[0]*.05;
    if(action.kind==="PICK")for(const [a,b,w] of bundle.synergies)if((a===action.champion&&hasBit(own,b))||(b===action.champion&&hasBit(own,a)))value+=w;
    if(action.kind==="BAN")value=champ.roleWeights.reduce((sum,x)=>sum+x,0)*.1;
    return side==="blue"?value:-value;
  };
  const synergyIds=new Set(bundle.synergies.flatMap(([a,b])=>[a,b]));
  // If each team-role has at least two disjoint dedicated reserves
  // after every possible move in this horizon, matching is unnecessary.
  const scarce=Array.from({length:5},(_,r)=>bundle.champions.filter(c=>
    c.roleWeights[r]>0 && c.roleWeights.filter(w=>w>0).length===1 &&
    blue.playerWeights[r][c.id]>0 && red.playerWeights[r][c.id]>0 &&
    !hasBit(rootMasks.locked|rootMasks.banned|rootMasks.blue|rootMasks.red,c.id)
  ).length).some(n=>n<2+maxDepth);
  const rankings=new Map<string,{a:Move;v:number}[]>();
  const ordered=(s:State):Candidate[]=>{
    const side=draftSide(s.turn,state.redFirst), maximizing=side==="blue";
    const remaining=bundle.champions.length-s.locked.length-s.blue.length-s.red.length-s.banned.length;
    const beam=s.turn===root.turn?(coach?bundle.champions.length:10):beamWidth(remaining);
    if(s.turn>=DRAFT_ORDER.length)return [];
    const kind=nextStep(s).endsWith("BAN")?"BAN":"PICK";
    const masks=s.masks!, used=masks.blue|masks.red|masks.locked|masks.banned;
    const key=kind+side+(kind==="BAN"?"":s[side].filter(id=>synergyIds.has(id)).join(","));
    let ranked=rankings.get(key);
    if(!ranked){
      ranked=bundle.champions.map(c=>({champion:c.id,kind} as Move))
        .map(a=>({a,v:quick(a,s)})).sort((a,b)=>(maximizing?b.v-a.v:a.v-b.v)||a.a.champion-b.a.champion);
      rankings.set(key,ranked);
    }
    const moves:Candidate[]=[];
    const heuristic=mode==="minimax"&&(coach||s.turn!==root.turn);
    for(const {a,v:priority} of ranked){
      if(hasBit(used,a.champion))continue;
      const child=apply(s,a);
      if(a.kind==="PICK"&&!line(child,side).roles.isFeasible)continue;
      if(scarce&&!canFinish(child,bundle,blue,red))continue;
      const v=heuristic?priority:terms(child).totalLogit;
      moves.push({a,s:child,v});
      if(moves.length===beam)break;
    }
    return heuristic?moves:moves.sort((a,b)=>(maximizing?b.v-a.v:a.v-b.v)||a.a.champion-b.a.champion);
  };
  const checkBudget=()=>{if(nodes>=nodeCap||performance.now()-start>=timeCap){aborted=true;throw new Error("SEARCH_BUDGET");}};
  function walk(s:State,d:number,alpha:number,beta:number,pv:Map<bigint,Move>,staticValue:number):number{
    checkBudget();nodes++;
    if(d===0||s.turn>=DRAFT_ORDER.length)return mode==="minimax"?terms(s).totalLogit:staticValue;
    const masks=s.masks!,hash=stateHash(s,d),entry=table.get(hash),maximizing=draftSide(s.turn,state.redFirst)==="blue",quantalNode=mode==="quantal"&&!maximizing;
    const alphaOriginal=alpha,betaOriginal=beta;
    if(entry&&entry.turn===s.turn&&entry.depth===d&&sameMasks(entry.masks,masks)){
      if(entry.bound==="EXACT"){if(entry.move)pv.set(hash,entry.move);return entry.value;}
      if(!quantalNode){if(entry.bound==="LOWER")alpha=Math.max(alpha,entry.value);else beta=Math.min(beta,entry.value);if(beta<=alpha)return entry.value;}
    }
    const moves=ordered(s);
    if(!moves.length)return terms(s).totalLogit;
    let value=maximizing?-Infinity:Infinity,chosen:Move|undefined;
    if(quantalNode){
      const options=moves,temperature=Math.max(.08,red.scout.tau);
      const weights=options.map(option=>Math.exp(Math.max(-30,Math.min(30,(-option.v+red.scout.lambdaScout*roleAlignedComfort(option.s.red,red,bundle))/temperature))));
      const total=weights.reduce((sum,x)=>sum+x,0)||1;let modal=-Infinity;value=0;
      for(let i=0;i<options.length;i++){
        const option=options[i]!,child=walk(option.s,d-1,-Infinity,Infinity,pv,option.v);
        value+=child*weights[i]!/total;if(weights[i]!>modal){modal=weights[i]!;chosen=option.a;}
      }
    }else{
      for(const move of moves){
        const child=walk(move.s,d-1,alpha,beta,pv,move.v);
        if((maximizing&&child>value)||(!maximizing&&child<value)){value=child;chosen=move.a;}
        if(maximizing)alpha=Math.max(alpha,value);else beta=Math.min(beta,value);
        if(beta<=alpha){pruned+=moves.length-moves.indexOf(move)-1;break;}
      }
    }
    if(chosen)pv.set(hash,chosen);
    const bound:Bound=value<=alphaOriginal?"UPPER":value>=betaOriginal?"LOWER":"EXACT";
    table.set(hash,{value,bound,turn:s.turn,depth:d,masks,move:chosen});
    return value;
  }

  const base=assess(root),rootMoves=ordered(root),rootSide=draftSide(root.turn,state.redFirst),rootMaximizing=rootSide==="blue";
  let best=rootMoves.map(({a,s,v})=>({a,s,score:v,pv:[a.champion]}));
  let completedDepth=rootMoves.length?1:0;
  for(let iteration=coach?maxDepth:1;iteration<=maxDepth;iteration++){
    const current:typeof best=[];let complete=true;
    try{
      for(const move of rootMoves){
        const line=new Map<bigint,Move>(),score=walk(move.s,iteration-1,-Infinity,Infinity,line,move.v),pv=[move.a.champion];let cursor=move.s,left=iteration-1;
        while(left>0){const selected=line.get(stateHash(cursor,left));if(!selected)break;pv.push(selected.champion);cursor=apply(cursor,selected);left--;}
        current.push({a:move.a,s:move.s,score,pv});
      }
    }catch(error){if(!(error instanceof Error)||error.message!=="SEARCH_BUDGET")throw error;complete=false;}
    if(!complete)break;
    best=current;completedDepth=iteration;
  }
  best.sort((a,b)=>rootMaximizing?b.score-a.score:a.score-b.score);
  const optimum=equity(sigmoid(best[0]?.score??0));
  const recommendations=best.slice(0,5).map(item=>{
    const breakdown=assess(item.s),attribution={
      comfort:breakdown.comfort-base.comfort,synergy:breakdown.synergy-base.synergy,counter:breakdown.counter-base.counter,
      flex:breakdown.flex-base.flex,macroFit:breakdown.macroFit-base.macroFit,compBalance:breakdown.compBalance-base.compBalance,
      fearlessBurn:breakdown.fearlessBurn-base.fearlessBurn,
    };
    const seriesWinProb=equity(sigmoid(item.score));
    const regretPP=100*(rootMaximizing?optimum-seriesWinProb:seriesWinProb-optimum);
    // Hold comfort and all other terms fixed. Reveal the most flexible legal lane.
    let flexInfoPP=0;
    if(item.a.kind==="PICK"){
      const ids=item.s[rootSide], team=rootMaximizing?blue:red;
      const remaining=5-(rootMaximizing?item.s.red:item.s.blue).length;
      const bonus=(role?:number)=>roleDp(ids,bundle.champions,team.playerWeights,remaining,.08,
        role===undefined?undefined:{id:item.a.champion,role}).flexEntropyBonus;
      const hidden=bonus()-Math.max(...[0,1,2,3,4].map(bonus));
      const revealed=equity(sigmoid(breakdown.totalLogit+(rootMaximizing?-hidden:hidden)));
      flexInfoPP=100*Math.abs(equity(breakdown.gameWinProb)-revealed);
    }
    return {regretPP,flexInfoPP,champion:bundle.champions[item.a.champion]?.name??"",action:item.a,breakdown,attribution,
      gameWinProb:sigmoid(item.score),seriesWinProb,pvLine:item.pv.map(id=>bundle.champions[id]?.name??""),score:item.score};
  });
  return {elapsedMs:performance.now()-start,nodesEvaluated:nodes,pruned,baselineGameWinProb:base.gameWinProb,baselineBreakdown:base,
    baselineSeriesWinProb:equity(base.gameWinProb),recommendations,mode,depth:completedDepth,cutoff:completedDepth<maxDepth||aborted};
}

// Match ten role slots to distinct champions. Assign rostered champions first,
// then augment with free agents. An augmenting path never evicts a fixed pick.
export function canFinish(s:State,b:Bundle,blue:Team,red:Team){
  const masks=masksFromState(s);
  const used=masks.blue|masks.red|masks.banned|masks.locked;
  const slots=Array<number>(10).fill(-1);
  function assign(id:number,seen:Set<number>):boolean{
    const start=hasBit(masks.red,id)?5:0,end=hasBit(masks.blue,id)?5:10;
    for(let i=start;i<end;i++){
      const role=i%5,team=i<5?blue:red;
      if(seen.has(i)||!(b.champions[id].roleWeights[role]>0)||!((team.playerWeights[role]?.[id]??1)>0))continue;
      seen.add(i);
      if(slots[i]<0||assign(slots[i],seen)){slots[i]=id;return true;}
    }
    return false;
  }
  let filled=0;
  for(const id of [...s.blue,...s.red]){
    if(!assign(id,new Set()))return false;
    filled++;
  }
  for(const {id} of b.champions){
    if(filled===10)return true;
    if(!hasBit(used,id)&&assign(id,new Set()))filled++;
  }
  return filled===10;
}
