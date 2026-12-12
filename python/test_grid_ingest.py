import json
import unittest
from unittest.mock import patch
from pathlib import Path
from python.schema import validate_bundle
from python.grid_ingest import aggregate_series, ingest

class BundleTest(unittest.TestCase):
    def test_baseline_contract(self):
        path = Path(__file__).parents[1] / "src" / "data" / "baseline_bundle.json"
        bundle = validate_bundle(json.loads(path.read_text(encoding="utf-8")))
        self.assertEqual(len(bundle.champions), 64)
        self.assertEqual(len(bundle.teams), 6)
        self.assertEqual(len(json.loads(path.read_text(encoding="utf-8"))["scenarios"]), 2)

    def test_rejects_wrong_schema(self):
        with self.assertRaises(ValueError):
            validate_bundle({"metadata":{"schemaVersion":"bad"}})

    def test_aggregates_mock_series_into_scout_profiles(self):
        path = Path(__file__).parents[1] / "src" / "data" / "baseline_bundle.json"
        baseline = json.loads(path.read_text(encoding="utf-8"))
        rows = [{"id":"s-1","seriesState":{"games":[{"teams":[
            {"id":"blue","name":"Cloud9 Kia","won":True,"kills":6,"players":[
                {"id":"p1","name":"p1","character":{"name":"Aatrox"}}]},
            {"id":"red","name":"FlyQuest","won":False,"kills":2,"players":[
                {"id":"p2","name":"p2","character":{"name":"Ahri"}}]}]}]}}]
        result = aggregate_series(rows, baseline, ["s-1"])
        self.assertEqual(result["metadata"]["source"], "grid_live")
        self.assertEqual(result["metadata"]["seriesIds"], ["s-1"])
        self.assertEqual(result["teams"][0]["sampleSize"], 1)
        self.assertEqual(len(result["teams"][0]["playerWeights"]), 5)

    def test_synergy_and_counter_are_empirical_bayes_win_rate_lifts(self):
        path = Path(__file__).parents[1] / "src" / "data" / "baseline_bundle.json"
        baseline = json.loads(path.read_text(encoding="utf-8"))
        records=[]
        for won in (True,True,False):
            records.append({"id":"lift","seriesState":{"games":[{"teams":[
                {"id":"blue","name":"Cloud9 Kia","won":won,"players":[
                    {"name":"one","character":{"name":"Aatrox"}},
                    {"name":"two","character":{"name":"Jayce"}}]},
                {"id":"red","name":"FlyQuest","won":not won,"players":[
                    {"name":"three","character":{"name":"Ahri"}}]}]}]}})
        result=aggregate_series(records,baseline,["lift-1","lift-2","lift-3"])
        champion_ids={champion["name"]:champion["id"] for champion in baseline["champions"]}
        expected=(2+10*.5)/(3+10)-.5
        synergy=next(row[2] for row in result["synergies"] if row[:2]==sorted((champion_ids["Aatrox"],champion_ids["Jayce"])))
        counter=next(row[2] for row in result["counters"] if row[:2]==sorted((champion_ids["Aatrox"],champion_ids["Ahri"])))
        self.assertAlmostEqual(synergy,expected)
        self.assertAlmostEqual(counter,expected)

    @patch("python.grid_ingest.request_json", return_value=[{"fullURL":"https://example.invalid/end-state"}])
    @patch("python.grid_ingest.graphql")
    def test_live_flow_uses_central_series_state_and_file_list(self, gql, rest):
        gql.side_effect = [
            {"titles":[{"id":"lol"}],"tournaments":[{"id":"t-1"}],"allSeries":{"edges":[{"node":{"id":"s-1"}}]}},
            {"seriesState":{"id":"s-1","teams":[],"games":[]}},
        ]
        data = ingest("unit-test-key")
        self.assertEqual(data["metadata"]["seriesIds"], ["s-1"])
        self.assertEqual(data["metadata"]["source"], "grid_live")
        self.assertEqual(data["metadata"]["titleIds"], ["lol"])
        self.assertEqual(data["metadata"]["tournamentIds"], ["t-1"])
        self.assertEqual(rest.call_count, 1)
        self.assertIn("seriesState", gql.call_args_list[1].args[2])

if __name__ == "__main__":
    unittest.main()
