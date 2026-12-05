# Changelog

## Night Garden release candidate · December 5, 2026

- Added browser coverage for one-time, 50% offline income after hiding the
  tab, prestige cancellation and payout, ascension, and world gating.
- Added a two-launch Apple Silicon smoke test for importing, saving and
  relaunching a fictional v2 slot. Gameplay, artwork and save formats were
  kept unchanged. This candidate retains the `0.1.0-alpha.2` app version.

### Verification on Apple Silicon macOS 26.7.3

| Check | Result |
| --- | --- |
| Source and smoke script syntax | Passed |
| Node suite | 15 passed, 0 failed. Includes the eight-hour offline cap, future-clock handling, capped research, and v2 and legacy compatibility. |
| Playwright Chromium | 10 passed, 0 failed. A 30-second hidden interval at 2/sec paid 30 toe-kans once. Ascension spent 10 feathers, rounded down each retained farm count, and increased the permanent production multiplier by 50%. A locked world stayed gated and an unlocked world survived reopening. |
| Safari 27.2 private window | First Chick Coop in 11.3 seconds from a fresh slot. Passive income rose at 2/sec. The coop survived both returning to the slot screen and reloading the page. Space, F, Option-Tab, Escape, and the narrow layout were checked. Fireworks and the chicken sprite rendered with normal motion, and gathering with the game’s reduced-motion setting suppressed the fireworks. |
| Safari audio and diagnostics | Sound defaulted off and the opt-in setting persisted when reopening Settings. Audible playback and the Safari developer console were unverified. |
| Packaged Apple Silicon app | Built with Electron 40.10.3. The fresh slot saved and restored 13 toe-kans after a reload. After a full process quit, the relaunched app reused the same disposable profile and restored 7 Chick Coops, 3 cows, 11 Golden Feathers, and Aurora Peak. |
| Delivered ZIP | `unzip -tq` passed. The extracted arm64 app passed strict signature verification and the same two-launch smoke test. The signature is ad hoc. Notarization, Intel Macs, and Steam were outside this test run. |

ZIP SHA-256 `74c6c357751d48edf446a986cc9c2b1c90f78a452707960302d4e0cdb556ad69`.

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
