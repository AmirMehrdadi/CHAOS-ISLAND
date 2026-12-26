# CHAOS ISLAND

A real-time, private-room island survival game for 2–6 people. Players move and jump across a collapsing island; the last survivor wins. Solo mode includes three AI opponents across four difficulty levels.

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

Open the Vite URL in two or more browser windows. Enter a name, create a room, and share its six-character code. The host starts once at least two players have joined. Move with WASD or arrow keys and jump with Space, or use the on-screen joystick and jump button. After a round, all remaining players must select Rematch. To play on another device, use your computer's LAN address for Vite and set `VITE_SERVER_URL=ws://YOUR_LAN_IP:2567` before starting Vite; allow both ports through your firewall.

## Architecture

The TypeScript Colyseus server runs the simulation at 20 Hz. It validates and normalizes inputs; clients do not send position, survival or winner decisions. It owns movement, gravity, tile warnings and collapse, the shrinking safe zone, eliminations, countdown and results. Three.js renders snapshots and interpolates player positions. Six players share one room. Unexpected disconnects have a 20-second reconnection window; abandoned rooms are automatically disposed by Colyseus. The current server uses in-memory room state: restarts end games, and multiple instances require shared matchmaking/presence and coordinated code allocation.

## Configuration

- `PORT`: server listening port, default `2567`.
- `VITE_SERVER_URL`: complete WebSocket server origin, e.g. `wss://game.example.com`. Vite embeds this at **build time**. Without it, the client uses the current host on port 2567, which is useful locally but usually unsuitable for production.

Do not commit `.env` files or credentials. `.env.example` contains local examples.

## Deployment

Deploy the server separately on a Node 22 host with WebSocket support, a public HTTPS/WSS endpoint, and a single long-running instance. For a container platform:

```sh
docker build -t chaos-island-server .
docker run --rm -p 2567:2567 -e PORT=2567 chaos-island-server
```

Configure the platform's public HTTP proxy to forward both normal HTTP requests and WebSocket upgrades to the container's `PORT`. The root HTTP endpoint is a basic health check. TLS must be terminated by the hosting platform or reverse proxy. Keep one instance unless shared Colyseus infrastructure and room-code allocation are added.

For GitHub Pages, set the repository Actions variable `VITE_SERVER_URL` to the server's public `wss://` origin, enable Pages with **GitHub Actions** as the source, then push to `main` or run the Deploy CHAOS ISLAND workflow. The existing Vite base path is `/CHAOS-ISLAND/`; change it if deploying at a different path. The workflow builds the static site and deploys `dist`. For another static host, run `VITE_SERVER_URL=wss://game.example.com npm ci` followed by `VITE_SERVER_URL=wss://game.example.com npm run build`, and serve `dist` at the configured base path. HTTPS pages require WSS, not WS.

Neither the server nor the Pages site is deployed by these instructions. Verify the public endpoint, cross-origin room lookup, WebSocket upgrade, two-device play, reconnection, and the six-player match on the actual host before release.

## Phase 2 QA

The targeted Phase 2 checks for final-tile elimination, reachable escapes, edge recovery, input response, player contact, hazard variety and feedback are documented in [docs/phase2-qa.md](docs/phase2-qa.md). QA-01/03/05 remain blocked pending real browser verification.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

Current limitations: the simulation is a fixed-step approximation without latency compensation or persistence; room codes are private invitations, not passwords. Players can deliberately share codes. The renderer uses simplified terrain and no asset streaming. Network and mobile performance should be tested on target devices and networks.

The multiplayer test starts a local server and opens real WebSocket connections, so it requires permission to listen on a loopback port. It covers room capacity, start, reconnection, an elimination, winner selection and a rematch.

Seeded QA simulations run 100 rounds for each difficulty and each of four human strategies (idle, cautious, roamer and aggressive) against the original three bots. Run `npm run qa:simulate` to print last-survivor wins, score-based wins, true simultaneous draws, timeouts and controller activity separately. At 2:30, sudden death is announced and the safe zone contracts toward a reachable five-tile final island at the center. At 3:00, its four outer tiles warn and collapse one at a time, followed by the center tile; each warning gives players four seconds to move or jump. The rotating sweep continues. A last survivor wins, eliminations in the same simulation step remain a true draw, and the 4:00 timeout is also a draw. No grounded-time or other survival-score tiebreak is used.

## Production dependency review

The production lockfile resolves @colyseus/ws-transport 0.15.3 through @colyseus/core 0.15.57 to nanoid 2.1.11. npm reports one high finding and two inherited moderate findings. Invalid generator sizes can cause unpredictable IDs, integer overflow or nontermination. Core calls the default generator with size 9 for room, session, process, IPC and reconnection IDs. The game exposes no size parameter. The separate PostCSS copy is 3.3.20.

Core expects a callable default export and declares ^2.0.0. The audited fixes require at least 3.3.18 with named exports. Plan a coordinated migration of core, transport, schema and client SDK in a staging branch. npm suggests core 0.18.30 and transport 0.18.5. Verify peers, update lifecycle hooks and retest room lookup, joining, reconnect and rematch before releasing both ends together. Require a clean production audit.

Supply PORT in the server process environment. Vite reads .env files separately. Forward /room/, /matchmake/ and socket upgrades on the same public origin. Check that the Pages variable is populated before building.

## Beta launch

Deploy render.yaml as a Render Blueprint from main. The free instance sleeps when idle. For continuous availability use an existing always-on Docker host. Keep one replica. Open the assigned HTTPS origin and check for the island server response. Set the Pages Actions variable VITE_SERVER_URL to the same origin with wss:// and run the Pages workflow. Verify the public beta by copying a room invitation into a second browser, joining, selecting Ready and starting from the host. Check both results and vote for a rematch.
