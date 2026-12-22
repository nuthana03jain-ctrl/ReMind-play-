# How ReMind works

The **website** runs in a participant’s or organiser’s browser. The **backend** is the part on Vercel that checks access, enforces the schedule and verifies game results. **Supabase** keeps the accounts, records and private files after the browser closes.

This map describes the code in this repository. It does not confirm which migrations have been applied to a live project.

```mermaid
flowchart TD
  A[Participant browser] -->|Sign in, start, submit moves| C[Vercel backend]
  A -->|Replay for practice| B[Browser only]
  D[Organiser dashboard] -->|Manage activities and see progress| C
  C -->|Check passwords| E[Supabase Auth]
  C -->|Read and write records via remind_api| F[Supabase PostgreSQL]
  C -->|Private video and schedules| G[Supabase Storage]
  F -->|Completed results| C
  C -->|Eligible scores| A
```

## Where to look in Supabase

Open **Table Editor → schema → remind_private**. The six tables work together.

| Table | What it holds |
|---|---|
| `cohorts` | The programme name and start date. ReMind expects one programme. Participants need no group code. |
| `members` | Each participant’s display name, programme, active status and leaderboard visibility. |
| `sessions` | Hashed sign-in tokens and expiry dates linked to members. |
| `games` | The 12 game identifiers, titles and week numbers. |
| `assignments` | Each game’s release date and whether the organiser enabled it for the programme. Dates open at midnight India time. |
| `attempts` | Each scored game start, its member, game, difficulty, random setup, status, timestamps and, on completion, points and duration. |

To check one result, find the participant in **members**, copy the **id**, then filter **attempts** by **member** equal to that ID and **status** equal to **completed**. Match the **game** value to **games → id**. Time in **ms** is measured in milliseconds.

**Leaderboard** is a calculated view, not a table to fill in. The website uses eligible results to calculate weekly and overall standings. To inspect the all-time database view in **SQL Editor**, run this read-only query privately.

```sql
select rank, player, total_score, games_completed, total_seconds
from remind_private.leaderboard
order by rank;
```

| Other location | What to expect |
|---|---|
| Supabase → Authentication → Users | Sign-in accounts. Generated participant email aliases are internal identifiers. Passwords cannot be viewed. |
| Supabase → Storage → remind-lessons | Private Week 1 video preview, `1_preview.mp4`. |
| Supabase → Storage → remind-schedules | Video and worksheet schedules in a JSON file per programme. Vercel also keeps separate organiser session records here. |
| Website code → `remind/play/catalogue.js` | Weekly content, worksheet questions and affirmations. |
| Participant browser | Watched labels and affirmation rotation. Switching devices or clearing browser storage can reset these. |

## Which score counts?

1. Starting an open game creates an attempt. Leaving before finishing does not give points.
2. The backend checks the submitted moves and computes the score. A completed game counts once across difficulty levels, up to 100 points. Two games per week give 200 possible points, or 1,200 over six weeks.
3. Practice replays run in the browser. They do not add a result, replace points or change the recorded time. A different account has its own record.

The [database protection in migration 005](supabase/migrations/202612180005_open_until_complete.sql) is important when multiple servers handle submissions at once. It serialises changes for a member and rejects a second completion. Older installations with duplicate historical scores still display the best historical result per game. Practice does not rewrite those records.

## Before a large launch

Keep the private schema, storage buckets, credentials and CSV exports private. Use the dashboard to change dates. Two organisers editing the same schedule file at once can overwrite each other’s changes. Check the saved dates after editing.

Local concurrent tests check behaviour with simulated users. They cannot guarantee production capacity. Test the expected audience size on a separate staging project, including simultaneous video starts. Watch Vercel response times and errors, Supabase Auth limits, database load and video bandwidth. Some requests read a programme-wide report, so test with a realistic number of saved attempts too.
