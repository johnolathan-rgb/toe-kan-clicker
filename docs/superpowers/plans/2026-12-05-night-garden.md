# Night Garden Implementation Plan

> Execute inline, with one final fresh review if available; preserve source/main and existing saves.

**Goal:** Turn the existing clicker into a coherent, reliable idle-farm game with meaningful longer-term progression.
**Architecture:** Preserve the existing game logic, extract the monolithic script/style for maintainability, add pure progression and save-store helpers and an accessible UI layer.
**Tech Stack:** Vanilla JavaScript, CSS, Canvas, Electron; Node tests and Playwright browser checks.
**Spec:** docs/superpowers/specs/2026-12-05-night-garden-design.md

## Global constraints
- Preserve three existing save keys and legacy migration. No deployment/main push.
- Bundle assets, use no runtime third-party calls; retain sandbox/context isolation.
- Clinical data and unrelated projects untouched.

## Review focus
- Corrupt/imported saves: reject malformed records without replacing valid saves.
- Offline duplicate accrual: rewards must not repeat on slot/menu reload.
- Prestige bypass/spending: no early reward, no loss of earned permanent bonus.
- Mobile/keyboard: no trapped Tab, hidden required controls, horizontal overflow.
- Persistence failure: visible error, no false Saved status.

### Task 1 — progression and persistence foundations
- [ ] Write Node tests for normalized v2 saves, malformed records, offline cap/future time/once-only accrual, quest claims, feather costs, and backup-preserving storage failure.
- [ ] Implement src/progression.js and src/save-store.js, shared browser/CommonJS exports.
- [ ] Run tests; record observed red/green results.

### Task 2 — engine integration
- [ ] Extract original inline script/style to src/game.js and styles/legacy.css, preserving behavior before patching.
- [ ] Integrate safe persistence, elapsed-time accrual, guarded prestige/ascension, researched bonuses, bulk purchase, recalculation after XP changes, and ordinary Tab navigation.
- [ ] Add browser regressions for existing game and save-slot continuity.

### Task 3 — complete playable interface
- [ ] Generate concept and standalone art, record visual tokens and allowed screen copy.
- [ ] Build styles/night-garden.css and src/ui.js: gather target, shop, journey, six worlds, journal, research, settings, save backup/import/export, sound and reduced motion.
- [ ] Verify all real actions, desktop/mobile/keyboard layouts, screenshots versus concept; record intentional deviations.

### Task 4 — delivery
- [ ] Update package scripts/build file list, README and changelog; add launch entry.
- [ ] Run logic/browser checks, package validation and final review; fix important findings.
- [ ] Commit on development branch; register local source in existing hub registry/continuity and provide playable link/output.
