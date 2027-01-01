<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/suite-hero-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/suite-hero-light.png">
  <img alt="Design-Skills: Four contract-driven, self-verifying Agent Skills (Vismith, Diagsmith, Cutsmith, Wordsmith)" src="docs/images/suite-hero-light.png" width="100%">
</picture>

<br>

**English** · [简体中文](./README.md)
&nbsp;&nbsp;|&nbsp;&nbsp;
[Vismith](#1-vismith--frontend-ui-design--three-layer-verification) · [Diagsmith](#2-diagsmith--editorial-diagrams--geometrydom-verification) · [Cutsmith](#3-cutsmith--real-footage-sourcing--ffmpeg-editing) · [Wordsmith](#4-wordsmith--bilingual-zh--en-de-ai-prose--diff-guard) · [Install & Dev](#cross-skill-relay--installation)

</div>

<br>

**Design-Skills** is a suite of **contract-driven, self-verifying, zero-dependency (Node ≥ 18)** skills for coding agents. Each skill turns domain craft into machine-readable contracts, static deterministic linters, and runtime checks compatible with Claude Code, Codex, Cursor, KodaX, and any Agent Skills host.

```bash
# Install all four skills (vismith / diagsmith / cutsmith / wordsmith)
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# Global install to universal Agent Skills directory (KodaX / Antigravity / multi-host)
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

*The cover above automatically switches with GitHub Light / Dark mode and was rendered directly by [Diagsmith](diagsmith/SKILL.md) with 0 errors / 0 warnings across `DG-01~14` and Chrome CDP `DV-01~08` ([light source](docs/images/suite-hero-light.html) / [dark source](docs/images/suite-hero-dark.html)).*

---

## Suite Overview

Each folder works standalone with zero npm dependencies and enforces one shared engineering loop: **Machine Contract → Static Deterministic Gate (SARIF) → Runtime / Render / Diff Gate → Cross-Session Memory**.

| Skill | Scope | Deterministic Verification Loop | Entry & Optional Runtime |
|---|---|---|---|
| **Vismith** | Production frontend UI generation, refinement, redesign & a11y audit | `.vismith/contract.json` (30 palettes × 12 surfaces × 12 type pairings)<br>Static `CHK-01~15` + Chrome CDP `V-01~12` + 6-dim visual check | [vismith/SKILL.md](vismith/SKILL.md)<br>Local Chrome / Edge |
| **Diagsmith** | 32 editorial HTML+SVG diagram types, 4-format redraw & audit | `.diagsmith/contract.json` (**auto-inherits `.vismith`**)<br>Geometry `DG-01~14` + Chrome CDP `getBBox()` `DV-01~08` + PNG/SVG/PDF | [diagsmith/SKILL.md](diagsmith/SKILL.md)<br>Local Chrome / Edge |
| **Cutsmith** | **Zero-Gen-API** free footage montage, long-video clipping & QA | `.cutsmith/contract.json` (locks `allowGenerativeApi: false`)<br>EDL `VC-01~12` + FFmpeg `VR-01~08` + 3×3 Contact Sheet | [cutsmith/SKILL.md](cutsmith/SKILL.md)<br>Local FFmpeg / FFprobe |
| **Wordsmith** | Chinese, English & bilingual de-AI editing, voice matching & audit | `.wordsmith/contract.json` (5 registers + protected glossary)<br>Bilingual `WS-01~15` (`aiScore`) + Diff `WD-01~05` zero-loss guard | [wordsmith/SKILL.md](wordsmith/SKILL.md)<br>Pure Node ≥ 18 |

<details>
<summary>View 4-skill shared architecture plate (suite-architecture.png)</summary>

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 4-skill shared architecture" width="100%">
</p>

</details>

---

## 1. Vismith — Frontend UI Design & Three-Layer Verification

### Matched Light & Dark Before/After Pairs

Same model, same verbatim prompt, locked polarity, strictly isolated sessions, rendered identically at `1280×800` via `capture.mjs`.

| Scenario | No Design Skill (Baseline) | With Vismith v0.3 |
|---|---|---|
| **Light Homepage**<br>Cloud cost & billing analytics platform | <img src="docs/images/ab-light-baseline-1280.png" alt="Baseline light homepage" width="100%"><br>Centered AI template + clipped fake macOS chrome; **10 rendered WCAG contrast errors**, 155 hard-coded colors | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith light homepage" width="100%"><br>Cool-tinted ledger + 5:7 asymmetric hero + interactive billing sheet; **0 errors / 0 warnings** (`V-01~V-05`) |
| **Dark Dashboard**<br>API gateway & telemetry overview | <img src="docs/images/ab-dark-baseline-1280.png" alt="Baseline dark dashboard" width="100%"><br>Navy-cyan neon + nested cards + missing focus style; **10 rendered WCAG contrast errors** | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith dark dashboard" width="100%"><br>4-step graphite luminance ladder + crisp white CTA + interactive P95 track; **0 errors / 0 warnings** (`V-01~V-05`) |

### 12 Orthogonal Surface Grammars

The exact same interactive page (["Acoustic Focus Desk"](eval/style-lab/index.html)) rendered at `1280×800` across Surface Grammars (100% offline, all 12 verified **0 errors / 0 warnings** across `capture.mjs` `V-01~V-11`):

| `clean-layered` | `neumorphism` | `glassmorphism` |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism" width="100%"> |
| **`neobrutalism`** | **`tactile-hardware`** | **`crt-synth`** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth" width="100%"> |

<details>
<summary>View remaining 6 Surface Grammars, 390×844 mobile comparison & E4/E5 benchmark evidence</summary>

| `claymorphism` | `paper-cut` | `candy-arcade` |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade" width="100%"> |
| **`risograph-bauhaus`** | **`retro-os`** | **`e-ink-paper`** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper" width="100%"> |

| Evaluation | Task | A (None) | B (ui-ux-pro-max) | C (impeccable) | D (Vismith) |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | Full briefs × 4 scenarios | 19.75 | 20.50 | 20.88 | **21.75** (only 0/0 deterministic arm) |
| [E5](eval/results/E5-2026-11-23.md) | One-sentence prompts × 2 topics × 2 seeds | 18.50 | 20.13 | **23.75** | 22.88 |

<img src="docs/images/v03-markov-chain.png" alt="Vismith E5 Markov chain explainer" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Vismith E5 Circle of Fifths explainer" width="49%">

</details>

---

## 2. Diagsmith — Editorial Diagrams & Geometry/DOM Verification

### 6 Visual Geometries × 6 Distinct Palettes (All Verified `DG 0 / DV 0`)

Diagsmith ships **32 visual diagram types**, **12 calibrated light/dark palettes** (with anti-convergence `contract.mjs roll`), **32 1px inline vector icons**, and deterministic math helpers (`recipe.mjs iso / polar`):

| `exploded-axonometric` (Dark 2:1 Isometric · `graphite-studio`) | `sankey` (Warm Bezier Flow · `editorial-stone`) |
|---|---|
| <img src="docs/images/diagsmith-gallery-exploded.png" alt="Dark 2:1 exploded axonometric 5-layer agent stack" width="100%"> | <img src="docs/images/diagsmith-gallery-sankey.png" alt="Warm editorial cubic-bezier Sankey flow diagram" width="100%"> |
| **`loop-flywheel` (Midnight Radial Flywheel · `midnight-slate`)** | **`quadrant` (Warm Archive 2×2 Matrix · `warm-archive`)** |
| <img src="docs/images/diagsmith-gallery-flywheel.png" alt="Dark midnight radial reinforcing flywheel" width="100%"> | <img src="docs/images/diagsmith-gallery-quadrant.png" alt="Warm archive 2x2 strategy quadrant" width="100%"> |
| **`radar` (6-Axis Polar Profile · `crisp-slate`)** | **`waterfall` (Swiss-Grid Signed Bridge · `swiss-grid`)** |
| <img src="docs/images/diagsmith-gallery-radar.png" alt="Crisp slate 6-axis polar radar chart" width="100%"> | <img src="docs/images/diagsmith-gallery-waterfall.png" alt="Swiss-grid P95 latency waterfall bridge chart" width="100%"> |

### Before / After Comparison & Sequence Sample

<p align="center">
  <img src="docs/images/diagsmith-ab-compare.png" alt="Diagsmith comparison: left shows CJK overflow, diagonal arrows transiting boxes, node overlap and drop shadows; right shows clean orthogonal Diagsmith output with 0 errors" width="100%">
</p>

<details>
<summary>View OAuth 401 Token Refresh Sequence Sample (continuous lifelines + activation bars + ALT, 0 error)</summary>

<p align="center">
  <img src="docs/images/diagsmith-sample-oauth.png" alt="OAuth Bearer call and 401 token refresh sequence diagram generated and verified by Diagsmith" width="100%">
</p>

</details>

| Capability | Details |
|---|---|
| **5 Modes & 4 Importers** | `generate`, `refine` (minimal diff), `redraw` (**Mermaid incl. gitGraph, draw.io incl. compressed XML, Excalidraw, PlantUML** with Fidelity Ledger), **`review` (standalone audit)**, and `contract` |
| **Vismith Interop & Anti-Convergence** | `contract.mjs inherit --vismith .vismith/contract.json` calibrates WCAG AA contrast automatically; `contract.mjs roll` tracks recent palettes to avoid repetitive looks |
| **Two-Layer Verification & Export** | 14 static/geometric rules (`DG-01~14`, incl. sequence lifeline occlusion & CJK width, SARIF) + 8 Chrome CDP `getBBox()` DOM gates (`DV-01~08`) + `--export-png`, `--export-svg`, and `--export-pdf` |

---

## 3. Cutsmith — Real-Footage Sourcing & FFmpeg Editing

### Dark Precision NLE Console: Free Sourcing → Multi-Track Ducking → Two-Stage QA

<p align="center">
  <img src="docs/images/cutsmith-pipeline-qa.png" alt="Cutsmith dark NLE workbench: 5 free footage sources, multi-track timeline with audio waveforms and -12 dB voice ducking, VC-01~12 and VR-01~08 gates" width="100%">
</p>

### Real FFmpeg 9.1 Output: Automated 3×3 Contact Sheet (`VR-08`)

Rendered directly by `cutsmith/scripts/edit.mjs` + `verify.mjs` on local FFmpeg 9.1, combining `Diagsmith` PNG cards (padded without clipping) and motion footage:

<p align="center">
  <img src="docs/images/cutsmith-contact-sheet.png" alt="Real 3x3 Contact Sheet generated by Cutsmith and FFmpeg 9.1" width="100%">
</p>

| Capability | Details |
|---|---|
| **Hard Zero-Gen-API Contract** | `.cutsmith/contract.json` locks `allowGenerativeApi: false` (`VC-12`), 8 platform profiles, 5 editorial rhythm tables, `-14 LUFS` loudness target, caption limits, and a ≤ 4 transition whitelist |
| **5 Free Sources + Reference Breakdown** | Search/download from **Archive.org, NASA, Wikimedia Commons** (zero keys) and **Pexels / Pixabay** (free keys) with `--thumbs` frame contact selection and `provenance.json`; `analyze.mjs` adds `ref-brief`, `scene-detect`, `silence-detect`, and `beat-detect` |
| **Pro FFmpeg Engine & Two-Stage QA** | `checks.mjs` (`VC-01~12`, SARIF) prevents trim overruns, slideshow pacing, and caption overlap; `edit.mjs` runs **`xfade` transitions, cross-source color grading, `afftdn` voice denoise, one-command `--silence-cut`**, `sidechaincompress` ducking, and `loudnorm`; `verify.mjs` (`VR-01~08`) checks black/freeze/silence/LUFS and outputs a 3×3 Contact Sheet |

---

## 4. Wordsmith — Bilingual (ZH + EN) De-AI Prose & Diff Guard

### Editorial Proof Sheet: Red-Pen Cleanup + `WD-01~05` Zero-Loss Receipt

<p align="center">
  <img src="docs/images/wordsmith-bilingual-diff.png" alt="Wordsmith ivory editorial proof sheet showing aiScore drop from 88/100 to 0/100 and WD-01~05 zero-loss verification receipt" width="100%">
</p>

| Gate | Rule Range | Coverage |
|---|---|---|
| **Bilingual Linter** (`checks.mjs`, masking code/URLs/quotes first) | `WS-01 ~ WS-15` | Native Chinese (16 patterns) & full English (26 patterns) with **Keep boundaries** so legitimate voice survives; adds heading-echo (`WS-13`), meta-narration (`WS-14`), mixed ZH punctuation (`WS-15`), `aiScore` (0–100), `--compare` delta, and SARIF |
| **Fact-Preservation Diff** (`verify-diff.mjs`) | `WD-01 ~ WD-05` | Programmatically checks before vs. after to guarantee 100% preservation of direct quotes, numbers/dates/percentages/versions, fenced code blocks, link URLs, and protected glossary terms |

---

## Cross-Skill Relay & Installation

1. Build your app UI with **Vismith** and lock `.vismith/contract.json`.
2. Inherit that palette into **Diagsmith** (`contract.mjs inherit`) to draw brand-matched diagrams and export 2x PNG plates.
3. Combine those vector PNG cards with free stock footage and local recordings in **Cutsmith** to cut a launch video with zero generative APIs.
4. Run **Wordsmith** on your docs, release notes, and captions, then confirm with `verify-diff.mjs` that every metric, quote, and code block survived intact.

```bash
npm test          # 155 automated tests across all 4 skills (incl. real Chrome CDP & FFmpeg 9.1 end-to-end checks)
npm run budget    # enforce model-facing byte budgets across all 4 skills (89 files)
```

Docs & references: `vismith/`, `diagsmith/`, `cutsmith/`, `wordsmith/`, `tests/`, [docs/research/](docs/research/), and [eval/README.md](eval/README.md).

Licensed under **[Mozilla Public License 2.0 (`MPL-2.0`)](LICENSE)** — file-level weak copyleft: modifications to existing Design-Skills source files that are distributed must be shared under `MPL-2.0`, while combining and distributing Design-Skills inside proprietary or closed-source commercial software is permitted with standard attribution ([`NOTICE`](NOTICE)). Commercial dual-licensing is also available from **KodaX-AI** (see [`CONTRIBUTING.md`](CONTRIBUTING.md) for contributor terms). Earlier copies distributed under Apache-2.0 or KAI-FCL 1.1 remain governed by the license distributed with those copies.

- Adapted entries in `vismith/assets/knowledge/` remain under their original licenses ([SOURCES.md](vismith/assets/knowledge/SOURCES.md), [NOTICE](NOTICE)): `unslop` (CC BY 4.0), `ui-ux-pro-max-skill` (MIT), `hallmark` (MIT).
- Clean-room mechanism studies ([docs/research/](docs/research/); no upstream code or prose copied): [impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0), [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT), [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) (GNU AGPLv3), and [humanizer](https://github.com/blader/humanizer) (MIT).
