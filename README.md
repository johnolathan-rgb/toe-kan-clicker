# Toe-Kan Clicker · Night Garden

## Play in Safari

From the `codex/toekan-night-garden` checkout, start the local preview with Node.js installed.

```sh
cd "$HOME/Documents/Codex/Project Hub/Toe Kan Clicker"
npm run serve
```

Open [http://127.0.0.1:5177](http://127.0.0.1:5177) in Safari. Keep the
terminal running while you play. Restart with the same command and URL so
Safari uses the same local save slots. Use a regular window for a save you
want to keep. Browser and desktop saves use separate profiles. Move a slot
between them with **Settings → Export / Import**. Export a backup before
loading a slot you also use in an older build.

## Apple Silicon app

Unzip the candidate ZIP and open `Toe-Kan Clicker.app`. The local build is
ad-hoc signed. To rebuild and verify it from the checkout:

```sh
npm ci
npm run dist:mac
app="dist/mac-arm64/Toe-Kan Clicker.app"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
node scripts/smoke-mac.cjs
open "$app"
```

The smoke script uses a disposable profile for a fresh slot and a v2 save
import across a full quit and relaunch.

## Playtest checklist

- Start a fresh slot in a private Safari window. Press Space, claim **First
  Spark**, gather enough for a **Chick Coop**, and watch passive income rise.
- Press F to focus the farm. Use Tab, or Option-Tab with Safari’s default
  keyboard setting, to move between buttons. Press Escape to close a dialog.
- Check the farm at a narrow width. Gather with normal motion, then enable
  **Settings → Reduce motion** and gather again. Toggle **Sound on** to check
  opt-in audio.
- Use **Settings → Save slots**, choose **Continue**, and reload the page
  within the same window. Check that the coop and income rate return.
- Run `npm run check`, `npm test`, and `TOEKAN_PORT=5179 npm run test:browser`.
  Install the test browser once with `npx playwright install chromium`.
  Set `TOEKAN_SCREENSHOTS=1` to capture desktop and narrow screenshots.
- To launch Electron from source during development, run `npm ci` once and
  then `npm start`.

See the [changelog](CHANGELOG.md) for the candidate results and limits.

## Steam Deployment Notes

This project now builds as an Electron desktop game. For Steam, build a Linux folder and upload that folder as a Steam depot.

For private testing, upload to a password-protected Steam beta branch named `alpha`. That lets you download and play through the Steam client without setting the build live for everyone.

### Local Alpha Build

```bash
npm install
npm run dist:steam-linux
```

The Steam-ready Linux folder is:

```text
dist/linux-unpacked/
```

In Steamworks, create a depot for Linux, set its launch executable to `toekan-clicker`, and upload `dist/linux-unpacked/` with SteamPipe.

### SteamPipe Templates

Copy the template VDF files in this folder, replace these placeholders, then run SteamCMD with your real Steamworks credentials:

- `YOUR_STEAM_APP_ID`
- `YOUR_LINUX_DEPOT_ID`
- `/absolute/path/to/this/project`
- `/absolute/path/to/steampipe/output`

### Private Test Flow

1. In Steamworks, create or open the Toe-Kan Clicker app.
2. Create a Linux depot.
3. Create a beta branch named `alpha`, preferably password-protected.
4. Replace placeholders in `app_build_template.vdf` and `depot_build_template.vdf`.
5. Build locally:

```bash
npm run dist:steam-linux
```

6. From the Steamworks SDK `tools/ContentBuilder/builder` folder, run SteamCMD with the app build script:

```bash
steamcmd +login YOUR_STEAMWORKS_USER +run_app_build /home/johnathan/Desktop/gptcode/toekan-clicker-deployable/steam/app_build_template.vdf +quit
```

7. In the Steam client, open the game properties, choose the `alpha` beta branch, then install/play.

Do not commit real Steamworks credentials. Prefer typing the password/Steam Guard code interactively instead of putting them in scripts.
