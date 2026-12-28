# R15 FRACTURE · Doti review

Draft [PR #3](https://github.com/AmirMehrdadi/CHAOS-ISLAND/pull/3). Gameplay commit 79d6c4744b3515e145a7aed3aaaf49e194d81e8c, based on 157603af8ee0375e0465ab24cb8e50f1560821dd. Lock SHA-256 487cee0b784bab859c4a57b56a709d30df5e5e5b1f1d020634b3d8265a562882. No dependency, lock, workflow, hosting or deployment changes.

## How to play

One island. Leave cracks before support disappears. The opening cape crosses the spawn lanes at 6s, with four seconds to get off. Other fronts fire at 19/32/44s. Each new nonfinal fracture must pass the cumulative route guard. The two-jump planner cannot guarantee safety against rivals, unknown future events or voluntary inputs. The bridge is temporary. Different bot roles reverse their approach banks and prefer different radii. They use ordinary directional, jump and shove inputs.

The amber projection announces the rotating bar. Jump or sidestep the red strip. An actual grounded crossing applies horizontal velocity along the signed normal, decay, steering and a rising arc. The early standing displacement is about 2.6 units, the late displacement about 3.2 units. Direction, launch sequence and time come from the authoritative simulation. Jumping early and landing before impact still leaves you vulnerable. Airborne status and a contact guard prevent stacking. Steering into safe ground can save a hit. Remaining shove drift can carry into the launch. The planner, local replay, room and Solo use the same movement step. Only a sole survivor wins. Simultaneous falls, exhaustion and time limits are separate draws.

## Fixed ordinary-input comparison

R14 rows are the attached independent 96-round JSON. R15 uses the same difficulty/style/seed keys, Park–Miller map RNG, player order, input cadence and ordinary directional, jump and shove decisions. The supplied bot labels are retained in the controller. Reproduce with `node --import tsx server/r15-cohort.mjs > /tmp/rounds.json`. This small comparison is separate from the CI strategy matrix. Each row is eight matches unless marked as the whole cohort. P95 is nearest rank. First is mean time to first elimination. Bots are average surviving bots per initial round at each checkpoint. A round already finished contributes zero active bots. Inner is mean per-round fraction of alive bot samples inside radius 4. Ninety-second sampling stops at match end. Wait counts zero for winners. Hits are simulated human shove contacts. These are input scripts, not human ratings.

| Level and style | n | min / mean / median / p95 / max (s) | <100 / <120 count | first (s) | bots 30 / 60 / 90 | inner 30 / 90 % | human wins | wait (s) | hits |
|---|---:|---|---|---:|---|---|---:|---:|---:|
| R14 archive | 96 | 138.9 / 142.0 / 142.0 / 143.2 / 143.4 | 0/0 | 80.3 | 3.00 / — / 2.99 | 77.2 / 82.1 | 31 | 59.9 | 180 |
| Easy idle | 8 | 141.1 / 141.2 / 141.1 / 141.3 / 141.3 | 0/0 | 60.8 | 3.00 / — / 3.00 | 11.3 / 30.9 | 0 | 80.4 | 0 |
| Easy chase | 8 | 141.1 / 141.2 / 141.1 / 141.3 / 141.3 | 0/0 | 32.0 | 3.00 / — / 3.00 | 16.0 / 32.6 | 0 | 109.2 | 71 |
| Easy cautious | 8 | 138.9 / 141.3 / 141.4 / 143.1 / 143.1 | 0/0 | 128.3 | 3.00 / — / 2.88 | 11.3 / 30.6 | 8 | 0.0 | 0 |
| Normal idle | 8 | 141.3 / 141.4 / 141.3 / 142.1 / 142.1 | 0/0 | 23.0 | 3.00 / — / 3.00 | 95.6 / 97.5 | 0 | 118.5 | 0 |
| Normal chase | 8 | 141.3 / 141.4 / 141.3 / 142.1 / 142.1 | 0/0 | 66.4 | 3.00 / — / 3.00 | 99.0 / 98.3 | 0 | 75.0 | 37 |
| Normal cautious | 8 | 140.9 / 142.6 / 143.0 / 143.3 / 143.3 | 0/0 | 135.7 | 3.00 / — / 3.00 | 99.3 / 98.9 | 7 | 1.8 | 0 |
| Hard idle | 8 | 142.0 / 142.0 / 142.0 / 142.0 / 142.0 | 0/0 | 44.1 | 3.00 / — / 3.00 | 98.0 / 98.7 | 0 | 97.9 | 0 |
| Hard chase | 8 | 142.0 / 142.0 / 142.0 / 142.0 / 142.0 | 0/0 | 81.6 | 3.00 / — / 3.00 | 99.7 / 99.7 | 0 | 60.4 | 30 |
| Hard cautious | 8 | 141.9 / 142.6 / 142.6 / 143.2 / 143.2 | 0/0 | 141.0 | 3.00 / — / 3.00 | 100.0 / 99.8 | 8 | 0.0 | 0 |
| INSANE idle | 8 | 142.1 / 142.7 / 142.9 / 142.9 / 142.9 | 0/0 | 38.5 | 3.00 / — / 3.00 | 96.4 / 98.5 | 0 | 104.2 | 0 |
| INSANE chase | 8 | 142.1 / 142.7 / 142.9 / 142.9 / 142.9 | 0/0 | 70.8 | 3.00 / — / 3.00 | 99.9 / 99.7 | 0 | 71.9 | 42 |
| INSANE cautious | 8 | 141.7 / 142.9 / 143.1 / 143.4 / 143.4 | 0/0 | 141.5 | 3.00 / — / 3.00 | 99.8 / 99.9 | 8 | 0.0 | 0 |
| R15 measured | 96 | 48.0 / 87.0 / 94.5 / 94.6 / 94.6 | 96/96 | 28.7 | 2.89 / 2.59 / 1.92 | 31.5 / 63.1 | 3 | 55.9 | 24 |
| Easy idle | 8 | 60.1 / 70.0 / 67.5 / 80.5 / 80.5 | 8/8 | 33.4 | 3.00 / 2.62 / 0.00 | 15.8 / 48.0 | 0 | 36.6 | 0 |
| Easy chase | 8 | 48.0 / 65.8 / 62.8 / 80.2 / 80.2 | 8/8 | 11.3 | 2.00 / 1.00 / 0.00 | 15.8 / 40.6 | 0 | 54.4 | 24 |
| Easy cautious | 8 | 62.2 / 71.6 / 69.3 / 80.5 / 80.5 | 8/8 | 51.4 | 3.00 / 2.62 / 0.00 | 15.7 / 47.6 | 3 | 11.4 | 0 |
| Normal idle | 8 | 60.3 / 90.1 / 94.5 / 94.5 / 94.5 | 8/8 | 10.7 | 2.88 / 2.62 / 2.25 | 27.7 / 64.4 | 0 | 79.4 | 0 |
| Normal chase | 8 | 60.3 / 90.1 / 94.5 / 94.5 / 94.5 | 8/8 | 10.7 | 2.88 / 2.62 / 2.25 | 27.9 / 64.5 | 0 | 79.4 | 0 |
| Normal cautious | 8 | 67.6 / 91.0 / 94.5 / 94.5 / 94.5 | 8/8 | 55.0 | 2.88 / 2.75 / 2.38 | 29.9 / 67.2 | 0 | 21.1 | 0 |
| Hard idle | 8 | 93.2 / 94.3 / 94.5 / 94.5 / 94.5 | 8/8 | 10.7 | 3.00 / 3.00 / 2.88 | 39.0 / 69.1 | 0 | 83.7 | 0 |
| Hard chase | 8 | 93.2 / 94.3 / 94.5 / 94.5 / 94.5 | 8/8 | 10.0 | 3.00 / 3.00 / 2.88 | 37.9 / 68.7 | 0 | 84.4 | 0 |
| Hard cautious | 8 | 93.2 / 94.2 / 94.5 / 94.5 / 94.5 | 8/8 | 63.9 | 3.00 / 2.88 / 2.50 | 43.9 / 70.1 | 0 | 27.0 | 0 |
| INSANE idle | 8 | 94.0 / 94.5 / 94.6 / 94.6 / 94.6 | 8/8 | 25.4 | 3.00 / 2.62 / 2.62 | 35.8 / 70.1 | 0 | 69.1 | 0 |
| INSANE chase | 8 | 93.4 / 94.4 / 94.6 / 94.6 / 94.6 | 8/8 | 10.2 | 3.00 / 2.62 / 2.62 | 40.0 / 71.3 | 0 | 84.2 | 0 |
| INSANE cautious | 8 | 93.4 / 94.2 / 94.6 / 94.6 / 94.6 | 8/8 | 51.6 | 3.00 / 2.75 / 2.62 | 49.1 / 76.1 | 0 | 39.7 | 0 |

### R14 archive

- cautious won 31/32. Human causes: {'Survived': 31, 'Shoved off': 1}.
- chase won 0/32. Human causes: {'Fell through gap': 31, 'Outside ring': 1}.
- idle won 0/32. Human causes: {'Outside ring': 18, 'Fell through gap': 5, 'Shoved off': 9}.

Outcomes: {'last_survivor': 96}. Three bots still active at 90s: 95/96. Cape proximity: 0 observed bot ticks. Total successful bot shove contacts: 3499.


### R15 measured

- cautious won 3/32. Human causes: {'Survived': 3, 'Bumped off': 5, 'Shoved off': 10, 'Swept off': 12, 'Fell through gap': 2}.
- chase won 0/32. Human causes: {'Fell through gap': 32}.
- idle won 0/32. Human causes: {'Fell through gap': 21, 'Shoved off': 3, 'Bumped off': 6, 'Outside ring': 2}.

Outcomes: {'last_survivor': 96}. Three bots still active at 90s: 46/96. Cape proximity: 624 observed bot ticks. Total successful bot shove contacts: 1192.

### What fell short

92/96 rounds were in the 60–100s band, including 60/64 of the two active styles. All 96 had a last survivor. No timeout, abandonment, simultaneous draw, arena exhaustion, unknown result or score victory occurred. The 102s timeout and 96s last tile deadline mean the early shares cannot establish gameplay quality on their own. First deaths, causes and occupancy matter more here. The sweep registered 265 launches, associated with 175 sweep losses across all actors. Other causes were gap 58, crowd 28, shove 23 and ring 4. The human controllers attempted 120 shoves with 24 hits. R14 had no dedicated authoritative bar counter. A hit can precede a later unrelated fall.

Chase still won zero rounds. The cautious controller only won on Easy. The fraction with every bot alive at 90s dropped from 95/96 to 46/96. Hard lobbies still cluster close to the power bar. Mean remaining time after a controller loss was 57.7s. Solo retry gives an immediate choice at elimination but does not reduce waits for people who choose to watch. These are material limitations. The bot controller was briefly reordered during local graphics work. Its original measured priority was restored before the build. The cohort covers these three controllers only. It cannot characterize all tactics or guarantee CI.

## Verification ledger

- The focused selection passed 19/22 initially. Three failures exposed a planner field name collision and the first-step launch threshold. Route metadata already contained launchX for takeoff. Only a real airborne impulse may contribute that velocity. All three failed cases passed their targeted repair check, including the 100-seed opening escape fixture. The remaining 19 were not redundantly rerun. TypeScript no-emit passed. No inherited case was removed. R3 checks a four-second difference within 1e-9 seconds. Phase tests now use the new schedule. Contact checks measure signed velocity, actual displacement, jump evasion and recovery instead of the prior instantaneous .55-unit nudge.
- Two controller-start checks used one seed in Normal for cautious and duelist, with ordinary input. Local menu 463.7ms and play 5014.8ms from navigation including clicks, countdown and cue in a 10 Mbps/50ms production smoke. No external requests or page errors in the startup log. An initial entry attempt exposed an initialization-order bug when preview drew before the new retry controls existed. Fixed before the successful smoke. Corrected Vite artifact measured 678.15 kB JS (186.61 kB gzip) and 18.97 kB CSS (5.14 kB gzip), with the inherited chunk advisory.
- Built Chrome Solo: Sound pointer click returned arena focus. W, shove cooldown and Space were exercised. Canvas CSS/backing pairs 390×738/390×738, 844×331/844×331, 1280×694/1280×694 on touch-emulated viewports. An actual controlled death in a gap led to a new Solo countdown and resumed play. The retry did not grow history. Two local browser contexts used AMIR twice, started via Ready, agreed on standings, each saw one different YOU identity, voted rematch and left. The host screenshot shows the winner on the podium. The bar screenshots show the warning and strike scene, not proof of a hit on the local person.
- The production smoke still requires a ticking clock and the independent first crack, external-request and page-error assertions. Optional R15_CAPTURE adds local evidence, retry and private two-client checks. Off-origin public endpoints are never needed. The extended browser runner adds specific assertions for name input, menu focus, post-audio movement and shove, duplicate results, compact degraded network status and repeated history. That runner, reconnect/loss matrix, Safari and thermal testing remain unverified on this branch. Existing Actions own the full inherited suite and 2,000 rounds. No independent dependency gate was changed. No score, approval, launch, public invite or release.

## Owner session

Open the Mac loopback preview in two independent Chrome profiles. Enter the same name twice and start a private room. Click Sound, then move with W, aim and press E, jump with Space. Test a rotor contact over turf, another at an edge, then jump before the red line arrives. Challenge a rival at the bank and compare the reported reason. Die early in Solo, choose Retry, then repeat and watch. In online play test host exit, rematch and return to menu.

For the human review play at least three short rounds with 2–6 friends. Record 0–10 fun, impact and clarity plus whether each player freely requested a rematch. Doti and owner review are separate from CI. No rating is inferred. If the owner still scores actual play under 70, discuss design choice instead of another broad iteration.

### Sample limitations

The first production smoke attempt stopped at the Solo menu. The production runner used its unmodified start condition and opening cue after the source-order fix. No second match matrix was run locally. Network status was checked in source and the inherited Playwright fixtures, but the latency/loss browser matrix was not executed in this pass. The Solo elimination capture is from a fall through the fracture before the bar. No bar impact clip or human score is claimed.

The initial solo selection also uses a two-second countdown. When testing compact touch sizes, check retry placement, sound, shove and thumb reach on actual Safari. R14 independent results for history, name, menu focus and latency indicator are tracked separately from device acceptance.
