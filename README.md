# Nonogram Solver — make.fun entry

[![Build the best nonogram solver](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Rank](https://make.fun/badge/nonogram-solver-01-run-20261202/pattrap-motor/nonogram-solver-entry/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Reward](https://make.fun/badge/nonogram-solver-01-run-20261202/pattrap-motor/nonogram-solver-entry/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

Entry for the make.fun bounty [Build the best nonogram solver, 2 December 2026](https://make.fun/bounty/nonogram-solver-01-run-20261202).

## How it works

`main.ts` (Node 22, no dependencies) reads every puzzle under the input
directory and writes one solution grid per puzzle. The solver combines:

- exact line propagation with a compiled clue automaton per row and column,
- belief propagation over the line automata,
- batch decimation with backtracking,
- an exact DFS with probing for the remaining unknowns,
- a freeze-and-search pass and a deterministic local-search pass for hard
  puzzles.

All budgets are counted in solver work units, never wall-clock time, so two
runs on the same input produce byte-identical output.
