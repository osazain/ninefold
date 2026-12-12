# CODEX MASTER BUILD PROMPT -- NINEFOLD (Cloud9 x JetBrains: Sky's The Limit Hackathon 2026)

Workspace Root: `C:\OsaZain_stuff\cloud9-jetbrains-2027`
Target Category: Category 2 - League of Legends (Macro Scouting & Draft Management System) + Bonus Category (Best AI-Powered Workflow Story)
License: MIT (`LICENSE` at repo root)
Style Rule: STRICT PLAIN ASCII ONLY in all documentation, UI copy, comments, and reports. ZERO em dashes, ZERO en dashes, ZERO emojis. Use `--`, `-`, or `:` instead.

---

## 1. EXECUTIVE DESIGN BRIEF (WHY THIS WINS FIRST PLACE)

You are building **NINEFOLD**, a sub-10ms **Fearless Draft Counterfactual Minimax & GRID Macro Scouting Engine** for professional League of Legends coaching staff (modeled for Cloud9 Kia workflows).

Existing hackathon entries (`Fearless Ledger`, `Fearless Forge`) are descriptive draft trackers and manual heuristic checklists. NINEFOLD wins on all five equally weighted Devpost judging criteria (especially Criterion #1 **Technological Implementation**, which is also the official tie-breaker):

1. **Core CS Primitive (No LLM Wrapper, Zero Bloat):**
   A fast, deterministic **Bitmask Alpha-Beta / Quantal-Response Expectimax Draft Solver** coupled with an **Exact Inter-Game Fearless Depletion Dynamic Program** and **Exact $2^5$ Bipartite Role-Assignment & Flex-Ambiguity DP**, running natively in the browser in **<10 ms per turn**.
2. **The Inter-Game Fearless Insight:**
   In Bo3/Bo5 Fearless Draft, every champion picked in Game $g$ is permanently locked out for BOTH teams in Games $g+1 \dots G$. NINEFOLD computes the exact **Fearless Series Burn Shadow Price**: when picking or forcing a champion collapses an opponent's remaining role pool cliff in future games vs burning your own pocket carry, weighted by the exact remaining Bo3/Bo5 series win-probability DP leverage. On a Game 5 decider (0 future games), Fearless burn value collapses cleanly to 0.
3. **Macro Scouting Wired Directly Into Draft Math:**
   Team Macro Tendency Vectors (`earlyAggression`, `grubPriority`, `dragonControl`, `teamfightScale`, `splitPressure`) derived from GRID Esports match telemetry (`central-data`, `series-state`, `file-download`) directly modulate draft valuation so coaches see **why** a draft wins Early (0-15m), Mid (15-25m), or Late (25+m) and not just raw win percentages.
4. **Zero-Server Judge Accessibility + Real Python GRID Pipeline:**
   - The web UI + solver compiles to a zero-backend static Vite + React + TypeScript app (`npm run build`) so Devpost judges open the live demo instantly with zero API walls or server downtime.
   - A clean, typed Python 3.11+ GRID ETL & verification suite (`python/grid_ingest.py`) connects to the verified GRID endpoints (`https://api-op.grid.gg/central-data/graphql`, `https://api-op.grid.gg/live-data-feed/series-state/graphql`, `https://api.grid.gg/file-download/list/{series_id}`) using `GRID_API_KEY`, extracts real series telemetry, and outputs a schema-validated JSON bundle loadable in 1 click.
   - **Strict Data Provenance Rule:** The bundled offline dataset (`src/data/baseline_bundle.json`) MUST be clearly labeled `Calibrated Baseline Demo (GRID Schema Compatible)` in UI and docs -- NEVER falsely claim offline demo data came from a live GRID query.

---

## 2. ARCHITECTURE & EXACT FILE LAYOUT

Keep total code lean, modular, strongly typed, and free of bloat. Build ONLY these modules:

```text
C:\OsaZain_stuff\cloud9-jetbrains-2027\
|-- LICENSE                                # Standard MIT License
|-- README.md                              # Setup, math overview, JetBrains & GRID workflow, tests
|-- AI_SHOWCASE.md                         # Bonus Prize case study template (honest placeholders for Osa's IDE/Air/Junie session)
|-- CODEX_HANDOFF_AUDIT.md                 # Mandatory final receipt written by Codex after all checks pass
|-- package.json                           # React 18 + Vite + TypeScript + Tailwind + Lucide-react + Vitest
|-- tsconfig.json
|-- vite.config.ts
|-- vitest.config.ts
|-- index.html
|-- .gitignore
|-- .junie\
|   `-- guidelines.md                      # Concise JetBrains Junie / Air engineering rules for this repo
|-- .idea\
|   |-- cloud9-jetbrains-2027.iml
|   `-- runConfigurations\
|       |-- Vite_Dev_Server.xml
|       |-- Vitest_Solver_Suite.xml
|       `-- Pytest_GRID_Pipeline.xml
|-- python\
|   |-- __init__.py
|   |-- schema.py                          # Shared bundle dataclass/validation contract
|   |-- grid_ingest.py                     # Real GRID GraphQL + File Download ETL CLI (stdlib urllib + optional httpx)
|   `-- test_grid_ingest.py                # Deterministic pytest suite using mocked GRID GraphQL & File Download payloads
|-- src\
|   |-- main.tsx
|   |-- App.tsx                            # Single-screen Stage War-Room layout (zero clutter)
|   |-- index.css                          # Tailwind + crisp obsidian/cyan telemetry styling
|   |-- data\
|   |   |-- draftOrder.ts                  # Official 20-step LoL Draft sequence + Fearless lockout accumulator
|   |   `-- baseline_bundle.json           # 64 competitive champions + 6 rosters (incl. Cloud9 Kia) + 2 stage scenarios
|   |-- engine\
|   |   |-- types.ts                       # Core immutable types
|   |   |-- bitmask.ts                     # 64/128-bit champion bitmask ops + deterministic Zobrist hashing
|   |   |-- roleDp.ts                      # Exact O(2^5) bitmask DP for 5-role assignment + flex ambiguity score
|   |   |-- fearlessDp.ts                  # Exact Bo3/Bo5 Series DP + Pool-Cliff Shadow Pricing
|   |   |-- valuation.ts                   # Additive state evaluator + exact counterfactual breakdown
|   |   `-- search.ts                      # Move-ordered Alpha-Beta / Quantal Expectimax solver + PV line builder
|   `-- components\
|       |-- TopBar.tsx                     # Series selector (Bo3/Bo5), Game 1-5 tabs, Live Game vs Series Win%, latency badge, scenario presets
|       |-- DraftBoard.tsx                 # Official 20-slot Blue vs Red Ban/Pick board + Fearless burned ribbon
|       |-- ChampionBadge.tsx              # Pure inline SVG champion crest + archetype ring (0 broken external CDN images!)
|       |-- ChampionGrid.tsx               # Searchable role-filtered champion pool with Fearless burn stamps & hover previews
|       |-- CounterfactualPanel.tsx        # Top-5 Solver moves, additive waterfall breakdown, opponent PV response, side-by-side compare
|       |-- MacroScoutPanel.tsx            # Role Pool-Cliff sparklines, GRID Macro Tempo bars (Early/Mid/Late), Coach Markdown export
|       `-- GridLoaderModal.tsx            # Inspect/upload custom GRID JSON bundle + live schema provenance panel
`-- tests\
    |-- bitmask.test.ts
    |-- roleDp.test.ts
    |-- fearlessDp.test.ts
    `-- solver.test.ts
```

---

## 3. EXACT MATHEMATICAL & ENGINEERING SPECIFICATION

Implement every module below faithfully -- do NOT swap out the exact algorithms for naive heuristics.

### 3.1 `src/engine/bitmask.ts`
- Support up to 128 champions indexed `0 .. N-1` using two 32-bit or `BigInt` (`lo: bigint`, `hi: bigint`, or single `bigint` since `BigInt` bitwise ops on <=128 bits in V8 are fast and clean -- benchmark in test; use two 32-bit `number` lanes `[lo, hi]` for <=64 or `Uint32Array(4)` if >64, or two 32-bit `number` pairs `Mask128` via 4x `u32` or `BigInt` -- prefer a lightweight `Mask64` / `Mask128` class or tuple of 4 `number` 32-bit integers `[w0, w1, w2, w3]` to avoid GC allocations inside the search loop!).
- Implement: `emptyMask()`, `hasBit(m, idx)`, `withBit(m, idx)`, `withoutBit(m, idx)`, `orMask(a, b)`, `andMask(a, b)`, `popcount(m)`, `forEachBit(m, cb)`.
- Implement deterministic splitmix64/xorshift32 Zobrist table seeded cleanly for `(bluePick, redPick, ban, fearless, turnIndex)` so transpositions across unordered pick bursts (`R1, R2` or `B2, B3`) cache cleanly.

### 3.2 `src/engine/roleDp.ts`
- Roles: `0=TOP`, `1=JGL`, `2=MID`, `3=ADC`, `4=SUP`.
- Each champion `c` has `roleWeights: [number, number, number, number, number]` where `0` means non-viable in that role, and `(0, 1]` encodes patch/role viability.
- Given a bitmask or list of `k <= 5` picked champions on one side and player proficiency overrides `playerWeights[role][champIdx]`:
  - Run bitmask DP over `roleMask in 0..31` assigning the `k` champions to distinct roles (`popcount(roleMask) == i`).
  - Compute:
    - `bestScore`: maximum feasible role-fit score. If `0` valid assignments exist (troll/unfillable draft), apply an explicit large compositional penalty (`-3.5` logits) and set `isFeasible = false`.
    - `validAssignmentCount`: exact count of valid distinct assignments into the 5 roles! (For example, picking Jayce + Poppy early leaves multiple valid `(TOP, JGL, MID, SUP)` permutations open.)
    - `flexEntropyBonus`: `validAssignmentCount > 1 ? alphaFlex * Math.log2(validAssignmentCount) * (remainingOppPicks / 5) : 0`. Notice how flex ambiguity automatically decays to `0` once all 5 opponent picks are locked!
    - `bestAssignment`: `Map<champIdx, Role>` for UI role slot display.

### 3.3 `src/engine/fearlessDp.ts`
- Exact `seriesWinProb(winsBlue, winsRed, bestOf, currentGameWinProb, futureGameShift)`:
  - `needed = Math.ceil(bestOf / 2)` (`2` for Bo3, `3` for Bo5).
  - Standard recursive DP (memoized on `(wB, wR)`) where current game uses `p0 = currentGameWinProb` and every future game beyond current uses `pFuture = clamp(0.5 + futureGameShift, 0.08, 0.92)`.
  - Base cases: `wB >= needed -> 1.0`, `wR >= needed -> 0.0`.
- Exact `computeFearlessBurnDelta(champIdx, unlockedMask, rosterBlue, rosterRed, remainingFutureGames)`:
  - If `remainingFutureGames <= 0` (e.g., Game 3 of Bo3 or Game 5 of Bo5), return `0` immediately!
  - For each role `r` where `champIdx` is viable for a player on Red (Opponent) or Blue (Self):
    - Measure player `p`'s **Effective Remaining Pool Strength** over `unlockedMask`:
      Compute sorted top-3 proficiencies `(s1, s2, s3)` among unlocked champions in role `r`: `poolStrength = 0.50*s1 + 0.30*s2 + 0.20*s3`. (If fewer than 3 unlocked viable champs exist, missing slots contribute baseline replacement level `0.25`, naturally creating a sharp cliff!)
    - Compute `poolStrengthAfter` over `withoutBit(unlockedMask, champIdx)`.
    - `redDrop = poolStrengthBefore(Red, r) - poolStrengthAfter(Red, r)` (positive when locking `champIdx` hurts Opponent!).
    - `blueDrop = poolStrengthBefore(Blue, r) - poolStrengthAfter(Blue, r)` (positive when locking `champIdx` burns our own pool!).
    - Weight by role pool impact and `Math.min(remainingFutureGames, 2) * scale`, returning `{ netDelta, oppCliffVictimRole, oppCliffMagnitude, selfCostMagnitude }`.
  - Notice: Picking/forcing an opponent's narrow S-tier comfort champ in Game 1 yields a positive **Fearless Burn Edge** if our own player still has deep backups, whereas burning our own player's last S-tier pocket pick yields a negative **Self Pool Cost**!

### 3.4 `src/engine/valuation.ts`
- Evaluate any complete or partial `DraftState` from Blue's perspective (`logit` sum converted via `sigmoid(logit)` to `gameWinProb in (0, 1)`):
  1. `comfort`: Player mastery + meta tier on optimal `roleDp` assignment (`Blue - Red`).
  2. `synergy`: Sum over unordered pairs `(i, j)` within `Blue` minus within `Red` using symmetric `synergyMatrix[i][j]`.
  3. `counter`: Sum over `(b in Blue, r in Red)` using antisymmetric/oriented `counterMatrix[b][r]`.
  4. `flex`: `flexBonus(Blue) - flexBonus(Red)` from `roleDp`.
  5. `macroFit`: Dot product alignment between `roster.macroVector` and mean drafted champion macro profile (`Blue - Red`). Also emit `[earlyScore, midScore, lateScore]` tempo curves for UI visualization!
  6. `compBalance`: Penalties for missing AD/AP mix (when >= 3 picks) or missing engage/frontline (when >= 4 picks).
  7. `fearlessBurn`: Accumulated Fearless burn shadow-price advantage of champions locked/drafted in the current game (`Blue advantage - Blue opportunity cost`), projected through `fearlessDp.seriesWinProb`!
- **Invariant Check:** `evaluateActionDelta(state, action)` computes `before` and `after` breakdown objects such that the additive component deltas sum strictly within `1e-6` to `after.totalLogit - before.totalLogit` (and provide both exact `logitDelta` and proportional `winProbDelta` attribution bars so UI numbers add up 100% cleanly!).

### 3.5 `src/engine/search.ts`
- Official 20-step Tournament Draft Sequence (`src/data/draftOrder.ts`):
  - Steps 0..5: `B_BAN, R_BAN, B_BAN, R_BAN, B_BAN, R_BAN`
  - Steps 6..11: `B_PICK, R_PICK, R_PICK, B_PICK, B_PICK, R_PICK`
  - Steps 12..15: `R_BAN, B_BAN, R_BAN, B_BAN`
  - Steps 16..19: `R_PICK, B_PICK, B_PICK, R_PICK`
- Legal action mask at turn `t`: all `c` NOT in `(bluePicked | redPicked | banned | fearlessLocked)`.
  - Additional legality guard for picks: picking `c` MUST keep `roleDp(teamPicks + c).isFeasible === true` (unless fewer than 1 feasible champ exists, fallback to all non-locked).
- Candidate Move Ordering:
  - Fast 1-ply scoring of legal moves (`heuristicEval`) to select top `beamWidth` (default `10` at root, `6` at internal plies).
- Solver Modes (selectable in UI!):
  1. **Minimax Alpha-Beta (Worst-Case Nash):** Opponent minimizes Blue's objective (maximizes Red's objective).
  2. **Quantal Expectimax (Scouted Opponent Policy):** On Opponent turns, opponent selects among top `K` moves with softmax probability `P(a) proportional to exp((oppValue(a) + lambdaScout * oppComfortBias(a)) / tau)` where `tau` and `lambdaScout` come from the scouted opponent profile!
- Performance & Determinism:
  - Depth `4` default lookahead (configurable `2..5` in tests/UI), transposition table caching `(hash, depth)`, hard node cap (e.g. `4,000` nodes) and soft time guard (`12 ms`) so every live UI turn resolves in **< 10 ms**!
  - Returns `SolveResult`: `{ elapsedMs, nodesEvaluated, baselineGameWinProb, baselineSeriesWinProb, recommendations: Recommendation[] }` (top 5 moves, each with full 7-term attribution breakdown + 3-ply `pvLine` showing predicted opponent reply and follow-up!).

---

## 4. DATASET & PYTHON GRID PIPELINE SPECIFICATION

### 4.1 `src/data/baseline_bundle.json`
Create a crisp, realistic, well-calibrated offline baseline bundle (around 64 competitive champions across all 5 roles with realistic flex champs like Jayce, Gragas, Poppy, Neeko, Maokai, Yone, Tristana, Aurora, Ambessa, etc., plus classic staples like Azir, Orianna, Ahri, Lee Sin, Vi, Sejuani, Jinx, Kai'Sa, Varus, Nautilus, Rell, Alistar, Renekton, K'Sante, Rumble).
Include:
- `metadata`: `{ source: "calibrated_baseline", schemaVersion: "1.0.0", patchLabel: "25.S1 Pro Baseline", description: "Calibrated offline baseline compatible with GRID Esports ingestion schema (not live GRID telemetry)." }`
- `champions`: 64 champions with `{ id, name, roleWeights: [5], macroProfile: [early, mid, late, objective, split], damageType: "AD"|"AP"|"MIXED", tags: string[], archetypeColor: string }`
- `synergies`: Sparse list of strong champion-pair synergy edges (`[idA, idB, weight]`)
- `counters`: Sparse list of oriented matchup counter edges (`[winnerId, loserId, weight]`)
- `teams`: 6 distinct pro-style scouting profiles (including **Cloud9 Kia** and 5 varied opponents with distinct `macroVector` profiles and distinct per-player champion pool cliffs + `sampleSize` counts):
  - Example scenario 1 (`"C9 vs FlyQuest - Bo5 Game 2 Mid Pool Collapse"`): Game 1 burned 10 champions (`fearlessLocked`), Opponent Mid has a sharp pool cliff if remaining S-tier control mages are denied/burned!
  - Example scenario 2 (`"C9 vs Team Liquid - Bo3 Game 1 Flex Trap"`): Early Phase 1 Draft where flex picks (`Jayce`, `Poppy`, `Neeko`) spike flex ambiguity and macro tempo counter-value!

### 4.2 `python/grid_ingest.py` & `python/schema.py`
Implement a genuinely functional, clean Python 3.11+ CLI using `urllib.request` (zero mandatory external pip deps for core execution, optional `pytest` for tests) that:
1. Reads `GRID_API_KEY` from environment (`--api-key` override supported).
2. Queries the verified GRID endpoints with `x-api-key` header:
   - Central Data GraphQL (`https://api-op.grid.gg/central-data/graphql`) for `titles`, `tournaments`, and `allSeries` pagination.
   - Series State GraphQL (`https://api-op.grid.gg/live-data-feed/series-state/graphql`) for `series(id)` game picks/bans, players, teams, kills, gold, and objectives.
   - File Download REST (`https://api.grid.gg/file-download/list/{series_id}`) to list/parse end-state or event JSONL logs when available.
3. Aggregates team `macroVector`, per-player champion frequency/winrate pools, and empirically observed pair synergies/counters into a validated `ScoutBundle` JSON (`source: "grid_live"`, exact `seriesIds`, exact `sampleSize` `n=`).
4. Includes a `--validate-bundle` CLI flag that validates `src/data/baseline_bundle.json` against `python/schema.py` so frontend and Python stay 100% schema-locked!

---

## 5. FIRST-15-SECONDS VISUAL WAR-ROOM UI DESIGN

Design `src/App.tsx` and components as a **single-screen esports tactical war-room** (dark obsidian `#070B12` canvas, subtle cyan `#00AEEF` Cloud9 accents, crimson `#F43F5E` opponent accents, amber `#F59E0B` Fearless Burn alerts, `JetBrains Mono` / tabular numerals for all numbers):
1. **Top Command Bar (`TopBar.tsx`):**
   - Brand mark: `NINEFOLD // FEARLESS EQUILIBRIUM`
   - Blue Team vs Red Team selectors + Swap Sides button
   - Series Mode (`Bo3` / `Bo5`) + Interactive Game Selector (`G1..G5`) with current series score (`0-0`, `1-0`, etc.) and Fearless Carryover (winning/advancing a game automatically locks all 10 picked champions into `fearlessLocked` for the next game!)
   - Solver Policy Toggle: `Minimax Nash` vs `Quantal Scout`
   - Presets dropdown (Scenario 1 & Scenario 2) + Provenance Badge (`Calibrated Baseline` or `GRID Live (n=...)`) + **Solver Telemetry Pill** (`3.8 ms | 1,420 nodes`).
2. **Hero War-Room Split:**
   - **Left/Center (Draft Theater + Champion Matrix):**
     - **Dual Win-Probability Header Bar:** Shows **Current Game Win %** AND **Fearless Series Win %** side-by-side with live delta indicators (`+4.7%`)!
     - **20-Slot Official Draft Board:** 5 Bans + 5 Picks per side, active slot highlighted with animated pulse border + role assignment pill on every picked champion, Undo / Reset / **Auto-Step Solver** / **Auto-Play Full Draft** controls!
     - **Fearless Burned Ribbon:** Compact strip showing champions permanently locked from Games `1 .. g-1`.
     - **Champion Matrix:** Role filter pills (`ALL`, `TOP`, `JGL`, `MID`, `ADC`, `SUP`), search box, inline SVG crest badges (`ChampionBadge.tsx`), Fearless `BURNED G1` diagonal tags, and green/amber/red expected-impact hints on Top-5 solver targets.
   - **Right Rail (Counterfactual X-Ray + Macro Scouting):**
     - Tabbed or cleanly stacked compact cards (no endless page scroll!):
       - **Card A: Top-5 Solver Recommendations:** Ranked moves with exact `Series Win %`, `Game Win %`, **7-Term Additive Attribution Stacked Bar** (`Comfort | Synergy | Counter | Flex | Macro | Comp | Fearless Burn`), **Fearless Burn Alert Badge** (e.g., `BURNS OPP MID (-7.8% G2 POOL)`), and **Predicted 3-Ply Response Line** (`We Pick X -> Opp Replies Y -> We Counter Z`). Click **"Compare"** on any two candidates to diff their exact attribution & predicted opponent response side by side!
       - **Card B: Opponent Macro & Pool-Cliff Scouting:**
         - Per-Role **Pool Cliff Sparkbars** showing remaining unlocked champion strength (`#1 -> #2 -> #3 -> Cliff`) with `n=` sample badges.
         - **Macro Tempo Projection Bars** (`Early 0-15m`, `Mid 15-25m`, `Late 25+m`, `Objective Prio`) comparing Blue Draft vs Red Draft against Team Macro Identities!
         - **1-Click "Copy Coach Brief (.md)"** button exporting a clean ASCII Markdown briefing of current draft state, top recommendations, Fearless cliff warnings, and macro win conditions.

---

## 6. JETBRAINS & DEVPOST SUBMISSION ARTIFACTS

1. Create valid `.idea/runConfigurations/` XML files for:
   - `Vite_Dev_Server.xml` (`npm run dev`)
   - `Vitest_Solver_Suite.xml` (`npm test`)
   - `Pytest_GRID_Pipeline.xml` (`pytest python/test_grid_ingest.py`)
2. Create `.junie/guidelines.md` documenting strict repo architecture, ASCII rules, solver invariants, and test commands.
3. Create `LICENSE` (standard MIT License with copyright holder `Osamah Zain`).
4. Create `README.md` (plain ASCII, zero em dashes, zero emojis) covering:
   - Problem statement (Why myopic Fearless tools fail)
   - Mathematical model (Exact equations for Role DP, Series DP + Burn Shadow Price, Quantal Expectimax)
   - JetBrains tooling usage (`PyCharm`, `WebStorm`, `Junie` / `JetBrains Air` guidelines & run configs)
   - GRID Esports API pipeline (`python/grid_ingest.py` + endpoints + honest baseline disclosure)
   - Quickstart & test commands
5. Create `AI_SHOWCASE.md` (plain ASCII, zero em dashes, zero emojis) structured for the `$1,000` Bonus Prize ("Best AI-Powered Workflow Story") with `[OSA: VERIFY / INSERT YOUR JETBRAINS SESSION EVIDENCE]` markers wherever Osa needs to record his actual JetBrains IDE / Junie / Air run details, screenshots, and timing observations before submitting.

---

## 7. MANDATORY VERIFICATION & `CODEX_HANDOFF_AUDIT.md` RECEIPT

After building everything, you MUST execute and verify ALL checks yourself inside `C:\OsaZain_stuff\cloud9-jetbrains-2027`:

1. **Install & Typecheck:**
   - `npm install`
   - `npx tsc --noEmit` (must exit 0 with zero errors)
2. **TypeScript / Solver Unit & Performance Tests (`npx vitest run`):**
   - `bitmask.test.ts`: bitset ops + Zobrist collision/determinism checks.
   - `roleDp.test.ts`: optimal bipartite assignment, infeasible draft rejection, flex pick permutation counting (`>= 2` valid assignments on flex picks, collapsing to `1` once fixed).
   - `fearlessDp.test.ts`: Game 5 burn delta strictly equals `0`; Game 1 burn delta > 0 when collapsing narrow opponent pool; Series DP monotonicity (`p > 0.5 -> seriesWinProb > p`).
   - `solver.test.ts`: legal move invariants (never picks/bans already picked, banned, or Fearless-locked champs), additive counterfactual breakdown equality (`sum(components) == totalDelta` within `1e-6`), **sub-15ms benchmark test** on empty and mid-draft states across 10 runs, and multi-game Bo3/Bo5 Fearless carryover simulation test!
3. **Python GRID ETL & Schema Tests:**
   - `python python/grid_ingest.py --validate-bundle src/data/baseline_bundle.json`
   - `pytest python/test_grid_ingest.py` (or `python -m pytest` / `python -m unittest` if pytest not installed; install/report exact runner used).
4. **Production Build & Live Browser Verification:**
   - `npm run build` (must exit 0 cleanly).
   - Start `npm run preview` (or `npm run dev`), probe the live URL (`http://127.0.0.1:4173`), verify non-empty rendered root + zero console/runtime errors (use Playwright/headless check if available, or curl + bundle verification; state exact method used!).
5. **ASCII & Copy Hygiene Audit:**
   - Scan `README.md`, `AI_SHOWCASE.md`, `CODEX_HANDOFF_AUDIT.md`, and `src/` UI strings to confirm ZERO em dashes, ZERO en dashes, ZERO emojis, and ZERO fabricated live GRID claims.
6. **Write `CODEX_HANDOFF_AUDIT.md` at repo root:**
   Include:
   - Exact list of created/modified files
   - Exact verbatim commands run and exact observed outputs (test counts, solver latency ms, build bundle size)
   - Explicit confirmation of ASCII hygiene and data provenance honesty
   - Exact manual checklist for Osa before Devpost submission (open in PyCharm/WebStorm, run Junie/Air if desired for Bonus Prize, push public GitHub repo, record <=3 min demo video, submit before Jan 12, 2027 11:00 am PT).
