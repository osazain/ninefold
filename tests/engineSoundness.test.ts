import {describe,expect,it} from "vitest";
import data from "../src/data/baseline_bundle.json";
import {solve} from "../src/engine/search";
import {evaluate,evaluateActionDelta} from "../src/engine/valuation";
import {Bundle,State} from "../src/engine/types";
import {maskFromIds,zobristState} from "../src/engine/bitmask";

const bundle=data as Bundle;

describe("engine soundness regressions",()=>{
  it("ranks Red-turn recommendations by Red win probability",()=>{
    const state:State={blue:[0],red:[],banned:[],locked:[],turn:7};
    const result=solve(state,bundle,bundle.teams[0]!,bundle.teams[1]!,"minimax",2);
    expect(result.recommendations.length).toBeGreaterThan(1);
    expect(result.recommendations.every((item,index,all)=>index===0||all[index-1]!.gameWinProb<=item.gameWinProb+1e-12)).toBe(true);
  });

  it("uses exact snake-draft ownership for action deltas",()=>{
    const redTurn:State={blue:[],red:[],banned:[],locked:[],turn:8};
    const blueTurn:State={blue:[],red:[],banned:[],locked:[],turn:9};
    const red=evaluateActionDelta(redTurn,{champion:0,kind:"PICK"},bundle,bundle.teams[0]!,bundle.teams[1]!);
    const blue=evaluateActionDelta(blueTurn,{champion:1,kind:"PICK"},bundle,bundle.teams[0]!,bundle.teams[1]!);
    expect(red.afterState.red).toEqual([0]);expect(red.afterState.blue).toEqual([]);
    expect(blue.afterState.blue).toEqual([1]);expect(blue.afterState.red).toEqual([]);
  });

  it("keeps the Fearless burn sign Blue-perspective for either pick side",()=>{
    const blue=evaluate({blue:[0],red:[],banned:[],locked:[],turn:7},bundle,bundle.teams[0]!,bundle.teams[1]!);
    const red=evaluate({blue:[],red:[0],banned:[],locked:[],turn:8},bundle,bundle.teams[0]!,bundle.teams[1]!);
    expect(blue.fearlessBurn).toBeCloseTo(red.fearlessBurn,12);
  });

  it("hashes side and lockout masks separately",()=>{
    const base={blue:maskFromIds([1]),red:0n,banned:0n,locked:0n};
    const other={...base,red:maskFromIds([1]),blue:0n};
    expect(zobristState(base,8,3)).not.toBe(zobristState(other,8,3));
    expect(zobristState(base,8,3)).not.toBe(zobristState({...base,locked:maskFromIds([2])},8,3));
  });
});
