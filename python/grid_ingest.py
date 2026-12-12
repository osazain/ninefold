"""Fetch and normalize GRID data. Live mode requires GRID_API_KEY."""
import argparse
import json
import os
import copy
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError
try:
    from .schema import validate_bundle
except ImportError:
    from schema import validate_bundle

CENTRAL = "https://api-op.grid.gg/central-data/graphql"
SERIES_STATE = "https://api-op.grid.gg/live-data-feed/series-state/graphql"
FILE_DOWNLOAD = "https://api.grid.gg/file-download/list/"
EB_PRIOR_GAMES = 10.0

def request_json(url: str, api_key: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = Request(url, data=data, headers={"x-api-key": api_key, "content-type": "application/json"})
    with urlopen(req, timeout=20) as response:
        return json.loads(response.read().decode())

def graphql(url: str, key: str, query: str, variables: dict | None = None):
    result = request_json(url, key, {"query": query, "variables": variables or {}})
    if result.get("errors"):
        raise RuntimeError("GRID GraphQL returned errors: " + json.dumps(result["errors"]))
    return result.get("data", {})

def ingest(api_key: str) -> dict:
    central_query = "query($after: String) { titles { id name } tournaments { id name } allSeries(first: 25, after: $after) { edges { node { id } } pageInfo { hasNextPage endCursor } } }"
    ids: list[str] = []
    title_ids: set[str] = set()
    tournament_ids: set[str] = set()
    after = None
    for _ in range(20):
        central = graphql(CENTRAL, api_key, central_query, {"after": after})
        title_ids.update(str(x["id"]) for x in central.get("titles", []) if x.get("id") is not None)
        tournament_ids.update(str(x["id"]) for x in central.get("tournaments", []) if x.get("id") is not None)
        connection = central.get("allSeries", {})
        ids.extend(str(edge["node"]["id"]) for edge in connection.get("edges", []) if edge.get("node", {}).get("id") is not None)
        page = connection.get("pageInfo", {})
        if not page.get("hasNextPage") or not page.get("endCursor"):
            break
        after = page["endCursor"]
    rows = []
    for sid in ids:
        state = graphql(SERIES_STATE, api_key, "query($id: ID!) { seriesState(id: $id) { id started finished teams { id name won } games { teams { id name won kills players { id name kills deaths character { name } } } } } }", {"id": sid})
        try:
            files = request_json(FILE_DOWNLOAD + sid, api_key)
        except URLError:
            files = []
        rows.append({"id": sid, "seriesState": state.get("seriesState"), "files": files})
    base_path = Path("src/data/baseline_bundle.json")
    baseline = json.loads(base_path.read_text(encoding="utf-8"))
    result=aggregate_series(rows, baseline, ids)
    result["metadata"]["titleIds"]=sorted(title_ids)
    result["metadata"]["tournamentIds"]=sorted(tournament_ids)
    return result

def walk_objects(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_objects(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_objects(child)

def aggregate_series(records: list[dict], baseline: dict, ids: list[str]) -> dict:
    """Normalize available match records into the frontend ScoutBundle shape."""
    result = copy.deepcopy(baseline)
    result["metadata"] = {"source":"grid_live", "schemaVersion":"1.0.0",
                          "patchLabel":"GRID live", "description":"GRID telemetry aggregated from fetched series.",
                          "seriesIds":ids, "sampleSize":len(records)}
    names = {c["name"].casefold(): c["id"] for c in result["champions"]}
    team_stats = {t["name"].casefold(): {"wins":0,"games":0,"players":{},"champions":set(),"kills":0,"dragons":0,"grubs":0,"towers":0,"minutes":0} for t in result["teams"]}
    pair_records: dict[tuple[int,int],dict[str,int]] = {}
    matchup_records: dict[tuple[int,int],dict[str,int]] = {}
    for record in records:
        objects = list(walk_objects(record.get("seriesState") or {}))
        participants: dict[str,dict[str,object]] = {}
        for obj in objects:
            team_value=obj.get("teamName") or obj.get("name")
            if not isinstance(team_value,str) or not isinstance(obj.get("players"),list): continue
            team = team_stats.get(team_value.casefold())
            if team is None: continue
            team["games"]+=1
            team["wins"]+=int(bool(obj.get("won")))
            team["kills"]+=int(obj.get("kills") or 0)
            team["dragons"]+=int(obj.get("dragons") or obj.get("dragonKills") or 0)
            team["grubs"]+=int(obj.get("grubs") or obj.get("voidGrubs") or 0)
            team["towers"]+=int(obj.get("towers") or obj.get("towerKills") or 0)
            team["minutes"]+=float(obj.get("durationMinutes") or 0)
            for player_obj in obj["players"]:
                character=player_obj.get("character")
                cname=player_obj.get("championName") or player_obj.get("champion") or player_obj.get("characterName") or (character.get("name") if isinstance(character,dict) else None)
                if isinstance(cname,dict): cname=cname.get("name")
                if not isinstance(cname,str) or cname.casefold() not in names: continue
                cid=names[cname.casefold()]
                team["champions"].add(cid)
                team_result=participants.setdefault(team_value.casefold(),{"champions":[],"won":bool(obj.get("won"))})
                team_result["champions"].append(cid)
                player=player_obj.get("playerName") or player_obj.get("name") or player_obj.get("summonerName")
                if isinstance(player,str):
                    counts=team["players"].setdefault(player,{})
                    counts[cid]=counts.get(cid,0)+1
        side_lists=list(participants.values())
        for team_result in side_lists:
            unique=sorted(set(team_result["champions"]))
            for i,a in enumerate(unique):
                for b in unique[i+1:]:
                    stats=pair_records.setdefault((a,b),{"games":0,"wins":0})
                    stats["games"]+=1;stats["wins"]+=int(bool(team_result["won"]))
        if len(side_lists)>=2:
            left,right=side_lists[0],side_lists[1]
            for a in set(left["champions"]):
                for b in set(right["champions"]):
                    if a==b:continue
                    low,high=sorted((a,b));low_team=left if a==low else right
                    stats=matchup_records.setdefault((low,high),{"games":0,"wins":0})
                    stats["games"]+=1;stats["wins"]+=int(bool(low_team["won"]))
    for t in result["teams"]:
        stat=team_stats[t["name"].casefold()]
        t["sampleSize"]=len(ids)
        games=max(1,len(records))
        t["macroVector"]=[min(1,stat["kills"]/(8*games)),min(1,stat["grubs"]/(2*games)),min(1,stat["dragons"]/(3*games)),min(1,(stat["dragons"]+stat["towers"])/(7*games)),min(1,stat["towers"]/(5*games))]
        # Five-by-champion proficiency matrix; absent live observations retain neutral weight.
        t["playerWeights"]=[[0.8 for _ in result["champions"]] for _ in range(5)]
        for counts in stat["players"].values():
            for cid,count in counts.items():
                role=max(range(5),key=lambda r:result["champions"][cid]["roleWeights"][r])
                t["playerWeights"][role][cid]=min(1.0,t["playerWeights"][role][cid]+.05*count)
    lift=lambda stats:(stats["wins"]+EB_PRIOR_GAMES*.5)/(stats["games"]+EB_PRIOR_GAMES)-.5
    result["synergies"]=[[a,b,lift(stats)] for (a,b),stats in sorted(pair_records.items())]
    result["counters"]=[[a,b,lift(stats)] for (a,b),stats in sorted(matchup_records.items())]
    validate_bundle(result)
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-key")
    parser.add_argument("--validate-bundle", nargs="?", const="src/data/baseline_bundle.json")
    parser.add_argument("--output", default="grid_bundle.json")
    args = parser.parse_args()
    if args.validate_bundle:
        bundle = json.loads(Path(args.validate_bundle).read_text(encoding="utf-8"))
        validate_bundle(bundle)
        print("VALID: " + args.validate_bundle)
        return
    key = args.api_key or os.environ.get("GRID_API_KEY")
    if not key:
        parser.error("GRID_API_KEY or --api-key is required for live ingestion")
    data = ingest(key)
    Path(args.output).write_text(json.dumps(data, indent=2), encoding="utf-8")
    print("WROTE " + args.output + " series=" + str(len(data["metadata"]["seriesIds"])))

if __name__ == "__main__":
    main()
