# Phase 2 QA evidence

Baseline: `d4eaf7547022646a85da17b458691473bb7d0cdd` on `sprint-10/qa-phase1`.

This phase defines and verifies the requested gameplay checks as follows. Automated simulation and unit tests establish deterministic rules; they do **not** establish visual polish or successful human playtesting.

| QA ID | Focus | Evidence / regression |
|---|---|---|
| QA-06 | Forced final-tile elimination | `server/phase2.test.mjs`: center refuge expiry marks the final island exhausted and eliminates remaining players in the same fixed step. Multiple survivors produce a true simultaneous draw; no score tiebreak exists. |
| QA-07 | Reachable escape routes | `Game.reachableTilesFrom` uses the 4.8-unit jump envelope and current safe zone. Test checks a route from each cardinal refuge tile to the center, including after one outer tile is lost. |
| QA-08 | Edge recovery | 120 ms coyote window permits a jump immediately after leaving a ledge; air steering remains available. Targeted test walks off a tile edge and recovers with a buffered jump. |
| QA-09 | Input responsiveness | Input is normalized and consumed by the next 20 Hz authoritative tick. A 120 ms jump buffer covers input arriving just before landing. Targeted test verifies movement and jump sequence on the next step. |
| QA-10 | Meaningful player interaction | Close grounded/near-ground contact creates a bounded symmetric shove, a 550 ms pair cooldown and a per-player bump sequence. Targeted test checks separation and no sticky repeated bumps. |
| QA-11 | Hazard variety | The deterministic event cycle now includes tidal wave, falling rocks, wind and a clustered ground quake. Existing hazard regression covers all four kinds and their marked tiles. |
| QA-12 | Game feel / feedback | Client feedback distinguishes edge jumps and player bumps; local procedural audio and a short bump camera/avatar reaction are wired. Unit tests cover feedback event classification. These are code-level checks, not subjective feel validation. |
| QA-13 | Hazard readability / warning timing | Quake has a distinct three-ring visual telegraph and HUD cue; its marked tiles use a separate gold warning material. Tests verify the visual cue and that warning tiles remain warning for the four-second response window before collapse. This is not a browser-rendering or accessibility certification. |

## R1 fairness invariants retained

- Same-fixed-step eliminations remain `simultaneous_draw`.
- Timeout with multiple survivors remains `timeout_draw`.
- Only a sole surviving player can win.
- No grounded-time, survival-score or score-based winner is used.

## Explicitly blocked browser QA

- **QA-01 — BLOCKED:** no real browser WebGL-disabled/context-loss test.
- **QA-03 — BLOCKED:** no real browser leave/back/re-entry cycle.
- **QA-05 — BLOCKED:** no real network interruption and reconnect-timeout UI test.

The read-only browser session is not sufficient to execute those interactions. No simulations are presented as substitutes for these browser checks.

## Validation boundary

- Regression suite is retained; new focused tests are additive.
- No final graphics approval, human gameplay validation, device performance claim or degraded-network claim is made by this phase.
- No merge, deployment, Pages publication or VPS/infrastructure changes are authorized.
- Stop after Phase 2 for independent review.
