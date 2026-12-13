# 2027 Planner

A goal planner for the year, built to fix one problem: **starting too many goals and finishing few.**

### 👉 [Try it live](https://ananyagrawal95-pm.github.io/2027-planner/)
The demo works without signing in. Sign in with Google to get your own private planner. Works on phone and laptop.

![Roadmap view](screenshots/roadmap.png)

## What it does

- **Year-at-a-glance roadmap:** every goal is a bar on a 12-month timeline, grouped by life area
- **Active-goal limit:** you can't start a new goal until you finish or pause one; months that are overloaded turn red
- **"Done means…" + milestones:** each goal has a clear finish line and visible progress
- **Private accounts:** Google or email sign-in; goals are end-to-end encrypted, so not even the admin can read them
- **Admin page:** see who has signed up and remove accounts

## How I built it

I started with the simplest version and added each piece only when a real problem showed up:

```mermaid
flowchart TD
    A["Single web page<br/>goals saved in the browser"]
    B["Hosted on GitHub Pages"]
    C["Backend: Supabase<br/>database + accounts"]
    D["Sign in with an email link"]
    E["Google sign-in"]
    F["End-to-end encryption"]
    G["Phone layout"]

    A -- "only worked on one laptop" --> B
    B -- "friends wanted their own,<br/>synced across devices" --> C
    C --> D
    D -- "free email limited to a few per hour" --> E
    E -- "as the owner I could read everyone's goals" --> F
    F -- "most people use phones" --> G
```

## Architecture

```mermaid
flowchart TB
    GH["GitHub Pages<br/>hosts the app"] --> App

    subgraph App["Browser"]
        UI["HTML · CSS · JavaScript"]
        Enc["Encrypts goals before saving"]
    end

    subgraph SB["Supabase"]
        Auth["Auth<br/>Google · email link"]
        DB[("Postgres<br/>Row Level Security")]
    end

    UI -- "sign in" --> Auth
    Enc -- "encrypted goals only" --> DB
```

**How data stays private:**
1. **Authentication:** Google sign-in or a passwordless email link (Supabase Auth).
2. **Authorisation:** Postgres Row Level Security, so each user can only read and change their own rows.
3. **Encryption:** goals are encrypted in the browser (AES-256-GCM, Web Crypto API) with a key unlocked by the user's passphrase, so the database only stores ciphertext.

## Tech stack

| | |
|---|---|
| Frontend | Vanilla HTML, CSS and JavaScript (no framework); responsive |
| Backend | Supabase: Postgres, Auth, Row Level Security |
| Security | Web Crypto (AES-256-GCM, PBKDF2), recovery key, admin checks in the database |
| Hosting | GitHub Pages |

## Run locally

```bash
python3 -m http.server 8427
```

Open http://localhost:8427. To use your own backend, run the SQL files in [`supabase/`](supabase) in a Supabase project, then add its URL and publishable key to [`config.js`](config.js).
