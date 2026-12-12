import {describe,expect,it} from "vitest";
import data from "../src/data/baseline_bundle.json";
import {advanceFearlessGame,getDraftSlots,recordGameResult} from "../src/engine/series";
import {Bundle,State} from "../src/engine/types";

const bundle=data as unknown as Bundle;
const complete:State={blue:[0,1,2,3,4],red:[5,6,7,8,9],banned:[10,11,12,13,14,15],blueBans:[10,12,14],redBans:[11,13,15],locked:[16,17],turn:20};

describe("series draft workflow",()=>{
  it("renders all twenty ordered ban and pick slots with role attribution",()=>{
    const slots=getDraftSlots({...complete,turn:8},bundle.champions);
    expect(slots).toHaveLength(20);
    expect(slots.filter(s=>s.kind==="BAN"&&s.side==="blue")).toHaveLength(5);
    expect(slots.filter(s=>s.kind==="BAN"&&s.side==="red")).toHaveLength(5);
    expect(slots.filter(s=>s.kind==="PICK"&&s.side==="blue")).toHaveLength(5);
    expect(slots.filter(s=>s.kind==="PICK"&&s.side==="red")).toHaveLength(5);
    expect(slots.filter(s=>s.active).map(s=>s.index)).toEqual([8]);
    expect(slots.filter(s=>s.kind==="PICK"&&s.champion!==null).every(s=>s.role!==null)).toBe(true);
  });
  it("locks all ten picks and resets turn and bans for the next Fearless game",()=>{
    const next=advanceFearlessGame(complete);
    expect(next).toEqual({blue:[],red:[],banned:[],blueBans:[],redBans:[],locked:[16,17,0,1,2,3,4,5,6,7,8,9],turn:0});
    expect(()=>advanceFearlessGame({...complete,turn:19})).toThrow(/Finish all ten picks/);
  });
  it("records wins and stops at the best-of threshold",()=>{
    expect(recordGameResult({blue:0,red:0},"blue",3)).toEqual({score:{blue:1,red:0},seriesOver:false});
    expect(recordGameResult({blue:1,red:0},"blue",3)).toEqual({score:{blue:2,red:0},seriesOver:true});
    expect(recordGameResult({blue:1,red:1},"red",5)).toEqual({score:{blue:1,red:2},seriesOver:false});
  });
});
