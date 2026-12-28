# R14 private review evidence

Draft PR [3](https://github.com/AmirMehrdadi/CHAOS-ISLAND/pull/3). Code checkpoints 6b162e6 and fa34072. The PR head includes the accompanying documentation. No production change. Status describes evidence on this candidate. Historical passes in [the quality program](full-quality-program.md) remain historical.

## Source and gate

Base `0a8216016fe2e8e1cfe3d634738596459f5cb649`. Reviewed against the master directive, R13 independent audit, its captures and the original QA register. No lock or workflow diff. SHA-256 `487cee0b784bab859c4a57b56a709d30df5e5e5b1f1d020634b3d8265a562882`. The external review remains separate. Deployment is disabled for this PR. No production, other worktree or repository-settings changes.

## Acceptance matrix

The original Persian titles below retain the register numbering. The original review remains the source for full acceptance criteria. PARTIAL means limited direct evidence or inherited coverage. BLOCKED means a required external condition has not been exercised. No independent score has been assigned.

| Original register item | Status | Change or observation | Outstanding |
|---|---|---|---|
| QA-01 — لابی ظاهراً فعال ولی هیچ دکمه‌ای کار نمی‌کند اگر WebGL ایجاد نشود | PARTIAL | R13 lobby initialization and a later shore reference were separate risks. The built menu entered Solo. A late preview caught the latter before push. Fixed and covered by the scene buffer case. | Recheck WebGL disabled, context loss and restore, including Quick Play, on the candidate. |
| QA-02 — Hard و INSANE پایان جذاب ندارند | PARTIAL | R13 had zero early finishes. R14 changes event gaps, retreat pace, bar offset and bot counters. Timing order, radial monotonicity and two final-bar fixtures held. One Solo winner at 141.3s. | CI distribution and human Hard/INSANE decisions. A single late finish cannot demonstrate variety. |
| QA-03 — هیچ مسیر خروج، بازگشت یا تغییر Mode پس از شروع وجود ندارد | PARTIAL | Production Solo reached results and rematch countdown. Explicit leave, reset, history and back remain. | Check all phases and 20 mode switches including reconnect. The extended smoke did not print a final leave confirmation. |
| QA-04 — بن‌بست Rematch پس از ترک دوست | PARTIAL | Local host created a room, five clients joined and readied. All saw play. Existing vote and host transfer logic retained. | Departure in vote/countdown, 3→2→1, host loss, expiration and rejoin need the inherited room cases and two devices. |
| QA-05 — تعامل با اتصال اینترنت ناپایدار کامل نیست | BLOCKED | Loopback creation and join exercised. Client keeps the reservation, retry and stale-attempt guards. | Real origin, double-create, host loss and 5/20/30s outages, including failed restore. |
| QA-06 — حرکت آنلاین تأخیر ذاتی دارد | PARTIAL | Shared simulation and prediction use the same drifting sweep and future zone. Client movement, ordinary SDK input and snapshots seen. | RTT 30/150/250 ms with 1/3% loss, correction error and agreement at elimination. |
| QA-07 — عبور از لبه بسیار تنبیهی است / امکان بازیابی ندارد | PARTIAL | Jump input in Solo. Existing bounded edge grace, buffers and recovery cue retained. | Repeat tile, hole, ring and moving deck edge landings on the new coast. |
| QA-08 — بازیکنان عملاً از داخل هم عبور می‌کنند | PARTIAL | Commit, cooldown, contact, jump evasion and paired strikes covered. One six-client host sample. Instanced bodies, local marker, separated labels and reduced final visual scale. | Crowded six-view play, guard readability, crowd separation and control on phones. |
| QA-09 — سقوط جزیره به اندازهٔ وعده طرح اصلی نمایشی نیست | PARTIAL | Cape warning and three connected x=6 supports tested through their shared deadline. Four cells scheduled subject to route guard. Production and preview captures show warning and loss. | Independent ten-second clip, low graphics on mobile and delayed-client timing tolerance. |
| QA-10 — هندسهٔ زون، tile و collision دقیقاً یکسان نیست | PARTIAL | Instanced tops transform before radial discard. Coves remove server support. Spawn spokes, two holes and grounded cape tested. Cliff skirt and submerged talus are decoration. | Full edge sweep, bridge seam, shrink visibility and novice recognition ≥90%. The ring bounds the zone, not every interior hole. |
| QA-11 — بعضی مسیرهای فرار ممکن است غیرقابل عبور شوند | PARTIAL | Opening replay, bridge deadline, sole stepping stone and drift/landing checks. Contact and planner use the same angular and lateral functions. | Two further footholds are finite lookahead. Unknown events, opponents and later voluntary inputs can invalidate a route. Full matrix pending. |
| QA-12 — تکرارپذیری رویدادها و شروع کند | PARTIAL | First cue, four-second warnings, connected cape and variable seeded spacing. Inherited 100-seed opening replay and focused controller responses. | Human comprehension in 15s, voluntary rematch ≥70%, 12–20 testers, distinct rounds and active strategy distribution. |
| QA-13 — نتیجه مسابقه برای تماشاگر و بازیکن کم‌اطلاعات است | PARTIAL | Production spectator, cause, named winner, elapsed times, rank and countdown after Rematch. HUD tracks watched avatar. Explicit shove vs crowd support loss. | Repeat shared results and actual simultaneous, exhaustion and timeout draws across independent clients. |
| QA-14 — آموزش و اولین تجربه ضعیف | PARTIAL | Guide captured. Quick Play, graphics and motion settings, three-step keyboard/touch guide, skip and reopen. | Uncoached comprehension for ≥90% of new players in under 15s. |
| QA-15 — کلید Space در منو هم دزدیده می‌شود | PARTIAL | Name entry, start and in-round movement and shove exercised. Key handlers respect focused controls. | Repeat keyboard-only Tab/Space, menu editing, E, escape and rematch. |
| QA-16 — کنترل لمسی و Safe Area نیاز به کار دارد | PARTIAL | Measured canvas and HUD at four sizes. Smoke checked visible touch targets and no horizontal overflow. Projection regression includes full support. | Physical safe areas, stick plus jump/shove, pointer cancellation and rotation during a duel. |
| QA-17 — دسترسی‌پذیری و کاهش حرکت ناقص | PARTIAL | Contextual focus, quiet numeric countdown, user and system motion reduction, text prompts, visible focus and local effects. | Independent accessibility, screen reader, keyboard, contrast and motion review. |
| QA-18 — خطر افت FPS موبایل و مصرف بی‌دلیل منابع | PARTIAL | Auto/High/Low sampled. Early six-player local trace and Solo sample below. Persistent terrain and body batches, no continuous idle lobby draw. | Real Apple silicon, sustained iPhone Safari and 20-minute thermal runs. Include high-DPR six-player frame spikes. |
| QA-19 — دارایی‌ها و وابستگی‌های خارجی نیاز به کنترل دارند | PARTIAL | Production entry under Chrome throttling. External requests blocked. Bundle and entry timings recorded below. No new dependencies or remote art. | First controllable input from cold cache on actual devices, separately from countdown. |
| QA-20 — QA قبل از انتشار در pipeline قفل نشده | BLOCKED | No tracked gate or lock changes. Existing PR workflow checks typecheck, tests, seed matrix, build and entry. Release approval remains separate. | Exact head CI, independent lock assessment and owner approval required. No gate was bypassed. |

## What changed and what was measured

| Source | Finding | R14 response |
|---|---|---|
| R13 independent audit, baseline browser rerun | Landscape 844×282 displayed 844×170. Portrait 390×736 displayed 390×595. Desktop 1280×684 displayed 1280×540. | One flex canvas below the HUD. ResizeObserver measures its rectangle. Perspective and render buffer use that rectangle. The full support circle is included independently of foliage. |
| R13 review ZIP and R14 engine frames | Detached palms, pale squares, blank sea, tiny controls, overlapping labels. | Procedural Sunbird gate, groves, layered rock walls, two open inlets, turf and beach shader, tide and foam. Safe tops match support. Inspection still shows square interior voids and a circular shrinking limit. Close avatars can occlude each other. The tracked player gets the first label lane. |
| Server code and focused cases | The old sweep always crossed the origin. Shove cooldown alone could not distinguish a miss. | Shared drifting sweep and ring forecasts, seeded event gaps, four-second cape warning at 6s, landing-aware dodges, committed aim, hits, aerial dodge, guard and cooldown. No timer or combat points decide a winner. |
| R13 audit only | 1,595 sole survivors, five exhaustion draws. 0/1,600 before 120s. Mean 142.29s. | R14 keeps the four historical controls and adds an ordinary-input duelist. The 15% early-finish target is **unverified**. This branch has no local 2,000-round outcome claim. Compare like strategies and seeds in the Actions JSON. |
| R13 independent observation | Browser launch, friends, leave and rematch worked. Software sample about 158–170 calls. | Original lifecycle retained. Private link is built from path and room code. No reconnect token enters the invitation. Existing room admission and input validation remain server-owned. This is not an independent security assessment. |

## Direct local evidence

- Focused cases selected in r3, r9, r10 and r13 (19 passing in the filtered run). All seven new cases in server/r14.test.mjs passed across focused invocations. The timing test exposed a brief outward reversal during development and the new monotonicity check guards the corrected curve. The inherited planner replay covers 100 opening seeds, not 100 complete rounds. Existing regression files are retained.
- TypeScript no-emit succeeded. One Vite production build, JS 671.41 kB (184.34 kB gzip), CSS 17.51 kB (4.83 kB gzip), no downloaded artwork or music. Vite reported a chunk above its 500 kB advisory threshold. These sizes predate the final art revision.
- One local Chrome production smoke on dist. 10 Mbps, 50 ms emulated latency, off-origin requests blocked, no external requests or page errors in the entry log. Lobby 513.5 ms, advancing play and first cue 6,142.9 ms from navigation, including clicks and countdown. Spectator followed the round to a last-survivor finish at 141.3s. The controlled player fell outside the ring at 36.8s. The next match reached countdown. This one observation does not measure voluntary replay.
- Opt-in evidence from that run used R14_CAPTURE and PLAYWRIGHT_PATH with node server/production-smoke.mjs. Early WebGL instrumentation collected 3,998 frame samples, median and p95 requestAnimationFrame interval 16.7 ms, median 41 and peak 72 draws, peak 23,356 triangle equivalents. A callback interval is not a GPU completion time.
- Separate local Vite sample with one Chrome host and five Colyseus SDK guests. All guests saw six players in play at 5.95s. 347 sampled frames, median and p95 16.7ms, 62 median draws, 74 peak, 30,346 peak triangle equivalents. Short and noncomparable to the independent R13 hardware and workload. No physical FPS claim.
- The complete built round and draw samples preceded the last two cove cutouts, instanced talus, label body avoidance, round-angle extraction and podium framing. In a short development entry check a shore variable was out of scope. It was corrected and the preview/late-state scene regression was added. A mistaken desktop wait for touch visibility was replaced in the local inspection with a match-state check. Revised entry, match, shove, rotation and collapse were captured in the Vite preview. The final integrated production build and remaining checks are delegated to CI. No second production smoke or long simulation locally.

### Measured layout

| Touch viewport | Production CSS canvas | WebGL buffer | Mode |
|---|---|---|---|
| 390×844 | 390×738 | 292×553 | Low, 0.75 DPR rounding |
| 844×390 | 844×331 | 844×331 | High |
| 800×600 | 800×494 | 800×494 | Auto |
| 1280×800 | 1280×694 | 1280×694 | Auto |

All four retained the HUD above the surface and in-bounds Leave, movement, Shove and Jump boxes. The second viewport check in the revised development client reported matching CSS and backing dimensions at 1×. Chromium touch emulation is not a safe-area or multitouch device sign-off.

### Private reviewer handoff

The local screenshot set is in R14-review.zip alongside the owner preview. Entry, lesson, move, size390, size844, size800, size1280, cape-signal and splash show the revised preview. Six shows the local six-seat shove. Middle, pressure, island, showdown and result show the complete built round before the last presentation revisions. No player invitations were sent. The captures and compiled outputs are outside the repository.

Run the two loopback commands in the README. Check two independent windows, crowd the cape, aim with E, dodge the arc, leave a warning by jumping and compare results after rematch. Check cause accuracy when two attackers arrive together and one participant loses support. Verify a winner and a true draw separately. The production smoke is state-based and still independently requires the opening warning. R14_CAPTURE opts into a longer local capture with the same production entry. No public staging.

The matrix command is `npm run qa:simulate`. Original cohorts remain separate from duelist. Review the minimum, mean, median, p95, per-seed duration, human attempts/hits, guard and cooldown ticks, eliminations by cause, last-survivor wins, draw types, timeouts, other outcomes and early share. Exact candidate CI is the reference for these figures. Human fun, voluntary rematch, phone performance, thermal behavior, congested networks and release authorization cannot be inferred. Zero human participants recruited in this sprint.

## Reproduction map

- TypeScript: `npm run typecheck`. Focused checks use `node --import tsx --test server/r14.test.mjs` plus relevant test names in `server/r3.test.mjs`, `server/r9.test.mjs`, `server/r10.test.mjs` and `server/r13.test.mjs`. Material support, observer sizing, instance reference cleanup and cue coalescing are in `src/main.js`, `world.js`, `presentation.js` and `hazards.js`. Physics and leg search are in `server/game.ts`. Input-only bot behavior is in `src/solo.js`.
- Solo: `npm run build`, then `R14_CAPTURE=/private/tmp/r14-evidence PLAYWRIGHT_PATH=/absolute/path/to/playwright node server/production-smoke.mjs` in a clean local environment without a public server URL. Use the existing QA tool installation. This long evidence mode is optional. The ordinary CI smoke enters Solo with the same production entry point.
- Six-seat observation: bind the room server and Vite to loopback as in the README. Host a private match in Chrome at 1280×800. Use five ordinary SDK clients joined by room ID resolved from the six-character code. Ready each guest and start as host. Submit movement, Space and E via ordinary inputs. Record WebGL draws and frame intervals during play. This is a local sample, not six rendered devices. Independent review needs a repeatable longer session and the original QA acceptance criteria.
