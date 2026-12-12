"""Small shared contract for NINEFOLD scouting bundles."""
from dataclasses import dataclass
from typing import Any

@dataclass(frozen=True)
class ScoutBundle:
    metadata: dict[str, Any]
    champions: list[dict[str, Any]]
    synergies: list[list[Any]]
    counters: list[list[Any]]
    teams: list[dict[str, Any]]

def validate_bundle(raw: dict[str, Any]) -> ScoutBundle:
    required = {"metadata", "champions", "synergies", "counters", "teams"}
    missing = required - raw.keys()
    if missing:
        raise ValueError("Missing bundle keys: " + ", ".join(sorted(missing)))
    if raw["metadata"].get("schemaVersion") != "1.0.0":
        raise ValueError("Unsupported schemaVersion")
    champions = raw["champions"]
    if not isinstance(champions, list) or not champions:
        raise ValueError("champions must be a non-empty list")
    ids = set()
    for c in champions:
        if not isinstance(c.get("id"), int) or c["id"] in ids:
            raise ValueError("Champion IDs must be unique integers")
        ids.add(c["id"])
        if len(c.get("roleWeights", [])) != 5 or len(c.get("macroProfile", [])) != 5:
            raise ValueError("Each champion needs five role and macro weights")
        if any(not isinstance(v, (int, float)) for v in c["roleWeights"] + c["macroProfile"]):
            raise ValueError("Weights must be numeric")
        if any(v < 0 or v > 1 for v in c["roleWeights"]):
            raise ValueError("Role weights must be in the range 0..1")
    if not isinstance(raw["teams"], list) or not raw["teams"]:
        raise ValueError("teams must be a non-empty list")
    for team in raw["teams"]:
        if not team.get("name") or len(team.get("macroVector", [])) != 5:
            raise ValueError("Each team needs a name and five macro values")
        if len(team.get("playerWeights", [])) != 5:
            raise ValueError("Each team needs five role proficiency rows")
    for edge in raw["synergies"] + raw["counters"]:
        if len(edge) != 3 or edge[0] not in ids or edge[1] not in ids:
            raise ValueError("Synergy and counter edges need two champion IDs and a weight")
    return ScoutBundle(**{k: raw[k] for k in required})
