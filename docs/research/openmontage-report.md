# Upstream Research: OpenMontage (Clean-Room Architecture Study)

- **Source**: `OpenMontageInc/OpenMontage` (GNU AGPLv3, commit `cdf36a0`)
- **Research Date**: 2026-12-27
- **License Hygiene**: Upstream is GNU AGPLv3. **Zero code, schemas, or prompt text were copied.** This note records high-level architectural lessons only; `cutsmith` is authored 100% clean-room in zero-dependency Node ESM.

## High-Level Patterns Worth Learning

1. **Contract-Driven Staged Production**:
   - Separating planning (`brief / shot_list`), sourcing (`asset_manifest`), editing (`EDL`), and rendering (`render_report`) behind machine-validated JSON artifacts prevents ad-hoc command improvisation.
2. **Real-Footage Direct Sourcing Over Heavy Embeddings**:
   - Fast multi-source search against public archives (Archive.org, NASA, Wikimedia Commons) and free-tier stock APIs (Pexels, Pixabay), paired with thumbnail visual review and mandatory provenance tracking (provider, URL, license).
3. **Source Media Inspection Before Planning**:
   - Probing every user-supplied video/audio asset (`ffprobe`) before drafting an edit plan eliminates hallucinated durations, aspect ratios, and missing audio tracks.
4. **Anti-Slideshow & Editing Discipline**:
   - Tone-specific hold rhythm tables, trimming to the best sub-window rather than full clip dumps, small transition vocabularies (≤4 transitions), music beat sync / voice ducking, and explicit decision logs.
5. **Post-Render Automated Self-Review**:
   - Verifying rendered deliverables with `ffprobe`, sampled frame inspection, and audio/silence checks before presenting to the user.

## `cutsmith` Differentiated Design

1. **Zero Generative Image/Video APIs**:
   - Strictly focuses on **real footage sourcing + local footage editing/polishing** (4 focused modes: `montage`, `clip-cut`, `broll-polish`, `review`).
2. **Zero-Dependency Node ESM + Local FFmpeg**:
   - No Python venv, no CLIP models, no Remotion/HyperFrames monolith; pure Node ESM `>=18` + `ffmpeg`/`ffprobe` with clean `--dry-run` and graceful degradation when FFmpeg is absent.
3. **Vismith-Grade Two-Stage Deterministic Verification**:
   - Pre-render static EDL checks (`VC-01 ~ VC-12`, SARIF/JSON) catching out-of-range trims, timeline gaps/overlaps, missing provenance, slideshow risk, and caption pacing BEFORE rendering;
   - Post-render FFmpeg probes (`VR-01 ~ VR-08`) checking black frames, freeze frames, silence anomalies, EBU R128 loudness, and generating a visual Contact Sheet.
4. **Cross-Skill Synergy**:
   - Seamlessly accepts PNG title cards or technical explainers exported by `diagsmith` into the editing timeline.
