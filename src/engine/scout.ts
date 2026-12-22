import type {Bundle,State} from "./types";

export function importScout(text:string,base:Bundle):Bundle {
  const bundle=structuredClone(base), stats=new Map<string,number[]>();
  const roles=["TOP","JGL","MID","ADC","SUP"];
  const number=(v:unknown)=>{const n=Number(v??0);if(!Number.isFinite(n)||n<0)throw Error("Invalid count");return n};
  const json=/^\s*[\[{]/.test(text);
  function add(t:any){
    const label=String(t.name??t.teamName??t.team??"").trim().toLowerCase();
    const team=bundle.teams.find(x=>x.name.toLowerCase()===label||x.id===label);
    if(!team)return;
    const total=stats.get(team.id)??[0,0,0,0,0];
    const games=number(t.games??1);
    if(!Number.isSafeInteger(games)||!games)throw Error("Invalid game count");
    if(!stats.has(team.id))team.playerWeights=team.playerWeights.map(row=>row.map(()=>.8));
    total[0]+=games;total[1]+=number(t.kills);
    ["dragon","grub","tower"].forEach((k,i)=>total[i+2]+=number(t[k+"s"]??t.objectives?.reduce((n:number,o:any)=>n+(o.type.toLowerCase().includes(k)?number(o.completionCount):0),0)));
    for(const p of t.players??[t]){
      const name=p.character?.name??p.championName??p.champion;
      if(!name)continue;
      const c=bundle.champions.find(c=>c.name.toLowerCase()===String(name).toLowerCase());
      if(!c){if(json)continue;throw Error("Unknown champion: "+name)}
      const r=p.role?roles.indexOf(p.role.toUpperCase()):c.roleWeights.indexOf(Math.max(...c.roleWeights));
      if(r<0)throw Error("Use TOP, JGL, MID, ADC or SUP");
      const row=team.playerWeights[r];row[c.id]=Math.min(1,row[c.id]+.05*games);
    }
    stats.set(team.id,total);
    const [n,k,g,v,w]=total;
    team.sampleSize=n;
    team.macroVector=[k/8,v/2,g/3,(g+w)/7,w/5].map(x=>Math.min(1,x/n));
  }
  if(json){
    for(const row of [JSON.parse(text)].flat()){
      const data=row.data??row,s=data.seriesState??data;
      if(s.champions&&s.teams){
        for(const t of s.teams){
          const match=bundle.teams.find(x=>x.id===t.id);
          if(!match)continue;
          const valid=(a:number[],n:number)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
          if(!valid(t.macroVector,5)||!Number.isSafeInteger(t.sampleSize)||t.sampleSize<0||
            !Array.isArray(t.playerWeights)||t.playerWeights.length!==5||!t.playerWeights.every((a:number[])=>valid(a,bundle.champions.length)))throw Error("Invalid GRID profile");
          match.macroVector=t.macroVector;match.playerWeights=t.playerWeights;match.sampleSize=t.sampleSize;
          stats.set(match.id,[0,0,0,0,0]);
        }
        continue;
      }
      const names=new Map(s.teams?.map((t:any)=>[t.id,t.name]));
      for(const game of s.games??[s])for(const t of game.teams??[])add({...t,name:t.name??names.get(t.id)});
    }
  }else{
    const [header,...rows]=text.trim().split(/\r?\n/), keys=header.toLowerCase().split(",").map(x=>x.trim());
    for(const line of rows)if(line.trim())add(Object.fromEntries(line.split(",").map((v,i)=>[keys[i],v.trim()])));
  }
  if(!stats.size)throw Error("No matching teams. Use a listed team name or ID.");
  bundle.metadata.source=json?"GRID JSON":"Scrim CSV";
  return bundle;
}

export type Snapshot={drafts:State[];activeGame:number;bestOf:3|5;score:{blue:number;red:number};blueTeamId:string;redTeamId:string;outcomes:string[];mode:"minimax"|"quantal";scenarioId:string;input:string};
export const encodeState=(s:Snapshot)=>btoa(unescape(encodeURIComponent(JSON.stringify(s))));
export function restore(hash:string,base:Bundle){
  try{
    const s:Snapshot=JSON.parse(decodeURIComponent(escape(atob(hash.slice(1)))));
    if(![3,5].includes(s.bestOf)||!Array.isArray(s.drafts)||!s.drafts[s.activeGame-1]||s.drafts.length>s.bestOf||
      !Array.isArray(s.outcomes)||s.outcomes.some(x=>x!=="blue"&&x!=="red")||
      ![s.score.blue,s.score.red].every(n=>Number.isInteger(n)&&n>=0&&n<=3)||
      ![s.blueTeamId,s.redTeamId].every(id=>base.teams.some(t=>t.id===id))||
      !["minimax","quantal"].includes(s.mode)||typeof s.input!=="string"||typeof s.scenarioId!=="string")return;
    for(const d of s.drafts){
      const ids=[d.blue,d.red,d.banned,d.locked,d.blueBans??[],d.redBans??[]];
      if(!Number.isInteger(d.turn)||d.turn<0||d.turn>20||ids.some(a=>!Array.isArray(a)||a.some(i=>!Number.isInteger(i)||!base.champions[i]))||d.masks||d.blue.length>5||d.red.length>5)return;
    }
    return {...s,bundle:s.input?importScout(s.input,base):base};
  }catch{return}
}
