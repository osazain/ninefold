import {Champion, Team} from "./types";

export type BurnDelta = {netDelta:number;oppCliffVictimRole:number;oppCliffMagnitude:number;selfCostMagnitude:number};

export function seriesWinProb(wB:number,wR:number,bestOf:3|5,p:number,futureShift=0):number {
  const needed=Math.ceil(bestOf/2),future=Math.max(.08,Math.min(.92,.5+futureShift));
  return seriesWinProbSchedule(wB,wR,needed,[p,...Array(Math.max(0,bestOf-1)).fill(future)]);
}

export function seriesWinProbSchedule(wB:number,wR:number,needed:number,probabilities:number[]):number {
  if(probabilities.some(p=>!Number.isFinite(p)||p<0||p>1))throw new RangeError("Invalid probability");
  const memo=new Map<string,number>();
  function visit(b:number,r:number,g:number):number {
    if(b>=needed)return 1;
    if(r>=needed)return 0;
    const key=b+":"+r+":"+g,hit=memo.get(key);
    if(hit!==undefined)return hit;
    const p=probabilities[Math.min(g,probabilities.length-1)]??.5;
    const v=p*visit(b+1,r,g+1)+(1-p)*visit(b,r+1,g+1);
    memo.set(key,v);
    return v;
  }
  return visit(wB,wR,0);
}

type Lineup={ids:number[];score:number};
function bestLineup(available:number[],team:Team,champions:Champion[]):Lineup {
  const dp:Array<Lineup|undefined>=Array(32);dp[0]={ids:[],score:0};
  for(const id of available){
    const champion=champions[id];if(!champion)continue;
    const before=dp.slice();
    for(let mask=0;mask<32;mask++){
      const row=before[mask];if(!row)continue;
      for(let role=0;role<5;role++){
        if(mask&(1<<role))continue;
        const weight=(champion.roleWeights[role]??0)*(team.playerWeights[role]?.[id]??1);
        if(!Number.isFinite(weight)||weight<=0)continue;
        const next=mask|(1<<role),score=row.score+Math.log(weight),old=dp[next];
        if(!old||score>old.score)dp[next]={ids:[...row.ids,id],score};
      }
    }
  }
  const value=dp[31]??{ids:[],score:-3.5};
  return value;
}

function projectedGameProb(blue:Lineup,red:Lineup,blueTeam:Team,redTeam:Team):number {
  const macro=blueTeam.macroVector.reduce((sum,v,i)=>sum+v-(redTeam.macroVector[i]??.5),0)/5;
  const margin=(blue.score-red.score)/5+macro*.35;
  return Math.max(.08,Math.min(.92,.5+.42*Math.tanh(margin)));
}

export function fearlessSeriesWinProb(winsBlue:number,winsRed:number,bestOf:3|5,currentGameWinProb:number,
  unlocked:number[],blue:Team,red:Team,champions:Champion[],remainingFutureGames:number):number {
  if(remainingFutureGames<=0)return seriesWinProb(winsBlue,winsRed,bestOf,currentGameWinProb);
  let pool=unlocked.slice(),schedule=[currentGameWinProb];
  for(let g=0;g<remainingFutureGames;g++){
    const b=bestLineup(pool,blue,champions),blueBurn=new Set(b.ids),redPool=pool.filter(id=>!blueBurn.has(id)),r=bestLineup(redPool,red,champions);
    if(b.ids.length<5||r.ids.length<5){schedule.push(.5);continue;}
    schedule.push(projectedGameProb(b,r,blue,red));
    const burn=new Set([...b.ids,...r.ids]);pool=pool.filter(id=>!burn.has(id));
  }
  return seriesWinProbSchedule(winsBlue,winsRed,Math.ceil(bestOf/2),schedule);
}

export type FearlessOracleResult={seriesWinProb:number;statesEvaluated:number;lineupPairsEvaluated:number;exact:true};

/** Exact minimax over future legal five-role lineups for a bounded candidate pool.
 * Blue selects a lineup, Red responds, both lineups are Fearless-locked, then the
 * series outcome branches probabilistically. This is an offline oracle, separate
 * from the time-capped interactive recommendation search.
 */
export function fearlessDepletionOracle(winsBlue:number,winsRed:number,bestOf:3|5,currentGameWinProb:number,
  available:number[],blue:Team,red:Team,champions:Champion[],remainingFutureGames:number):FearlessOracleResult {
  const gamesNeeded=Math.max(0,bestOf-1-winsBlue-winsRed);
  if(remainingFutureGames<gamesNeeded)throw new RangeError("Oracle needs enough future games to finish the series");
  if(available.length>20)throw new RangeError("Exact offline oracle candidate pool is limited to 20 champions");
  const needed=Math.ceil(bestOf/2),fullMask=available.reduce((mask,id)=>mask|(1n<<BigInt(id)),0n),memo=new Map<string,number>();
  let statesEvaluated=0,lineupPairsEvaluated=0;
  const blueCache=new Map<string,Lineup[]>(),redCache=new Map<string,Lineup[]>();
  const lineups=(mask:bigint,team:Team,cache:Map<string,Lineup[]>)=>{
    const key=mask.toString(),hit=cache.get(key);if(hit)return hit;
    const ids=available.filter(id=>(mask&(1n<<BigInt(id)))!==0n),out=new Map<string,Lineup>();
    const chosen:number[]=[];
    function assign(role:number,score:number){
      if(role===5){const lineupMask=chosen.reduce((m,id)=>m|(1n<<BigInt(id)),0n),k=lineupMask.toString(),old=out.get(k);if(!old||score>old.score)out.set(k,{ids:chosen.slice(),score});return;}
      for(const id of ids){if(chosen.includes(id))continue;const champ=champions[id],w=(champ?.roleWeights[role]??0)*(team.playerWeights[role]?.[id]??1);if(!Number.isFinite(w)||w<=0)continue;chosen.push(id);assign(role+1,score+Math.log(w));chosen.pop();}
    }
    assign(0,0);const result=[...out.values()];
    if(result.length>64)throw new RangeError("Exact offline oracle is limited to 64 legal lineups per team and state");
    cache.set(key,result);return result;
  };
  function future(mask:bigint,b:number,r:number,g:number):number {
    if(b>=needed)return 1;if(r>=needed)return 0;
    const key=mask.toString()+":"+b+":"+r+":"+g,hit=memo.get(key);if(hit!==undefined)return hit;
    statesEvaluated++;
    if(g>=gamesNeeded)throw new RangeError("Series schedule ended before a side won");
    const bs=lineups(mask,blue,blueCache);let best=-Infinity;
    for(const bl of bs){const remaining=mask&~bl.ids.reduce((m,id)=>m|(1n<<BigInt(id)),0n),rs=lineups(remaining,red,redCache);if(!rs.length)continue;let worst=Infinity;
      for(const rl of rs){lineupPairsEvaluated++;const next=remaining&~rl.ids.reduce((m,id)=>m|(1n<<BigInt(id)),0n),p=projectedGameProb(bl,rl,blue,red),v=p*future(next,b+1,r,g+1)+(1-p)*future(next,b,r+1,g+1);if(v<worst)worst=v;}
      if(worst>best)best=worst;
    }
    if(!Number.isFinite(best))throw new RangeError("No complete disjoint future lineups remain");
    memo.set(key,best);return best;
  }
  const current=currentGameWinProb*future(fullMask,winsBlue+1,winsRed,0)+(1-currentGameWinProb)*future(fullMask,winsBlue,winsRed+1,0);
  return {seriesWinProb:current,statesEvaluated,lineupPairsEvaluated,exact:true};
}

export function computeFearlessBurnDelta(champIdx:number,unlockedMask:number[],rosterBlue:Team,rosterRed:Team,
  champions:Champion[],remainingFutureGames:number):BurnDelta {
  if(remainingFutureGames<=0)return {netDelta:0,oppCliffVictimRole:-1,oppCliffMagnitude:0,selfCostMagnitude:0};
  const impact=champions[champIdx];
  const strength=(pool:number[],role:number,team:Team,exclude=-1)=>{
    let a=0,b=0,c=0;
    for(const id of pool){
      if(id===exclude)continue;
      const w=(champions[id]?.roleWeights[role]??0)*(team.playerWeights[role]?.[id]??1);
      if(w>a){c=b;b=a;a=w;}else if(w>b){c=b;b=w;}else if(w>c)c=w;
    }
    return .5*(a||.25)+.3*(b||.25)+.2*(c||.25);
  };
  let oppDrop=0,selfDrop=0,oppRole=-1,biggest=0;
  for(let role=0;role<5;role++){const impactWeight=impact?.roleWeights[role]??0;if(impactWeight<=0)continue;const red=Math.max(0,strength(unlockedMask,role,rosterRed)-strength(unlockedMask,role,rosterRed,champIdx))*impactWeight,blue=Math.max(0,strength(unlockedMask,role,rosterBlue)-strength(unlockedMask,role,rosterBlue,champIdx))*impactWeight;oppDrop+=red;selfDrop+=blue;if(red>biggest){biggest=red;oppRole=role;}}
  const scale=Math.min(remainingFutureGames,2)*.08;
  return {netDelta:(oppDrop-selfDrop)*scale,oppCliffVictimRole:oppRole,oppCliffMagnitude:biggest*scale,selfCostMagnitude:selfDrop*scale};
}
