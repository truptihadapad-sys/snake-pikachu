# Snake Pikachuuu ⚡

A TypeScript + HTML5 Canvas multiplayer Snake web app built with Vite, ready for one-click deployment to Vercel.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/truptihadapad-sys/snake-pikachu)

## Features
- **Multiplayer Modes**:
  - **Solo vs. AI Bots**: Battle AI-controlled colored snakes.
  - **Local 2-Player**: Same-keyboard multiplayer (`WASD` vs. `Arrow Keys`).
  - **Online Rooms (PeerJS WebRTC)**: Host or join with a shareable `?room=<code>` link (no backend server required on Vercel).
- **Distinct Snake Colors**: Each player/bot spawns with a unique color palette.
- **Body Collision & Loot Drops**: Snakes die upon hitting another snake's body and drop edible food along their body segments.

## Controls
- **Player 1**: `W` `A` `S` `D` (or `Arrow Keys` in single/online mode)
- **Player 2 (Local 2P)**: `Arrow Keys`
- **Pause / Resume**: `Space`
- **Restart**: `R`

## Local Development
```bash
npm install
npm run dev
```

## Build & Test
```bash
npm run typecheck
npm test
npm run build
```
