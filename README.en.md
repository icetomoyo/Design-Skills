# Design-Skills

**English** | [简体中文](./README.md)

A suite of **contract-driven, self-verifying, zero-dependency (Node ≥ 18)** design and creative skills for coding agents—covering **frontend UI (Vismith), editorial diagrams (Diagsmith), real-footage video editing (Cutsmith), and Chinese + English prose (Wordsmith)**.  
Every skill turns craft into machine-readable files your project can **verify deterministically and remember across sessions**.

Compatible with Claude Code, Codex, Cursor, KodaX, and any host implementing the Agent Skills spec.

```bash
# Install all four skills (vismith / diagsmith / cutsmith / wordsmith)
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# Global install to universal Agent Skills directory (KodaX / Antigravity / multi-host)
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 4-skill architecture: Vismith, Diagsmith, Cutsmith, and Wordsmith sharing Contract, Static Gate, Runtime Gate, and Project Memory" width="100%">
</p>

*The architecture plate above was authored and exported by [Diagsmith](diagsmith/SKILL.md) with 0 errors / 0 warnings across static/geometric checks (`DG-01~14`) and real Chrome CDP `getBBox()` gates (`DV-01~08`) ([source HTML](docs/images/suite-architecture.html)).*

---

## Suite Overview & Selection Guide

Each skill folder works standalone with zero npm dependencies and enforces one shared closed loop: **Machine-Readable Contract → Static Deterministic Gate (with SARIF) → Runtime / Render / Diff Gate → Cross-Session Memory**.

| Skill | Best For | Contract | Static Gate | Runtime / Visual Gate | Optional Local Runtime | Entry |
|---|---|---|---|---|---|---|
| **Vismith** | Production frontend UI generation, refinement, redesign & review | `.vismith/contract.json`<br>30 palettes × 12 surfaces × 12 type pairings | `CHK-01 ~ CHK-15`<br>Contrast, tokens, spacing, semantics, focus, hover-shift | Chrome CDP `V-01 ~ V-12`<br>+ 6-dim visual polish loop | Local Chrome / Edge (degrades cleanly) | [vismith/SKILL.md](vismith/SKILL.md) |
| **Diagsmith** | Architecture, sequence, flow diagrams, Mermaid/draw.io redraw & review | `.diagsmith/contract.json`<br>**auto-inherits `.vismith/contract.json`** | `DG-01 ~ DG-14`<br>Orthogonal routing, transit, mask order, CJK width, contrast | Chrome CDP `DV-01 ~ DV-08`<br>Real `getBBox()` overflow/collision + PNG/SVG export | Local Chrome / Edge (degrades cleanly) | [diagsmith/SKILL.md](diagsmith/SKILL.md) |
| **Cutsmith** | **Zero-Gen-API** free footage montage, long-video clip cutting, B-roll polish & video QA | `.cutsmith/contract.json`<br>Locks `allowGenerativeApi: false`, profile, rhythm, LUFS | `VC-01 ~ VC-12`<br>Trim bounds, duration, provenance, anti-slideshow, captions | FFmpeg `VR-01 ~ VR-08`<br>Black/freeze/silence/LUFS + 3×3 Contact Sheet | Local FFmpeg / FFprobe (`--dry-run` fallback) | [cutsmith/SKILL.md](cutsmith/SKILL.md) |
| **Wordsmith** | Chinese, English, or bilingual de-AI editing, voice matching & prose review | `.wordsmith/contract.json`<br>5 registers + protected glossary + custom lexicons | `WS-01 ~ WS-12`<br>Masks code & quotes; outputs 0–100 `aiScore` | Diff `WD-01 ~ WD-05`<br>Zero-loss quotes, numbers, code blocks, URLs, glossary | None (pure Node ≥ 18) | [wordsmith/SKILL.md](wordsmith/SKILL.md) |

---

## 1. Vismith — Frontend UI Design & Three-Layer Visual Verification

### Matched Light & Dark Before/After Pairs

Same model, same verbatim prompt, fixed theme polarity, strictly isolated sessions, rendered identically at `1280×800` via `capture.mjs`.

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

### Multi-Shape Light & Dark Gallery (All Verified `DG 0 error / DV 0 error`)

Not just boxes and arrows—Diagsmith ships **32 visual diagram types**, **12 light/dark palettes** (with anti-convergence `contract.mjs roll`), **32 1px inline vector icons**, and deterministic math helpers (`recipe.mjs iso / polar`):

| `exploded-axonometric` (Dark 2:1 Isometric · `graphite-studio`) | `sankey` (Warm Bezier Flow · `editorial-stone`) |
|---|---|
| <img src="docs/images/diagsmith-gallery-exploded.png" alt="Dark 2:1 exploded axonometric 5-layer agent stack" width="100%"> | <img src="docs/images/diagsmith-gallery-sankey.png" alt="Warm editorial cubic-bezier Sankey flow diagram" width="100%"> |
| **`loop-flywheel` (Dark Radial Flywheel · `midnight-slate`)** | **`quadrant` (Warm Archive 2×2 Matrix · `warm-archive`)** |
| <img src="docs/images/diagsmith-gallery-flywheel.png" alt="Dark midnight radial reinforcing flywheel" width="100%"> | <img src="docs/images/diagsmith-gallery-quadrant.png" alt="Warm archive 2x2 strategy quadrant" width="100%"> |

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

- **5-mode lifecycle + 4 importers**: `generate`, `refine` (minimal diff), `redraw` (**Mermaid incl. gitGraph + draw.io incl. compressed XML + Excalidraw + PlantUML** with Fidelity Ledger), **`review` (standalone audit)**, and `contract`.
- **Direct Vismith interop & anti-convergence**: `contract.mjs inherit --vismith .vismith/contract.json` calibrates WCAG AA contrast automatically; `contract.mjs roll` avoids repeating recent palettes; `recipe.mjs` loads 32 diagram recipes, 32 vector icons, and iso/polar projections on demand.
- **Two-layer verification + PNG/SVG/PDF export**: 14 static/geometric rules (`DG-01 ~ DG-14`, incl. sequence lifeline occlusion & CJK width, SARIF) + 8 real Chrome CDP `getBBox()` DOM gates (`DV-01 ~ DV-08`) + `--export-png`, `--export-svg`, and `--export-pdf`.

---

## 3. Cutsmith — Real-Footage Sourcing & FFmpeg Editing (Zero Generative APIs)

### End-to-End Workbench: Free Footage Sourcing → Multi-Track EDL → Two-Stage QA

<p align="center">
  <img src="docs/images/cutsmith-pipeline-qa.png" alt="Cutsmith pipeline: 5 free footage sources, multi-track timeline with voice ducking, and VC-01~12 + VR-01~08 gates" width="100%">
</p>

### Real FFmpeg 9.1 Output: Automated 3×3 Contact Sheet (`VR-08`)

Generated directly by `cutsmith/scripts/edit.mjs` + `verify.mjs` on local FFmpeg 9.1, combining `Diagsmith` PNG cards (padded without clipping) and motion footage:

<p align="center">
  <img src="docs/images/cutsmith-contact-sheet.png" alt="Real 3x3 Contact Sheet generated by Cutsmith and FFmpeg 9.1" width="100%">
</p>

- **Hard no-gen-API contract**: `.cutsmith/contract.json` locks `allowGenerativeApi: false` (`VC-12`), 8 platform profiles, 5 editorial rhythm tables, `-14 LUFS` loudness target, caption limits, and a ≤4 transition whitelist.
- **5 free footage sources + auto thumbnails + reference video analysis**: Search/download from **Archive.org, NASA, Wikimedia Commons** (zero keys) and **Pexels / Pixabay** (free keys) with `--thumbs` visual contact selection and `provenance.json`; `analyze.mjs` provides `ref-brief` reference pacing breakdown, `scene-detect`, `silence-detect`, and `beat-detect`; `checkpoint.mjs` enforces resumable human approval gates.
- **Pro FFmpeg editing & two-stage QA**: `checks.mjs` (`VC-01 ~ VC-12`, SARIF) prevents trim overruns, missing assets, slideshow pacing, and caption collisions; `edit.mjs` supports real **`xfade` dissolve/fade-black transitions**, **cross-source color grading** (`warm-film`/`cool-doc`/`bw-archive`), **`afftdn` voice denoise**, **one-command `--silence-cut` dead-air removal**, `sidechaincompress` ducking, `loudnorm`, and SRT burn; `verify.mjs` (`VR-01 ~ VR-08`) checks black/freeze/silence/LUFS and outputs a 3×3 Contact Sheet.

---

## 4. Wordsmith — Bilingual (Chinese + English) De-AI Prose & Fact-Preservation Guard

### Bilingual Before/After & Zero-Loss Diff Receipt (`WD-01 ~ WD-05`)

<p align="center">
  <img src="docs/images/wordsmith-bilingual-diff.png" alt="Wordsmith bilingual before/after comparison showing aiScore drop from 88/100 to 0/100 and WD-01~05 zero-loss verification receipt" width="100%">
</p>

- **Native Chinese (16 patterns) & English (full 26 patterns) with Keep boundaries (`WS-01 ~ WS-15`)**: Masks YAML frontmatter, fenced/inline code, URLs, and direct quotes (`"..."` / `“...”` / `「...」`) before scanning; catches Chinese tells, English tells, heading repetition (`WS-13`), meta-narration (`WS-14`), and mixed Chinese/half-width punctuation (`WS-15`), outputting an objective `aiScore` (0–100), `--compare` score delta, and SARIF.
- **Zero-loss rewrite verifier (`verify-diff.mjs`, `WD-01 ~ WD-05`)**: Verifies before vs. after text to guarantee 100% preservation of direct quotes, numbers/dates/percentages/versions, fenced code blocks, link URLs, and contract-protected glossary terms.

---

## How the Four Skills Work Together

1. Build your app UI with **Vismith** and lock `.vismith/contract.json`.
2. Inherit that exact palette into **Diagsmith** (`contract.mjs inherit`) to draw brand-matched architecture and sequence diagrams, exporting crisp 2x PNG plates.
3. Drop those vector PNG cards alongside real free stock footage and local screen recordings into **Cutsmith** to cut a launch video with zero generative APIs.
4. Run **Wordsmith** on your docs, release notes, and video captions—and verify with `verify-diff.mjs` that every metric, quote, and code snippet survived intact.

---

## Development & License

```bash
npm test          # 155 automated tests across all 4 skills (incl. real Chrome CDP & FFmpeg end-to-end checks)
npm run budget    # enforce model-facing byte budgets across all 4 skills (89 files)
```

Repository layout: `vismith/`, `diagsmith/`, `cutsmith/`, `wordsmith/`, `tests/`, `docs/` (including clean-room upstream studies in [docs/research/](docs/research/)), and `eval/`.

Source-available, not open source. Licensed under [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE): free for personal learning and non-commercial use; commercial or organizational use requires written permission from KodaX-AI.

- Adapted entries in `vismith/assets/knowledge/` remain under their original licenses ([SOURCES.md](vismith/assets/knowledge/SOURCES.md), [NOTICE](NOTICE)): `unslop` (CC BY 4.0), `ui-ux-pro-max-skill` (MIT), `hallmark` (MIT).
- Clean-room mechanism studies ([docs/research/](docs/research/); no upstream code or prose copied): [impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0), [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT), [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) (GNU AGPLv3), and [humanizer](https://github.com/blader/humanizer) (MIT).
