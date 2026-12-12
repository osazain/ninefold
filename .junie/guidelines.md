# Engineering Guidelines

- Keep the app static and browser-first. Keep Python GRID ingestion separate from the UI bundle.
- Preserve the seven valuation terms and the exact five-role subset DP.
- The series probability function must use absorbing series outcomes; a decider has zero future Fearless burn.
- Treat bundled telemetry as calibrated baseline data, never as live GRID data.
- Keep user-facing text, comments, and documentation plain ASCII.
- Run npm run typecheck, npm test, npm run build, and python -m unittest python.test_grid_ingest before handoff.
