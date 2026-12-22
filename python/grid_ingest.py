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
        state = graphql(SERIES_STATE, api_key, "query($id: ID!) { seriesState(id: $id) { id started finished teams { id name won } games { teams { id name won kills objectives { type completionCount completedFirst } players { id name kills deaths character { name } } } } } }", {"id": sid})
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

def json_records(stream):
    """Read one JSON value at a time, including top-level array members."""
    decoder, buf = json.JSONDecoder(), ""
    while True:
        chunk = stream.read(65536)
        buf = (buf + chunk).lstrip()
        while buf:
            if buf[0] in "[],":
                buf = buf[1:].lstrip()
                continue
            try:
                value, end = decoder.raw_decode(buf)
            except json.JSONDecodeError:
                if not chunk:
                    raise
                break
            yield value
            buf = buf[end:].lstrip()
        if not chunk:
            break

def _open_zst(path: Path):
    try:
        from compression import zstd
        return zstd.open(path, "rt", encoding="utf-8-sig")
    except ImportError:
        import io
        import zstandard
        raw = path.open("rb")
        reader = zstandard.ZstdDecompressor().stream_reader(raw)
        wrapper = io.TextIOWrapper(reader, encoding="utf-8-sig", errors="replace")
        orig_close = wrapper.close
        def _close():
            try:
                orig_close()
            finally:
                reader.close()
                raw.close()
        wrapper.close = _close
        return wrapper

def _extract_series_state(row: dict):
    data = row.get("data", row)
    state = data.get("seriesState", data)
    if isinstance(state, dict) and "champions" not in state and ("games" in state or "teams" in state):
        return state
    for ev in row.get("events", ()):
        if ev.get("type") == "tournament-ended-series":
            st = (ev.get("target") or {}).get("state")
            if isinstance(st, dict) and ("games" in st or "teams" in st):
                return st
    return None

def local_series(directory, ids):
    for path in sorted(directory.rglob("*")):
        if path.name.endswith(".jsonl.zst"):
            stream = _open_zst(path)
        elif path.suffix == ".json":
            stream = path.open(encoding="utf-8-sig")
        else:
            continue
        with stream:
            previous = None
            if path.name.endswith(".jsonl.zst"):
                for line in stream:
                    if "tournament-ended-series" not in line and '"seriesState"' not in line and '"games"' not in line:
                        continue
                    try:
                        row = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    state = _extract_series_state(row)
                    if state is None:
                        continue
                    sid = state.get("id") or row.get("seriesId") or row.get("id")
                    previous = sid, state
            else:
                for row in json_records(stream):
                    state = _extract_series_state(row)
                    if state is None:
                        continue
                    sid = state.get("id") or row.get("seriesId") or row.get("id")
                    # Event feeds often repeat cumulative game snapshots for one series.
                    if previous and (not sid or previous[0] != sid or "games" not in state):
                        ids.append(str(previous[0] or path.stem))
                        yield {"seriesState": previous[1]}
                    previous = sid, state
            if previous:
                ids.append(str(previous[0] or path.stem))
                yield {"seriesState": previous[1]}
    if not ids:
        raise ValueError("No GRID states found")

def games_of(records):
    for row in records:
        state = row.get("seriesState") or {}
        names = {t.get("id"): t["name"] for t in state.get("teams", []) if t.get("name")}
        for game in state.get("games", [state]):
            yield [dict(t, name=t.get("name") or names.get(t.get("id"))) for t in game.get("teams", [])]

def aggregate_series(records, baseline: dict, ids: list[str]) -> dict:
    """Normalize available match records into the frontend ScoutBundle shape."""
    result = copy.deepcopy(baseline)
    result["metadata"] = {"source":"grid_live", "schemaVersion":"1.0.0",
                          "patchLabel":"GRID live", "description":"GRID telemetry aggregated from fetched series.",
                          "seriesIds":ids, "sampleSize":0}
    names = {}
    for champion in result["champions"]:
        names.setdefault(champion["name"].casefold(), champion["id"])
    team_stats = {t["name"].casefold(): {"wins":0,"games":0,"players":{},"champions":set(),"kills":0,"dragons":0,"grubs":0,"towers":0,"minutes":0} for t in result["teams"]}
    pair_records: dict[tuple[int,int],dict[str,int]] = {}
    matchup_records: dict[tuple[int,int],dict[str,int]] = {}
    team_aliases = {"team liquid honda": "team liquid", "cloud9": "cloud9 kia"}
    for objects in games_of(records):
        participants: dict[str,dict[str,object]] = {}
        for obj in objects:
            team_value=obj.get("teamName") or obj.get("name")
            if not isinstance(team_value,str) or not isinstance(obj.get("players", []),list): continue
            tkey = team_aliases.get(team_value.casefold(), team_value.casefold())
            team = team_stats.get(tkey)
            if team is not None:
                team["games"]+=1
                team["wins"]+=int(bool(obj.get("won")))
                team["kills"]+=int(obj.get("kills") or 0)
                objectives = obj.get("objectives") or []
                def count(kind, fallback):
                    values = [o["completionCount"] for o in objectives if kind in o["type"].lower()]
                    return sum(values) if values else int(fallback or 0)
                team["dragons"]+=count("dragon", obj.get("dragons") or obj.get("dragonKills"))
                team["grubs"]+=count("grub", obj.get("grubs") or obj.get("voidGrubs"))
                team["towers"]+=count("tower", obj.get("towers") or obj.get("towerKills"))
                team["minutes"]+=float(obj.get("durationMinutes") or 0)
            for player_obj in obj.get("players", []):
                character=player_obj.get("character")
                cname=player_obj.get("championName") or player_obj.get("champion") or player_obj.get("characterName") or (character.get("name") if isinstance(character,dict) else None)
                if isinstance(cname,dict): cname=cname.get("name")
                if not isinstance(cname,str) or cname.casefold() not in names: continue
                cid=names[cname.casefold()]
                team_result=participants.setdefault(tkey,{"champions":[],"won":bool(obj.get("won"))})
                team_result["champions"].append(cid)
                if team is not None:
                    team["champions"].add(cid)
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
    result["metadata"]["sampleSize"]=len(ids)
    for t in result["teams"]:
        stat=team_stats[t["name"].casefold()]
        t["sampleSize"]=stat["games"]
        if stat["games"] == 0:
            continue
        games=max(1,stat["games"])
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
    parser.add_argument("--from-dir", type=Path)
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
    if not key and not args.from_dir:
        parser.error("GRID_API_KEY or --api-key is required for live ingestion")
    if args.from_dir:
        ids = []
        baseline = json.loads(Path("src/data/baseline_bundle.json").read_text(encoding="utf-8"))
        data = aggregate_series(local_series(args.from_dir, ids), baseline, ids)
        data["metadata"].update(source="grid_local", patchLabel="Local GRID", description="Local GRID snapshots")
    else:
        data = ingest(key)
    Path(args.output).write_text(json.dumps(data, indent=2), encoding="utf-8")
    print("WROTE " + args.output + " series=" + str(len(data["metadata"]["seriesIds"])))

if __name__ == "__main__":
    main()
