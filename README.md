# 2027 Planner — *the year of finishing*

A personal roadmap for a year of goals, designed around one problem: **having too many goals, starting all of them, and finishing few.**

**[Live demo →](https://ananyagrawal95-pm.github.io/2027-planner/)** (loads with sample goals; anything you change stays in your own browser)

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
- **Back up / Restore:** export and import all data as JSON

![Categories view](screenshots/categories.png)

## Tech

- A single `index.html` file in vanilla HTML, CSS and JavaScript: no framework, no build step
- Data is saved in the browser with `localStorage`
- Hosted on GitHub Pages

## Roadmap

- [ ] Vision boards: images per category
- [ ] Collections inside categories, e.g. a recipe log under Kitchen
- [ ] Monthly review: a guided check-in on each active goal
- [ ] Backend with login (Supabase) for private, synced data across devices
- [ ] Mobile layout
- [ ] Macro analysis for logged recipes

## Run it locally

Clone the repo and open `index.html` in a browser.
