# NINEFOLD Handoff Audit

## Scope and implementation status

The workspace contains a static React app, a TypeScript draft engine, a calibrated offline sample bundle, and a Python GRID pipeline. The engine includes a deterministic BigInt mask, an exact five-role assignment DP, move-ordered alpha-beta and Quantal Response branches, a transposition cache, and a browser search capped by a 4 ms soft guard and 4,000 nodes.

The exact offline Fearless oracle is `fearlessDepletionOracle` in `src/engine/fearlessDp.ts`. Its memo state includes the remaining champion mask, wins for both teams, and future game index. In each future game Blue chooses a legal five-role lineup, Red selects a disjoint response lineup, both lineups are removed from the pool, and the game result branches by the modeled lineup and macro probability. The oracle is exact for the supplied candidate pool and this explicit minimax/probability model. It rejects pools above 20 champions, states with more than 64 legal lineups per team, and states that cannot complete a series. It is an offline oracle and is not called from the latency-capped browser solver.

The interactive computeFearlessBurnDelta follows the 3.3 contract: weighted top-three role strengths use 0.50, 0.30, and 0.20 slots, missing slots use the 0.25 replacement, role impact weights each drop, and no future games returns exactly zero. Direct numeric tests cover the narrow-pool delta and decider case. The browser path uses this pool-strength Fearless burn valuation and the bounded search. Its local benchmark is evidence for this capped path on this sample bundle only, not for unrestricted search.

The one-screen UI now renders all 20 official ban/pick slots with active side, action kind, pick role, and filled/open state. It supports manual champion choices, Auto-Step, Auto-Play Full Draft, undo, reset, Bo3/Bo5 score tracking, game tabs, result recording, series completion, and Fearless lockout of all ten prior picks on the next game. Recommendations show seven-term action attribution and the solver's principal variation. Users can select two recommendations and compare their seven attribution terms side by side. Series state and draft-slot behavior have unit tests. GRID ingestion has not been checked against a live account, and the account response may require schema adjustments.

The Series State query follows GRID's documented `seriesState(id)` pattern: https://grid.helpjuice.com/3619413. No live GRID API request was made.

## File inventory

Created or modified:

- .gitignore
- .idea/cloud9-jetbrains-2027.iml
- .idea/runConfigurations/Pytest_GRID_Pipeline.xml
- .idea/runConfigurations/Vite_Dev_Server.xml
- .idea/runConfigurations/Vitest_Solver_Suite.xml
- .junie/guidelines.md
- AI_SHOWCASE.md
- CODEX_HANDOFF_AUDIT.md
- LICENSE
- README.md
- index.html
- package.json
- package-lock.json
- python/__init__.py
- python/grid_ingest.py
- python/schema.py
- python/test_grid_ingest.py
- src/App.tsx
- src/data/baseline_bundle.json
- src/data/draftOrder.ts
- src/engine/bitmask.ts
- src/engine/fearlessDp.ts
- src/engine/roleDp.ts
- src/engine/series.ts
- src/engine/search.ts
- src/engine/types.ts
- src/engine/valuation.ts
- src/index.css
- src/main.tsx
- src/vite-env.d.ts
- tests/bitmask.test.ts
- tests/fearlessDp.test.ts
- tests/roleDp.test.ts
- tests/series.test.ts
- tests/solver.test.ts
- tsconfig.json
- vite.config.ts
- vitest.config.ts

`CODEX_BUILD_PROMPT.md` was read and left unchanged. A local Git repository was initialized with no commit. Build output, node_modules, Python cache, and TypeScript build metadata are ignored.

## Fresh verification commands

Commands ran in `C:\OsaZain_stuff\cloud9-jetbrains-2027` after the final implementation edits. Exit codes are explicit. Vite prints a Unicode check mark; it is represented as `[check mark]` below to preserve this report's ASCII-only requirement.

### Dependency installation

Command: `npm install`

Exit code: 0

Output:

    removed 3 packages, and audited 49 packages in 1s
    12 packages are looking for funding
    found 0 vulnerabilities

Command: `npm ci`

Exit code: 0

Output:

    added 48 packages, and audited 49 packages in 2s
    12 packages are looking for funding
    found 0 vulnerabilities

A temporary Playwright install used `--no-save --no-package-lock` for browser verification and was removed by `npm ci`; it is not a project dependency.

### Typecheck

Command: `npm run typecheck`

Exit code: 0

Output:

    > ninefold@1.0.0 typecheck
    > tsc --noEmit

### TypeScript tests

Command: `npm test -- --silent=false`

Exit code: 0

Output:

    > ninefold@1.0.0 test
    > vitest run --silent=false
    RUN  v5.1.2 C:/OsaZain_stuff/cloud9-jetbrains-2027
    stdout | tests/solver.test.ts > returns legal recommendations and checks empty and mid-draft latency
    EMPTY_10_RUN_MS=4.993,5.165,4.579,4.732,4.744,4.758,4.774,4.678,4.809,4.762
    MID_10_RUN_MS=5.049,5.376,4.754,4.824,4.846,4.847,4.666,4.854,4.715,4.730
    Test Files  5 passed (5)
    Tests  12 passed (12)
    Start at  00:25:04
    Duration  560ms (transform 40%, worker 28%, tests 20%, import 12%)

Fearless tests cover the exact numeric burn contract, series probability transitions, a same-team-ID cache regression, and a multi-game exact oracle case for lineup choice and champion depletion.

### Production build

Command: `npm run build`

Exit code: 0

Output:

    > ninefold@1.0.0 build
    > tsc -b && vite build
    vite v8.4.2 building client environment for production...
    transforming...
    [check mark] 22 modules transformed.
    rendering chunks...
    dist/index.html                   0.52 kB | gzip:  0.37 kB
    dist/assets/index-CsqUTt_C.css    7.61 kB | gzip:  2.25 kB
    dist/assets/index-BSrLJe13.js   169.87 kB | gzip: 54.22 kB
    [check mark] built in 91ms

### Solver benchmark

Command: `npm run benchmark`

Exit code: 0

Output:

    > ninefold@1.0.0 benchmark
    > vitest run tests/solver.test.ts --silent=false
    RUN  v5.1.2 C:/OsaZain_stuff/cloud9-jetbrains-2027
    stdout | tests/solver.test.ts > returns legal recommendations and checks empty and mid-draft latency
    EMPTY_10_RUN_MS=5.116,4.831,4.869,4.471,4.776,4.430,4.728,4.772,4.706,4.608
    MID_10_RUN_MS=5.423,4.694,4.673,4.657,4.773,4.715,4.759,4.683,4.873,4.867
    Test Files  1 passed (1)
    Tests  2 passed (2)
    Start at  00:25:19
    Duration  294ms (tests 78%, transform 10%, import 9%, worker 3%)

These measurements cover the capped browser solver on empty and mid-draft states on this machine. The exact offline oracle is not covered by the sub-10 ms claim.

### Python bundle validation

Command: `python python/grid_ingest.py --validate-bundle src/data/baseline_bundle.json`

Exit code: 0

Output:

    VALID: src/data/baseline_bundle.json

### Python GRID pipeline tests

Command: `pytest python/test_grid_ingest.py`

Exit code: 0

Output:

    ============================= test session starts =============================
    platform win32 -- Python 3.14.2, pytest-9.0.2
    rootdir: C:\OsaZain_stuff\cloud9-jetbrains-2027
    plugins: anyio-4.12.1
    collected 4 items
    python\\test_grid_ingest.py .... [100%]
    ============================== 4 passed in 0.04s ==============================

### Headless Chrome interaction check

Command: `npm run preview -- --host 127.0.0.1`, then a Playwright script launched local Chrome in headless mode against `http://127.0.0.1:4173/`.

The preview started successfully and served the probe. It was stopped with Ctrl+C afterward. The tool returned no separate process exit code for the stop.

Probe exit code: 0

Output:

    {
      "http": 200,
      "slotCount": 20,
      "filled": 20,
      "scoreText": "CURRENT GAME WIN PROBABILITY\n50.0%\nBLUE SIDE / GAME 2\nFEARLESS SERIES WIN PROBABILITY\n75.0%\nEXACT SCORE STATE: 1-0 / FIRST TO 2\nSOLVER TELEMETRY\n2.40 ms\n227 NODES / MINIMAX",
      "locked": "FEARLESS LOCKOUT / GAMES 1-1\nKennen / Diana / Leona / JarvanIV / Olaf / Jayce / Syndra / Ahri / Bard / KaiSa",
      "compareControls": 5,
      "comparisonPanel": 1,
      "attributionViews": 5,
      "errors": [],
      "failed": [],
      "bad": []
    }

The browser check loaded the production build, verified all 20 slots, completed all 20 draft actions with Auto-Play, recorded a Blue win, opened Game 2 with a 1-0 series score and all ten prior picks locked out, then opened the recommendation comparison table and confirmed five seven-term attribution views. It recorded no page errors, failed requests, or HTTP responses at 400 or above. The preview was stopped with Ctrl+C afterward; no separate process exit code was returned.

### Git ignore check

Command: `git init; git check-ignore -v node_modules/ dist/ .env python/__pycache__/tsbuildinfo.pyc tsconfig.tsbuildinfo`

Exit code: 0

Output:

    Initialized empty Git repository in C:/OsaZain_stuff/cloud9-jetbrains-2027/.git/
    .gitignore:1:node_modules/ node_modules/
    .gitignore:2:dist/ dist/
    .gitignore:3:.env .env
    .gitignore:5:__pycache__/ python/__pycache__/tsbuildinfo.pyc
    .gitignore:7:*.tsbuildinfo tsconfig.tsbuildinfo

No commit was created.

### ASCII and filler scan

PowerShell scanned README.md, AI_SHOWCASE.md, CODEX_HANDOFF_AUDIT.md, .junie, src, tests, and python text files (excluding binary .pyc and JSON data) for non-ASCII. A separate scan checked those text files for stub markers and prohibited punctuation. Command result: `ASCII_CHECK=PASS files=25`; separate result: `TEXT_AUDIT=PASS`.

Exit codes: 0 for both commands.

Output:

    ASCII_CHECK=PASS files=25
    TEXT_AUDIT=PASS

## Locally verified

- TypeScript typecheck, five Vitest files with twelve tests, production build, Python bundle validation, and four pytest tests passed.
- The exact offline oracle passed the multi-game future-lineup and depletion test for the bounded candidate pool.
- Ten-run empty and mid-draft measurements for the capped browser solver were below 10 ms in the recorded run.
- Headless Chrome loaded the production build, completed a full draft, recorded the result, verified series carryover and Fearless lockout, compared two recommendations, and observed attribution with no page errors or failed network requests.
- The offline bundle contains 64 champions, six team profiles, and two scenarios, and is labeled Calibrated Baseline Demo (GRID Schema Compatible).
- Documentation and UI source passed ASCII and filler scans.

## Requires credentials or human/deployment work

- GRID_API_KEY and account authorization are needed for live Central Data, Series State, and File Download verification. No live GRID request was made. Live schema and aggregation coverage remain unverified.
- Public GitHub hosting, static site hosting, final demo URL, and a reviewed video of three minutes or less remain to be completed.
- Cloud9 Devpost eligibility requires building or updating the project with at least one JetBrains tool. This run did not use PyCharm, WebStorm, Junie, or JetBrains Air. Before submission, use a JetBrains tool on the project and record which tool did what, with real evidence, in AI_SHOWCASE.md.
- No linter is configured in the repository.

## Submission checklist

- Validate the live GRID GraphQL fields and aggregation with the entrant's GRID account.
- Run PyCharm or WebStorm and Junie or Air on the project, and enter only observed workflow details in AI_SHOWCASE.md.
- Publish the repository and static demo, record and review a public video of three minutes or less, and complete the Devpost entry by the event deadline.

## V2 Audit Verification

### V2 file inventory

Modified:

- README.md
- CODEX_HANDOFF_AUDIT.md
- src/App.tsx
- src/index.css
- src/engine/bitmask.ts
- src/engine/fearlessDp.ts
- src/engine/roleDp.ts
- src/engine/search.ts
- src/engine/types.ts
- src/engine/valuation.ts
- python/grid_ingest.py
- python/test_grid_ingest.py
- tests/fearlessDp.test.ts
- tests/roleDp.test.ts
- tests/solver.test.ts

Created:

- tests/engineSoundness.test.ts

### V2 fresh verification

All commands below ran in `C:\OsaZain_stuff\cloud9-jetbrains-2027` after the last source edits. Exit codes are recorded explicitly. Vite's printed check mark is represented as `[check mark]` to keep this report ASCII-only.

Command: `npm ci`

Exit code: 0

Output:

    added 48 packages, and audited 49 packages in 2s
    12 packages are looking for funding
    found 0 vulnerabilities

Command: `npm run typecheck`

Exit code: 0

Output:

    > ninefold@1.0.0 typecheck
    > tsc --noEmit

Command: `npm test -- --silent=false`

Exit code: 0

Output:

    > ninefold@1.0.0 test
    > vitest run --silent=false
    RUN  v5.1.2 C:/OsaZain_stuff/cloud9-jetbrains-2027
    stdout | tests/solver.test.ts > returns legal recommendations and checks empty and mid-draft latency
    EMPTY_10_RUN_MS=8.785,7.230,7.468,6.915,6.826,6.739,6.622,6.671,6.753,6.942
    MID_10_RUN_MS=8.110,6.715,6.851,6.741,6.734,6.701,7.316,6.707,6.939,6.845
    ITERATIVE_DEPTH=2 NODES=96
    Test Files  6 passed (6)
    Tests  17 passed (17)
    Start at  12:39:44
    Duration  643ms (transform 47%, tests 31%, import 16%, worker 5%)

Command: `npm run benchmark`

Exit code: 0

Output:

    > ninefold@1.0.0 benchmark
    > vitest run tests/solver.test.ts --silent=false
    RUN  v5.1.2 C:/OsaZain_stuff/cloud9-jetbrains-2027
    stdout | tests/solver.test.ts > returns legal recommendations and checks empty and mid-draft latency
    EMPTY_10_RUN_MS=6.770,7.029,7.027,6.661,6.650,6.646,6.635,6.978,6.847,6.919
    MID_10_RUN_MS=6.888,6.675,7.269,6.900,6.700,6.786,7.030,6.782,6.786,6.781
    ITERATIVE_DEPTH=2 NODES=111
    Test Files  1 passed (1)
    Tests  2 passed (2)
    Start at  12:39:48
    Duration  347ms (tests 83%, import 7%, transform 7%, worker 3%)

The browser solver has a 6.5 ms soft guard and 4,000 node ceiling. The benchmark records total call time, which includes setup and result formatting. The largest recorded benchmark sample above was 7.269 ms; the full suite's largest was 8.785 ms. These are local observations on this machine, not a latency guarantee. The solver reached iterative depth 2 in the recorded runs.

Command: `npm run build`

Exit code: 0

Output:

    > ninefold@1.0.0 build
    > tsc -b && vite build
    vite v8.4.2 building client environment for production...
    transforming...
    [check mark] 23 modules transformed.
    rendering chunks...
    computing gzip size...
    dist/index.html                   0.52 kB | gzip:  0.37 kB
    dist/assets/index-BzhGt9X4.css    8.57 kB | gzip:  2.45 kB
    dist/assets/index-BK-1aGXl.js   176.66 kB | gzip: 56.60 kB
    [check mark] built in 78ms

Command: `python python/grid_ingest.py --validate-bundle src/data/baseline_bundle.json`

Exit code: 0

Output:

    VALID: src/data/baseline_bundle.json

Command: `pytest python/test_grid_ingest.py`

Exit code: 0

Output:

    ============================= test session starts =============================
    platform win32 -- Python 3.14.2, pytest-9.0.2
    rootdir: C:\OsaZain_stuff\cloud9-jetbrains-2027
    plugins: anyio-4.12.1
    collected 5 items
    python\test_grid_ingest.py .....                                          [100%]
    ============================== 5 passed in 0.04s =============================

### V2 Chrome production E2E

The check used locally installed Google Chrome in headless mode through a temporary Playwright 1.65.2 install. The package was not added to package.json or package-lock.json; `npm ci` removed it after the interaction check. The preview command was `npm run preview -- --host 127.0.0.1`, which served `http://127.0.0.1:4173/`. The Node harness exit code was 0. The preview was stopped afterward with Ctrl+C; the process-control tool did not return a separate stop exit code.

The harness command was a PowerShell here-string piped to Node:

    @'
    import { chromium } from 'playwright';
    const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const page=await browser.newPage();page.setDefaultTimeout(30000);
    const errors=[],failed=[],bad=[];page.on('pageerror',e=>errors.push(String(e)));page.on('requestfailed',r=>failed.push(r.url()));page.on('response',r=>{if(r.status()>=400)bad.push(`${r.status()} ${r.url()}`)});
    await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
    const teamOptions={blue:await page.getByLabel('Blue team').locator('option').count(),red:await page.getByLabel('Red team').locator('option').count()};const slotCount=await page.locator('.draft-slot').count();const initialTelemetry=await page.locator('.score > div').nth(2).locator('strong').innerText();
    await page.locator('button[aria-label^="Compare "]').nth(0).click();await page.locator('button[aria-label^="Compare "]').nth(1).click();const comparison=await page.locator('.compare-panel').count();const attribution=await page.locator('[aria-label="Seven term action attribution"]').count();
    await page.getByLabel('Blue team').selectOption('tl');await page.getByLabel('Red team').selectOption('g2');await page.getByLabel('Blue team').selectOption('c9');await page.getByLabel('Red team').selectOption('fq');await page.locator('header select').nth(1).selectOption('5');
    async function draft(){await page.getByRole('button',{name:/AUTO-PLAY FULL DRAFT/i}).click();await page.getByText('DRAFT COMPLETE').waitFor();}
    async function record(team){await page.getByRole('button',{name:team==='blue'?/BLUE WIN/i:/RED WIN/i}).click();}
    await draft();await record('blue');await draft();await record('red');await draft();await record('blue');await page.getByText('EXACT SCORE STATE: 2-1 / FIRST TO 3').waitFor();await draft();
    const lockedText=await page.locator('.burned span').innerText();const lockedChampions=lockedText==='NO PRIOR GAME LOCKOUTS'?0:lockedText.split(' / ').length;const cliffCount=await page.locator('.role-cliff-alert').count();
    const oracleButton=page.getByRole('button',{name:/RUN EXACT FEARLESS ORACLE/i}),oracleEnabled=await oracleButton.isEnabled();if(oracleEnabled){await oracleButton.click();await page.locator('.oracle output').waitFor({timeout:30000});}
    const oracleText=await page.locator('.oracle output').innerText().catch(()=> 'NOT_RUN');
    console.log(JSON.stringify({http:200,teamOptions,slotCount,comparison,attribution,initialTelemetry,game:'G4',seriesScore:'2-1',lockedChampions,cliffCount,oracleEnabled,oracleText,errors,failed,bad},null,2));await browser.close();
    '@ | node --input-type=module

The harness opened the production page, verified six options in each team selector and 20 draft slots, compared two recommendations, changed both team selectors and restored the default matchup, selected Bo5, then auto-completed Games 1 through 4 with a 2-1 score entering Game 4. It verified 30 locked champions, observed the role-cliff alert, and ran the exact offline oracle on the displayed 10-specialist subset. It observed the result and captured page errors, failed requests, and HTTP failures.

Output:

    {
      "http": 200,
      "teamOptions": {
        "blue": 6,
        "red": 6
      },
      "slotCount": 20,
      "comparison": 1,
      "attribution": 5,
      "initialTelemetry": "8.00 ms",
      "game": "G4",
      "seriesScore": "2-1",
      "lockedChampions": 30,
      "cliffCount": 1,
      "oracleEnabled": true,
      "oracleText": "75.8% / 1 states / 32 lineup pairs",
      "errors": [],
      "failed": [],
      "bad": []
    }

The exact oracle is exact for its selected two-specialist-per-role subset; it does not enumerate all 64 champions. The UI enables the action only when exactly one future game remains and all five roles have two unlocked single-role specialists. The regular series forecast is a bounded greedy lineup-depletion projection, distinct from the exact subset oracle. Live GRID ingestion still requires credentials and account schema verification.

### V2 soundness changes

- Red's move list and final recommendation list are ordered from the active side's perspective. A regression test asserts ascending Blue win probability on Red turns, equivalent to maximizing Red win probability.
- Role DP now keeps exact assignment counts while replacing the best score/assignment, initializes the best score to negative infinity, and passes a sub-0.5 weight regression with 120 assignments.
- Fearless burn deltas remain Blue-perspective and are no longer flipped by pick side. Action delta ownership uses the official snake draft token rather than turn parity.
- Search and valuation use BigInt side, ban, and lock masks. The transposition table uses Zobrist keys with exact mask/turn/depth verification and EXACT, LOWER, and UPPER bounds. Quantal expectation nodes search every response with full windows; iterative deepening retains the last completed iteration within the node and time guards.
- The comfort term uses role-aligned dynamic programming rather than flattening player weights by champion id.
- Series probability now uses remaining champions and disjoint future lineups. The UI exposes all six team profiles and an opponent role-cliff alert.
- The Python GRID aggregation emits pair win-rate lift with an empirical-Bayes prior of ten games centered at 0.5 for both synergy and counter pairs.

The four requested regression areas are covered by unit tests: Red-side ordering, low-weight role counts, Fearless burn sign, and snake-turn ownership. The Python test checks the empirical-Bayes lift. Typecheck, 17 TypeScript tests, five Python tests, production build, benchmark, and Chrome E2E all passed above.

### V2 ASCII and ignore hygiene

Exit code: 0.

Output:

    ASCII_CHECK=PASS files=28
    TEXT_AUDIT=PASS
    .gitignore:1:node_modules/ node_modules/
    .gitignore:2:dist/ dist/
    .gitignore:3:.env .env
    .gitignore:5:__pycache__/ python/__pycache__/test.py
    .gitignore:7:*.tsbuildinfo tsconfig.tsbuildinfo

The scan included README.md, AI_SHOWCASE.md, CODEX_HANDOFF_AUDIT.md, index.html, .junie, src, tests, and python text files, excluding Python bytecode. No non-ASCII text, filler markers, or forbidden punctuation was found. Git remains initialized with no commit. The temporary Playwright tarballs and install were removed; no dependency or lockfile change was made for the browser harness.
