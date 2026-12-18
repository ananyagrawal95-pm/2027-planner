# How I built the 2027 Planner

## How it grew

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
