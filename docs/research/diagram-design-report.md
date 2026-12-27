# Upstream Research: diagram-design (Clean-Room Synthesis)

- **Source**: `cathrynlavery/diagram-design` (MIT, commit `987b526`)
- **Research Date**: 2026-12-27
- **Policy**: Mechanism and architecture study only; `diagsmith` is implemented clean-room in zero-dependency Node ESM aligned with `vismith` conventions.

## Key Mechanisms Worth Adopting

1. **Editorial Restraint as First-Class Taste**:
   - No shadows, 1px hairline borders, 4px structural grid, max 1–2 focal accent elements, target density 4/10 (≤9 nodes default).
   - "Deletion first" heuristic: if a table or paragraph explains it better, do not draw.
2. **Semantic Pattern Before Visual Type**:
   - Routing behavioral intent (fan-in bottleneck, trust boundary, policy trace, lifecycle phase, architecture delta) ahead of pure layout selection prevents arbitrary chart picking.
3. **Six Hard Connector Rules**:
   - Orthogonal-only connectors (no diagonals), masked arrow labels with 6–10px clearance, offset parallel runs (≥12px), evenly distributed multi-ports on shared box edges, zero transit behind non-endpoint boxes, paint order (`background → zones → arrows → label masks → nodes`).
4. **Structural Import + Four Output Dials + Fidelity Ledger**:
   - Discard upstream renderer coordinates/themes; extract logical topology (nodes/edges/groups) and redraw for `format × size × detail × audience`, reporting every merge/drop in a fidelity ledger.
5. **Actionable Geometric Diagnostics**:
   - Geometry checkers identify boxes by their rendered labels and emit concrete pixel delta instructions rather than vague warnings.

## Identified Gaps & `diagsmith` Differentiators

1. **Full Lifecycle Modes (`generate / refine / redraw / review / contract`)**:
   - Upstream is predominantly single-pass generation; `diagsmith` adds dedicated `review` (audit arbitrary existing SVG/HTML/Mermaid diagrams) and minimal-diff `refine` modes matching `vismith`.
2. **Zero-Dependency Node ESM + Local Chrome CDP**:
   - Upstream requires Python 3 + Playwright for visual preview/export. `diagsmith` uses pure Node ESM (`>=18`) + local Chrome/Edge CDP (`render.mjs`), unlocking **real DOM `getBBox()` text-overflow and text-collision checks** (`DV-01 ~ DV-08`) where static character-width heuristics fail—especially for CJK/Chinese mixed labels.
3. **Machine-Readable Contract & Vismith Interop**:
   - `.diagsmith/contract.json` validated by JSON Schema, plus `contract.mjs inherit` to import tokens directly from an existing `.vismith/contract.json` with automatic WCAG AA validation.
4. **Progressive Disclosure & Token Budget**:
   - Instead of 54 sprawling types up front, `diagsmith` starts with 18 core high-frequency diagram types split into two focused reference packs and enforced by `budget.mjs`.
