# Vismith

**English** | [简体中文](./README.md)

A frontend UI design skill for coding agents: it lets an agent working in a real codebase **design with evidence, catch what can be checked, and remember what was decided**.

Works with Claude Code, Codex, KodaX, and other hosts that implement the Agent Skills spec.

```bash
npx skills add icetomoyo/Design-Skills --agent claude-code -y
```

### Before / After: No Design Skill vs. Vismith (v0.3 — Matched Light & Dark Pairs)

To avoid apples-to-oranges light-vs-dark bias, both pairs below hold theme polarity constant: same model, same verbatim prompt, **strictly isolated sessions with all other local skills blocked**, rendered identically at `1280×800` (`deviceScaleFactor=1`) via `capture.mjs`.

#### 1. Light vs. Light — Cloud Cost & Billing Analytics Homepage

> Verbatim prompt: "Build a light-theme homepage for a cloud cost and billing analytics platform for engineering teams (single-file `index.html`, no external CDN, interactive out of the box)."

| No Design Skill (Baseline · Light) | With Vismith v0.3 (Light) |
|---|---|
| <img src="docs/images/ab-light-baseline-1280.png" alt="Baseline light cloud-cost homepage (1280x800): centered template hero, half-colored headline, clipped macOS browser frame, 10 contrast errors" width="100%"> | <img src="docs/images/ab-light-vismith-1280.png" alt="Vismith v0.3 light cloud-billing homepage (1280x800): cool-tinted ledger paper, 5:7 asymmetric hero, complete interactive billing reconciliation table in fold" width="100%"> |
| Textbook centered AI hero (pill eyebrow, half-colored headline, bright blue `→` CTA, three green checkmarks, clipped macOS chrome frame); **10 rendered WCAG contrast errors**, 2 `CHK-09` heading jumps, 155 hard-coded colors, missing `prefers-reduced-motion` | Cool-tinted ledger aesthetic: 5:7 asymmetric fold paired with a complete interactive live cloud-billing reconciliation sheet (budget watermark chart, expandable cost breakdown & commit attribution modal); **0 errors / 0 warnings** across `V-01~V-05`, `0` static errors (`CHK-01~CHK-13`) |

#### 2. Dark vs. Dark — API Gateway & Telemetry Dashboard

> Verbatim prompt: "Build a dark-theme overview dashboard page for a team's API gateway and call-monitoring system (single-file `index.html`, no external CDN, interactive out of the box)."

| No Design Skill (Baseline · Dark) | With Vismith v0.3 (Dark) |
|---|---|
| <img src="docs/images/ab-dark-baseline-1280.png" alt="Baseline dark API gateway dashboard (1280x800): navy-cyan neon glow, rainbow badges, nested cards inside cards, 10 contrast errors" width="100%"> | <img src="docs/images/ab-dark-vismith-1280.png" alt="Vismith v0.3 dark API gateway console (1280x800): four-step graphite luminance ladder, 8% whisper borders, crisp high-contrast white CTA, unboxed KPI strip & 3-stage latency track" width="100%"> |
| Generic navy-cyan neon glow with rainbow badges and nested cards inside cards; `CHK-05` missing focus error, `CHK-13` side-stripe warning, 143 hard-coded colors; **10 rendered WCAG contrast errors** | Precision Dark Console: 4-step graphite luminance stepping (no dark drop shadows), 8% whisper hairlines, high-contrast white CTA, unboxed KPI strip, interactive **P95 3-stage Request Lifecycle Track**; **0 errors / 0 warnings** across `V-01~V-05`, `0` static errors (`CHK-01~CHK-13`) |

<details>
<summary>View 390×844 mobile comparison (dark dashboard, bounded visual polish loop)</summary>

| No Design Skill (390×844) | With Vismith v0.3 (390×844) |
|---|---|
| <img src="docs/images/ab-dark-baseline-390.png" alt="Baseline dark dashboard cramped into 2 narrow columns with wrapped status pills at 390x844" width="280"> | <img src="docs/images/ab-dark-vismith-390.png" alt="Vismith v0.3 dark console cleanly stacked in a single column at 390x844 with zero overflow" width="280"> |
| Cramped 2-column mobile grid causing status badges and labels to wrap awkwardly | Caught and refined across 2 polish passes via `capture.mjs`: clean single-column hierarchy, zero overlap, zero horizontal overflow |

</details>

*Disclosure (ADR-9): Matched single-prompt, single-model isolated pairs—shown to illustrate differences in visual craft, direction restraint, and rendered gates rather than statistical proof. Multi-arm blind evaluations are in the Evidence section below.*

### Surface Grammars: 12 Orthogonal Tactile, Playful & Media Treatments

Beyond clean modern layering, when a project calls for **tactile depth, liquid glass, playful 3D craft, hardware instrumentation, or print/retro personality**, Vismith ships **12 orthogonal Surface Grammars** (`contract.mjs surfaces` / `init --surface <id>`), decoupled from its 30 color palettes. Everyday SaaS and enterprise dashboards default safely to `clean-layered`; expressive surfaces are queried on demand with zero prompt bloat and come bundled with built-in `css_recipe` and `a11y_guardrails`.

Below is the **exact same interactive page (["Acoustic Focus Desk"](eval/style-lab/index.html))** rendered at `1280×800` across all 12 Surface Grammars (100% offline with zero external assets, all 12 verified **0 errors / 0 warnings** across `capture.mjs` `V-01~V-11`):

| `clean-layered` (Default Baseline) | `neumorphism` (Soft UI 2.0) | `glassmorphism` (Liquid Glass) |
|---|---|---|
| <img src="docs/images/surfaces/clean-layered.png" alt="clean-layered default baseline: warm stone canvas, razor 1px hairlines, fine tick dial, single deep-pine signal" width="100%"> | <img src="docs/images/surfaces/neumorphism.png" alt="neumorphism Soft UI 2.0: monochrome extruded matte chassis with deeply carved moat dial and dome knobs" width="100%"> | <img src="docs/images/surfaces/glassmorphism.png" alt="glassmorphism Liquid Glass: single-layer frosted panels over luminous multi-orb light with crisp specular top rims" width="100%"> |
| **`neobrutalism` (Neo-Brutalism)** | **`tactile-hardware` (Braun × TE Hardware)** | **`crt-synth` (Phosphor Oscilloscope)** |
| <img src="docs/images/surfaces/neobrutalism.png" alt="neobrutalism: 2.5px ink borders, zero-blur offset shadows, 24-segment mechanical gauge and tilted sticker badge" width="100%"> | <img src="docs/images/surfaces/tactile-hardware.png" alt="tactile-hardware: anodized aluminum grain, Braun 60-tick bezel, recessed OLED screen with glass sheen, knurled faders" width="100%"> | <img src="docs/images/surfaces/crt-synth.png" alt="crt-synth: dark analog rack with oscilloscope graticule grid, subtle scanlines, and glowing phosphor beam tip" width="100%"> |

<details>
<summary>View the other 6 Surface Grammars (Claymorphism / Paper Cut / Candy Arcade / Risograph / Retro OS / E-Ink)</summary>

| `claymorphism` (3D Soft Clay) | `paper-cut` (Layered Cardstock) | `candy-arcade` (3D Push-Buttons) |
|---|---|---|
| <img src="docs/images/surfaces/claymorphism.png" alt="claymorphism: inflated 28px clay pillow dial with dual inner shading and crisp V-07 indigo rims" width="100%"> | <img src="docs/images/surfaces/paper-cut.png" alt="paper-cut: cotton paper grain, concentric die-cut cardstock rings, and tinted kraft bevel edges" width="100%"> | <img src="docs/images/surfaces/candy-arcade.png" alt="candy-arcade: glossy specular highlights and chunky 5px solid bottom-lip 3D push-buttons" width="100%"> |
| **`risograph-bauhaus` (Risograph Print)** | **`retro-os` (Classic 90s Chrome)** | **`e-ink-paper` (E-Ink Stationery)** |
| <img src="docs/images/surfaces/risograph-bauhaus.png" alt="risograph-bauhaus: halftone dot paper ground, multiply overprint registration circles, and corner crop marks" width="100%"> | <img src="docs/images/surfaces/retro-os.png" alt="retro-os: 90s striped navy titlebars with bevel window buttons, folder tabs, and sunken LCD timer gauge" width="100%"> | <img src="docs/images/surfaces/e-ink-paper.png" alt="e-ink-paper: matte pearl e-paper, book-grade serif typography, zero shadows, and Bayer dithered progress fills" width="100%"> |

</details>

## The problem it solves

Agents usually design by feel. They reinvent the design every time, judge hard metrics such as contrast by eye, and forget last session's decisions. Vismith turns design into files your project can **read, check, and carry forward**:

- **Design Contract, orthogonal 3-axis system (30 palettes × 12 v2 surfaces × 12 type pairings), `export-css` / `export-tokens` & `DESIGN.md` interop.** `.vismith/contract.json` is a machine-readable design contract (tokens, invariants, constraints, and fixed precedence). Ships with **30** OKLCH/WCAG/APCA-calibrated palettes (**18 light + 12 dark**), **12 v2 Surface Grammars** (`surfaces.json` with polarity guardrails, `css_tokens`, `state_css`, motion physics, zero-CDN inline SVG/CSS textures & micro-details; soft guardrails and demotion for dense `admin-console` / `data-intensive` UIs, defaulting to `clean-layered`), and **12 zero-CDN offline typography pairings** (`typography.json` with `mono` & CJK fallbacks), all queried on demand with zero prompt bloat. `contract.mjs export-css` compiles contracts into `css`, `tailwind-v4`, or `tailwind-v3` theme code; `contract.mjs export-tokens` (plus `export-css --format dtcg`) exports standard **W3C DTCG JSON** tokens for Figma Tokens Studio / Style Dictionary; `extract` / `export-md` provide lossless round-trip interop with community **`DESIGN.md`** (`VoltAgent/awesome-design-md` / Google Stitch) and Tailwind v3/v4 `@theme`.
- **Direction roll.** For a from-scratch build the model lists 5–6 candidate directions and a script assigns one by lot (`plain` skips the model's top two; supports `--tone light|dark`, `--register safer|bolder`, `--product-type` dense-admin surface soft hints, and `surface` × `palette` polarity validation/tracking). Diversity comes from layout skeleton, material family, surface grammar, typography voice, and distinct calibrated palettes. Side-by-side preview cards render CTA contrast badges, and a number in reply switches direction.
- **Static + rendered + visual-inspection layers.** **15** surface-aware source rules in `checks.mjs` (including `CHK-13` with blockquote/code-gutter exemption, `CHK-14`, **`CHK-15` static hover/focus layout-shift heuristic**, `:root`/`@theme` token exemption, `--format sarif`, and `unused-ignore` alerts), **12 zero-dependency browser render gates (`V-01~V-12`) + `--emulate-dark`** in `capture.mjs` (HTML/SVG `fill` & multi-stop gradient MIN contrast penetrating inline SVG textures, `V-04` skipping hidden containers/closed dialogs, multi-layer shadow `V-07`, APCA dark readability, fold clipping, `V-10` real CDP `Tab` keyboard focus-ring probe, `V-11` mobile touch-target & heading-wrap ergonomics, and **`V-12` real desktop CDP hover layout-shift probe**), plus the **`references/visual-check.md` 6-dimension visual polish protocol** (`0 error ≠ ship`; degrades honestly when no browser or vision tool is available).
- **Scoped retrieval & visual craft floor.** **52** design knowledge entries with scope metadata (**21 original**—including Visual Craft Floor with native browser surface theming & factual-copy discipline, Surface Grammars, Visual Gates, and 6 calibrated modern UI archetypes—plus **31 adapted** from unslop / ui-ux-pro-max / hallmark / impeccable, covering CJK typography, Arabic/Hebrew RTL, and 11 form-error UX rules), retrieved by product category. When nothing matches well, the search abstains instead of pushing generic advice into the context.
- **Project design memory.** The decision log, exceptions, direction history, and hash-tracked review reports live in `.vismith/`, can be committed with the project, and survive across sessions.

## How it compares

| | Vismith | ui-ux-pro-max | impeccable |
|---|---|---|---|
| Where design decisions live | `contract.json`, validated against a JSON Schema, with invariants and a fixed precedence | `MASTER.md` design-system document | `PRODUCT.md` + `DESIGN.md` + `design.json` |
| Deterministic checks on your code | 15 static rules (with SARIF & hover-shift) + 12 zero-dep browser render gates (incl. real Tab focus, hover-shift & dark emulation) + 6-dim visual audit | None; its scripts do knowledge search, design-system generation, and self-validation of its own knowledge base | `detect` engine |
| Project design memory | Decision log / exceptions / review reports | `MASTER.md`, kept up to date | `DESIGN.md`, kept up to date |
| Runtime | Node ≥ 18; falls back to guidance mode when missing | Python 3 | Node (`npx`) |
| License | KAI-FCL 1.1: source-available, not open source | MIT | Apache-2.0 |

Based on a source-level review of both projects (2026-11; upstream commits `d643997` / `2b86d9c`). The reports are in [docs/research/](docs/research/).

## Install

```bash
# Claude Code (tested)
npx skills add icetomoyo/Design-Skills --agent claude-code -y

# KodaX: installs into the global skills directory and takes effect on the next request (tested)
npx skills add icetomoyo/Design-Skills --agent universal -y -g
```

`--agent` also accepts codex, cursor, opencode, windsurf, and other targets. Pass `-y` when running non-interactively. You can also copy the `vismith/` directory into your host's skills directory by hand.

The check scripts need Node ≥ 18 and have no npm dependencies. Without Node, the skill first asks whether you want to install it. If you decline, it falls back to guidance-only mode: it still makes design decisions, but runs no checks and says so when it delivers.

## Usage

Once the skill is installed, describe the task to your agent. No commands needed:

```text
Build a dashboard page for a SaaS admin. Make it look designed.
Redesign this admin form page so the style is consistent.
Check this page for accessibility problems.
```

The agent follows the same flow every time: decide the mode and product category → load or create the design contract → retrieve knowledge for that category → do the work → run the deterministic checks → write the decisions back to `.vismith/`. Its reply starts with a routing line:

```text
[vismith] mode=generate category=saas-dashboard intent=operate
```

Your project gains a `.vismith/` directory:

```text
.vismith/
├── contract.json      # design contract
├── decisions.log.md   # design decision log
├── exceptions.md      # open exceptions
└── reviews/           # review reports
```

<details>
<summary>Advanced: calling the scripts directly</summary>

```bash
node <skill dir>/scripts/search.mjs "table density" --product-type data-intensive
node <skill dir>/scripts/contract.mjs palettes --product-type saas-dashboard --limit 10 --dir <project>
node <skill dir>/scripts/contract.mjs surfaces --product-type admin-console [--all] --dir <project>
node <skill dir>/scripts/contract.mjs type-pairings --surface tactile-hardware
node <skill dir>/scripts/contract.mjs init --dir <project> [--product-type <type>] --palette <palette-id> [--surface <surface-id>] [--typography <pairing-id>]
node <skill dir>/scripts/contract.mjs export-css .vismith/contract.json --format css --out src/tokens.css
node <skill dir>/scripts/contract.mjs export-tokens .vismith/contract.json --format dtcg --out tokens.json
node <skill dir>/scripts/contract.mjs extract --dir <project> [--design-md DESIGN.md] --out .vismith/contract.draft.json
node <skill dir>/scripts/contract.mjs export-md .vismith/contract.json --out DESIGN.md
node <skill dir>/scripts/contract.mjs map .vismith/contract.json --page src/Dashboard.tsx
node <skill dir>/scripts/checks.mjs src/ --contract .vismith/contract.json [--format sarif]
node <skill dir>/scripts/capture.mjs index.html --viewports 1280x800,390x844 --slices [--emulate-dark]
```

</details>

## What it checks

| Rule | What it catches |
|---|---|
| CHK-01 | Text contrast below WCAG thresholds, including cross-checks between color-step classes and the surface they sit on |
| CHK-02 | Hard-coded colors and color classes that bypass the tokens |
| CHK-03 | Values off the 4px spacing baseline |
| CHK-04 | Font sizes off the type scale; leftover `text-*` classes |
| CHK-05 | Interactive elements with no visible focus style |
| CHK-06 | Semantic problems: `div onclick`, images without alt, empty labels |
| CHK-07 | Overflow caused by fixed widths |
| CHK-08 | Missing `prefers-reduced-motion` support |
| CHK-09 | Skipped heading levels (covers `.html` as well as `.jsx`/`.tsx`/`.vue`/`.svelte`/`.astro`) |
| CHK-10 | `<html>` without `lang` |
| CHK-11 | Hits a “spent default look” (warm cream paper + serif display + terracotta accent), or the contract still holds template defaults |
| CHK-12 | Same-file JS `getElementById`/`$` lookups targeting a name that exists only as a `class` attribute |
| CHK-13 | Visual craft-floor anti-patterns (thick colored side-stripe borders—exempting `blockquote`/code gutters/square quote rules—decorative serial markers like `KPI-01`, heavy opaque borders paired with drop shadows) |
| CHK-14 | Palette discipline (over-tinted canvas `OKLCH C > 0.020`, cyan-on-dark cyber cliché, purple-blue AI gradients, 4+ clashing high-chroma non-semantic hue buckets) |
| CHK-15 | Static hover/focus layout-shift heuristic (`border-width`/`padding`/`margin`/`font-weight`/`width`/`height` changes inside `:hover`/`:focus`, exempting reserved transparent borders and paint-only transitions) |
| V-01 ~ V-12 | Rendered browser gates (`capture.mjs`, zero-dep local Chrome/Edge, supports `--emulate-dark`): HTML + SVG `fill` & multi-stop gradient MIN contrast (penetrating inline SVG textures), overflow & hidden spill, runtime/console errors, broken images & font/CSS 404s (`V-04` skips closed `<dialog>`/`[hidden]`/`<template>` and hidden ancestors), blank/`opacity:0` traps, high-chroma footprint (`> 12%`), WCAG 1.4.11 non-text/multi-layer shadow/SVG stroke contrast, APCA dark/small perceptual readability, fold clipping/text occlusion, `V-10` real CDP `Tab` keyboard focus ring, `V-11` mobile `< 44×44` touch-target & heading-wrap ergonomics, and **`V-12` real desktop CDP hover layout-shift probe (≥ 1px target resize or sibling shift, exempting pure `transform`)** |

Every finding is labelled with its confidence: `certain` is a deterministic error, and `heuristic` is a prompt to confirm before changing anything. Waivers have two tiers (Floor / Reflex): certain errors cannot be waived; other waivers require stated reasons and evidence, and stale entries trigger `unused-ignore` reminders.

## Evidence

Two four-arm comparisons: same model, same task briefs, blind grading with arbitration. The arms are A no skill, B ui-ux-pro-max, C impeccable, and D Vismith.

| Evaluation | Task | A | B | C | D (Vismith) |
|---|---|---|---|---|---|
| [E4](eval/results/E4-2026-11-22.md) | Full briefs × 4 scenarios | 19.75 | 20.50 | 20.88 | **21.75** |
| [E5](eval/results/E5-2026-11-23.md) | One-sentence prompts × 2 topics × 2 seeds | 18.50 | 20.13 | **23.75** | 22.88 |

Deterministic checks in E4 (errors / warnings): A 1/7, B 1/10, C 1/9, **D 0/0**. Vismith was the only arm with a clean sheet (measured with the 10 rules of that time; CHK-11/12 and V-01~V-05 were added later).

<img src="docs/images/v03-markov-chain.png" alt="Markov chain explainer built with Vismith v0.3 on the verbatim E5 prompt: warm stone alabaster deck, crisp white 3-column workbench, single deep-pine signal state graph and stationary distribution markers" width="49%">&nbsp;<img src="docs/images/v03-circle-of-fifths.png" alt="Circle of fifths explainer built with Vismith v0.3 on the verbatim E5 prompt: dimmed-slate 4-tier acoustic workbench with crisp dual-ring wheel, full vector treble staff scale, and playable diatonic chords after builds.json anti-convergence" width="49%">

*Vismith v0.3 reruns of the verbatim E5 prompts ("Make a web page that explains Markov chains." and "Make a web page that explains the circle of fifths.") with zero color hints: run sequentially through the 26 calibrated palettes and `.vismith/builds.json` anti-convergence memory (first build rolled `warm-studio` stone-white + deep pine; second build avoided it and rolled `dimmed-slate` 4-tier acoustic slate + calm indigo), verified through `capture.mjs` (`V-01~V-09`) and the `visual-check.md` 6-dimension polish loop (1280×800 fold; 0 errors / 0 warnings across `V-01~V-09` on the Circle of Fifths, crisp at both full size and thumbnail scale).*

How to read these numbers:

- Each arm produced only 4–8 outputs, and one model was tested. Treat the results as directional, not statistical.
- The project author ran the evaluation. Grading was done by separate reviewer agents on de-identified inputs, but this is not a third-party evaluation.
- impeccable scored higher in E5. Vismith placed in the top two in both rounds and had zero deterministic findings in E4.
- The direction roll and CHK-11 are new and have not been through a controlled comparison yet; whether they get output away from the cream-paper-plus-serif default is still being verified.

## Status and roadmap

**Done (v0.5).** Six-mode × six-category routing; **orthogonal 3-axis contract system with dense-admin soft guardrails** (30 OKLCH/WCAG/APCA palettes × 12 v2 Surface Grammars × 12 zero-CDN offline typography pairings, with `init` polarity guardrails, `init --product-type` / `surfaces --all` / `direction` dense-admin soft warnings & demotion, `export-css` compiler for `css`/`tailwind-v4`/`tailwind-v3`, **`export-tokens` (and `--format dtcg`) standard W3C DTCG JSON export**, and lossless `DESIGN.md` `invariants` round-trip); **scoped knowledge retrieval (52 entries**, adding CJK typography, Hebrew RTL, 11 form-error UX rules, and native browser surface / factual-copy craft-floor rules); **15 surface-aware static checks** (`CHK-01~CHK-15`, incl. `CHK-13` blockquote exemption, **`CHK-15` static hover-layout-shift**, `:root`/`@theme` token exemption, SARIF, and unused-ignore alerts) with tiered waivers; **12 zero-dependency browser visual gates (`capture.mjs`, `V-01~V-12` + `--emulate-dark`, incl. `V-04` hidden-container exemption, real CDP `Tab` focus `V-10`, mobile ergonomics `V-11`, and real desktop CDP hover-shift probe `V-12`)** & `visual-check.md` 6-dimension inspection loop; versioned 12-style `eval/style-lab/index.html` gallery; direction roll and project design memory; 130 automated tests and 62-file byte budget green.

**Next (v0.6).** Cross-page design consistency checks and a full E6 four-arm blind benchmark covering the direction roll and visual loop.

Known limitations:

- Rendered checks and screenshots require a local Chrome / Edge / Chromium binary; when absent (or on non-multimodal hosts), Vismith degrades gracefully and explicitly reports that only static checks ran.
- The skill is written in Chinese: its instructions, knowledge entries, and check messages. English queries are supported through a synonym map but have only been smoke-tested, and every evaluation used Chinese prompts.
- E4/E5 are small-scale evaluations, and the newer direction roll, CHK-11/12, and `capture.mjs` have not yet been through a full four-arm blind rerun (planned for E6).

## Development

```bash
npm test          # 130 tests: unit + CLI + 3-axis catalogs + export-css/DTCG + dense-admin guardrails + DESIGN.md round-trip + CHK-15/V-12 + V-01~V-12
npm run budget    # enforce the size budget for model-facing files (62 files)
```

Repository layout: the skill in `vismith/`, tests in `tests/`, documents in `docs/`, evaluation in `eval/`. The documents below are written in Chinese.

- Product requirements: [docs/PRD.md](docs/PRD.md)
- Technical design: [docs/HLD.md](docs/HLD.md)
- Feature list & v0.5.0 spec: [docs/FEATURE_LIST.md](docs/FEATURE_LIST.md) · [docs/features/v0.5.0.md](docs/features/v0.5.0.md)
- Upstream research (ui-ux-pro-max, impeccable, unslop, hallmark): [docs/research/](docs/research/)
- Evaluation plans, rubric, and all results: [eval/](eval/README.md)

## License and acknowledgements

Source-available, but not open source. This repository uses the [KodaX-AI Fair Core License (KAI-FCL) 1.1](LICENSE): free for personal learning and non-commercial use; commercial or organizational use requires written permission from KodaX-AI. Copies already distributed with the Apache-2.0 license text remain Apache-2.0.

The knowledge base includes adapted material from the projects below. Those entries stay under their original licenses (each one is registered in [vismith/assets/knowledge/SOURCES.md](vismith/assets/knowledge/SOURCES.md); the full license texts are in [NOTICE](NOTICE)):

- [unslop](https://github.com/heydamir/unslop) (Damir Sokolovsky, CC BY 4.0): symptom checklists, numeric systems, CJK & RTL rules
- [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (Next Level Builder, MIT): UX & form-error guidelines, charts, performance and stack conventions
- [hallmark](https://github.com/Nutlope/hallmark) (Hallmark contributors, MIT): evidence discipline, job anatomy, gate tiering
- [impeccable](https://github.com/pbakaus/impeccable) (Paul Bakaus, Apache-2.0) was studied for its mechanics (reports in docs/research/); no text was copied
