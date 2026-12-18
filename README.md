# 2027 Planner

A goal planner for the year, built around finishing goals, not collecting them.

**Live:** https://ananyagrawal95-pm.github.io/2027-planner/ (the demo works without signing in)

## Problem

I kept starting too many goals at once and finishing few of them.

## Who it's for

Me first, then friends who asked for their own copy, synced across their devices.

## What it does

![Roadmap view](screenshots/roadmap.png)

- **Roadmap:** each goal is a bar on a 12-month timeline, grouped by life area (categories you name and colour).
- **Active-goal limit:** you can't start a new goal while you're at your limit. A load row shows how many goals run each month and turns red when a month is over the limit.
- **"Done means…" and milestones:** each goal has a finish line, and the bar fills as milestones are ticked off.
- **Statuses:** Someday, Planned, Active, Done, Dropped.
- **Private accounts:** Google or email-link sign-in. Goals are encrypted in the browser, so the database (and I, as the admin) only see scrambled text.
- Works on phone and laptop.

## Product decisions

1. **A hard limit on active goals (default 4, adjustable 1–20).** Starting a goal over the limit is blocked with "Finish or pause one before starting this", rather than just warned about. This is the core of the product: it targets the starting-too-many problem directly.
   TODO(Ananya): why 4 as the default, and why block instead of warn?
2. **A timeline grouped by life area.** Goals sit in rows by category (for example Health, Learning) across the 12 months, so you can see the whole year at once.
   TODO(Ananya): why life areas, rather than one list or a board?
3. **End-to-end encryption.** Once friends signed up, I could read everyone's goals as the owner. Goals are now encrypted with a key unlocked by each user's passphrase, so I can't.
4. **New accounts start with 3 example goals, labelled "(example)",** with a button to clear them and start fresh.
   TODO(Ananya): why examples instead of an empty screen?

More on how it grew step by step, and the architecture: [docs/how-i-built-it.md](docs/how-i-built-it.md).

## Built with

- Plain HTML, CSS and JavaScript (no framework)
- Supabase: Postgres database, sign-in, Row Level Security
- Web Crypto API for encryption (AES-256-GCM)
- Hosted on GitHub Pages

I built this with Claude (Claude Code). I made the product calls and tested it; Claude wrote the code.

## Run locally

```bash
python3 -m http.server 8427
```

Open http://localhost:8427. To use your own backend, run the SQL files in [`supabase/`](supabase) in a Supabase project, then put its URL and publishable key in [`config.js`](config.js).
