# CHAOS ISLAND

A real-time, private-room island survival game for 2–6 people. Players move, jump and shove across a collapsing island; the last survivor wins. Solo mode includes three AI opponents across four difficulty levels.

## Local development

Use Node.js 22 or newer and npm. In one terminal:

```sh
npm ci
npm run server
```

In another terminal:

```sh
npm run dev
```

Choose Quick Play to start immediately, or Play Solo to pick a difficulty and open the short guide. For friends, share the six-character room code or copy the invite URL. A loopback link works only on the same Mac. Each guest marks Ready, then the host starts. Rematch needs the remaining players. Leave Match returns to the menu.

Use WASD or arrows to move, Space to jump and E to shove in the direction you face. Touch uses the stick, Jump and Shove. The orange arc commits for 350 ms. Jump or sidestep it. A cyan scarf signals brief protection after contact. Jump just off a ledge to recover. A shove can displace someone, but only the last survivor wins. Simultaneous falls, island exhaustion and time limits are separate draws.

**FRACTURE** starts with a four-second cue. At six seconds, cracks reach the starting lanes. Pick a bank and jump a fracture before support vanishes. The red bar starts after 24s. Jump before contact or step aside. A hit carries you through an arc. Steer against it to recover. Try the other bank when the next crossing warns. At 55s (00:41 left) approach the center. Outer warnings start at 72s. The power bar warns at 87s. The last center deadline is 96s and the fallback draw is 102s. An eliminated Solo player can retry the same difficulty in two seconds or keep watching. Online rematches still require the remaining players. See [R15 independent handoff](docs/r15-independent-handoff.md) and [round parameters](src/round.js).

For a private local preview, run `ARENA_BIND=127.0.0.1 npm run server` and `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5184 --strictPort` in separate terminals. Open http://127.0.0.1:5184/ in separate windows. Cross-device sessions need a separately authorized reachable endpoint.

## Architecture

The TypeScript Colyseus server runs the simulation at 20 Hz. It validates and normalizes inputs; clients do not send position, survival or winner decisions. It owns movement, gravity, tile warnings and collapse, the shrinking safe zone, eliminations, countdown and results. Three.js renders snapshots and interpolates player positions. Six players share one room. Unexpected disconnects have a 20-second reconnection window; abandoned rooms are automatically disposed by Colyseus. The current server uses in-memory room state: restarts end games, and multiple instances require shared matchmaking/presence and coordinated code allocation.

## Configuration

- `PORT`: server listening port, default `2567`.
- `VITE_SERVER_URL`: complete WebSocket server origin, e.g. `wss://game.example.com`. Vite embeds this at **build time**. Without it, the client uses the current host on port 2567, which is useful locally but usually unsuitable for production.

Do not commit `.env` files or credentials. `.env.example` contains local examples.

## Deployment

R15 is a draft PR for private review. Pull request checks do not publish Pages or authorize a production release. The instructions below are for separately authorized releases.

Deploy the server separately on a Node 22 host with WebSocket support, a public HTTPS/WSS endpoint, and a single long-running instance. For a container platform:

```sh
docker build -t chaos-island-server .
docker run --rm -p 2567:2567 -e PORT=2567 chaos-island-server
```

Configure the platform's public HTTP proxy to forward both normal HTTP requests and WebSocket upgrades to the container's `PORT`. The root HTTP endpoint is a basic health check. TLS must be terminated by the hosting platform or reverse proxy. Keep one instance unless shared Colyseus infrastructure and room-code allocation are added.

For GitHub Pages, set the repository Actions variable `VITE_SERVER_URL` to the server's public `wss://` origin, enable Pages with **GitHub Actions** as the source, then push to `main` or run the Deploy CHAOS ISLAND workflow. The existing Vite base path is `/`; change it if deploying at a different path. The workflow builds the static site and deploys `dist`. For another static host, run `VITE_SERVER_URL=wss://game.example.com npm ci` followed by `VITE_SERVER_URL=wss://game.example.com npm run build`, and serve `dist` at the configured base path. HTTPS pages require WSS, not WS.

Neither the server nor the Pages site is deployed by these instructions. Verify the public endpoint, cross-origin room lookup, WebSocket upgrade, two-device play, reconnection, and the six-player match on the actual host before release.

## Phase 2 QA

The targeted Phase 2 checks for final-tile elimination, reachable escapes, edge recovery, input response, player contact, hazard variety and feedback are documented in [docs/phase2-qa.md](docs/phase2-qa.md). Local Chrome evidence and outstanding acceptance requirements are tracked in [the quality program](docs/full-quality-program.md).

## Checks

```sh
npm run typecheck
npm test
npm run build
node server/production-smoke.mjs
```

Current limitations: the simulation is a fixed-step approximation with client prediction, authoritative replay and buffered remote presentation but no persistent accounts; room codes are private invitations, not passwords. Players can deliberately share codes. The renderer uses simplified terrain and no asset streaming. Network and mobile performance should be tested on target devices and networks.

The multiplayer test starts a local server and opens real WebSocket connections, so it requires permission to listen on a loopback port. It covers room capacity, start, reconnection, an elimination, winner selection and a rematch.

The original idle, cautious, roamer and aggressive controllers still run at all four difficulties. R14 adds a separate duelist that presses shove and jump via normal inputs. `npm run qa:simulate` emits JSON for 100 seeds per group, with times by seed, median, p95, phase and elimination counts, combat and draw classifications. No simulation is a human playtest.

## Production dependency review

R11 moves the server, WebSocket transport and browser SDK together to Colyseus 0.17 with schema 4. The 0.16 server line still requires nanoid 2.x. Core 0.17.57 accepts ^3.3.11 and npm resolved 3.3.20 without overrides. Express supplies the transport's runtime peer. Keep Node 22 or newer and release both ends together after approval.

The room uses the 0.17 drop and reconnect lifecycle with a 20-second reservation. Browser retries remain application-managed. The independent production audit and lockfile approval are pending. See the [migration guide](https://docs.colyseus.io/migrating/0.17) and [reconnection reference](https://0-17.docs.colyseus.io/room/reconnection).

Supply PORT in the server process environment. Vite reads .env files separately. Forward /room/, /matchmake/ and socket upgrades on the same public origin. Check that the Pages variable is populated before building.

## Beta launch

For a separately authorized deployment, the existing Render Blueprint is render.yaml. The free instance sleeps when idle. For continuous availability use an existing always-on Docker host. Keep one replica. Open the assigned HTTPS origin and check for the island server response. Set the Pages Actions variable VITE_SERVER_URL to the same origin with wss:// and run the Pages workflow. Verify the public beta by copying a room invitation into a second browser, joining, selecting Ready and starting from the host. Check both results and vote for a rematch.

### Local release checks

The production smoke uses Chrome and Playwright installed separately. Set
`PLAYWRIGHT_PATH` to the absolute Playwright module directory. The test serves
dist locally at 10 Mbps, blocks external requests and enters Solo, checks a changing match clock and the first fracture cue, then exits. Set `R14_CAPTURE` to an output directory for the optional longer capture including orientation checks, results and rematch.
The build job requires typecheck, all Node cases, the production build and this
browser check before artifact upload. Release events also require independent
dependency review of the exact lockfile through the repository variable
`REVIEWED_DEPENDENCY_LOCK_SHA256`. Missing or mismatched approval fails closed.
This check verifies the recorded approval. Dependency analysis and periodic
renewal of that approval require a separate reviewer. Run the existing
`npm run qa:simulate` for the full seed matrix. For the two input blockers use `INPUT_SMOKE=1 SEED_COUNT=1 npm run qa:simulate`. For the ordinary-input audit sample use `node --import tsx server/r15-cohort.mjs`. Set `R15_CAPTURE` to an output folder only with a private test build that points to a loopback room server. This opt-in production smoke exercises local retry and duplicate-name online results.
