# Design-Skills

**English** | [简体中文](./README.md)

A suite of **contract-driven, self-verifying, zero-dependency (Node ≥ 18)** design and creative skills for coding agents—covering frontend UI, technical diagrams, real-footage video editing, and Chinese/English prose.  
Every skill turns taste into files your project can **read, verify deterministically, and remember across sessions**.

Compatible with Claude Code, Codex, Cursor, KodaX, and any host implementing the Agent Skills spec.

```bash
# Install the full suite (vismith / diagsmith / cutsmith / wordsmith)
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# Global install (KodaX / universal Agent Skills directory)
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

<p align="center">
  <img src="docs/images/suite-architecture.png" alt="Design-Skills 4-skill architecture: Vismith, Diagsmith, Cutsmith, and Wordsmith sharing Contract, Static Gate, Runtime Gate, and Project Memory" width="100%">
</p>

*The architecture plate above was drawn and exported by [Diagsmith](diagsmith/SKILL.md) with 0 errors / 0 warnings across static/geometric rules (`DG-01~14`) and real Chrome CDP `getBBox()` gates (`DV-01~08`) ([source HTML](docs/images/suite-architecture.html)).*

---

## Suite Overview: Four Self-Contained Skills, One Engineering Backbone

Each skill folder works standalone with zero npm dependencies and enforces the same closed loop: **Machine-Readable Contract → Static Deterministic Gate (with SARIF) → Runtime / Render / Diff Gate → Cross-Session Memory**.

| Skill | Focus | Machine Contract | Static Gate | Runtime / Verification Gate | Entry |
|---|---|---|---|---|---|
| **Vismith** | Production frontend UI generation, refinement, redesign & review | `.vismith/contract.json`<br>(30 palettes × 12 surfaces × 12 type pairings) | `CHK-01 ~ CHK-15`<br>Contrast, tokens, spacing, semantics, focus, hover-shift | Chrome CDP `V-01 ~ V-12`<br>+ 6-dim visual polish loop | [vismith/SKILL.md](vismith/SKILL.md) |
| **Diagsmith** | Editorial self-contained HTML+SVG diagrams, redraw & review | `.diagsmith/contract.json`<br>(**auto-inherits `.vismith/contract.json`**) | `DG-01 ~ DG-14`<br>Orthogonal routing, transit, mask order, CJK width, contrast | Chrome CDP `DV-01 ~ DV-08`<br>Real `getBBox()` overflow/collision + PNG/SVG export | [diagsmith/SKILL.md](diagsmith/SKILL.md) |
| **Cutsmith** | **Zero-Gen-API** real-footage sourcing & FFmpeg video editing | `.cutsmith/contract.json`<br>(locks `allowGenerativeApi: false`, profile, rhythm, LUFS) | `VC-01 ~ VC-12`<br>Trim bounds, duration, provenance, anti-slideshow, captions | FFmpeg `VR-01 ~ VR-08`<br>Black/freeze/silence/LUFS + 3×3 Contact Sheet | [cutsmith/SKILL.md](cutsmith/SKILL.md) |
| **Wordsmith** | **Chinese + English** bilingual de-AI prose & voice linter | `.wordsmith/contract.json`<br>(5 registers + protected glossary + custom lexicons) | `WS-01 ~ WS-12`<br>Masks code & quotes; outputs 0–100 `aiScore` | Diff `WD-01 ~ WD-05`<br>Zero-loss quotes, numbers, code blocks, URLs, glossary | [wordsmith/SKILL.md](wordsmith/SKILL.md) |

### How the Four Skills Work Together

1. **Brand inheritance**: Initialize `.vismith/contract.json` for your app, then run `diagsmith/scripts/contract.mjs inherit` to mirror your palette and typography into diagrams with automatic WCAG AA contrast calibration.
2. **Vector title/explainer cards in video**: Export crisp PNG diagrams from `Diagsmith` and drop them into `Cutsmith` timelines as `kind: "image-card"`—zero generative image APIs required.
3. **Human prose with verified fidelity**: Polish UI copy, docs, and video scripts/captions with `Wordsmith`, backed by `verify-diff.mjs` to guarantee zero silent corruption of numbers, quotes, links, or code.

---

## 1. Vismith — Design-Aware, Self-Verifying Frontend UI Skill (v0.5)

### Before / After: No Design Skill vs. Vismith (Matched Light & Dark Pairs)

Both pairs hold theme polarity constant: same model, same verbatim prompt, strictly isolated sessions, rendered identically at `1280×800` via `capture.mjs`.

| Scenario | No Design Skill (Baseline) | With Vismith v0.3 |
|---|---|---|
| **Light Homepage**<br>Cloud cost & billing analytics platform | <img src="docs/images/ab-light-baseline-1280.png" alt="Baseline light homepage" width="100%"><br>Centered AI template + clipped fake macOS chrome; **10 rendered WCAG contrast errors**, 155 hard-coded colors | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith light homepage" width="100%"><br>Cool-tinted ledger + 5:7 asymmetric hero + interactive billing sheet; **0 errors / 0 warnings** (`V-01~V-05`) |
| **Dark Dashboard**<br>API gateway & telemetry overview | <img src="docs/images/ab-dark-baseline-1280.png" alt="Baseline dark dashboard" width="100%"><br>Navy-cyan neon + nested cards + missing focus style; **10 rendered WCAG contrast errors** | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith dark dashboard" width="100%"><br>4-step graphite luminance ladder + crisp white CTA + interactive P95 track; **0 errors / 0 warnings** (`V-01~V-05`) |

<details>
<summary>View 390×844 mobile comparison & E4/E5 four-arm blind benchmark evidence</summary>

| No Design Skill (390×844) | With Vismith v0.3 (390×844) |
|---|---|
| <img src="docs/images/ab-dark-baseline-390.png" alt="Baseline mobile" width="280"> | <img src="docs/images/ab-dark-vismith-390.png" alt="Vismith mobile" width="280"> |

| Evaluation | Task | A (None) | B (ui-ux-pro-max) | C (impeccable) | D (Vismith) |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | Full briefs × 4 scenarios | 19.75 | 20.50 | 20.88 | **21.75** (only 0/0 deterministic arm) |
| [E5](eval/results/E5-2026-11-23.md) | One-sentence prompts × 2 topics × 2 seeds | 18.50 | 20.13 | **23.75** | 22.88 |

<img src="docs/images/v03-markov-chain.png" alt="Vismith E5 Markov chain explainer" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Vismith E5 Circle of Fifths explainer" width="49%">

</details>

### 12 Orthogonal Surface Grammars

The exact same interactive page (["Acoustic Focus Desk"](eval/style-lab/index.html)) rendered at `1280×800` across Surface Grammars (100% offline, all 12 verified **0 errors / 0 warnings** across `capture.mjs` `V-01~V-11`):

| `clean-layered` | `neumorphism` | `glassmorphism` |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism" width="100%"> |
| **`neobrutalism`** | **`tactile-hardware`** | **`crt-synth`** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth" width="100%"> |

<details>
<summary>View the remaining 6 Surface Grammars (Claymorphism / Paper Cut / Candy Arcade / Risograph / Retro OS / E-Ink)</summary>

| `claymorphism` | `paper-cut` | `candy-arcade` |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade" width="100%"> |
| **`risograph-bauhaus`** | **`retro-os`** | **`e-ink-paper`** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper" width="100%"> |

</details>

---

## 2. Diagsmith — Editorial Diagrams & Deterministic Geometry/DOM Verification

- **5-mode lifecycle**: `generate`, `refine` (minimal diff), `redraw` (extracts Mermaid / `.drawio` including raw-deflate compressed XML, redraws with a Fidelity Ledger), **`review` (standalone audit for any existing SVG/HTML/Mermaid diagram)**, and `contract`.
- **Direct Vismith interop**: `contract.mjs inherit --vismith .vismith/contract.json` maps app tokens to diagram roles with automatic WCAG AA contrast calibration; also ships 12 calibrated palettes and 7 size/type-ramp presets.
- **Two-layer verification**:
  - `checks.mjs` (`DG-01 ~ DG-14`, SARIF): accessible SVG `<title>/<desc>`, offline safety, viewBox bounds, node overlap with exact pixel move hints, orthogonal-only connectors, non-endpoint transit, port spacing/stacking, paint-order label mask clipping, **CJK-aware text width estimation**, zero-shadow anti-slop, focal color budget, and WCAG contrast.
  - `render.mjs` (`DV-01 ~ DV-08`): zero-Playwright local Chrome/Edge CDP running **real `getBBox()` text-overflow and text-collision checks**, plus `--export-png` and standalone `--export-svg`.

---

## 3. Cutsmith — Real-Footage Sourcing & FFmpeg Editing (Zero Generative APIs)

- **Hard no-gen-API contract**: `.cutsmith/contract.json` enforces `allowGenerativeApi: false` (verified by `VC-12`), locking resolution/fps profiles (8 platform presets), 5 editorial rhythm tables, loudness target (`-14 LUFS`), caption readability, and a ≤4 transition whitelist.
- **5 free footage sources + provenance**: Search and download from **Archive.org, NASA, and Wikimedia Commons** with zero API keys, plus **Pexels and Pixabay** with free developer keys, logging `provenance.json` automatically; `probe.mjs` inspects all local clips via `ffprobe` before planning.
- **4 editing modes**: `montage`, `clip-cut`, `broll-polish`, and `review`.
- **Two-layer quality gates**:
  - Pre-render `checks.mjs` (`VC-01 ~ VC-12`, SARIF): catches trim out-of-bounds (preventing tail freeze frames), missing assets, duration drift, adjacent repeats, slideshow risk, disallowed transitions, caption overlaps/CPS, and missing provenance.
  - Deterministic `edit.mjs` (supports `--dry-run` auditable FFmpeg plans with `scale+crop`, voiceover `sidechaincompress` ducking, `loudnorm`, SRT burn-in, and `diagsmith` PNG cards) + post-render `verify.mjs` (`VR-01 ~ VR-08`: container/resolution/duration, `blackdetect`, `freezedetect`, `silencedetect`, `ebur128` loudness, and 3×3 Contact Sheet).

---

## 4. Wordsmith — Bilingual (Chinese + English) De-AI Prose & Fact-Preservation Guard

- **First-class Chinese & English rules**: Eliminates both Chinese AI patterns (假转折 `不仅…更是…`, buzzword clusters like `赋能/抓手/底层逻辑/范式转移`, nested `的`-chains, forced moral closers, chatbot residue) and English tells (Not-X-but-Y, staged openers, stock AI clusters, shallow `-ing` commentary, em-dash overload).
- **Code & quote safe (`checks.mjs`, `WS-01 ~ WS-12`)**: Masks YAML frontmatter, fenced/inline code, URLs, and direct quotes (`"..."` / `“...”` / `「...」`) before scanning; outputs an objective `aiScore` (0–100), rhythm stats, and SARIF.
- **Zero-loss rewrite verifier (`verify-diff.mjs`, `WD-01 ~ WD-05`)**: Compares original vs. edited prose to guarantee 100% preservation of direct quotes, numbers/dates/percentages/versions, fenced code blocks, link URLs, and contract-protected glossary terms.

---

## Development

```bash
npm test          # 151 automated tests across all 4 skills (incl. real Chrome CDP & FFmpeg end-to-end checks)
npm run budget    # enforce model-facing byte budgets across all 4 skills (89 files)
```

Repository layout: `vismith/`, `diagsmith/`, `cutsmith/`, `wordsmith/`, `tests/`, `docs/` (including [docs/research/](docs/research/)), and `eval/`.

## License and Acknowledgements

Source-available, not open source. Licensed under [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE): free for personal learning and non-commercial use; commercial or organizational use requires written permission from KodaX-AI.

- Adapted entries in `vismith/assets/knowledge/` remain under their original licenses ([SOURCES.md](vismith/assets/knowledge/SOURCES.md), [NOTICE](NOTICE)): `unslop` (CC BY 4.0), `ui-ux-pro-max-skill` (MIT), `hallmark` (MIT).
- Clean-room mechanism studies (documented in [docs/research/](docs/research/); no upstream code or prose was copied): [impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0), [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT), [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) (GNU AGPLv3), and [humanizer](https://github.com/blader/humanizer) (MIT).
