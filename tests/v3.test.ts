import {it,expect} from "vitest";
import data from "../src/data/baseline_bundle.json";
import {Bundle,State} from "../src/engine/types";
import {solve} from "../src/engine/search";
import {evaluate} from "../src/engine/valuation";
import {advanceFearlessGame} from "../src/engine/series";
import {withBit,popcount} from "../src/engine/bitmask";
const b=data as Bundle, [blue,red]=b.teams;
const start:State={blue:[],red:[],locked:[],banned:[],turn:6};

it("mirrors both rosters, picks, bans and depletion",()=>{
  for(let i=0;i<60;i++){
    const a=b.teams[i%6],r=b.teams[(i+1)%6];
    const state={...start,blue:[i],red:[i+1],banned:[i+2],locked:[i+3]};
    const x=evaluate(state,b,a,r),y=evaluate({...state,blue:state.red,red:state.blue},b,r,a);
    expect(x.gameWinProb+y.gameWinProb).toBeCloseTo(1,12);
    expect(x.seriesWinProb+y.seriesWinProb).toBeCloseTo(1,12);
  }
  console.log("60 mirrored game and series valuations within 1e-12");
});

it("resets bans and locks exactly ten picks per game in Bo3 and Bo5",()=>{
  for(const n of [3,5]){
    let state=start;
    for(let i=0;i<n;i++){
      expect(state.locked.length).toBe(i*10);
      expect(state.banned).toEqual([]);
      const ids=Array.from({length:10},(_,k)=>10*i+k);
      state=advanceFearlessGame({...state,turn:20,blue:ids.slice(0,5),red:ids.slice(5),banned:[63]});
    }
  }
  expect(()=>withBit(0n,128)).toThrow();
  expect(()=>popcount(-1n)).toThrow();
  expect(solve({...start,turn:20},b,blue,red).recommendations).toEqual([]);
});

it("computes active-side regret and three legal plies on fresh solves",()=>{
  for(const state of [start,{...start,turn:10,blue:[0,3],red:[5,6],banned:[8,9]}]){
    const times=[];
    for(let i=0;i<50;i++){
      const t=performance.now();
      const result=solve(state,b,blue,red,"minimax",3,undefined,true);
      times.push(performance.now()-t);
      for(const rec of result.recommendations){
        expect(new Set(rec.pvLine).size).toBe(3);
        expect(rec.regretPP).toBeCloseTo(100*(result.recommendations[0].seriesWinProb-rec.seriesWinProb),10);
        expect(rec.flexInfoPP).toBeGreaterThanOrEqual(0);
      }
    }
    console.log("Coach turn="+state.turn+" n=50 uncached p95_ms="+times.sort((a,b)=>a-b)[47].toFixed(3));
  }
});

it("prices Red regret on the second ban phase and leaves no future burn in Game 5",()=>{
  const state={...start,turn:12,blue:[0,1,2],red:[3,4,5],banned:[6,7,8,9,10,11]};
  const result=solve(state,b,blue,red,"minimax",3,{blue:2,red:2,bestOf:5},true);
  expect(result.recommendations).toHaveLength(5);
  for(const rec of result.recommendations){
    expect(rec.action.kind).toBe("BAN");
    expect(rec.seriesWinProb).toBeCloseTo(rec.gameWinProb,12);
    expect(rec.breakdown.fearlessBurn).toBe(0);
    expect(rec.regretPP).toBeCloseTo(100*(rec.seriesWinProb-result.recommendations[0].seriesWinProb),10);
    expect(rec.regretPP).toBeGreaterThanOrEqual(0);
  }
  expect(()=>solve(start,b,blue,red,"minimax",NaN)).toThrow();
});
