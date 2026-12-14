# MEMORY LEAK: THE FRACTURED MIND

> *"Everyone remembers something. Nobody remembers the truth."*

A cinematic psychological mystery and investigative adventure built with **Phaser 3**, **TypeScript**, and **Vite** for **Humanity XP: Open Innovation**.

## Overview & Social Impact
In **2089**, the Cascade Blackout desynchronized 40,000 neural implants across New Veridian. Five witnesses inside **Sub-Level 4 (Sector 7)** of the Aethelgard Cognitive Archive each recall a different version of the event.

The game explores:
- **AI-generated misinformation** & deepfake media
- **Digital identity & memory manipulation**
- **Trust and forensic verification**
- **Human judgment vs. machine-generated information**

## Controls
- **WASD / Arrow Keys**: Move
- **Shift**: Run / Sprint
- **E**: Interact (Scan Evidence, Interview Witnesses, Access Central Truth Console)
- **Tab**: Open Forensic Evidence Journal & Contradiction Analyzer
- **F3**: Toggle Intel CPU & Browser Telemetry Panel
- **Esc**: Pause Menu
- **Touch**: On-screen D-Pad + Interact button on touch/mobile viewports

## Local Setup & Commands
```bash
npm install
npm run dev       # Start local Vite dev server (http://localhost:5173)
npm test          # Run deterministic engine & contradiction tests
npm run build     # Type-check (tsc --noEmit) and build production bundle to dist/
npm run preview   # Preview production build locally
```

## AI & Memory Architecture (Honest & Offline-Ready)
- **Default**: 100% deterministic local memory-based NPC engine (`identity`, `personality`, `knownFacts`, `unknownFacts`, `memories`, `secrets`, `trust`, `conversationHistory`, `reactionToEvidence`). Works completely offline and on GitHub Pages with zero API keys.
- **Optional Local Ollama (Dev Only)**: Can be toggled in **Settings** when running locally (`localhost:11434`). Never exposes API keys and never pretends scripted dialogue is LLM inference.

## Intel Core i7 13th Gen Optimization
- **Zero-asset-network-bottleneck**: All 2.5D textures, lighting gradients, and Web Audio synthesis are generated procedurally on the local CPU/GPU.
- **Deterministic CPU Processing**: Contradiction graph evaluation, witness memory state machines, and FNV-1a memory-integrity verification run locally on the CPU with sub-millisecond overhead.
- **Real Telemetry Panel (`F3`)**: Displays live measured FPS, frame time (`ms`), logical CPU threads, JS heap usage, and a real local CPU workload benchmark (`performance.now()`) without fabricated scores.

## GitHub Pages Deployment
The project includes `.github/workflows/deploy.yml` and `base: './'` in `vite.config.ts`. Pushing to `main` automatically builds and deploys `dist/` to GitHub Pages.

## License & Attributions
Released under the **MIT License** ([LICENSE](./LICENSE)). See [NOTICE.md](./NOTICE.md) for third-party attributions:
- **Three.js** (MIT License)
- **RobotExpressive.glb** (CC0 1.0 Universal) & **Soldier.glb / Xbot.glb** (Mixamo)
- **Dark Sci-Fi Audio Pack** by srg774 (CC0 1.0 Universal, via OpenGameArt)
