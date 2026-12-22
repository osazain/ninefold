import {Bundle,Side,State,Team} from "./types";
import {roleDp} from "./roleDp";
import {computeFearlessBurnDelta,seriesWinProb} from "./fearlessDp";
import {hasBit,masksFromState,withBit} from "./bitmask";
import {draftOrder} from "../data/draftOrder";

export type Breakdown={comfort:number;synergy:number;counter:number;flex:number;macroFit:number;compBalance:number;fearlessBurn:number;totalLogit:number;gameWinProb:number;seriesWinProb:number;tempo:number[];oppCliffVictimRole:number;oppCliffMagnitude:number};
export const draftSide=(turn:number,redFirst=false):Side=>draftOrder(redFirst)[turn]?.startsWith("B")?"blue":"red";

export function roleAlignedComfort(ids:number[],team:Team,bundle:Bundle){
  return roleDp(ids,bundle.champions,team.playerWeights,0,0).bestScore;
}

// Factor the score into two roster terms, common ban denial and cross-team counters.
export function evaluator(state:State,bundle:Bundle,blue:Team,red:Team,future:number,score:{blue:number;red:number;bestOf:3|5}={blue:0,red:0,bestOf:3}){
  const pool=bundle.champions.map(c=>c.id).filter(id=>!state.locked.includes(id));
  const burns=new Map<number,ReturnType<typeof computeFearlessBurnDelta>>();
  function roster(ids:number[],mask:bigint,team:Team){
    const roles=roleDp(ids,bundle.champions,team.playerWeights);
    const means=[0,1,2].map(i=>ids.reduce((sum,id)=>sum+bundle.champions[id].macroProfile[i],0)/(ids.length||1));
    const fit=means.reduce((sum,x,i)=>sum+x*(team.macroVector[i]??0),0);
    const balance=ids.length>=3&&ids.every(id=>bundle.champions[id].damageType===bundle.champions[ids[0]].damageType)?-.3:0;
    let synergy=0,burn=0,cliff=0,role=-1;
    for(const [a,b,w] of bundle.synergies)if(hasBit(mask,a)&&hasBit(mask,b))synergy+=w;
    for(const id of ids){
      const delta=burns.get(id)??computeFearlessBurnDelta(id,pool,blue,red,bundle.champions,future);
      burns.set(id,delta);
      burn+=delta.netDelta;
      if(delta.oppCliffMagnitude>cliff){cliff=delta.oppCliffMagnitude;role=delta.oppCliffVictimRole;}
    }
    return {roles,means,fit,balance,synergy,burn,cliff,role};
  }
  type Roster=ReturnType<typeof roster>;
  const cache={blue:new Map<bigint,Roster>(),red:new Map<bigint,Roster>()};
  const line=(s:State,side:Side)=>{
    const mask=masksFromState(s)[side],hit=cache[side].get(mask);
    if(hit)return hit;
    const value=roster(s[side],mask,side==="blue"?blue:red);
    cache[side].set(mask,value);
    return value;
  };
  const ceiling=(id:number,t:Team)=>Math.max(...bundle.champions[id].roleWeights.map((w,r)=>w*(t.playerWeights[r]?.[id]??1)));
  const costs=new Map<number,number>();
  function terms(s:State){
    const masks=masksFromState(s),b=line(s,"blue"),r=line(s,"red");
    let comfort=b.roles.bestScore-r.roles.bestScore,counter=0;
    for(const id of s.banned){
      const cost=costs.get(id)??.1*(ceiling(id,red)-ceiling(id,blue));
      costs.set(id,cost);
      comfort+=cost;
    }
    for(const [a,c,w] of bundle.counters){
      if(hasBit(masks.blue,a)&&hasBit(masks.red,c))counter+=w;
      if(hasBit(masks.blue,c)&&hasBit(masks.red,a))counter-=w;
    }
    const flex=(b.roles.flexEntropyBonus*(5-s.red.length)-r.roles.flexEntropyBonus*(5-s.blue.length))/5;
    const synergy=b.synergy-r.synergy,macroFit=b.fit-r.fit,compBalance=b.balance-r.balance,fearlessBurn=b.burn+r.burn;
    const totalLogit=comfort+synergy+counter+flex+macroFit+compBalance+fearlessBurn;
    if(!Number.isFinite(totalLogit))throw new RangeError("Non-finite valuation");
    return {comfort,synergy,counter,flex,macroFit,compBalance,fearlessBurn,totalLogit};
  }
  function assess(s:State):Breakdown{
    const b=line(s,"blue"),r=line(s,"red"),victim=b.cliff>=r.cliff?b:r;
    const tempo=b.means.map((v,i)=>v-r.means[i]);
    const oppCliffMagnitude=victim.cliff,oppCliffVictimRole=victim.role;
    const vals=terms(s),{totalLogit,fearlessBurn,macroFit}=vals,gameWinProb=1/(1+Math.exp(-totalLogit));
    const series=seriesWinProb(score.blue,score.red,score.bestOf,gameWinProb);
    return {...vals,totalLogit,gameWinProb,seriesWinProb:series,tempo,oppCliffVictimRole,oppCliffMagnitude};
  }
  return {line,assess,terms};
}

export function evaluate(state:State,bundle:Bundle,blue:Team,red:Team,future=2){
  return evaluator(state,bundle,blue,red,future).assess(state);
}

export function evaluateActionDelta(state:State,action:{champion:number;kind:"PICK"|"BAN"},bundle:Bundle,blue:Team,red:Team){
  const before=evaluate(state,bundle,blue,red),side=draftSide(state.turn,state.redFirst),masks=masksFromState(state);
  const afterState:State={...state,
    blue:action.kind==="PICK"&&side==="blue"?[...state.blue,action.champion]:state.blue,
    red:action.kind==="PICK"&&side==="red"?[...state.red,action.champion]:state.red,
    banned:action.kind==="BAN"?[...state.banned,action.champion]:state.banned,
    turn:state.turn+1,
    masks:{...masks,
      blue:action.kind==="PICK"&&side==="blue"?withBit(masks.blue,action.champion):masks.blue,
      red:action.kind==="PICK"&&side==="red"?withBit(masks.red,action.champion):masks.red,
      banned:action.kind==="BAN"?withBit(masks.banned,action.champion):masks.banned,
    },
  };
  const after=evaluate(afterState,bundle,blue,red),components=["comfort","synergy","counter","flex","macroFit","compBalance","fearlessBurn"] as const;
  const delta=Object.fromEntries(components.map(key=>[key,after[key]-before[key]])) as Record<(typeof components)[number],number>;
  return {before,after,afterState,delta,logitDelta:after.totalLogit-before.totalLogit,winProbDelta:after.gameWinProb-before.gameWinProb};
}
