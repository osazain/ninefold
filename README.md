# NINEFOLD

NINEFOLD is a browser draft room for evaluating League of Legends Fearless Draft choices alongside team macro tendencies.

## Why it exists

Myopic draft trackers record picks but do not price future champion depletion. NINEFOLD includes a role-assignment dynamic program, a series win probability calculation, and a move recommendation view. The solver operates locally in the browser and does not require an inference API.

## Math model

Role assignment uses a 32-state subset DP over five roles. For each assignment, the score is the sum of log role weights; the best feasible assignment is shown with a count of valid assignments. Flex entropy is alpha times log2(valid assignments) times remaining opponent picks divided by 5.

The series DP uses a recursive probability over remaining wins with absorbing win and loss states. The offline fearlessDepletionOracle enumerates legal role-assigned five-champion lineups, models Blue selecting and Red responding, burns both lineups from the remaining champion mask, and branches on each game's win probability. Its memoized state includes the remaining mask and series score. It returns an exact minimax value for the supplied candidate pool, subject to at most 20 champions and 64 legal lineups per team at any state. Pools outside those limits are rejected explicitly.

The interactive browser solver uses bitmask-backed iterative deepening, a collision-checked Zobrist transposition table, and a 6.5 ms soft guard with a 4,000 node ceiling. Quantal Response nodes compute an expectation without minimax alpha-beta cutoffs inside the expectation. The solver uses the cheaper role-pool Fearless valuation and does not invoke the offline oracle on every UI turn. Treat the browser score as a fast recommendation; use the exact oracle separately for bounded pool analysis. A decider has zero future-game burn value.

The draft evaluation exposes comfort, synergy, counter, flex, macro fit, composition balance, and Fearless burn terms. Minimax and Quantal Scout are selectable policies in the UI. The team selector exposes all six bundled profiles, the series forecast models future lineup depletion, and the late-series oracle button runs exact future lineup choices on its displayed candidate subset.

The draft room shows the full 20-action ban and pick order, role assignments, and legal champion pool. Auto-Step and Auto-Play use the interactive solver. Record each game result to carry the series score forward and lock all ten picks out of later games. Compare two recommendations in the seven-term attribution table; each recommendation includes its principal variation.

## Data and GRID workflow

Bundled data is labeled Calibrated Baseline Demo (GRID Schema Compatible). It is offline calibration data and was not fetched from GRID. Live ingestion needs GRID_API_KEY and network access. Run python python/grid_ingest.py --validate-bundle src/data/baseline_bundle.json to validate the shared shape. Live query permissions and response schemas depend on the GRID account. Live pair weights use empirical-Bayes win-rate lift toward a 50 percent prior with ten prior games.

## Quickstart

Use Node.js 20 or newer and Python 3.11 or newer.

    npm install
    npm run dev
    npm run typecheck
    npm test
    npm run build
    python python/grid_ingest.py --validate-bundle src/data/baseline_bundle.json
    python -m unittest python.test_grid_ingest

JetBrains users can open the root folder in WebStorm or PyCharm. Run configurations are in .idea/runConfigurations. Junie should follow .junie/guidelines.md.

## Deployment

The production build is static output in dist/. Publish it with any static host. A public GitHub repository, hosted URL, and demo recording must be supplied by the entrant.
