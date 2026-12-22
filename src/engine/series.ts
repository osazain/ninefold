import {DRAFT_ORDER,draftOrder} from "../data/draftOrder";
import {roleDp} from "./roleDp";
import {Champion,State} from "./types";

export type DraftSlot={index:number;side:"blue"|"red";kind:"PICK"|"BAN";position:number;champion:number|null;active:boolean;role:number|null};
export type SeriesScore={blue:number;red:number};
export function getDraftSlots(state:State,champions:Champion[]):DraftSlot[]{
  const counts={blue:{PICK:0,BAN:0},red:{PICK:0,BAN:0}};
  const blueRoles=roleDp(state.blue,champions).bestAssignment,redRoles=roleDp(state.red,champions).bestAssignment;
  return draftOrder(state.redFirst).map((step,index)=>{
    const side=step.startsWith("B")?"blue":"red",kind=step.endsWith("BAN")?"BAN":"PICK",position=counts[side][kind]++;
    const picks=side==="blue"?state.blue:state.red,bans=side==="blue"?state.blueBans:state.redBans;
    return {index,side,kind,position,champion:kind==="PICK"?(picks[position]??null):(bans?.[position]??null),active:index===state.turn,
      role:kind==="PICK"&&picks[position]!==undefined?(side==="blue"?blueRoles:redRoles).get(picks[position]!)??null:null};
  });
}
export function advanceFearlessGame(state:State):State{
  if(state.turn<DRAFT_ORDER.length||state.blue.length!==5||state.red.length!==5)throw new Error("Finish all ten picks before advancing the game");
  return {blue:[],red:[],banned:[],blueBans:[],redBans:[],locked:[...new Set([...state.locked,...state.blue,...state.red])],turn:0};
}
export function recordGameResult(score:SeriesScore,winner:"blue"|"red",bestOf:3|5){
  const next={...score,[winner]:score[winner]+1},needed=Math.ceil(bestOf/2);
  return {score:next,seriesOver:next.blue>=needed||next.red>=needed};
}
