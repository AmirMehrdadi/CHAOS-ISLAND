# CHAOS ISLAND

A browser-based 3D party-game prototype. The island is shrinking. Be the last one standing.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Current prototype

- Stylized low-poly 3D island, water, trees, rocks, lighting and follow camera.
- Keyboard controls (WASD / arrows), jump (Space), and touchscreen joystick + jump.
- Three-minute survival round with a shrinking safe zone and win/lose states.
- Responsive HUD and quick-match lobby.

## Multiplayer status

The room-code UI is currently a visual placeholder. Network transport, authoritative host simulation, reconnects, and real multi-client player replication are not implemented yet. The next milestone is a host-authoritative room layer (WebSocket/managed realtime service), then synchronized movement, hazards, and round outcomes.

## Stack

- Vite
- Three.js
- JavaScript modules
