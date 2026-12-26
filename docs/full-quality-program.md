# CHAOS ISLAND — full quality and integration program

**Release decision — HOLD for independent review.** This report covers local candidates. Physical mobile acceptance, performance sign-off, human gameplay assessment and security sign-off remain open. No branch was merged, pushed or deployed. No VPS, Pages or production configuration changes were made.

## Source and recovery points

Both game and Lab were inspected before changes. They share the CHAOS-ISLAND Git repository and origin `https://github.com/AmirMehrdadi/CHAOS-ISLAND`. The two existing worktrees stayed on their original branches.

| Worktree / branch | Stage | Commit |
|---|---|---|
| CHAOS ISLAND · `sprint-10/qa-phase1` | Starting HEAD | `8a11d7069ac7f894ca2de46280df2f8165c7bf54` |
| Same | Preserved incoming R2/R3 tree | `a5dfc46b6906acffd0c1d0137cc86389bbd5091c` |
| Same | R4 | `f641c5441454930c1f520a7a8725620a038963aa` |
| Same | R5 | `ec8d7dcd3823b402af1b9b5f92ff41c7469676a3` |
| Same | R6 | `30534bce8d3a83124df98046f24acb6c53ce10a4` |
| Same | R7 | `cc3b31741643ac8033a5988de5df03e5e4980c18` |
| CHAOS-ISLAND-CHARACTER-LAB · `experiment/character-prototype` | Original Lab, unchanged | `c3cdbae98793debfee1014f0202730466eb7f658` |
| CHAOS-ISLAND-MANGO-R8 · `integration/mango-r8` | R8 forked from R7 | `b8358e0b424add0773df44ed8175f4f4adca0c26` |
| Same | R9 integration checks and input correction | `cc06f2eaa92d54e668f22c323ea6eb0e11575174` |
| CHAOS ISLAND · `sprint-10/qa-phase1` | R9 game and tests | `a84ce434b47f71ba3353ed9a2200a17108022893` |

The R9 browser follow-up on the game branch is `f11d2b9aaee0b628add7ed4284b99d631c36a80e`. The report follows the implementation commits. Its own revision is available with `git log -1 --format=%H -- docs/full-quality-program.md`. The untracked macOS `.DS_Store` was excluded. The initial game checkpoint includes seven already modified tracked files and three new source/test files. Lab had local edits in both technical documents, package manifests, AnimationController, CharacterStage, UI, animation and E2E tests, plus untracked tests/toolchain.test.mjs. They remain in place. R8 used the live Lab controller and accompanying tests, including their uncommitted landing-event and debug-reset changes. A checkout of the Lab commit alone would differ.

## Original requirements and evidence matrix

The user-supplied definitions govern. Historical headings in `docs/phase2-qa.md` and `server/phase2.test.mjs` are retained for traceability. PASS is scoped to the named checks on these builds.

| ID | Original requirement | Rating and evidence |
|---|---|---|
| QA-01 | WebGL initialization failure, unsupported environments, WebGL context loss and restoration | **PASS** in Chrome. The graphics case forces context creation to return null, then exercises real WebGL context loss and restore, blocked entry and re-entry. No physical unsupported device tested. |
| QA-02 | Original definition unavailable | **BLOCKED** pending historical requirement. |
| QA-03 | Leave, back, re-entry, room cleanup, host departure and navigation recovery | **PASS** in graphics, matches, cycles and multiplayer tests. Browser history and Leave both return to menu. Two rooms disposed after repeated rematches. |
| QA-04 | Original definition unavailable | **BLOCKED** pending historical requirement. |
| QA-05 | Network interruption, reconnect, reconnect timeout, expired sessions and room consistency | **PASS** for controlled browser offline transitions, two recoveries, timeout and expiry, stale token rejection and cleanup. Refresh returns to menu. Real carrier interruptions remain unverified. |
| QA-06 | Local input-to-motion latency, client prediction/reconciliation, remote snapshot interpolation, simulated latency and network degradation | **PASS** for automated scope. `src/motion.js`, `src/main.js`, `server/index.ts`, R3 and R6 tests, degraded, burst and background cases. Local preview and input replay use the movement step. Remotes use a 100 ms buffer of up to 12 frames. Prediction excludes crowd pushes until reconciliation. |
| QA-07 | Recovery at tile, hole, ring and bridge edges, including successful landing and bounded grace | **PASS** in R3's 12 cases. For all four surfaces, the player lands alive after a 50 or 100 ms delay and cannot jump or survive after 150 ms. Grace is 120 ms at 20 Hz. `server/game.ts` and moving-deck coverage in `server/difficulty.test.mjs`. |
| QA-08 | Grounded shove, crowding, edge contact and airborne interactions for 2–6 players | **PASS** for tested configurations. R3 grounded, airborne and edge tests, R4 reversed insertion orders, four-client replicated contact. Bounded resolution can take multiple steps. Human fairness and all contact geometries remain unproven. |
| QA-09 | One synchronized crack/shake/tilt/sink/splash collapse sequence, including disappearance | **PARTIAL**. R3 and R4 deadline and missing-packet tests, Chrome warning and disappearance check. Snapshot time drives the sequence. A three-client outage spanning the deadline preserved order and final pose on both branches, with measurable cross-client skew. See the collapse case below. |
| QA-10 | Visual safe-ground boundaries must match collision boundaries | **PASS** within measured geometry tolerances in R3 and Chrome geometry tests. Top faces, moving deck, shrinking ring and clipping checked. Pixel-perfect agreement over all frames and delayed clients remains unverified. |
| QA-11 | Time-aware reachable escape paths throughout seeded rounds. Distinguish arena-exhaustion draws from genuine simultaneous physics eliminations | **PARTIAL** overall. Classification passes R3, R4, phase2 and solo cases. R3, R4 and R9 cover route feasibility. Finite lookahead cannot guarantee a path at every tick through future random events and player contacts. |
| QA-12 | Readable early action and constrained seeded hazard variation instead of a fixed four-hazard cycle | **PARTIAL**. Deterministic opening variety, warning deadlines and sampled escape feasibility pass R3, R4 and R9. Human readability and difficulty progression remain unverified. |
| QA-13 | Survival time, elimination reason, rank, spectator selection and neutral draw feedback | **PASS** for standings, tie, cause, departure, selection, fallback and three browser draw fixtures. `src/presentation.js`, `src/main.js`, R3/R4, degraded, boundaries, geometry and matches. Draw fixtures inject result snapshots. No natural draws occurred in the seed batch. |

The old phase2 test titles misattribute exhaustion and both refuge tests to QA-06/07 (actually QA-11), grace to QA-08 (QA-07), next-tick input to QA-09 (QA-06), shove to QA-10 (QA-08), rotation to QA-11 (QA-12) and both quake/warning cases to QA-13 (QA-12 with QA-09 timing relevance). The old QA-12 edge/bump feedback case supports QA-07/08. The 31 baseline cases remain. The only pre-existing expectation change relative to 8a11d706 is the forced center collapse in `server/phase2.test.mjs` from `simultaneous_draw` to `arena_exhaustion_draw`. No R4–R9 change weakened or removed an inherited regression.

## Implementation and file inventory

Each row lists the files changed in that stage relative to its own parent. All paths are repository-relative. Typecheck and production build passed at every implementation gate. The large-bundle warning remains.

| Stage | Files | Regression result |
|---|---|---|
| Checkpoint | `server/game.ts`, `server/phase2.test.mjs`, `server/simulate-bots.mjs`, `src/hazards.js`, `src/main.js`, `src/solo.js`, `src/world.js`, new `server/r3.test.mjs`, `src/motion.js`, `src/presentation.js` | 31 inherited cases plus 37 R3 cases |
| R4 | `server/game.ts`, `server/index.ts`, `server/r4.test.mjs`, `server/simulate-bots.mjs`, `src/main.js`, `src/presentation.js`, `src/solo.js` | 79/79 |
| R5 | `server/browser-qa.mjs`, `src/main.js`, `src/style.css` | 79/79 |
| R6 | `server/browser-qa.mjs`, `server/index.ts`, `server/r6.test.mjs`, `src/main.js`, `src/motion.js`, `src/world.js` | 80/80 |
| R7 | `server/browser-qa.mjs`, `src/hazards.js`, `src/main.js`, `src/style.css` | 80/80 |
| R8 only | `server/animation.test.mjs`, `server/browser-qa.mjs`, `server/mango.test.mjs`, `src/character/AnimationController.js`, `src/character/clips.js`, `src/character/geometry.js`, `src/character/palette.js`, `src/character/pose.js`, `src/character/rig.js`, `src/main.js`, `src/mango.js` | 114/114 |
| R9 on both candidates | `server/browser-qa.mjs`, `server/index.ts`, `server/r9.test.mjs`, `src/main.js` | Game 85/85 in 22.99 s. Mango 119/119 in 23.05 s. Zero failures, skips, cancellations or todos. |
| Evidence on game branch | `docs/full-quality-program.md` | This report |

### R4 — physics and results

- Ten of eleven new checks initially failed. Intermediate attempts also broke the 0.5-unit shove bound and a physical jump-leg check. Seed mixing first produced only two opening types. All existing expectations were retained while correcting these failures.
- `Game.tick` counts fresh physical falls before forced removal. No survivors with at least two fresh falls produces `simultaneous_draw`. Otherwise an empty roster produces `abandoned`. Exactly one survivor wins. Multiple survivors at final support exhaustion are eliminated together with `arena_exhaustion_draw`. Multiple survivors at 240 s produce `timeout_draw` if exhaustion did not already end play. No score, grounded-time or arbitrary winner branch exists. A disconnected player remains in simulation during reconnect grace, with neutral controls. A still-alive reserved player counts as a survivor until removal.
- `leg` reuses movement for up to 18 steps of 50 ms, including moving-deck carry, air steering, wind, sweep, radius, landing and known deadlines. `escapePlan` rejects exposure on the two ticks after landing and looks for two further distinct jump destinations or an accepted center refuge. The primitive can report a physically possible jump whose landing the planner rejects. Bot plans are rechecked on divergence and hazard changes. Missing routes yield neutral input. Unknown future random collapses, collisions, and longer traps remain outside this horizon.
- Grounded contacts use common positions, stable ID ordering, symmetric corrections, up to 14 passes and 0.49 units maximum movement per player per step. Coincident start directions rotate with simulation time. Odd-sized contact groups rotate the omitted paired bump cue. Edge support is rechecked immediately. High airborne players are excluded.
- Warnings crack first, shake during the last 2 s and tilt the fracture during the last 0.6 s. The supporting top stays level. At expiry the surface loses its safe material and sinks with tilt. After 0.45 s it disappears and triggers a single splash. Late snapshots can reconstruct the pose and skip an old splash. Render time extrapolates from received elapsed time. It does not estimate the full server clock offset.
- First loss of support below the surface records ring or gap cause before drift. Recovery clears the cause. Departures remain in frozen result standings. Tied eliminations share placement. Draws suppress victory styling and winner/loser tones.
- Opening type uses seeded rotation, then constrained swaps vary later events. A first cue arrives around 12 s with four seconds until impact. The eight-event schedule regression checks repeat avoidance. A later event without valid targets may be skipped.

### R5–R7 — browser recovery, performance and presentation

- The first real WebGL restore check timed out at four seconds. The client now blocks entry on loss, restores graphics and controls on recovery, handles Back and explicit leave, and retries reconnect with a 20-second limit. Room messages are tied to the active room. R5 acceptance used local Vite with a test-only inspection hook and a real local Colyseus server.
- R6's new prediction case first reported vertical speed 0 instead of 3 at sweep activation. Prediction now applies the same sweep timing and normalized movement. Server play remains fixed at 20 Hz. Unchanged lobby and result snapshots are throttled to one per second, with immediate updates on summary changes. Trees and rocks are instanced, the tile material uses vertex colors, and body geometry is shared. The browser stress case checks six avatars, fewer than 450 average draw calls and avatar cleanup.
- R7 touch checks exposed a missing Jump accessible name and crowded portrait status. The HUD now makes room for touch controls, provides live status, labels and mute state, emphasizes warnings and overtime, and respects reduced motion for shake. Existing procedural feedback remains in place. The code-level audio tests verify unlock, mute and event classification. Human audio balance, subjective jump feel and accessibility testing remain open.

### R8 — isolated MANGO MAYHEM

The R8 worktree was created from R7 after available gates passed. The Lab README, TECHNICAL_NOTES and INTEGRATION_REQUIREMENTS under `prototype/character-lab`, its character source, tests and dependency versions were reviewed. Both use Three.js 0.171.0. No Lab stage, editor, dev server or new game dependency was imported.

- `createMango` maps idle, run, rising jump, descending fall, 180 ms landing and winner-only victory. The outer transform uses predicted local or interpolated remote pose. Phase and winner come from the authoritative snapshot. The adapter uses 90 ms crossfades and suppresses duplicate state transitions. Game movement supplies jump height and physics. The rig cannot send inputs or change the player object.
- The six server-assigned colors deterministically select palette groups. The same identity retains the same appearance on reconnect. Cross-session custom outfit persistence and a player-facing palette editor are outside the implemented mapping. No cross-device visual equivalence claim is made.
- Elimination hides the rig and the existing spectator camera follows the chosen survivor. Removal detaches and disposes resources. Construction failure returns to the placeholder. Six separate rigs, all six clips, landing and victory transition counts, immutability, rematch reset, disposal and fallback pass targeted tests. Six simultaneous Mango characters were confirmed in Chrome and inspected in a screenshot.
- Integration stays on its own branch. The R9 shared fixes were applied separately on both branches. The final game bundle is 615.19 kB minified / 161.83 kB gzip. Mango is 670.65 / 179.33 kB. Both builds warn above 500 kB.

### R9 — final verification and corrections

The final pass included fresh Node suites, real Colyseus connections, Chrome scenarios, visual inspection, typecheck, builds, whitespace checks and a comparison of both candidates against the simulated game code. The regression logs list 85 shared cases and 34 additional integration cases. The new opening tests use a second deterministic generator with multiplier 48271. Across 100 seeds they observed 25 openings of each type and replayed all 195 targeted escapes under authoritative physics. All landed alive before their deadlines. The four difficulty tests also ran 140 ticks for one example per opening kind per difficulty. Wind has no tile targets. The 16 examples and 195 routes are distinct checks.

A five-client Mango run missed at least one jump. A deterministic three-message regression then reproduced a dropped jump on the shared server, with acknowledgment 1000 and zero jumps. The former 30 ms cutoff discarded adjacent commands. The revised per-session budget allows a burst of four and replenishes one input per 30 ms. The same case now reports acknowledgment 1002, one jump and neutral movement after 800 ms. Sequenced controls expire after 350 ms of silence. The check does not apply to legacy unsequenced commands. Hidden clients clear keyboard and touch state and stop periodic sends. Both candidates subsequently passed all group sizes. The synthetic burst confirms the mechanism, though the exact packet timing of the earlier failure was not captured.

## Browser case inventory and measurements

Run `npm test`, `npm run typecheck`, `npm run build` and `npm run qa:simulate` in the relevant worktree. The browser runner uses system Google Chrome and Playwright 1.65.2 from an external local install. Set `PLAYWRIGHT_PATH` to the Playwright module directory and run `node server/browser-qa.mjs` once per scenario, setting `QA_ONLY` as below. The local run used `/private/tmp/chaos-quality-r5/node_modules/playwright`. Ensure the temporary screenshot directory `/private/tmp/chaos-quality-r5` exists. The native-focus check uses a fresh temporary profile and accepts `CHROME_PATH`. Browsers ran against local development assets. The production bundles were built separately.

| QA_ONLY | Automated checks and outcomes |
|---|---|
| unset | Graphics failure, blocked buttons, real WEBGL_lose_context loss/restore, Back, solo re-entry, leave. Passed. |
| matches | Separate Chrome contexts in one browser process, sizes 2, 3, 4, 5 and 6. Concurrent movement and jumps, authoritative jump sequence for everyone, eliminations, all clients agree on host win and standing count, rematch countdown, host exit and remaining roster. Passed on both. |
| network | Offline plus socket close twice. Two successful session-preserving returns, zero unexpected final failures. One sustained interruption reached the expected timeout and removal, followed by reload. The Node multiplayer test separately rejects expired reconnect and verifies host reassignment. |
| degraded | Three real browser pages. Delay alternating 125 and 175 ms on outbound game input, every fifth message discarded (4/20). In R5 the sampled keydown-to-avatar-change was 9.2 ms and keydown-to-observed-server-position was 242.2 ms. R9 measured 11.0 and 227.8 ms respectively on the placeholder, 11.2 and 227.0 ms with Mango. Spectator selected a target and saw three standings. |
| cycles | Two simultaneous rooms, three rounds per room including rematches. Both disposed. |
| mobile | Chrome touch emulation at 390×844 and 844×390. Tap to jump, authoritative jump counter, bounds of phase/Leave/Jump/stick, Jump label and exit. Screenshots reviewed. |
| stress | Six real contexts at 720×540, first page sampled by requestAnimationFrame, Three renderer stats and Chrome performance counters. Default 6.5 s and longer `SAMPLE_MS=65000`. See measurements below. |
| boundaries | Four clients. A bump was replicated to a separate observer. An eliminated spectator chose a target, then switched when the target left. Warning and disappearance screenshots reviewed. Splash flag and hidden mesh checked, a client refreshed, four final rows retained. |
| collapse | Three clients observed a warning. One went offline through disappearance and rejoined with its original session. All saw sink before disappearance, with the tile hidden on return. The first game run showed 151.7 ms sink skew and 165.4 ms disappearance skew. An isolated repeat showed 68.8 and 85.0 ms. Mango showed 87.9 and 103.9 ms. Durations were 450.1–467.3 ms. Skew compares browser frame timestamps across pages and includes scheduling. No tolerance was specified. |
| geometry | 23 checks on actual Three mesh bounds, clipping uniforms, scaled ring and collision support. Three injected draw snapshots also produced distinct text, DRAW, no win class and no victory/defeat/elimination audio calls. |
| background | Chrome's default tab focus was used through Playwright CDP with no default focus override. Real tab switch yielded hidden then visible, same session and zero movement while hidden and after return. |
| burst | Server receives three inputs in quick succession, jump in the middle. One jump, latest sequence acknowledged, and no movement after silence. |

**Measurement scope.** The latency probe checks browser animation frames for the first changed local avatar transform and replicated server coordinate. It does not measure physical input hardware, scanout or a latency distribution. Jitter and loss are injected at the application layer on the outbound stream. No carrier, bidirectional packet shaper or real mobile radio was tested. The geometry sample measured tile half-width/depth 1, deck half-width 1.450000048, half-depth 0.649999976, top-plane errors below 0.000000025 and ring radius 10.948666667 matching the snapshot. Checks probe both sides of each edge and inspect shader clipping. The ring's decorative stroke has thickness. The shader clips the actual floor at the authoritative snapshot radius.

**Failures retained.** In overlapping high-load runs, Mango timed out clicking Start for four clients after two and three passed. The simultaneous placeholder run averaged 25.67 ms, peaked at 233.4 ms and timed out leaving. An isolated Mango retry passed through four, then timed out confirming all jumps for five. R9 corrected the reproducible burst issue. The final match runs passed 2–6. After R9 corrections Mango also passed degraded, geometry, background, burst and boundaries. Earlier background probes could not observe a hidden event with Playwright's forced focus, a temporary harness used an unsuitable page context, and forced freeze lost the probe variable. The final check uses actual tab switches. Forced OS suspension remains unverified. Successful runs reported no uncaught page exceptions or shader validation errors in the runner. Expected network console failures during offline periods and general console noise were not counted as page exceptions.

## Performance

Apple M1 host, local Chrome, first page of six measured. Figures describe sampled frames, JS heap bytes, renderer resource counts and CDP task time. They do not measure total system CPU, GPU time or process memory. Browser throttling, software rendering and concurrent local work can affect results.

| Sample | Frames | Mean ms | Max ms | Mean calls | Geometries / textures | Heap start → end | Task s / wall s | Listeners |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Placeholder before R6 | 352 | 18.48 | 33.5 | 832 | 109 / 6 | 12,660,520 → 18,827,204 | 0.919 / 6.58 | 66 → 66 |
| Optimized placeholder | 391 | 16.64 | 16.8 | 221 | 14 / 6 | 10,324,892 → 13,822,496 | 0.665 / 6.59 | 67 → 67 |
| Mango R8 | 374 | 17.41 | 33.5 | 245 | 133 / 6 | 11,776,552 → 12,222,660 | 0.639 / 6.54 | 63 → 63 |
| Placeholder longer run | 3,825 | 16.99 | 433.3 | 218.69 | 37 / 6 | 12,138,784 → 9,661,576 | 7.501 / 65.35 | 67 → 63 |
| Mango longer run | 3,439 | 18.90 | 133.3 | 236.98 | 163 / 6 | 13,470,248 → 12,563,748 | 7.708 / 65.10 | 64 → 64 |

The short samples show 611 fewer calls after R6 and an additional 24 with Mango. Mango's emulated portrait solo sample measured 241 frames, 16.63 ms average, 16.8 ms maximum, 175 calls at the sample end and 29,805,274 bytes of JS heap. Neither the short samples nor the longer runs prove steady 60 FPS, thermal stability, leak freedom or physical iPhone performance. The long placeholder peak warrants profiling. A multi-hour soak, exact MacBook Air hardware acceptance and physical iPhone measurements are outstanding.

## Seeded simulation results

The program ran `server/simulate-bots.mjs` with seeds 1–100 in each difficulty and strategy combination. Four batches covered 1–25, 26–50, 51–75 and 76–100, each with 16 groups. Each simulation used the 20 Hz game, three bots and one scripted agent. R9 rechecked the four batch summaries and verified identical `server/game.ts`, `src/solo.js` and `server/simulate-bots.mjs` on both final branches against R4. These are one set of 1,600 runs, reused for identical simulation code. The online transport and renderer are outside the simulation.

Agent and bot wins partition last-survivor wins. Physics, exhaustion and timeout are distinct draws. Other means unclassified. Failed means a run that did not finish. A non-finishing seed would have aborted its batch.

| Difficulty | Strategy | Runs | Agent | Bot | Last survivor | Physics | Exhaustion | Timeout | Abandoned | Other | Score | Failed |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Easy | idle | 100 | 0 | 100 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Easy | cautious | 100 | 74 | 26 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Easy | roamer | 100 | 22 | 78 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Easy | aggressive | 100 | 32 | 68 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Normal | idle | 100 | 0 | 100 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Normal | cautious | 100 | 79 | 21 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Normal | roamer | 100 | 22 | 78 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Normal | aggressive | 100 | 30 | 70 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hard | idle | 100 | 0 | 100 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hard | cautious | 100 | 80 | 20 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hard | roamer | 100 | 30 | 70 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hard | aggressive | 100 | 25 | 75 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| INSANE | idle | 100 | 0 | 100 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| INSANE | cautious | 100 | 76 | 24 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| INSANE | roamer | 100 | 26 | 74 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| INSANE | aggressive | 100 | 30 | 70 | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **All** | | **1600** | **526** | **1074** | **1600** | **0** | **0** | **0** | **0** | **0** | **0** | **0** |

The separate deterministic regressions exercise draw and abandonment branches that the sampled seeds never reached. Cautious agent wins were 74, 79, 80 and 76 in difficulty order. Increasing difficulty did not consistently reduce agent success. The batch establishes classification and completion for those seeds. It gives no evidence of human balance or perceived fairness.

## Defensive controls and outstanding security scope

The functional review covered existing trust boundaries and normal client behavior. The server associates inputs with a session, normalizes finite vectors, checks jump and sequence types, owns motion and results, gates start on the host and readiness, limits rooms to six clients and owns reconnection expiry. Names are trimmed and truncated to 16 characters, room codes are format-checked, and standings use text nodes. The game loop applies bounded movement and contact passes. Client errors and reconnection timeout return to a recoverable menu. Existing tests cover input normalization, capacity, start, winner authority, expiry, cancellation and room cleanup. R9 adds the burst and stale-command controls described above.

**BLOCKED — independent security sign-off.** No dependency vulnerability scan, secret discovery, offensive testing, resource-exhaustion testing or vulnerability discovery was performed. No security clearance is implied by the functional tests. No production service, secret store or live configuration was accessed. Dependency versions and production configuration were unchanged. A formal review of dependency exposure, WebSocket controls, authorization, error paths, resource limits, secrets and production settings remains outstanding.

## Remaining release gates

1. Obtain independent gameplay and code review, especially finite route horizons, reconnect eligibility, performance spikes and the difficulty curve. Repeat collapse checks across clients with asymmetric delay, late join/reconnect timing and missing warnings.
2. Run physical iPhone and target MacBook Air acceptance, a long soak with rematches and reconnects, and real network impairment and OS background/resume checks. Profile frame-time spikes and GPU resource use before a sustained 60 FPS claim.
3. Complete human play, accessibility, audio and hazard-readability evaluation. Confirm palette and customization requirements across new identities. Recover the historical QA-02 and QA-04 definitions.
4. Complete independent security review. Keep Mango isolated pending acceptance. No release, merge, production or infrastructure action is approved by this report.

## Regression inventory

The following names come from the final Node test runs. The R3 tests were already in the incoming worktree. R4, R6 and R9 add 17 shared cases. The last two files contain 34 integration-only cases. The browser cases above are separate from Node counts.

### `server/r3.test.mjs` (37)

- `QA-06 local motion precedes server tick under 150ms one-way delay`
- `QA-06 jitter and stale snapshots preserve remote interpolation and replay`
- `QA-06 dropped packet retires on later acknowledgment`
- `QA-06 reconnect rebuilds sequence from authority and discards stale motion`
- `QA-07 tile recovery after 50ms`
- `QA-07 tile recovery after 100ms`
- `QA-07 tile recovery after 150ms`
- `QA-07 hole recovery after 50ms`
- `QA-07 hole recovery after 100ms`
- `QA-07 hole recovery after 150ms`
- `QA-07 ring recovery after 50ms`
- `QA-07 ring recovery after 100ms`
- `QA-07 ring recovery after 150ms`
- `QA-07 bridge recovery after 50ms`
- `QA-07 bridge recovery after 100ms`
- `QA-07 bridge recovery after 150ms`
- `QA-08 2 players grounded and airborne`
- `QA-08 3 players grounded and airborne`
- `QA-08 4 players grounded and airborne`
- `QA-08 5 players grounded and airborne`
- `QA-08 6 players grounded and airborne`
- `QA-08 edge shove immediately clears ground support`
- `QA-09 shared deadline orders shake, tilt, sink and disappearance`
- `QA-10 exact bridge, tile and ring edges`
- `QA-11 rejects expired, descending and stranded routes and stops bots`
- `QA-12 100 seeds vary schedules with four seconds before first impact`
- `QA-13 ties share placement and individual survival times`
- `QA-11 same-step physics takes precedence over exhaustion only for actual falls`
- `QA-11 future ring, center schedule, sweep and gust affect routes`
- `QA-12 four-second opening warnings allow actual escape from each targeted tile inside the ring`
- `QA-06 first 16ms render moves without sending input or advancing authority`
- `QA-08 all 2 grounded players in persistent contact`
- `QA-08 all 3 grounded players in persistent contact`
- `QA-08 all 4 grounded players in persistent contact`
- `QA-08 all 5 grounded players in persistent contact`
- `QA-08 all 6 grounded players in persistent contact`
- `QA-11 execute planned jump against authoritative wind over a gap`

### `server/r4.test.mjs` (11)

- `QA-11 empty and single-fall rosters are abandoned`
- `QA-11 rotating center, returning island pair and expiring exit rejected`
- `QA-11 jump launch follows moving deck carry`
- `QA-08 order invariant crowd separation 2`
- `QA-08 order invariant crowd separation 3`
- `QA-08 order invariant crowd separation 4`
- `QA-08 order invariant crowd separation 5`
- `QA-08 order invariant crowd separation 6`
- `QA-09 missing gone packet advances warning to submerged pose`
- `QA-13 elimination cause persists through drift and result departures`
- `QA-12 four repeatable opening types with weakly mixed seeds`

### `server/r6.test.mjs` (1)

- `QA-06 prediction crosses activation of the rotating bar`

### `server/r9.test.mjs` (5)

- `QA-12 replay every opening target under authoritative physics across 100 seeds`
- `QA-12 Easy opening responses across all four kinds`
- `QA-12 Normal opening responses across all four kinds`
- `QA-12 Hard opening responses across all four kinds`
- `QA-12 INSANE opening responses across all four kinds`

### `server/animation.test.mjs` (32)

- `palette: every custom group offers six distinct swatches`
- `palette: buildPalette resolves defaults, custom picks and derived slots`
- `palette: every swatch keeps the face readable against fixed mouth/eye colours`
- `palette: randomChoices is valid and avoids clashing neighbours`
- `palette: describeChoices mentions every slot`
- `pose: lerpPose takes the shortest path around for yaw only`
- `pose: copyPose / resetPose touch every key`
- `pose: helpers`
- `clips: registry metadata is complete`
- `clips: every clip stays finite and sane over dense sampling`
- `clips: looping clips are seamless at the wrap point`
- `clips: jump rides a ballistic arc and lands back on the floor`
- `clips: landing drops in, squashes hard, recovers`
- `clips: fall hovers at FALL_HEIGHT; victory spins a full turn and fires confetti`
- `clips: run is a symmetric two-step cycle with alternating limbs`
- `clips: countEventCrossings handles loops, wraps and one-shots`
- `clips: easeInOutCubic is a monotone 0..1 mapping`
- `controller: fade constants and storyboard cover every clip`
- `controller: starts in idle at t=0 and outputs finite values for 5 seconds`
- `controller: play switches clips with per-clip fade and notifies the UI`
- `controller: crossfade is continuous for every ordered clip pair`
- `controller: interrupting mid-fade continues smoothly from the mixed pose`
- `controller: one-shot clips auto-return to idle only when chained`
- `controller: jump events fire once at launch and landing`
- `controller: exactly one land event per landing across jump and landing clips`
- `controller: pause stops the clock, speed scales it, reset returns to idle`
- `controller: auto demo walks the whole storyboard and returns to idle`
- `controller: stopping a demo mid-flight lands back in idle`
- `controller: debugAt freezes one pose, clearDebug resumes idle`
- `controller: clearDebug from a frozen idle pose restarts the idle clock`
- `controller: idle blinks keep eyes open within limits`
- `controller: deterministic under a seeded rng`

### `server/mango.test.mjs` (2)

- `six independent palettes, single land and victory transitions, reset and disposal`
- `failed rig falls back`
