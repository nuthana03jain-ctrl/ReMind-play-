# Connect ReMind Play

1. Open a new, empty Supabase project. In SQL Editor choose New query, paste the complete contents of [the migration](supabase/migrations/202612170001_remind.sql) and select Run once. Success with no rows is expected. In Table Editor select the remind_private schema to inspect the tables. Leave this schema private.
2. In Authentication → Users choose Add user → Create new user. Use your own email, a unique password and Auto Confirm User. Copy the user UID for ADMIN_USER_ID. Disable public signups in Auth settings for this dedicated project. The server creates player accounts via Supabase Auth.
3. Get SUPABASE_URL from Connect and SUPABASE_SECRET_KEY from Project Settings → API Keys → Secret keys. Use the sb_secret_ key only on the server. Never put it in chat, browser code, screenshots or Git.
4. Use Node 24.5 or newer and run `npm ci`. Set variables from .env.example in the server's private environment. For local development you can instead use a private file outside the web root and run `node --use-env-proxy --env-file=/absolute/path/to/private.env server/main.js`. With injected variables run `npm start`. Leave LOCAL_TEST unset.
5. Open http://127.0.0.1:3001/remind/play/admin/ and sign in as nuthana with the password from step 2. Set the start date if prompted and unlock a game. Open /remind/play/ in another browser profile, create a player account, play one game, reload and verify the dashboard. Check the overall leaderboard with two test members.
6. For shared access host the Node server behind HTTPS and set APP_ORIGIN to its exact public origin without a trailing slash. Set HOST to 0.0.0.0 if required by the host. Use one running instance because admin sessions and rate limits are in memory. Restarts require admin sign-in again. Supabase stores data and handles admin authentication. It does not host the Node app.

## Pilot checks

Run `npm test` and `python3 tests/pilot.py` with Chromium and Python Playwright installed. These use local PostgreSQL-compatible storage. Repeat the test with synthetic participants on the hosted project before inviting real people. Confirm access controls, recovery, retention and deletion procedures. Avoid medical information. Keep CSV exports private. Share the same /remind/play/ address with all participants. Anyone who can open the hosted page can register and see the leaderboard. Players choose a unique display name and password. Supabase stores a generated login alias ending in @remind.invalid per member. These accounts have no email recovery. Existing signed-in players should set their password before leaving. One attempt is enforced per account, so using another name creates a separate record. Server elapsed time includes pauses and network delay.

## One scored completion per participant and game

The first completion fixes the score and time across all levels. While the game is open, Play again checks access and runs practice locally without writing an attempt. Leaving or refreshing allows a fresh start with a new timer. Submitting a saved result again is safe. Existing duplicate completions are retained and the best result counts once. The single-server guard uses the participant's one active session and checks saved progress on every start. Apply migration 005 for database enforcement. The offline demo is separate and allows practice.

## Calendar and scoring update

For an existing installation run migrations 003, 004 and 005 in order in Supabase SQL Editor. All three can be reapplied. Migration 004 preserves historical attempts and rescales pre-rollout results in the leaderboard view. The application also converts those historical scores in its reports. New scores are stored out of 100. The rollout boundary for this project is 2026-12-18 11:04 UTC.

Under Manage games choose a date and save each game separately. Lock stops new starts. Unlock now sets today’s date. Only releases saved at midnight in Asia/Kolkata are considered scheduled. Legacy UTC defaults stay locked. Games remain open from the selected date until manually locked. Changing dates never resets a completion.

## Organiser access

The owner signs in as `nuthana` with the existing Supabase organiser password. In Supabase Authentication → Email Templates → Reset Password, include `{{ .Token }}` for numeric recovery. The owner’s verified inbox is used only for password recovery. Existing recovery links are also supported when APP_ORIGIN followed by /remind/play/admin/login is in the allowed redirects.

The owner can open Organiser access and create a username. Privately share the one-time setup code after verifying identity. The new organiser uses Forgot password / Use setup code to set a password. Code lifetime follows the Supabase Auth OTP settings. Organisers can view and export participant records, manage participant accounts and change activities. Only the owner can manage other organisers. Revocation retires the username and blocks dashboard requests. Do not share codes in groups.


## Video and worksheet scheduling

Create a private Storage bucket named `remind-schedules` allowing application/json. The server saves one JSON object per programme using the existing server key. Keep this bucket private and do not grant client writes. Existing worksheets and the first video preview start open for participants. Unuploaded videos show as pending. Opening dates use India Standard Time at midnight. These settings apply to the connected participant site. The public practice copy includes sample worksheets and no private video files.

The organiser can edit a WhatsApp reminder before sharing. WhatsApp handles group selection and sending. No contact information is stored.
