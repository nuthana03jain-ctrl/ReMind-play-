# ReMind Play

For shared results and the protected dashboard follow [Supabase setup](SUPABASE-SETUP.md). The Node server serves both pages and the API. Static previews use browser storage only.

## Offline demo

Use the standalone HTML preview or serve only the public files. From the repository root run `python3 -m http.server 3000 --directory remind/play --bind 127.0.0.1` and open http://127.0.0.1:3000/. The original browser tests expect /remind/play/ so use a temporary public directory containing the remind folder for those tests. Never serve private configuration files.

Week 1 contains Memory Flip and What’s Missing? Select Week 2 for Shopping Basket and Memory Grid and Week 3 for Colour Confusion and Spot the Difference. Week 4 includes Find the Connection and Pattern Detective. Week 5 includes Word Shuffle and Picture Swap. Week 6 includes Number Rush and The Mystery Room. The current programme week is fixed to 1. Browsing weeks does not advance it.

## Structure

- `remind/play/index.html` provides the page shell and native modal.
- `style.css` holds theme tokens and responsive styles. Stock photography is bundled locally in photos/. See PHOTOS.md for credits.
- `catalogue.js` holds trusted static content, objects, colours and difficulty names. Do not put untrusted text into these HTML templates.
- `app.js` uses one activity lifecycle and a map of game IDs to round initialisers. Add catalogue instructions only when the matching engine and actions exist. Use the shared frame, feedback and completion functions. Restart begins a new attempt at the same difficulty.
- The window emits game_started, game_restarted, game_abandoned (confirmed exit) and game_completed events with a game ID and zero-based level or mode. Events are local only. Closing the browser does not send an event.
- The current name is stored under remind-player-v1. Progress is keyed by lower-case name under remind-progress-v2: followed by the name. Refresh preserves status when storage is available. No live round is stored. Old anonymous demo progress is separate.

## Verification

With the server running, run `python3 tests/smoke.py` from the repository root using Python Playwright and Chromium. Both were available in the development environment. Elsewhere install Playwright in a virtual environment with `python3 -m pip install playwright` and run `python3 -m playwright install chromium` if needed.

The suite checks week navigation and horizontal overflow at 320, 375, 768 and 1440 CSS pixels, then plays the first five games across 14 combinations at 320 pixels. It tests restart and confirmed exit, completion paths, replay navigation and persistence of five unique completions on reload.

Before wider release, manually check

- [ ] Physical Android Chrome, iOS Safari and WhatsApp browsers, including landscape and zoom.
- [ ] Keyboard and screen reader navigation, focus after reveals, feedback announcements, reduced motion and colour-free mode.
- [ ] Cold load over slow data, blocked storage, interrupted connections and recovery.
- [ ] Approved typography, palette, logo, landing page, existing routes and registration on a staging copy.

## Local leaderboard

The header uses a vector approximation of the supplied logo screenshot. Replace logo.svg with the master asset before release. The cards have no pictures. Only the banner and gameplay use stock photography.

A display name is required to start every activity. The latest valid name is prefilled and editable. Names, progress and scores are local to the browser profile and origin. Names are visible on the device. Use distinct display names, since names that differ only in case share a record. This is not authentication. The current leaderboard uses remind-local-scores-v5 to keep earlier scores separate. To check validation and profile switching, run `python3 tests/names.py`.

The overall leaderboard combines results across games. Higher scores win, then shorter times. Equal scores and times share rank. Time runs from start through the last correct move, excluding between-round feedback. Time away during a round counts. Run python3 tests/leaderboard.py with the local server running to verify timing, rankings, best results and reload.

## Week 2 and answer feedback

Shopping Basket adds a grocery to remember each round. Choose Easy, Medium or Advanced. Tap a selected item to remove it. Review list resets the selection. Feedback appears quietly beneath the game. Mismatches turn back over without a message. Correct answers show confetti unless reduced motion is enabled. Run `python3 tests/feedback.py` with the server running to verify both motion preferences.

Week 3 includes four rotating scenes with three to five randomly selected changes each. The first scene is random. Restart and replay advance the rotation, saved locally when browser storage is available. Run `python3 tests/differences.py` to verify all three levels.

## Scoring

Every game uses the same rule. Earn 10 points for an unaided first-try success, 6 after retries or help and 2 extra for each consecutive first-try success. Earned points never decrease. No fixed completion or triple-tap points are added. The displayed score is the raw total divided by the perfect total for that game and level, multiplied by 100 and rounded to the nearest whole point. All twelve games together are worth 1,200 points.

- Memory Flip counts pairs. A mismatch affects only the next pair.
- Spot the Difference counts changes. A hint applies to its specific detail and an incorrect pick affects the next find.
- Number Rush counts individual numbers and starts a fresh streak each round.
- The Mystery Room counts each clue plus the final code.
- Other games score each solved round. Reviews, hints, incorrect checks and swaps placing neither piece correctly make the round assisted.

Restart starts a fresh attempt. Run `python3 tests/bonuses.py` to compare clean runs and retries.

Week 4 includes 18 connection puzzles. Each game draws three distinct puzzles from the selected level. Run `python3 tests/connections.py` with Node 24 and Playwright to test 20 isolated sessions against the local server. See SUPABASE-SETUP.md before a live pilot.


## Weeks 4–6

Pattern Detective draws three puzzles from a set of five for each level. An incorrect choice shows the rule and allows another attempt. The Mystery Room has two four-clue rooms. Guide me reveals a solution without a first-try bonus. The four digits remain visible for the final lock.

Word Shuffle uses 21 word clues. Picture Swap splits a photo into a 2×2, 3×3 or 4×4 puzzle. Number Rush uses a 3×3, 4×4 or 5×5 board. Players count up, count down and then select even numbers on shuffled boards. Hints and missed taps reset the streak without removing earned points. All three games have three rounds and contribute to the overall leaderboard. Replacement games use new IDs, so completions of retired activities do not count toward them.

Run `python3 tests/final_weeks.py` for the five newest activities, including word clues, picture reconstruction, number sequences and both final codes. Build a self-contained offline preview with `python3 scripts/preview.py ReMind-Play.html` and test it with `python3 tests/final_weeks.py ReMind-Play.html`. Browser storage may be unavailable when opening downloaded files. Use the HTTP version for reliable local persistence.

## Weekly programme

GitHub Pages serves a practice copy. Open the site with `?week=3` to select week three. Use the same query on the participant server at `/remind/play/?week=3` for scored games. Link to this address from the corresponding video lesson. In remind/play/catalogue.js, set each lessons entry's videos array to two trusted public HTTPS lesson URLs for Day 1 and Day 3, in that order. Keep private and expiring URLs out of Git. Worksheets are printable drafts. Only games contribute to the leaderboard.

## Hosting the connected version

The optional Render Blueprint in render.yaml runs one Node instance. Connect the main branch as a Blueprint and supply the three private settings from Supabase setup on Render. The free instance can sleep and organiser sessions reset on restart. Use the assigned Render URL for the programme and add its /remind/play/admin/login address to Supabase Auth redirect URLs. For a custom domain set APP_ORIGIN to the exact HTTPS origin, then update redirect URLs. Check migration 005, organiser access, game dates and a test player's score before sharing. Keep the Pages practice URL separate from scored sessions.
