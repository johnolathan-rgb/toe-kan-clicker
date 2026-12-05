# Toe-Kan Clicker — Night Garden expansion

User intent: make the existing game substantially richer and more enjoyable. The user delegates routine decisions ("dont overthink just do the thing"). Build on the existing vanilla JavaScript/Electron game; retain its original Git history and save-slot keys. No deployment, Steam upload, main-branch push, account/credential change or clinical access.

## Direction
Keep the fireworks, sixteen farm purchases, combos, farm leveling, three saves and world progression. Give them a cohesive nighttime tropical farm interface with a central toucan, directly usable shop, persistent journey quests, visible achievements, useful feather research, and real prestige/ascension benefits. Extend the existing game instead of replacing it with another framework. Desktop Electron and browser play both work; mobile and keyboard users get equivalent actions.

## Scope and decisions
- Layout: compact title/navigation, resource strip, journey rail, central illustrated gather area, farm shop, bottom combo/world status. Dialogs: journal/achievements, six worlds, prestige/research, settings/save management. On mobile, shop sits below gather area with ordinary page scroll.
- Art: generated full-screen design reference and separate original toucan night-garden illustration. Existing procedural fireworks and farm-animal pixel sprites remain intentionally: they are the established game's animated effects, not substitutes for the new focal art.
- Progression: one-time lifetime quests with bounded rewards; sixteen original farm products; buy 1/10/max; explicit tier unlock requirements; six worlds with level gates. Farm XP must update production when levels change.
- Prestige: require sufficient currency in the operation itself, show exact reward/reset preview and confirmation; price starts at 1m and increases 2.5x per prestige. Feathers unlock four capped permanent research tracks. Spending feathers does not reduce the base bonus from lifetime feathers earned. Ascension requires ten available feathers and at least one prestige and gives +50% permanent production per ascension.
- Saves: keep existing three keys and v2 compatibility. Validate numbers/shapes; do not load malformed saves as valid. Save failures are visible. Export/import JSON with validation and confirmation before replacing occupied slot; preserve previous value as backup. Retain legacy save if migrated. Save time updated only after successful write.
- Offline: 50% passive income capped at eight hours, granted once per elapsed interval, no future-clock rewards. Hidden-tab accrual handled consistently; opening menus does not grant repeated offline rewards. Active production based on elapsed time, not interval count.
- Accessibility: genuine buttons, visible focus, ordinary Tab navigation, F for farm, Space gather only outside controls, Escape closes dialogs; reduced motion setting and OS preference; optional synthesized sound off by default.
- Reliability: no runtime network dependency, local assets, stable Electron content isolation/sandbox retained. Local play server and Mac packaging command. No claims of Steam verification without testing.

## Alternatives considered
1. Large rewrite with a new frontend framework: unnecessary risk to existing gameplay and saves.
2. Small cosmetic changes only: would leave inaccessible progression and correctness bugs.
3. Chosen engineering approach: retain existing engine and separate testable progression/save helpers and new UI. This is the assistant's implementation choice under delegated scope.

## Acceptance
A fresh player can start, gather, buy a coop, earn passive income, claim a quest, switch unlocked worlds, reopen saves, export/import, and reach prestige via a test fixture. Corrupt saves and early prestige cannot award invalid currency. Automated logic and browser tests cover these flows; desktop/mobile screenshots inspected. Deliver a playable local version, development branch, concise changelog and honest verification record.
