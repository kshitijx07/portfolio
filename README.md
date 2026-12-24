# KSHITIJ — Scroll-Driven 3D Portfolio

A static, frontend-only WebGL2 scroll film portfolio for **Kshitij Kumbhar** (Cloud & Generative AI), built with TypeScript, Vite, and Three.js custom GLSL 300 es shaders.

Scrolling maps straight to **film time**, morphing **1,794** GPU-instanced chamfered slabs across 9 distinct 3D formations while twin braided pearly-ivory silk threads latch onto live morphing blocks to pull each chapter forward from the deep background. Scrolling up rewinds smoothly.

---

## Highlights

- **Single-draw-call GPU instancing (`DataTexture` morphing):**
  - One procedural chamfered unit box (`chamferBox()`) rendered via `InstancedBufferGeometry` and morphed in the vertex shader (`SLAB_XF`) across 9 packed layouts:
    0. `00 INCURSION` — Opening two-world `X / Y / Z` planetary collision (World A city spires vs. World B ringed hemisphere + exploding radial debris & fracture seam)
    1. `01 HOUSE` — Satara → Pune rooftop skyline & zipline
    2. `02 RUIN` — Shattered mid-air energy vortex
    3. `03 TOWERS` — Twin Cloud & GenAI portal arches
    4. `04 STAIRS` — Double-helix ascent (LeetCode & GitHub climb)
    5. `05 HALL` — Three floating LangGraph islands (`9 / 7 / 4` nodes)
    6. `06 BRIDGE` — HostelHub 5-wing cluster & crane (AWS EKS HPA `2 → 5` pods at `70%` CPU)
    7. `07 CROWD` — Interactive 1,794-block 3D Timeline World Tree (8 hoverable milestone branches, roots, twisted hourglass trunk & orbital ring; ending at Colgate GBS `17.3s → 6.9s`)
    8. `08 CLOUD` — Anamorphic `KSHITIJ` 3D wordmark finale
- **Custom GLSL 300 es rendering pipeline:**
  - Two-world incursion motion (`uIncursion`, `uIncursionOn`, `uIncursionT`) with distinct World A/B tinting, jagged lightning fracture seam (`RIFT_VERT` / `RIFT_FRAG`), expanding shockwave torus ring, and subtle peak-impact camera rumble (disabled under `prefers-reduced-motion`).
  - 3-band quantized cel shading, rotated 45° Ben-Day halftone dots carved inside shadow bands, crimson/cobalt Fresnel rim lighting, texel-snapped PCF shadows, half-resolution planar floor reflections, and a multi-pass HDR bloom pyramid.
- **Scroll-gated real-life silk web-pull transitions (`src/film/webRig.ts`):**
  - Two braided silk cables (central load-bearing core + 3 helical outer filaments) launch from off-screen bottom corners and lock onto **2 real morphing 3D slabs** inside each incoming formation using an exact CPU mirror of `SLAB_XF`.
  - Sticky radial web-splats scale proportionally to each grabbed slab's dimensions with real depth occlusion (`depthTest: true`).
  - Strictly gated on live scroll velocity — visible only while actively scrolling and fading out cleanly once stopped, with an accelerating whip-pull rush as each page arrives from the deep background.
- **Hidden alternate protocol — The Citadel (`/doom.html`):**
  - Trigger the secret emerald mode on `/` using **any** of:
    1. Typing **`doom`** anywhere outside text inputs
    2. Clicking or tapping the top-left **spider emblem** **5 times quickly**
    3. Visiting **`/?doom=1`**
  - Click the revealed **`enter the citadel →`** button (bottom-right) or visit `/doom.html` directly to explore a dark **Emerald `#315C43` / Forest `#142C24` / Metallic Silver `#A7B2B0` / Obsidian `#101411`** 3D citadel with **1,400** GPU-morphed slabs across 6 formations, clickable metallic patrol drones, and the interactive `CITADEL-00` command console.
- **Audio (on by default, autoplay-safe):**
  - Both `/` and `/doom.html` default audio to **ON** and stream via Web Audio with bass-reactive pulsing, blackout low-pass ducking, tab-visibility hush/swell, and instant procedural SFX (`click`, `thwip`, `whoosh`, `incursion`, `servoClick`). If a browser blocks unmuted autoplay prior to user interaction, the first tap/click/key unlocks playback cleanly. Both worlds also share unified rounded-pill `sound` / `pause` controls and edge-dot navigation.
- **Responsive & accessible:**
  - Adapts across desktop, ultrawide, tablet, portrait phone, small Android/SE, and landscape phones (right-edge chapter dots collapse into a bottom thumb strip on narrow/portrait screens).
  - Supports `prefers-reduced-motion` (still frames, zero web-pull blur/roll), keyboard navigation, skip links, and a non-WebGL readable fallback.

---

## Featured Projects & Profiles

- **DSA Studio:** [Live](https://dsa-agent-dz3o.vercel.app/) · [Source](https://github.com/kshitijx07/dsa-agent) — 3 LangGraph workflows (9-node Swarm, 7-node Coach, 4-node Brief), PostgreSQL 16 + `pgvector`, 16 Zod-validated MCP tools.
- **HostelHub:** [Live](https://aws-hostel-hub.vercel.app) · [Source](https://github.com/kshitijx07/aws-hostel-hub) — AWS EKS with HPA (`2 → 5` pods at `70%` CPU), S3 + CloudFront OAC.
- **Profiles:** [GitHub](https://github.com/kshitijx07) · [LinkedIn](https://www.linkedin.com/in/kshitij-kumbhar-369777x) · [LeetCode](https://leetcode.com/u/kshitij72/) · [Codeforces](https://codeforces.com/profile/kshitij___x07)

---

## Project Structure

```text
.
├── index.html                 # Main 3D scroll film & credits
├── resume.html                # Clean printable public dossier
├── doom.html                  # Hidden dark-emerald Citadel protocol
├── 404.html                   # Custom fallback page
├── vercel.json                # Vite build config, clean URLs & security headers
├── vite.config.js             # Multi-page Rollup inputs
├── scripts/
│   └── sync-profiles.mjs      # Daily public stats snapshot builder
├── .github/workflows/
│   └── sync.yml               # Scheduled GitHub Action updating profile.json
├── public/
│   ├── citadel-mark.svg       # Cropped hooded iron face emblem (SVG)
│   ├── favicon.svg            # Main site emblem
│   ├── data/profile.json      # Synced coding stats snapshot
│   ├── theme-audio.webm       # Main soundtrack (on by default, autoplay-safe)
│   ├── doom-audio.m4a         # Citadel soundtrack (on by default, autoplay-safe)
│   ├── robots.txt
│   └── sitemap.xml
└── src/
    ├── main.ts                # Scroll-to-film clock, UI sync, audio & triggers
    ├── style.css              # Responsive layout & retro print credits
    ├── audio.ts               # Web Audio engine & procedural SFX
    ├── ledger.ts              # Interactive 1,794-signal canvas ledger
    ├── doom.ts                # Citadel WebGL2 engine, drones & console
    ├── doomShaders.ts         # Citadel GLSL 300 es shaders
    ├── doom.css               # Unified dark emerald/obsidian styling
    └── film/
        ├── data.ts            # Deterministic slab dataset & hover logs
        ├── states.ts          # 9 GPU-packed 3D slab formations (incl. S.INCURSION)
        ├── timeline.ts        # Camera path, lighting looks & MOVES windows
        ├── shaders.ts         # Cel-shading, halftone, incursion rift & morph shaders
        ├── webRig.ts          # Dual slab-bound braided silk web-pull rig
        ├── worldTree.ts       # Subtle cosmic filaments & anchor coords for Act 07 tree
        └── world.ts           # Multi-pass WebGL2 renderer & quality tiers
```

---

## Local Development

```bash
npm install
npm run dev        # Start Vite dev server
npm run check      # Run TypeScript type check (tsc --noEmit)
npm run build      # Type check and build production bundle to dist/
npm run preview    # Serve dist/ locally on http://localhost:4173
npm run sync       # Refresh public/data/profile.json snapshot
```

---

## Deployment & Stats Sync

- **Vercel:** configured via `vercel.json` (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, `cleanUrls: true`).
  - Routes served: `/`, `/resume`, `/doom`, `/404`.
- **Daily Profile Sync:** `.github/workflows/sync.yml` runs daily at `03:17 UTC` (and via `workflow_dispatch`) to run `scripts/sync-profiles.mjs` and commit `public/data/profile.json` if stats changed.

---

## Branches

- `main` — active Vite + WebGL2 scroll portfolio.
- `backup/nextjs-portfolio` — snapshot of the previous Next.js portfolio preserved before migrating to Vite.

---

## Privacy & Asset Notes

- No phone numbers, API keys, or secrets are committed in this repository (guarded by `.gitignore`).
- Before deploying publicly or redistributing, confirm you hold redistribution rights for any media files in `public/` (`theme-audio.webm`, `doom-audio.m4a`).
