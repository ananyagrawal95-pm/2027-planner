# 2027 Planner

A personal roadmap for a year of goals, built around one problem: **having too many goals, starting all of them, and finishing few.**

**[Live app →](https://ananyagrawal95-pm.github.io/2027-planner/)** Try the demo, or sign in with Google to plan your own year. Works on phone and laptop.

![Roadmap view](screenshots/roadmap.png)

## Why I built it

Each year I set goals across fitness, learning, hobbies, career and travel. The problem wasn't forgetting them. It was that there were so many that most got started and quietly dropped. Vision boards and to-do lists show *what* I want, but not *when*, or whether I've taken on too much at once.

So the planner is built around three ideas:

1. **See the whole year at once.** Every goal is a bar on a 12-month timeline, grouped by life area. Goals that start in March are visible in December, so they don't slip out of sight.
2. **Limit work in progress.** You set a cap on active goals (default 4). The app won't let you start a fifth until you finish or pause one. A *load* row turns red in any month where you've planned more than your cap.
3. **Define "done" up front.** Every goal has a "done means…" statement and milestones, so a 6-month goal shows progress in month 2, not just at the end.

## Features

- **Roadmap:** a timeline of the year by category, with status (Someday → Planned → Active → Done / Dropped) and milestone progress in each bar
- **Categories:** a card per life area with overall progress
- **Goal editor:** dates, status, "done means…", milestones and notes
- **Active-goal limit:** enforced whenever you change a goal's status
- **Accounts:** sign in with Google or an email link; each person gets their own private planner
- **End-to-end encrypted:** goals are encrypted on your device; nobody else can read them, not even the app's admin
- **Works on phones:** a dedicated phone layout; edits sync between devices
- **Admin page:** see who has signed up and remove accounts (without seeing anyone's goals)
- **Back up / Restore:** download and re-import your data as a file

![Categories view](screenshots/categories.png)

---

## How I built it: the journey

I didn't plan the whole thing up front. I started with the simplest version that worked, used it, and added each piece **only when a real problem showed up**.

```mermaid
flowchart TD
    A["<b>1 · The idea</b><br/>Too many goals, finishing few"]
    B["<b>2 · A single web page</b><br/>HTML + CSS + JavaScript<br/>Goals saved inside the browser"]
    C["<b>3 · Put it online</b><br/>GitHub Pages hosts the files for free"]
    D["<b>4 · Add a backend</b><br/>Supabase: a database + user accounts"]
    E["<b>5 · Sign in with an email link</b><br/>No passwords for me to store"]
    F["<b>6 · Admin page</b><br/>See who signed up, remove accounts"]
    G["<b>7 · Add Google sign-in</b><br/>One click, no emails needed"]
    H["<b>8 · End-to-end encryption</b><br/>Goals locked with a passphrase<br/>only the user knows"]
    I["<b>9 · Phone layout</b><br/>Responsive design"]

    A --> B
    B -- "Problem: goals stuck on one laptop,<br/>lost if browser data is cleared" --> C
    C -- "Problem: friends want their own planner,<br/>and goals should sync across devices" --> D
    D --> E
    E -- "Problem: I need to manage<br/>who is using it" --> F
    F -- "Problem: the free email service only sends<br/>a few emails an hour" --> G
    G -- "Problem: as the database owner,<br/>I could read everyone's goals" --> H
    H -- "Problem: most people open it<br/>on their phone" --> I
```

| Step | What I had | The problem | What I added |
|---|---|---|---|
| 1–2 | One web page | Needed something visual quickly | HTML, CSS and JavaScript; goals saved in the browser (`localStorage`) |
| 3 | Page on my laptop | Only I could open it | **GitHub Pages**: free hosting from my GitHub repository |
| 4 | Website with no memory | Friends need their own goals; phone and laptop should match | **Supabase**: a database and user accounts |
| 5 | Accounts | People need a way to prove who they are | **Magic link**: sign in by clicking a link emailed to you |
| 6 | Several users | I need to see and manage them | **Admin page**, protected inside the database |
| 7 | Email sign-in | Free email is limited to a few per hour | **Google sign-in** (OAuth): no emails at all |
| 8 | Private accounts | I could still read everyone's goals as the owner | **End-to-end encryption** in the browser |
| 9 | Laptop layout | Most people use phones | **Responsive design** with CSS media queries |

---

## How it works today

```mermaid
flowchart LR
    You(["You<br/>phone or laptop"])

    subgraph Browser["The app, running in your browser"]
        UI["Screens<br/>HTML + CSS + JavaScript"]
        Lock["Encryption<br/>locks goals before saving,<br/>unlocks them after loading"]
        UI <--> Lock
    end

    GH["<b>GitHub Pages</b><br/>sends the app's files<br/>to your browser"]

    subgraph Supabase["Supabase: the backend"]
        Auth["<b>Auth</b><br/>who are you?"]
        DB[("<b>Database</b><br/>Postgres<br/>stores locked goals")]
    end

    Google["Google"]

    You --> UI
    GH -- "1 · loads the app" --> UI
    UI -- "2 · sign in" --> Auth
    Auth <-. "checks your account" .-> Google
    Lock -- "3 · save / load<br/>scrambled goals" --> DB
    DB -- "Row Level Security:<br/>only ever your own rows" --> Lock
```

### What happens when you sign in with Google

```mermaid
sequenceDiagram
    actor You
    participant App as App (your browser)
    participant Supa as Supabase Auth
    participant G as Google

    You->>App: Tap "Continue with Google"
    App->>Supa: Start Google sign-in
    Supa->>G: Who is this person?
    G->>You: Choose your Google account
    You->>G: Pick account
    G->>Supa: Confirmed, it's them
    Supa->>App: A session (a temporary "pass")
    App->>You: Enter your planner passphrase (once per device)
    App->>App: Unlock your key, decrypt your goals
```

---

## The building blocks, in plain English

| Block | In one line | Everyday comparison |
|---|---|---|
| **HTML** | The structure of the page: headings, buttons, boxes | The walls and rooms of a house |
| **CSS** | How it looks: colours, fonts, layout | Paint and furniture |
| **JavaScript** | What happens when you click or type | Electricity and plumbing |
| **Frontend** | Everything that runs on your device | The shop floor customers walk around |
| **Backend** | Everything that runs on a server: storing data, accounts | The stockroom and the till |
| **GitHub** | Where the code lives, with its full history | A shared folder that remembers every version |
| **GitHub Pages** | Free hosting for a website straight from GitHub | A free shop window for your files |
| **Supabase** | A ready-made backend: database + sign-in | Renting a stockroom with a security guard included |
| **Database (Postgres)** | Where everyone's data is stored, in tables | A big, organised filing cabinet |
| **`localStorage`** | A small storage space inside each browser | A sticky note on one computer |
| **Responsive design** | One layout that adapts to phone and laptop screens | Furniture that rearranges itself for a small room |

### Three different locks keep data private

People often mix these up, and it's a good thing to be clear on in an interview:

| Lock | Question it answers | How it's done here | Comparison |
|---|---|---|---|
| **1. Authentication** | *Who are you?* | Google sign-in or an email link (Supabase Auth) | Showing ID at the front door |
| **2. Authorisation** | *What are you allowed to touch?* | **Row Level Security** in the database: each person can only read and change their own rows | Your key only opens your own room |
| **3. Encryption** | *Even if someone gets in, can they read it?* | Goals are encrypted in the browser with a key unlocked by your passphrase | Your diary is written in a code only you know |

Locks 1 and 2 stop other users. Lock 3 also stops me, as the admin, and anyone who ever broke into the database.

### Authentication methods

- **Magic link (email):** you type your email and click the link it sends. Getting the email proves you own that address. There's no password, so there's nothing for me to store or leak.
- **Google sign-in (OAuth):** Google confirms who you are and tells Supabase. The app never sees your Google password. There are no emails and no limits.
- **Session:** after signing in, your browser holds a temporary pass, so you stay signed in without signing in again.
- **Planner passphrase:** separate from sign-in. It doesn't prove who you are; it unlocks the key that decrypts your goals. Because only you know it, nobody can reset it, which is why everyone also gets a **recovery key**.

---

## Explaining it in an interview

**The 30-second version**
> I kept setting too many goals and finishing few, so I built a planner that shows the whole year on one timeline and limits how many goals can be active at once. I started with a single web page, then added a backend with Supabase so friends could have their own accounts and their goals sync across devices. Sign-in is passwordless, with Google or an email link. Because I didn't want to be able to read my friends' goals, I added end-to-end encryption: goals are encrypted in the browser before they're saved. Finally, I made it responsive, because most people use it on their phones.

**Questions you might get**

- **Why not build the backend yourself?** For a small project, Supabase gives a real Postgres database, sign-in and security rules out of the box, for free. I could spend my time on the product instead of on servers.
- **How do you stop people seeing each other's data?** Row Level Security: rules inside the database that only return rows belonging to the signed-in person, even if someone tries to request other rows directly.
- **If you own the database, can't you read everything?** Not the goals. They're encrypted in the browser with a key that's only unlocked by the user's passphrase, so the database only holds scrambled text.
- **What if someone forgets their passphrase?** They use the recovery key they saved at setup. Without either, the goals can't be recovered. That's the trade-off for real privacy.
- **Why add Google sign-in?** The free email service only sends a few sign-in emails per hour. Google sign-in sends none, and it's one tap for most people.
- **What would you do differently?** I'd plan the data model for encryption from the start, rather than adding it after the fact and migrating existing data.

---

## Tech details

- **Frontend:** vanilla HTML, CSS and JavaScript (ES modules), no framework or build step; responsive with CSS media queries
- **Backend:** [Supabase](https://supabase.com): Postgres, Auth (Google OAuth + magic link), Row Level Security ([schema](supabase/schema.sql))
- **Encryption:** Web Crypto API with AES-256-GCM. Each person has a random data key, stored only in wrapped form: once under their passphrase (PBKDF2-SHA256, 600,000 iterations) and once under a recovery key. On each device the unlocked key is kept as a non-extractable `CryptoKey` in IndexedDB ([crypto.js](crypto.js), [encryption.sql](supabase/encryption.sql))
- **Admin:** a private `admins` table plus `security definer` database functions that refuse anyone who isn't an admin ([admin.sql](supabase/admin.sql))
- **Saving:** the screen updates instantly; changes save in the background in order, and typing is debounced
- **Sync:** the app fetches the latest goals when you return to it
- **Hosting:** GitHub Pages

## What's next

- [ ] Vision boards: images per category
- [ ] Collections inside categories, e.g. a recipe log under Kitchen
- [ ] Monthly review: a guided check-in on each active goal
- [ ] Macro analysis for logged recipes
- [x] Backend with accounts and sync
- [x] Google sign-in
- [x] End-to-end encryption
- [x] Phone layout

## Run it yourself

```bash
python3 -m http.server 8427
```

Then open http://localhost:8427. A local server is needed because the app uses ES modules.

To connect your own backend:
1. Create a Supabase project.
2. In its SQL Editor, run `supabase/schema.sql`, `supabase/encryption.sql` and `supabase/admin.sql`.
3. Add your site's URL under **Authentication → URL Configuration**. Optionally turn on Google under **Sign In / Providers**.
4. Put the project URL and publishable key in `config.js`.
