import {it,expect} from "vitest";
import data from "../src/data/baseline_bundle.json";
import {Bundle,State} from "../src/engine/types";
import {evaluate,draftSide} from "../src/engine/valuation";
import {solve,beamWidth} from "../src/engine/search";

const bundle=data as Bundle,[blue,red]=bundle.teams;
it("matches exhaustive minimax for every opening on small snake trees",()=>{
  expect([60,40,20].map(beamWidth)).toEqual([4,5,6]);
  let cut=0;
  for(const turn of [16,17]){
    const b={...bundle,champions:bundle.champions.slice(0,11).map(c=>({...c,roleWeights:[1,1,1,1,1]}))};
    const root:State={turn,blue:[0,1,2],red:turn===16?[3,4,5]:[3,4,5,6],banned:[],locked:[]};
    function options(s:State){
      const side=draftSide(s.turn);
      return b.champions.filter(c=>!s.blue.includes(c.id)&&!s.red.includes(c.id))
        .map(c=>({id:c.id,next:{...s,turn:s.turn+1,[side]:[...s[side],c.id]}}));
    }
    function brute(s:State):number{
      if(s.turn===turn+3)return evaluate(s,b,blue,red).totalLogit;
      const values=options(s).map(x=>brute(x.next));
      return draftSide(s.turn)==="blue"?Math.max(...values):Math.min(...values);
    }
    const result=solve(root,b,blue,red,"minimax",3,undefined,true);
    cut+=result.pruned;
    expect(result.recommendations).toHaveLength(options(root).length);
    for(const {id,next} of options(root)){
      const move=result.recommendations.find(r=>r.action.champion===id)!;
      expect(Math.abs(move.score-brute(next))).toBeLessThan(1e-12);
      expect(move.pvLine).toHaveLength(3);
    }
  }
  expect(cut).toBeGreaterThan(0);
  console.log("9 exhaustive root comparisons, pruned siblings="+cut);
});

it("preserves complement symmetry across 60 roster mirrors",()=>{
  let error=0;
  for(let i=0;i<60;i++){
    const s={turn:10,blue:[i,i+1],red:[i+2,i+3],locked:[i+4],banned:[]};
    const a=bundle.teams[i%6],b=bundle.teams[(i+3)%6];
    const x=evaluate(s,bundle,a,b),y=evaluate({...s,blue:s.red,red:s.blue},bundle,b,a);
    error=Math.max(error,Math.abs(x.gameWinProb+y.gameWinProb-1),Math.abs(x.seriesWinProb+y.seriesWinProb-1));
  }
  expect(error).toBeLessThan(1e-12);
  console.log("60 mirrors, max absolute error="+error);
});
