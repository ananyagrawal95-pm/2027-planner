# 2027 Planner — *the year of finishing*

A personal roadmap for a year of goals, designed around one problem: **having too many goals, starting all of them, and finishing few.**

**[Live app →](https://ananyagrawal95-pm.github.io/2027-planner/)** Explore the demo signed out, or sign in with your email to plan your own year.

![Roadmap view](screenshots/roadmap.png)

## Why I built it

Each year I set goals across fitness, learning, hobbies, career and travel. The problem wasn't forgetting them. It was that there were so many that most got started and quietly dropped. Vision boards and to-do lists show *what* I want, but not *when*, or whether I've taken on too much at once.

So this planner is built around three ideas:

1. **See the whole year at once.** Every goal is a bar on a 12-month timeline, grouped by life area. Goals that start in March are visible in December, so they don't slip out of sight.
2. **Limit work in progress.** You set a cap on active goals (default 4). The app won't let you start a fifth until you finish or pause one. A *load* row above the timeline turns red in any month where you've planned more than your cap.
3. **Define "done" up front.** Every goal has a "done means…" statement and milestones, so a 6-month goal shows progress in month 2, not just at the end.

## Features

- **Roadmap view:** a Gantt-style timeline by category, with status (Someday → Planned → Active → Done / Dropped) and milestone progress shown in each bar
- **Categories view:** a card per life area with overall progress (the basis for per-category vision boards)
- **Goal editor:** a side drawer for dates, status, done-criteria, milestones and notes
- **Active-goal limit:** enforced when you change a goal's status
- **Accounts:** passwordless email sign-in; each person gets a private planner with their name and a theme for the year
- **Private by design:** Postgres Row Level Security means people can only read or change their own rows
- **Examples for new users:** 3 example goals and a one-click "clear examples" button
- **Back up / Restore:** export and import all data as JSON

![Categories view](screenshots/categories.png)

## Tech

- **Frontend:** vanilla HTML, CSS and JavaScript (ES modules), no framework and no build step
- **Backend:** [Supabase](https://supabase.com): Postgres database, magic-link auth, Row Level Security ([schema](supabase/schema.sql))
- **Saving:** the UI updates instantly; changes save in the background in order, with typing debounced
- **Hosting:** GitHub Pages
- **Signed-out demo:** runs entirely in the browser with `localStorage`

## Roadmap

- [ ] Vision boards: images per category
- [ ] Collections inside categories, e.g. a recipe log under Kitchen
- [ ] Monthly review: a guided check-in on each active goal
- [x] Backend with login (Supabase) for private, synced data across devices
- [ ] Mobile layout
- [ ] Macro analysis for logged recipes

## Run it locally

```bash
python3 -m http.server 8427
```

Then open http://localhost:8427. A local server is needed because the app uses ES modules.

To use your own backend:
1. Create a Supabase project.
2. Run `supabase/schema.sql` in its SQL Editor.
3. Add your site's URL under Authentication → URL Configuration.
4. Put the project URL and publishable key in `config.js`.
