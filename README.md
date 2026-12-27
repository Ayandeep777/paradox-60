# PARADOX-60 — Deep-Sea Time-Loop Deduction

> **Live Game:** **[https://ayandeep777.github.io/paradox-60/](https://ayandeep777.github.io/paradox-60/)**  
> **Portfolio:** **[https://ayandeep777.github.io/Portfolio/](https://ayandeep777.github.io/Portfolio/)**

A photorealistic first-person 3D **time-loop deduction** game built with **Three.js (WebGL2 PBR)**, **React 18**, **TypeScript**, and **Vite 6**.

You wake up inside **Station Borealis-04**, a flooded deep-sea research relay locked in a **60-second containment loop**. Every loop records your exact movements and interactions as a holographic **Chrono-Echo** (`ECHO-01`, `ECHO-02`, `ECHO-03`). Cooperate with your past selves, deduce the 3-digit override code from environmental clues, unlock all three Escape Pod interlocks, and launch before collapse.

---

## Controls

| Key / Input | Action |
|---|---|
| `WASD` / Arrow Keys | Move (`Shift` to sprint) |
| Mouse / Click-Drag | Look around |
| `E` | Interact with levers, valve, keypad, or launch button |
| `R` | Trigger early temporal rewind & record current Echo |
| `H` | Toggle context-aware in-game **Hint** |
| `Tab` | Open **Temporal Blueprint** (manage Echo slots, clue log & Mouse Sensitivity) |
| `1` / `2` / `3` | Choose which Echo slot receives the next recording |
| `M` | Mute / unmute synthesized Web Audio |

---

## Project Structure (Standalone Folder)

```text
paradox-60/
├── .github/workflows/deploy.yml   # Automated GitHub Pages deployment
├── index.html
├── package.json
├── vite.config.ts
└── src/
    ├── types.ts                   # Game config, loop duration, override code, types
    ├── audio/soundEngine.ts       # Procedural Web Audio synthesizer
    ├── world/
    │   ├── textures.ts            # Procedural PBR textures & live CRT/LED canvases
    │   ├── echoMesh.ts            # Articulated Fresnel holographic Echo rigs
    │   └── environment.ts         # 3-zone station (Airlock, Control Bay, Escape Pod)
    ├── engine/gameEngine.ts       # Loop recorder, Echo replay, Paradox detection, post-FX
    ├── ui/
    │   ├── TimelineTablet.tsx     # TAB blueprint overlay
    │   └── KeypadModal.tsx        # 3-digit Override Keypad
    ├── App.tsx                    # HUD, Title Screen, Debrief card
    └── index.css                  # Glassmorphic dark sci-fi UI
```

---

## Run Locally

```bash
npm install
npm run dev
```

*(On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd run dev` and `npm.cmd run build`.)*

---

## Publish to GitHub Pages (Standalone Repo)

1. Create a new public GitHub repository named `paradox-60` under `github.com/Ayandeep777`.
2. Inside `d:\Portfolio\paradox-60\`, run:
   ```bash
   git init
   git add .
   git commit -m "Initial release: PARADOX-60 3D time-loop deduction game"
   git branch -M main
   git remote add origin https://github.com/Ayandeep777/paradox-60.git
   git push -u origin main
   ```
3. In GitHub → **Settings → Pages → Source**, select **GitHub Actions**.
4. Once built, the game goes live at **`https://ayandeep777.github.io/paradox-60/`**.

---

## Easy Customizations

- **Change the 3-digit override code or loop length:** edit `LOOP_DURATION` and `OVERRIDE_CODE` in [`src/types.ts`](./src/types.ts).
- **Tweak lighting / textures / room layout:** edit [`src/world/environment.ts`](./src/world/environment.ts) and [`src/world/textures.ts`](./src/world/textures.ts).
- **Tweak echo shader glow & colors:** edit `ECHO_PALETTE` in [`src/types.ts`](./src/types.ts) and [`src/world/echoMesh.ts`](./src/world/echoMesh.ts).
