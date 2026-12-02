# Stack Rush

One-thumb tower stacker with endless levels. Installable PWA that works offline after the first visit.

## Files
- `index.html`, `style.css`: markup and styling. `game.js`: the game itself. `sets.js`: colour sets and their unlock rules. `share.js`: the share image. `daily.js`: the daily challenge's seeded run. `screens.js`: the stats, colour sets and share panels, the mode picker, and the install and update prompts. No build step.
- `sw.js`: offline cache. `manifest.webmanifest` and `icons/`: install metadata.

## Deploy on GitHub Pages
1. Create a public repo and upload the contents of this folder to the repo root.
2. Settings > Pages > Build and deployment > Deploy from a branch > `main` / `(root)` > Save.
3. Open `https://<your-username>.github.io/<repo-name>/` on your phone, then Add to Home Screen.

All paths are relative, so it works under a repo sub-path. To force every device to refresh its cache, change `V` in `sw.js`.

## Updating the live site
1. On the repo's main page choose **Add file > Upload files** and drop in the changed files (everything except `icons/` if the icons haven't changed), then commit to `main`. Or copy the files over a local clone and run `git add -A`, `git commit` and `git push`.
2. Wait a minute or two for GitHub Pages to rebuild (see the Actions tab).
3. Open the game, then close it and open it once more: the app downloads the new version in the background and shows it on the next launch. Change `V` in `sw.js` to force every device to refresh.

## How it plays
Every 10 blocks is a new level with a faster block. Levels 3, 6, 9... are Pulse levels (speed rises and falls). Levels 5, 10, 15... are Rush levels (faster, bigger width bonus). Each level-up widens the tower a little. Speed caps around level 18. Best score and best level are saved on the device.

## The sky
The background is a sky that drifts gradually through a day as the tower climbs: it starts as the original cream, then reaches morning, midday, afternoon, golden hour, sunset, dusk, night, deep night, pre-dawn, first light and sunrise, one every 20 blocks, and then the cycle repeats. Block colours and text colours follow the sky so everything stays readable. Stars start to appear from block 100 and fill the sky by block 140 (`STAR_COUNT` sets how many, `NIGHT_STARS` turns them off).

## Medals, second chance and checkpoints
Finishing a level earns a medal from its perfect drops: one for clearing it, two for 6 or more perfects, three for 9 or more. A streak of 6 perfect drops earns a second chance (a small ring beside the level): the next full miss becomes a retry instead of the end. Every 5th level you reach is a checkpoint you can start from; checkpoint runs count toward best level and medals but not best score. Level twists: Rush (levels 5, 10, 15...), Pulse (3, 6, 9...) and Brittle (7, 14, 21...: chops cost extra width).

## Daily challenge and Wind
The Daily challenge is a run built from today's UTC date (starting width, pace, and which level gets which twist), so everyone gets the same one with no server. Play as often as you like; your best of the day and a day streak are kept on the device, and "Challenge a friend" shares a link that plays the same run. Daily runs never touch your other records. Wind levels (4, 8, 16...) speed the block up one way and slow it the other. The game steps in fixed 1/240 second steps, so the same taps give the same run on every phone.

## First-run tutorial
A new player's first run is guided: a coach card walks through three drops, a dashed outline shows where the block should land, and a missed drop is forgiven. It can be skipped, is shown once (players who already have saved progress never see it), and can be replayed with "How to play" on the title screen. The saved flag is `tutorial`.

## Colour sets, modes and stats
Pick colour sets on the title screen. Auto follows the sky; the others unlock by reaching levels (Morning 3, Sunset 6, Night 10, Deep night 13), collecting medals (Bronze 6, Silver 14), or earning three medals on 6 levels (Shiny gold). Set `UNLOCK_ALL = true` in `sets.js` to open them all. Modes: Classic, Zen (constant speed, no twists, own best score, nothing counts toward levels or medals) and Hard (starts with a narrow tower). The Stats screen shows your totals, a medal tile for each level, and lets you copy or restore a save code.

## Controls and settings
Pause with the button in the top-right corner (or P / Esc). The game also pauses itself when you leave the app. Sound and vibration can be switched off on the title and pause screens, and the choice is remembered. Vibration is hidden on devices that don't support it (iPhone).

## Balance
Difficulty was tuned with thousands of simulated runs of the real game code, using bots that make human-sized timing and aim mistakes at five skill levels (new, casual, regular, good, expert). Typical results: new players stack about 13 blocks, casual players 21, regular players 43, good players 77 and experts around 150, who now eventually lose. Re-run the simulation after changing the `TUNING` table to see the effect. The bots are an estimate of human play, so real playtests should refine the numbers.

## Tuning
Gameplay constants are at the top of `game.js`, and every balance number (speeds, width bonuses, medal thresholds, streak length) is in the `TUNING` table next to the level twists in `MODIFIERS`. In the sky section: `SKY_SPAN` sets how many blocks each sky lasts, `STAGES` holds every sky's colours, and `NIGHT_STARS` turns the stars off. Preview any height with `?level=25` on the game's address; practice runs don't touch your records.
