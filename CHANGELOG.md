# Changelog

## 0.1.0-alpha.2 · Night Garden

- Night Garden interface with the previously generated toucan artwork and farm atlas. Preserves the original fireworks, click combos and walking farm sprites.
- The sixteen farm items support buy 1, buy up to 10 and buy max. Farm XP updates production immediately. Six worlds, lifetime quests and a journal expose progression.
- Prestige checks the current requirement and previews the reset. Capped feather research and ascensions add permanent benefits without losing earned-feather production bonuses.
- Keeps the three original save slots and reads v2 and valid legacy saves. JSON import backs up occupied slots, invalid data is rejected, and write failures are shown. Elapsed-time income applies the offline cap and records the covered interval once.
- Natural Tab order, Space to gather, F to reach the farm, Escape to close dialogs; optional sound and reduced motion.
- Playable offline on Apple Silicon macOS. This local alpha is ad-hoc signed, not notarized, and has not been tested on Steam or Intel Macs.

**Verification on Apple Silicon macOS:** all 15 Node tests passed (11 checkpoint
tests and four regressions); all eight Chromium tests passed. Reviewed 1280px
and 390px screenshots. The packaged Electron app launched in a disposable
profile, gathered, claimed a quest, saved and restored the slot after reload.
