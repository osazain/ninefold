import {Champion} from "./types";

export type RoleResult={bestScore:number;validAssignmentCount:number;flexEntropyBonus:number;isFeasible:boolean;bestAssignment:Map<number,number>};
type Entry={score:number;assign:number[];count:number};

export function roleDp(ids:number[],champions:Champion[],proficiency:number[][]=[],remainingOppPicks=5,alphaFlex=.08,commit?:{id:number;role:number}):RoleResult{
  if(new Set(ids).size!==ids.length)return {bestScore:0,validAssignmentCount:0,flexEntropyBonus:0,isFeasible:false,bestAssignment:new Map<number,number>()};
  let dp=new Map<number,Entry>([[0,{score:0,assign:[],count:1}]]);
  for(const id of ids){
    const next=new Map<number,Entry>();
    for(const [mask,entry] of dp){
      for(let role=0;role<5;role++){
        if(commit?.id===id && commit.role!==role)continue;
        if(mask&(1<<role))continue;
        const weight=(champions[id]?.roleWeights[role]??0)*(proficiency[role]?.[id]??1);
        if(!Number.isFinite(weight)||weight<=0)continue;
        const nextMask=mask|(1<<role),score=entry.score+Math.log(weight),old=next.get(nextMask);
        if(!old)next.set(nextMask,{score,assign:[...entry.assign,role],count:entry.count});
        else{
          const count=old.count+entry.count;
          next.set(nextMask,score>old.score?{score,assign:[...entry.assign,role],count}:{...old,count});
        }
      }
    }
    dp=next;
  }
  let bestScore=-Infinity,bestAssignment:number[]=[],validAssignmentCount=0;
  for(const entry of dp.values()){
    validAssignmentCount+=entry.count;
    if(entry.score>bestScore){bestScore=entry.score;bestAssignment=entry.assign;}
  }
  const assignment=new Map<number,number>();bestAssignment.forEach((role,index)=>assignment.set(ids[index]!,role));
  return {bestScore:validAssignmentCount?bestScore:0,validAssignmentCount,flexEntropyBonus:validAssignmentCount>1?alphaFlex*Math.log2(validAssignmentCount)*(remainingOppPicks/5):0,
    isFeasible:validAssignmentCount>0,bestAssignment:assignment};
}
