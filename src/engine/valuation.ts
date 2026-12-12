import {Bundle,Side,State,Team} from "./types";
import {roleDp} from "./roleDp";
import {computeFearlessBurnDelta,seriesWinProb} from "./fearlessDp";
import {hasBit,masksFromState,withBit} from "./bitmask";
import {DRAFT_ORDER} from "../data/draftOrder";

export type Breakdown={comfort:number;synergy:number;counter:number;flex:number;macroFit:number;compBalance:number;fearlessBurn:number;totalLogit:number;gameWinProb:number;seriesWinProb:number;tempo:number[];oppCliffVictimRole:number;oppCliffMagnitude:number};
export const draftSide=(turn:number):Side=>DRAFT_ORDER[turn]?.startsWith("B")?"blue":"red";

export function roleAlignedComfort(ids:number[],team:Team,bundle:Bundle){
  return roleDp(ids,bundle.champions,team.playerWeights,0,0).bestScore;
}

export function evaluate(state:State,bundle:Bundle,blue:Team,red:Team,future=2):Breakdown{
  const masks=masksFromState(state),br=roleDp(state.blue,bundle.champions,blue.playerWeights),rr=roleDp(state.red,bundle.champions,red.playerWeights);
  const comfort=br.bestScore-rr.bestScore,flex=br.flexEntropyBonus-rr.flexEntropyBonus;
  let synergy=0,counter=0;
  for(const [a,b,w] of bundle.synergies){if(hasBit(masks.blue,a)&&hasBit(masks.blue,b))synergy+=w;if(hasBit(masks.red,a)&&hasBit(masks.red,b))synergy-=w;}
  for(const [a,b,w] of bundle.counters){if(hasBit(masks.blue,a)&&hasBit(masks.red,b))counter+=w;if(hasBit(masks.blue,b)&&hasBit(masks.red,a))counter-=w;}
  const mean=(ids:number[],i:number)=>ids.length?ids.reduce((sum,id)=>sum+(bundle.champions[id]?.macroProfile[i]??0),0)/ids.length:0;
  const tempo=[0,1,2].map(i=>mean(state.blue,i)-mean(state.red,i));
  const macroFit=tempo.reduce((sum,value,index)=>sum+value*(blue.macroVector[index]-(red.macroVector[index]??0)),0);
  const compBalance=(ids:number[])=>ids.length>=3&&new Set(ids.map(id=>bundle.champions[id]?.damageType)).size===1?-.3:0;
  const comp=compBalance(state.blue)-compBalance(state.red),unlocked=bundle.champions.map(c=>c.id).filter(id=>!hasBit(masks.locked,id));
  let fearlessBurn=0,oppCliffVictimRole=-1,oppCliffMagnitude=0;
  for(const id of [...state.blue,...state.red]){
    const burn=computeFearlessBurnDelta(id,unlocked,blue,red,bundle.champions,future);
    fearlessBurn+=burn.netDelta;
    if(burn.oppCliffMagnitude>oppCliffMagnitude){oppCliffMagnitude=burn.oppCliffMagnitude;oppCliffVictimRole=burn.oppCliffVictimRole;}
  }
  const vals={comfort,synergy,counter,flex,macroFit,compBalance:comp,fearlessBurn};
  const totalLogit=Object.values(vals).reduce((sum,value)=>sum+value,0),gameWinProb=1/(1+Math.exp(-totalLogit));
  const futureShift=Math.max(-.25,Math.min(.25,Math.tanh((fearlessBurn+macroFit)*.2)));
  const series=seriesWinProb(0,0,3,gameWinProb,futureShift);
  return {...vals,totalLogit,gameWinProb,seriesWinProb:series,tempo,oppCliffVictimRole,oppCliffMagnitude};
}

export function evaluateActionDelta(state:State,action:{champion:number;kind:"PICK"|"BAN"},bundle:Bundle,blue:Team,red:Team){
  const before=evaluate(state,bundle,blue,red),side=draftSide(state.turn),masks=masksFromState(state);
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
