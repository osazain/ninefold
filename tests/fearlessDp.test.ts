import {expect, it} from "vitest";
import data from "../src/data/baseline_bundle.json";
import {computeFearlessBurnDelta, fearlessDepletionOracle, fearlessSeriesWinProb, seriesWinProb} from "../src/engine/fearlessDp";
import {Bundle, Champion, Team} from "../src/engine/types";

it("uses the current game probability once and future shift afterward", () => {
  expect(seriesWinProb(0, 0, 3, .7, 0)).toBeCloseTo(.6, 12);
  expect(seriesWinProb(0, 0, 3, .7, .1)).toBeGreaterThan(.6);
  expect(seriesWinProb(2, 0, 3, .1, .1)).toBe(1);
  expect(seriesWinProb(0, 2, 3, .9, .1)).toBe(0);
});

it("prices a narrow opponent pool and returns zero in a decider", () => {
  const bundle = data as Bundle;
  const blue = {...bundle.teams[0]!, playerWeights:Array.from({length:5},()=>Array(64).fill(.1))};
  const red = {...bundle.teams[1]!, playerWeights:Array.from({length:5},()=>Array(64).fill(.8))};
  red.playerWeights[0]![0]=1;
  const burn=computeFearlessBurnDelta(0,[0,5,10],blue,red,bundle.champions,2);
  expect(burn.netDelta).toBeCloseTo(.01257984,8);
  expect(burn.oppCliffVictimRole).toBe(0);
  expect(computeFearlessBurnDelta(0,[0,5,10],blue,red,bundle.champions,0).netDelta).toBe(0);
});

it("does not reuse a lineup when team weights change under the same ID", () => {
  const bundle=data as Bundle;
  const champions:Champion[]=bundle.champions.slice(0,10).map((c,id)=>({...c,id,roleWeights:Array.from({length:5},(_,role)=>role===id%5?1:0)}));
  const make=(id:string,first:number,second:number):Team=>({
    id,name:id,macroVector:[.5,.5,.5,.5,.5],sampleSize:0,scout:{tau:.25,lambdaScout:0},
    playerWeights:Array.from({length:5},(_,role)=>Array.from({length:64},(_,champ)=>champ<5&&champ%5===role?first:champ>=5&&champ<10&&champ%5===role?second:0)),
  });
  const opponent=make("red",.1,.6),pool=Array.from({length:10},(_,id)=>id);
  const first=fearlessSeriesWinProb(0,0,3,.5,pool,make("same",.9,.1),opponent,champions,1);
  const changed=fearlessSeriesWinProb(0,0,3,.5,pool,make("same",.1,.2),opponent,champions,1);
  expect(Math.abs(first-changed)).toBeGreaterThan(.01);
});

it("exactly recurses future lineup choices, lockouts, and series outcomes", () => {
  const bundle=data as Bundle;
  const champions:Champion[]=bundle.champions.slice(0,20).map((c,id)=>({...c,id,roleWeights:Array.from({length:5},(_,role)=>role===id%5?1:0)}));
  const team=(id:string,start:number):Team=>({
    id,name:id,macroVector:[.5,.5,.5,.5,.5],sampleSize:0,scout:{tau:.25,lambdaScout:0},
    playerWeights:Array.from({length:5},(_,role)=>Array.from({length:64},(_,champion)=>champion>=start&&champion<start+10&&champion%5===role?1:0)),
  });
  const result=fearlessDepletionOracle(0,0,3,.7,Array.from({length:20},(_,id)=>id),team("blue",0),team("red",10),champions,2);
  expect(result.exact).toBe(true);
  expect(result.statesEvaluated).toBeGreaterThan(0);
  expect(result.lineupPairsEvaluated).toBeGreaterThan(0);
  expect(result.seriesWinProb).toBeCloseTo(.6,5);
});
