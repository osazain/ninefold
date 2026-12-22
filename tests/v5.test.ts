import {it,expect} from "vitest";
import raw from "../src/data/baseline_bundle.json";
import type {Bundle,State} from "../src/engine/types";
import {getDraftSlots} from "../src/engine/series";
import {solve} from "../src/engine/search";
import {importScout,restore,encodeState} from "../src/engine/scout";
const b=raw as Bundle, draft:State={blue:[],red:[],banned:[],locked:[],turn:0,redFirst:true};

it("uses actual score for valuation and red-first snake order",()=>{
  expect(b.champions.find(c=>c.name==="Ambessa")?.damageType).toBe("AD");
  expect(getDraftSlots(draft,b.champions).slice(6,9).map(x=>x.side)).toEqual(["red","blue","blue"]);
  const result=solve(draft,b,b.teams[0],b.teams[1],"minimax",2,{blue:2,red:1,bestOf:5},true);
  expect(result.baselineBreakdown.seriesWinProb).toBeCloseTo(.5+.5*result.baselineGameWinProb,12);
  expect(result.recommendations[0].breakdown.seriesWinProb).toBeCloseTo(.5+.5*result.recommendations[0].breakdown.gameWinProb,12);
});

it("imports team observations and restores shared state",()=>{
  const input="team,champion,role,kills,dragons,grubs,towers\nc9,Ambessa,TOP,4,2,1,3";
  const x=importScout(input,b);
  expect(x.teams[0].macroVector).toEqual([.5,.5,2/3,5/7,.6]);
  expect(x.teams[0].sampleSize).toBe(1);
  expect(x.teams[1]).toEqual(b.teams[1]);
  const y=importScout(JSON.stringify({data:{seriesState:{games:[{teams:[{name:"Cloud9 Kia",objectives:[{type:"dragon",completionCount:2}]}]}]}}}),b);
  expect(y.teams[0].macroVector[2]).toBeCloseTo(2/3);
  const s=encodeState({drafts:[draft],activeGame:1,bestOf:5,score:{blue:0,red:0},outcomes:[],blueTeamId:"c9",redTeamId:"fq",mode:"minimax",scenarioId:"manual",input});
  expect(restore("#"+s,b)).toMatchObject({drafts:[draft],bundle:x});
  expect(restore("#bad",b)).toBeUndefined();
});

it("streams GRID JSON and zstd and counts games by team",async()=>{
  const mod="node:child_process";
  const {execFileSync}=await import(mod);
  execFileSync("python",["-c",String.raw`
import json, tempfile, subprocess, sys
from compression import zstd
from pathlib import Path
with tempfile.TemporaryDirectory(dir=".") as tmp:
    d=Path(tmp)
    game={"teams":[{"name":"Cloud9 Kia","kills":4,"players":[],"objectives":[{"type":"dragon","completionCount":2,"completedFirst":True}]}]}
    (d/"a.json").write_text(json.dumps({"id":"a","games":[game,game]}))
    z={"seriesState":{"id":"b","games":[{"teams":[{"name":"FlyQuest","kills":2,"players":[]}]}]}}
    (d/"b.jsonl.zst").write_bytes(zstd.compress(((json.dumps(z)+"\n")*2).encode()))
    subprocess.check_call([sys.executable,"python/grid_ingest.py","--from-dir",tmp,"--output",str(d/"out.json")])
    a,b,c=json.loads((d/"out.json").read_text())["teams"][:3]
    assert [x["sampleSize"] for x in (a,b,c)]==[2,1,0]
    assert a["macroVector"][2]==2/3 and b["macroVector"][0]==.25
`]);
});

it("Chrome previews the oracle, resets it, restores red first and records the game",async()=>{
  const {createServer}=await import("vite");
  const pw="../../open-agentic-web-2027/node_modules/playwright/index.mjs";
  const {chromium}=await import(new URL(pw,import.meta.url).href);
  const server=await createServer({server:{host:"127.0.0.1",port:0}});
  const browser=await chromium.launch({headless:true,executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    await server.listen();
    const page=await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(server.resolvedUrls!.local[0]);
    await page.click(".oracle button");
    expect(await page.innerText(".oracle output")).toContain("lineup pairs");
    await page.selectOption('[aria-label="First pick"]',"red");
    await page.locator(".oracle output").waitFor({state:"detached"});
    await page.click(".tools summary");
    await page.fill("textarea","team,kills,dragons\nfq,4,1");
    await page.getByText("Apply scouting data").click();
    await page.getByText("Share draft link").click();
    await page.reload();
    expect(await page.innerText(".turn-banner")).toContain("RED / BAN");
    expect(await page.innerText(".macro small")).toContain("N=1");
    await page.getByText("AUTO-PLAY FULL DRAFT").click();
    await page.getByText("RED WIN",{exact:true}).click();
    expect(await page.locator(".game-tabs small").allTextContents()).toEqual(["RED","LIVE","UPCOMING"]);
  }finally{await browser.close();await server.close()}
},20000);
