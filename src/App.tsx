import {useEffect,useMemo,useState} from "react";
import data from "./data/grid_bundle.json";
import {Bundle,State} from "./engine/types";

import {solve,canFinish} from "./engine/search";
import {encodeState,restore,importScout} from "./engine/scout";
import {draftOrder} from "./data/draftOrder";
import {advanceFearlessGame,getDraftSlots,recordGameResult,SeriesScore} from "./engine/series";
import {computeFearlessBurnDelta,fearlessDepletionOracle,fearlessSeriesWinProb,FearlessOracleResult} from "./engine/fearlessDp";

const baseline=data as Bundle, saved=restore(location.hash,baseline);
const roles=["TOP","JGL","MID","ADC","SUP"];
const terms=[["comfort","Comfort"],["synergy","Synergy"],["counter","Counter"],["flex","Flex"],["macroFit","Macro"],["compBalance","Comp"],["fearlessBurn","Fearless"]] as const;
const emptyDraft=(locked:number[]=[]):State=>({blue:[],red:[],banned:[],blueBans:[],redBans:[],locked,turn:0});

export default function App(){
  const [bundle,setBundle]=useState(saved?.bundle??baseline);
  const [input,setInput]=useState(saved?.input??""),[paste,setPaste]=useState(""),[notice,setNotice]=useState("");
  const [outcomes,setOutcomes]=useState<string[]>(saved?.outcomes??[]);
  const name=(id:number)=>bundle.champions[id]?.name??"Unknown";
  const [mode,setMode]=useState<"minimax"|"quantal">(saved?.mode??"minimax");
  const [bestOf,setBestOf]=useState<3|5>(saved?.bestOf??3);
  const [blueTeamId,setBlueTeamId]=useState(saved?.blueTeamId??bundle.teams[0]!.id);
  const [redTeamId,setRedTeamId]=useState(saved?.redTeamId??bundle.teams[1]!.id);
  const [activeGame,setActiveGame]=useState(saved?.activeGame??1);
  const [drafts,setDrafts]=useState<State[]>(saved?.drafts??[emptyDraft()]);
  const [score,setScore]=useState<SeriesScore>(saved?.score??{blue:0,red:0});
  const [seriesOver,setSeriesOver]=useState(Math.max(score.blue,score.red)>=Math.ceil(bestOf/2));
  const [query,setQuery]=useState("");
  const [roleFilter,setRoleFilter]=useState(-1);
  const [scenarioId,setScenarioId]=useState(saved?.scenarioId??"manual");
  const [compareIds,setCompareIds]=useState<number[]>([]);
  const [oracleResult,setOracleResult]=useState<FearlessOracleResult|null>(null);
  const [oracleError,setOracleError]=useState("");
  const state=drafts[activeGame-1]??emptyDraft();
  const DRAFT_ORDER=draftOrder(state.redFirst);
  useEffect(()=>{setOracleResult(null);setOracleError("");setNotice("")},[blueTeamId,redTeamId,scenarioId,state,mode,bestOf,score,bundle]);
  const source=input?bundle.metadata.source+" / matched teams over GRID baseline":`Official Cloud9 GRID Telemetry (${(bundle.metadata as {sampleSize?:number}).sampleSize??745} pro series)`;
  function share(){
    const hash=encodeState({activeGame,drafts,score,blueTeamId,redTeamId,mode,bestOf,scenarioId,outcomes,input});
    if(hash.length>64000)return setNotice("Import too large for a share link.");
    history.replaceState(null,"","#"+hash);
    setNotice("Copy the address bar link");
    navigator.clipboard?.writeText(location.href).then(()=>setNotice("Link copied"),()=>setNotice("Copy the address bar link"));
  }
  const blue=bundle.teams.find(team=>team.id===blueTeamId)??bundle.teams[0]!;
  const red=bundle.teams.find(team=>team.id===redTeamId)??bundle.teams[1]!;
  const result=useMemo(()=>solve(state,bundle,blue,red,mode,3,{...score,bestOf},true),[state,mode,blue,red,score,bestOf]);
  const slots=useMemo(()=>getDraftSlots(state,bundle.champions),[state]);
  const used=new Set([...state.blue,...state.red,...state.banned,...state.locked]);
  const nextStep=DRAFT_ORDER[state.turn]??"COMPLETE";
  const currentSide=nextStep.startsWith("B")?"BLUE":"RED";
  const seriesPool=bundle.champions.map(champ=>champ.id).filter(id=>!state.locked.includes(id)&&!state.blue.includes(id)&&!state.red.includes(id));
  const seriesOdds=useMemo(()=>fearlessSeriesWinProb(score.blue,score.red,bestOf,result.baselineGameWinProb,seriesPool,blue,red,bundle.champions,Math.max(0,bestOf-1-score.blue-score.red)),[score,bestOf,result.baselineGameWinProb,seriesPool.join(","),blue,red]);
  const needed=Math.ceil(bestOf/2);
  const oracleFutureGames=Math.max(0,bestOf-1-score.blue-score.red);
  const oracleCandidates=useMemo(()=>{
    const selected:number[]=[];
    for(let role=0;role<5;role++){
      const options=seriesPool.filter(id=>bundle.champions[id]!.roleWeights.filter(value=>value>0).length===1&&bundle.champions[id]!.roleWeights[role]!>0)
        .sort((a,b)=>bundle.champions[b]!.roleWeights[role]!*(blue.playerWeights[role]?.[b]??1)+bundle.champions[b]!.roleWeights[role]!*(red.playerWeights[role]?.[b]??1)-bundle.champions[a]!.roleWeights[role]!*(blue.playerWeights[role]?.[a]??1)-bundle.champions[a]!.roleWeights[role]!*(red.playerWeights[role]?.[a]??1));
      selected.push(...options.slice(0,2));
    }
    return [...new Set(selected)].sort((a,b)=>a-b);
  },[seriesPool.join(","),blue,red]);
  const preview=oracleFutureGames>1;
  const projected=preview?{blue:needed-1,red:needed-2}:score;
  const runExactOracle=()=>{
    setOracleError("");setOracleResult(null);
    try{setOracleResult(fearlessDepletionOracle(projected.blue,projected.red,bestOf,result.baselineGameWinProb,oracleCandidates,blue,red,bundle.champions,Math.min(1,oracleFutureGames)));}
    catch(error){setOracleError(error instanceof Error?error.message:String(error));}
  };

  const updateDraft=(update:(draft:State)=>State)=>{
    if(activeGame!==drafts.length||seriesOver)return;
    setDrafts(all=>all.map((draft,index)=>index===activeGame-1?update(draft):draft));
    setCompareIds([]);
  };
  const legal=(id:number)=>{
    const field=nextStep.endsWith("BAN")?"banned":currentSide==="BLUE"?"blue":"red";
    return canFinish({...state,[field]:[...state[field],id]},bundle,blue,red);
  };
  const applyChoice=(id:number)=>{
    const step=DRAFT_ORDER[state.turn];
    if(!step||used.has(id)||!legal(id))return;
    const isBan=step.endsWith("BAN"),isBlue=step.startsWith("B");
    updateDraft(draft=>({...draft,
      blue:!isBan&&isBlue?[...draft.blue,id]:draft.blue,
      red:!isBan&&!isBlue?[...draft.red,id]:draft.red,
      banned:isBan?[...draft.banned,id]:draft.banned,
      blueBans:isBan&&isBlue?[...(draft.blueBans??[]),id]:draft.blueBans,
      redBans:isBan&&!isBlue?[...(draft.redBans??[]),id]:draft.redBans,
      turn:draft.turn+1,
    }));
  };
  const undo=()=>{
    if(state.turn===0)return;
    const previous=state.turn-1,step=DRAFT_ORDER[previous]!;
    updateDraft(draft=>{
      const removeLast=(values:number[]|undefined)=>values?.slice(0,-1)??[];
      return {...draft,
        blue:step==="B_PICK"?removeLast(draft.blue):draft.blue,
        red:step==="R_PICK"?removeLast(draft.red):draft.red,
        banned:step.endsWith("BAN")?removeLast(draft.banned):draft.banned,
        blueBans:step==="B_BAN"?removeLast(draft.blueBans):draft.blueBans,
        redBans:step==="R_BAN"?removeLast(draft.redBans):draft.redBans,
        turn:previous,
      };
    });
  };
  const resetCurrent=()=>updateDraft(()=>({...emptyDraft(state.locked),redFirst:state.redFirst}));
  const autoStep=()=>{const move=result.recommendations[0]?.action;if(move)applyChoice(move.champion);};
  const autoPlay=()=>{
    let draft=state;
    while(draft.turn<DRAFT_ORDER.length){
      const rec=solve(draft,bundle,blue,red,mode,3,{...score,bestOf},true).recommendations[0];
      if(!rec)break;
      const step=DRAFT_ORDER[draft.turn]!,isBan=step.endsWith("BAN"),isBlue=step.startsWith("B"),id=rec.action.champion;
      draft={...draft,blue:!isBan&&isBlue?[...draft.blue,id]:draft.blue,red:!isBan&&!isBlue?[...draft.red,id]:draft.red,
        banned:isBan?[...draft.banned,id]:draft.banned,blueBans:isBan&&isBlue?[...(draft.blueBans??[]),id]:draft.blueBans,
        redBans:isBan&&!isBlue?[...(draft.redBans??[]),id]:draft.redBans,turn:draft.turn+1};
    }
    updateDraft(()=>draft);
  };
  const advance=(gameWinner:"blue"|"red")=>{
    if(activeGame!==drafts.length||state.turn<DRAFT_ORDER.length||seriesOver)return;
    const outcome=recordGameResult(score,gameWinner,bestOf);
    setOutcomes(all=>[...all,gameWinner]);setScore(outcome.score);setSeriesOver(outcome.seriesOver);
    if(!outcome.seriesOver&&activeGame<bestOf){
      const next=advanceFearlessGame(state);
      if(activeGame!==drafts.length||seriesOver)return;
    setDrafts(all=>[...all,next]);setActiveGame(activeGame+1);
    }
  };
  const selectScenario=(id:string)=>{
    setScenarioId(id);
    if(id==="manual"){setDrafts([emptyDraft()]);setScore({blue:0,red:0});setActiveGame(1);setOutcomes([]);setSeriesOver(false);setCompareIds([]);return;}
    const selected=bundle.scenarios?.find(s=>s.id===id);
    if(!selected)return;
    setBlueTeamId(selected.blueTeam??blueTeamId);setRedTeamId(selected.redTeam??redTeamId);
    const game=selected.game??1,scored=selected.score??[0,0];
    const scenarioDraft:State={blue:selected.blue,red:selected.red,banned:selected.banned,locked:selected.locked,blueBans:[],redBans:[],turn:selected.turn};
    const seriesDrafts=Array.from({length:game-1},()=>emptyDraft());
    seriesDrafts.push(scenarioDraft);
    setOutcomes([...Array(scored[0]).fill("blue"),...Array(scored[1]).fill("red")]);
    setDrafts(seriesDrafts);setActiveGame(game);setBestOf(selected.bestOf===5?5:3);
    setScore({blue:scored[0],red:scored[1]});setSeriesOver(false);setCompareIds([]);
  };
  const toggleCompare=(id:number)=>{
    setCompareIds(ids=>ids.includes(id)?ids.filter(value=>value!==id):[...ids,id].slice(-2));
  };
  const compared=result.recommendations.filter(item=>compareIds.includes(item.action.champion));
  const pool=bundle.champions.filter(champ=>!used.has(champ.id)&&champ.name.toLowerCase().includes(query.toLowerCase())&&(roleFilter<0||champ.roleWeights[roleFilter]>0));
  const burnNames=state.locked.map(name);

  function exportPacket(){
    const cliff=result.baselineBreakdown;
    const moves=result.recommendations.slice(0,3);
    const packet=[
      "# NINEFOLD / Stage Coaching Packet", source,
      "Bo"+bestOf+" / Game "+activeGame+" / "+blue.name+" "+score.blue+" - "+score.red+" "+red.name,
      "Blue picks: "+state.blue.map(name).join(", "), "Red picks: "+state.red.map(name).join(", "),
      "Bans: "+state.banned.map(name).join(", "),"Locked: "+(burnNames.join(", ")||"None"),
      "Role cliff: "+(cliff.oppCliffMagnitude?red.name+" / "+roles[cliff.oppCliffVictimRole]+" / "+cliff.oppCliffMagnitude.toFixed(4)+" depth lost":"None"),
      "Turn "+Math.min(20,state.turn+1)+" / "+nextStep+" / "+mode+" / adaptive beam 4-6",
      ...moves.map((m,i)=>"- ["+m.champion+"](#line-"+(i+1)+") / Counterfactual regret "+m.regretPP.toFixed(3)+" pp / Flex-pick information value "+m.flexInfoPP.toFixed(3)+" pp"),
      ...moves.map((m,i)=>"## Line "+(i+1)+"\n\n"+m.pvLine.map((c,j)=>DRAFT_ORDER[state.turn+j]+" "+c).join(" -> "))
    ].join("\n\n").replace(/[^\x00-\x7f]/g,"-");
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([packet],{type:"text/markdown"}));
    link.download="ninefold-game-"+activeGame+".md";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }

  return <main>
    <header>
      <div className="brand"><span className="sigil">9</span><div><b>NINEFOLD</b><small>FEARLESS EQUILIBRIUM / DRAFT INTELLIGENCE</small></div></div>
      <div className="top-controls">
        <label>POLICY<select value={mode} onChange={event=>setMode(event.target.value as typeof mode)}><option value="minimax">Minimax</option><option value="quantal">Quantal Scout</option></select></label>
        <label>SERIES<select value={bestOf} disabled={drafts.length>1||seriesOver} onChange={event=>setBestOf(Number(event.target.value) as 3|5)}><option value={3}>Best of 3</option><option value={5}>Best of 5</option></select></label>
        <label>BLUE TEAM<select aria-label="Blue team" value={blueTeamId} onChange={event=>setBlueTeamId(event.target.value)}>{bundle.teams.map(team=><option key={team.id} value={team.id} disabled={team.id===redTeamId}>{team.name}</option>)}</select></label>
        <label>RED TEAM<select aria-label="Red team" value={redTeamId} onChange={event=>setRedTeamId(event.target.value)}>{bundle.teams.map(team=><option key={team.id} value={team.id} disabled={team.id===blueTeamId}>{team.name}</option>)}</select></label>
        <label>PRESET<select aria-label="Scenario preset" value={scenarioId} onChange={event=>selectScenario(event.target.value)}><option value="manual">Manual draft</option>{bundle.scenarios?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <span className="badge">{source}</span>
      </div>
    </header>

    <section className="tools">
      <label>2026 FIRST SELECTION <select aria-label="First pick" value={state.redFirst?"red":"blue"} disabled={!!state.turn||activeGame!==drafts.length||seriesOver} onChange={e=>updateDraft(d=>({...d,redFirst:e.target.value==="red"}))}><option value="blue">Blue first</option><option value="red">Red first</option></select></label>
      <button onClick={share}>Share draft link</button>
      {seriesOver&&<button onClick={()=>selectScenario("manual")}>New series</button>}
      <details><summary>Import GRID JSON / Scrim CSV</summary>
        <p>One team per game. Use team IDs or names. Only matched teams change. Shared links include pasted data.</p>
        <textarea aria-label="Scout data" placeholder={"team,champion,role,kills,dragons,grubs,towers\nc9,Ambessa,TOP,6,2,3,4"} value={paste} onChange={e=>setPaste(e.target.value)}/>
        <button onClick={()=>{try{setBundle(importScout(paste,baseline));setInput(paste)}catch(e){setNotice(String(e))}}}>Apply scouting data</button>
        <button onClick={()=>{setBundle(baseline);setInput("");setPaste("")}}>Restore baseline</button>
      </details><span role="status">{notice}</span>
    </section>
    <section className="score">
      <div><small>CURRENT GAME WIN PROBABILITY</small><strong>{(result.baselineGameWinProb*100).toFixed(1)}%</strong><span>BLUE SIDE / GAME {activeGame}</span></div>
      <div><small>FEARLESS SERIES WIN PROBABILITY</small><strong>{(seriesOdds*100).toFixed(1)}%</strong><span>EXACT SCORE STATE: {score.blue}-{score.red} / FIRST TO {needed}</span></div>
      <div><small>SOLVER TELEMETRY</small><strong>{result.elapsedMs.toFixed(2)} ms</strong><span>{result.nodesEvaluated} NODES / {mode==="minimax"?"MINIMAX":"QUANTAL"}</span></div>
    </section>
    {result.baselineBreakdown.oppCliffMagnitude>0&&<div className="role-cliff-alert"><b>ROLE CLIFF / RED DEPTH AT RISK</b><span>{red.name} / {roles[result.baselineBreakdown.oppCliffVictimRole]??"ROLE"} depth is exposed</span><strong>{result.baselineBreakdown.oppCliffMagnitude.toFixed(3)} weighted depth lost next game</strong></div>}

    <section className="layout">
      <section className="board">
        <div className="row board-title"><div><small>LIVE DRAFT / GAME {activeGame}</small><h1>Draft stage</h1></div><div className="buttons"><button onClick={undo} disabled={state.turn===0}>UNDO</button><button onClick={resetCurrent}>RESET DRAFT</button><button onClick={autoStep} disabled={state.turn>=20} className="primary">AUTO-STEP</button><button onClick={autoPlay} disabled={state.turn>=20}>AUTO-PLAY FULL DRAFT</button></div></div>
        <nav className="game-tabs" aria-label="Series game tabs">{Array.from({length:bestOf},(_,index)=>index+1).map(game=><button key={game} className={activeGame===game?"selected":""} disabled={game>drafts.length} onClick={()=>{setActiveGame(game);setCompareIds([])}}>G{game}<small>{outcomes[game-1]?.toUpperCase()??(game===drafts.length?"LIVE":"UPCOMING")}</small></button>)}</nav>
        <div className="turn-banner"><span>ON THE CLOCK</span><b>{state.turn<20?currentSide+" / "+nextStep.slice(2):"DRAFT COMPLETE"}</b><small>STEP {Math.min(state.turn+1,20)} / 20</small></div>
        <div className="draft-slots" aria-label="Official 20 slot draft board">
          {slots.map(slot=><div className={"draft-slot "+slot.side+" "+slot.kind.toLowerCase()+(slot.active?" active":"")+(slot.champion!==null?" filled":"")} key={slot.index} data-slot={slot.index+1}>
            <small>{String(slot.index+1).padStart(2,"0")} / {slot.side.toUpperCase()} {slot.kind} {slot.position+1}</small>
            <strong>{slot.champion===null?"OPEN":name(slot.champion)}</strong>{slot.role!==null&&<em>{roles[slot.role]}</em>}
          </div>)}
        </div>
        <div className="burned"><b>FEARLESS LOCKOUT / GAMES 1-{Math.max(0,activeGame-1)}</b><span>{burnNames.length?burnNames.join(" / "):"NO PRIOR GAME LOCKOUTS"}</span></div>
        <section className="heat"><b>Fearless burn heatmap / prior picks unavailable to both teams</b>
          {roles.map((role,i)=>{
            const pool=bundle.champions.filter(c=>c.roleWeights[i]>0);
            const lost=pool.filter(c=>state.locked.includes(c.id));
            return <div key={role} title={lost.map(c=>c.name).join(", ")}>
              {role} <meter value={lost.length} max={pool.length}/> {lost.length} of {pool.length} locked
            </div>;
          })}
          <small>Flex picks count in every eligible role. Bans reset each game.</small>
        </section>
        <div className="series-controls">
          <span>RECORD GAME {activeGame} RESULT</span>
          <button onClick={()=>advance("blue")} disabled={activeGame!==drafts.length||state.turn<20||seriesOver}>BLUE WIN</button>
          <button onClick={()=>advance("red")} disabled={activeGame!==drafts.length||state.turn<20||seriesOver}>RED WIN</button>
          {seriesOver&&<strong className="series-over">{score.blue>score.red?"BLUE":"RED"} WINS THE SERIES</strong>}
        </div>

        <div className="pool-head"><div><small>AVAILABLE CHAMPIONS / {pool.length} LEGAL</small><h2>Champion Matrix</h2></div><input aria-label="Search champions" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search champions"/></div>
        <div className="filters"><button className={roleFilter===-1?"active":""} onClick={()=>setRoleFilter(-1)}>ALL</button>{roles.map((item,index)=><button className={roleFilter===index?"active":""} key={item} onClick={()=>setRoleFilter(index)}>{item}</button>)}</div>
        <div className="pool">{pool.map(champ=><button key={champ.id} onClick={()=>applyChoice(champ.id)} disabled={state.turn>=20||!legal(champ.id)} title={champ.tags.join(", ")}><i style={{background:champ.archetypeColor}}/>{champ.name}<small>{champ.tags[0]?.toUpperCase()}</small></button>)}</div>
        <p className="source">OFFLINE DATA: {source}</p>
      </section>

      <aside>
        <button className="packet" onClick={exportPacket}>Export Stage Coaching Packet</button>
        <div className="rail-head"><small>COUNTERFACTUAL X-RAY</small><h2>Recommended moves</h2><span className="policy-pill">{result.cutoff?"SEARCH CAPPED":"SEARCH COMPLETE"} / {result.depth} PLY TARGET</span></div>
        <p>Exact counterfactual regret in series percentage points (pp) for {currentSide}. All legal openings, 4-6 replies per node, neutral later games. Header uses lineup depletion. {mode==="quantal"?"Red line shows the modal reply.":"Best replies follow snake order."}</p>
        {result.recommendations.map((item,index)=>{
          const burn=computeFearlessBurnDelta(item.action.champion,seriesPool,currentSide==="BLUE"?blue:red,currentSide==="BLUE"?red:blue,bundle.champions,oracleFutureGames);
          const badge=item.action.kind==="BAN"?"Ban":burn.netDelta>0?"Steal":"Save";
          const magnitude=terms.reduce((sum,[key])=>sum+Math.abs(item.attribution[key]),0)||1;
          return <article className="recommendation" key={item.champion}>
            <b className="rank">0{index+1}</b><div className="rec-body"><h3>{item.champion}<span>Blue {(item.gameWinProb*100).toFixed(1)}%</span></h3>
              <p><b className="burn-tag" title="Steal costs the opponent more depth. Save means no net denial advantage. Ban shows the cost of picking instead.">{badge} / {burn.netDelta.toFixed(4)}</b> {currentSide} series {((currentSide==="BLUE"?item.seriesWinProb:1-item.seriesWinProb)*100).toFixed(2)}%</p>
              <p>Regret {item.regretPP.toFixed(3)} pp / Flex information +{item.flexInfoPP.toFixed(3)} pp</p>
              <details className="pv"><summary>Inspect {item.pvLine.length}-ply principal variation</summary>
                <ol>{item.pvLine.map((champ,i)=><li key={i}>{DRAFT_ORDER[state.turn+i].replace("B_","Blue ").replace("R_","Red ")} / {champ}</li>)}</ol>
                <small>Flex compares hiding this lane with revealing its most flexible assignment, holding comfort fixed.</small>
              </details>
              <div className="terms" aria-label="Seven term action attribution">{terms.map(([key,label])=><span key={key} title={label+" "+item.attribution[key].toFixed(3)} style={{width:(Math.max(2,Math.abs(item.attribution[key])/magnitude*100))+"%"}}/>)}</div>
              <div className="term-values">{terms.map(([key,label])=><span key={key}>{label} {item.attribution[key]>=0?"+":""}{item.attribution[key].toFixed(2)}</span>)}</div>
            </div><button className={compareIds.includes(item.action.champion)?"compare selected":"compare"} aria-label={"Compare "+item.champion} onClick={()=>toggleCompare(item.action.champion)}>{compareIds.includes(item.action.champion)?"COMPARED":"COMPARE"}</button><button className="pick-rec" onClick={()=>applyChoice(item.action.champion)} disabled={state.turn>=20}>{item.action.kind}</button>
          </article>;
        })}
        {compared.length===2&&<section className="compare-panel"><small>MOVE COMPARISON</small><h3>{compared[0]!.champion} <span>VS</span> {compared[1]!.champion}</h3><div className="compare-table"><b>TERM</b><b>{compared[0]!.champion}</b><b>{compared[1]!.champion}</b>{terms.map(([key,label])=><div className="compare-row" key={key}><span>{label}</span><span>{compared[0]!.attribution[key].toFixed(3)}</span><span>{compared[1]!.attribution[key].toFixed(3)}</span></div>)}</div></section>}
        <section className="macro"><small>SCOUT / {red.name.toUpperCase()} / N={red.sampleSize}</small><h3>Macro tempo projection</h3>{["Early 0-15m","Mid 15-25m","Late 25+m","Objective prio"].map((label,index)=><p key={label}>{label}<b>{Math.round((red.macroVector[index]??.5)*100)}%</b><span><i style={{width:((red.macroVector[index]??.5)*100)+"%"}}/></span></p>)}</section>
        <section className="oracle"><small>BOUNDED FUTURE-LINEUP DP</small><h3>Fearless depletion oracle</h3><p>Exact over a subset of two single-role champions per role ({oracleCandidates.length} selected); it supports late series states with one future game after the current game. Current pool only. {preview&&("Preview at "+projected.blue+"-"+projected.red+" with one future game. Live score unchanged.")}</p><button onClick={runExactOracle} disabled={seriesOver}>RUN EXACT FEARLESS ORACLE</button>{oracleResult&&<output>{(oracleResult.seriesWinProb*100).toFixed(1)}% / {oracleResult.statesEvaluated} states / {oracleResult.lineupPairsEvaluated} lineup pairs</output>}{oracleError&&<output className="oracle-error">{oracleError}</output>}</section>
        <button className="coach-copy" onClick={()=>navigator.clipboard?.writeText("# NINEFOLD Coach Brief\nGame: "+activeGame+" / score "+score.blue+"-"+score.red+"\nBlue: "+state.blue.map(name).join(", ")+"\nRed: "+state.red.map(name).join(", ")+"\nTop move: "+(result.recommendations[0]?.champion??"none")+"\nFearless locked: "+burnNames.join(", ")+"\nSource: "+source)}>COPY COACH BRIEF</button>
      </aside>
    </section>
  </main>;
}
