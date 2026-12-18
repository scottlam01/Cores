# Cores

Cores is a two-player elemental card battler that runs in the browser. Each player picks an element (Fire, Water, Earth or Air), draws from a 15-card deck, and tries to win by bringing the other player's HP to 0 or pushing them off their end of the battlefield. Matches are played live against another person or against a built-in bot.

It started as a 2025 university capstone built by a team of students. This repository is my continuation of it: I moved it onto my own accounts, rebuilt the database, fixed the game engine's long-standing bugs, and added tests and a solo mode.

## What's in it

- **Live multiplayer.** Players create or join a match from the lobby. Moves sync through Supabase Realtime.
- **Bot opponent.** "Play vs Bot" starts a match against CoreBot, which plays random legal cards. Useful for solo play and for testing.
- **Data-driven card effects.** All 60 cards and their 101 effects live in the database. The engine reads each effect (damage, armor, movement, shove, status, draw, signature bonus and so on) and resolves it in order, so new cards don't need new code.
- **Status effects that last.** Effects like Dampened or Rooted carry across turns and wear off on schedule.
- **Google sign-in** through Supabase Auth.

## Tech stack

| Area | Tools |
|------|-------|
| Front end | React 19, TypeScript (strict), Vite, Tailwind CSS v4, React Router |
| Back end | Supabase: Postgres, Auth (Google), Realtime, Row Level Security |
| Testing | Vitest (41 tests), ESLint, `tsc --noEmit` |
| Hosting | Vercel (planned) |

## Running it locally

You need Node.js 18 or newer and a free Supabase project.

1. **Install packages.**
   ```bash
   npm install
   ```
2. **Set up the database.** In the Supabase dashboard, open the SQL Editor, paste in `supabase/cores-setup.sql` and run it. It creates the tables, security rules, functions, the bot account and all 60 cards in one go. To start over, run `supabase/cores-reset.sql` first.
3. **Turn on Google sign-in.**
   - In Google Cloud Console, create an OAuth client of type "Web application". Add `https://<your-project-ref>.supabase.co/auth/v1/callback` as a redirect URI and `http://localhost:3000` as a JavaScript origin.
   - In Supabase, go to Authentication > Providers > Google and paste in the client ID and secret.
   - In Authentication > URL Configuration, set the Site URL to `http://localhost:3000`.
4. **Add your keys.** Copy `.env.example` to `.env` and fill in your Supabase project URL and anon key (Project Settings > API). `.env` is git-ignored. Never commit it.
5. **Start the app.**
   ```bash
   npm run dev
   ```
   Then open http://localhost:3000.

### Other commands

| Command | What it does |
|---------|--------------|
| `npm test` | Runs the test suite once |
| `npm run test:watch` | Re-runs tests as you edit |
| `npm run type-check` | Checks types without building |
| `npm run lint` | Runs ESLint |
| `npm run build` | Type-checks, then builds to `dist/` |

## How it fits together

```
Browser (React)
  pages/Battleground.tsx       the match screen, bot turns, animations
  hooks/useGameState.ts        loads a match, sends actions, listens for updates
        |
        v
  game-engine/game-engine-adapter.ts   converts saved state <-> engine state
  game-engine/game-engine.ts           turns, draws, mulligan, win checks
  game-engine/effect-resolver.ts       runs each card effect in order
  game-engine/status-manager.ts        lasting statuses and next-card bonuses
        |
        v
  services/game-service.ts     reads and writes Supabase
        |
        v
Supabase: users, cards, card_effects, matches, match_history
```

The browser runs the game engine and saves the result to the `matches` row. The other player's browser picks up the change through Realtime. Row Level Security limits each player to their own profile and the matches they're in, and a database trigger stops anyone from changing who is in a match after it starts.

The engine has two state formats. The database and UI use an older shape, and the engine uses a newer one. The adapter translates between them on every action, and engine-only details (lasting effects, play limits) are saved in an `engine` field so nothing is lost between turns.

## Tests

`npm test` runs three groups of tests:

- **Engine tests** cover turns, damage, armor, movement and win conditions.
- **Adapter tests** check that statuses, armor and signature bonuses survive being saved and loaded, plus the mulligan rules.
- **Real-card tests** load the actual card list from `supabase/cores-setup.sql`, play every card, and check known combos with fixed hands (for example, Drench halving Stone Fist, and Root Down blocking Tremor). Because draws are random in real games, this is how card behaviour gets checked.

## Known limitations

- **The browser is trusted.** Game logic runs on the client, so a determined player could edit their own match state. Fixing this means moving the engine to a Supabase Edge Function or database function. It's the main item on the roadmap.
- **Shadow and Lightning** appear in the UI but don't have real decks yet. Their cards were lost from the original project and are being written fresh.
- **A few card effects are incomplete.** Calm Waters' signature status does nothing yet, and Tidal Surge doesn't scale with hand size.
- **Bot matches aren't recorded** in match history.

## More docs

The `docs/` folder has the full game rules, battlefield layout, card reference and API notes. Some of it dates from the original capstone and may not match the code exactly.

## Credits

Cores was first built in 2025 by a student capstone team. Card art, UI design and the original game design come from that team. During the capstone I contributed 33 commits across 13 pull requests, including the mulligan system.

The rework in this repository (new database and security rules, bot opponent, engine fixes, tests and cleanup) is by [scottlam01](https://github.com/scottlam01).
