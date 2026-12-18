<p align="center">
  <img src="src/assets/banners_and_titles/home_logo_and_title.png" alt="Cores" width="420">
</p>

<p align="center">
  A real-time elemental card battler you can play in the browser.<br>
  <a href="https://cores-green.vercel.app"><b>Play it live</b></a>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3FCF8E?logo=supabase&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-52%20passing-brightgreen?logo=vitest&logoColor=white">
  <img alt="Deployed on Vercel" src="https://img.shields.io/badge/deployed-Vercel-000000?logo=vercel&logoColor=white">
</p>

<p align="center">
  <img src="docs/screenshots/battle.png" alt="A match in progress: your fighter on the left, the opponent on the right, your hand of cards along the bottom" width="900">
</p>

Two players each pick one of six elements (Fire, Water, Earth, Air, Shadow or Lightning) and fight on a shared track. You win by bringing your opponent's HP to 0 or shoving them off their end of the battlefield. Every card is a short list of effects, such as damage, armor, movement, shoves, statuses and bonuses for your next card, and the game engine runs them in order.

Cores started as a 2025 university capstone built by a team of students. I've since taken it over and rebuilt the parts that didn't work. It now runs on my own database and hosting, and it has a bot opponent, a mulligan, 30 new cards, locked-down database access, and a test suite that checks every card.

## Screenshots

| Lobby | Battle |
|---|---|
| <img src="docs/screenshots/lobby.png" alt="Lobby with element picker, Create Match and Play vs Bot" width="440"> | <img src="docs/screenshots/battle-cards.png" alt="Choosing a card to play from the hand" width="440"> |
| Pick an element, then host a match or start one against the bot. | Your hand, the game log and the last cards played update live for both players. |

## Design system

The colors, text styles (Orbitron, Roboto and Montserrat), logo, game art and tutorial slides are in a [public Penpot library](https://design.penpot.app/?screen=viewer&file-id=250bbed6-231d-8173-8009-1de17e4e2405&page-id=02d86e3f-6c15-80d5-8009-1de827464b63&section=interactions&index=0&share-id=cb049df9-7242-45cf-ac71-aaecafaf9213). You can look through it in your browser without an account.

## What I built

**A bot opponent.** "Play vs Bot" starts a match against CoreBot right away, so you can play alone. It picks a random element, plays random legal cards, and uses any bonus plays its cards earn. CoreBot is a real database user with its own access rules, so nobody can sign in as it or edit its profile.

**A game engine that keeps its state.** Before the rework, lasting effects quietly disappeared between turns. Statuses like Dampened, armor bonuses and "your next card gains..." bonuses were all lost whenever the game saved, and some saved cards even turned into plain damage. I traced it to the layer that converts between the database format and the engine format, made it save the engine's own state, and added tests that save and reload a match mid-fight.

**30 new cards.** The original Shadow and Lightning cards were lost along with the old database, so I designed new ones. Shadow cards cost you HP to hit harder. Lightning cards chain small hits and punish an opponent who just attacked. All 30 use effects the engine already supported, so they're plain data rows.

**The mulligan.** Once per game, before you play a card, you can swap one card in your hand for a new draw. I first built it during the capstone, but it was never merged. I've now added it to the current engine, with tests.

**A locked-down database.** One SQL script builds the whole database: tables, Row Level Security on every table, server functions, a realtime feed, the bot account and all 90 cards. Players can only read and change their own profile and the matches they're in. A trigger stops anyone from swapping who is in a match once it has started. Every warning from Supabase's Security Advisor has been resolved.

**A security pass before going public.** I scanned the full git history with gitleaks and took npm audit from 23 known vulnerabilities to 0. I also deleted an old admin script that needed the database's secret key, and removed a hardcoded address for the old team database.

## How it works

```
Browser (React)
  pages/Battleground.tsx             match screen, bot turns, animations
  hooks/useGameState.ts              loads a match, sends moves, listens for updates
        |
        v
  game-engine/game-engine-adapter.ts converts saved state <-> engine state
  game-engine/game-engine.ts         turns, draws, mulligan, win checks
  game-engine/effect-resolver.ts     runs each card effect in order
  game-engine/status-manager.ts      lasting statuses and next-card bonuses
        |
        v
  services/game-service.ts           reads and writes Supabase
        |
        v
Supabase: users, cards, card_effects, matches, match_history (Postgres + Realtime)
```

Cards live in the database as rows of effects. Blood Pact, for example, is two rows: "LOSE 2 HP" and "DEAL 4 DAMAGE to Opponent". Adding a card doesn't need new code. When you play a card, your browser runs the engine and saves the new game state to the match row. The other player's browser picks up the change through Supabase Realtime.

## Tests

`npm test` runs 52 tests with Vitest.

- Engine tests cover turns, damage, armor, movement and win conditions.
- Save-and-reload tests check that statuses, armor and next-card bonuses survive between turns, and that the mulligan rules hold.
- Real-card tests read the actual card list out of `supabase/cores-setup.sql`, play all 90 cards, and check known interactions with fixed hands. For example, Drench halves Stone Fist, Dampened halves only the first of Chain Lightning's three hits, and Lightning Rod hits back when its armor breaks. Real games deal random hands, so fixed-hand tests are how every card gets checked.

TypeScript runs in strict mode, and the build, type check and lint all run clean.

## Tech stack

| Area | Tools |
|---|---|
| Front end | React 19, TypeScript (strict), Vite, Tailwind CSS v4, React Router |
| Back end | Supabase: Postgres, Row Level Security, Realtime, Google sign-in |
| Testing and checks | Vitest, ESLint, gitleaks, npm audit |
| Hosting | Vercel |

## Run it yourself

You need Node.js 18 or newer and a free Supabase project.

1. Install packages with `npm install`.
2. In the Supabase SQL Editor, paste in `supabase/cores-setup.sql` and run it. To start over later, run `supabase/cores-reset.sql` first.
3. Set up Google sign-in:
   - In Google Cloud Console, create a "Web application" OAuth client. Add `https://<your-project-ref>.supabase.co/auth/v1/callback` as a redirect URI and `http://localhost:3000` as a JavaScript origin.
   - In Supabase, go to Authentication > Providers > Google and paste in the client ID and secret. Turn off Email sign-in, because the game doesn't use it.
   - Under Authentication > URL Configuration, set the Site URL to `http://localhost:3000`.
4. Copy `.env.example` to `.env` and fill in your Supabase URL and anon key. `.env` is git-ignored.
5. Run `npm run dev` and open http://localhost:3000.

Other commands: `npm test`, `npm run type-check`, `npm run lint` and `npm run build`.

## Known limits and next steps

- **The game trusts the browser.** Each move is worked out in the player's browser and then saved, so a determined player could edit their own match state. The fix is to move the engine into a Supabase Edge Function so the server decides every move. That's the next big piece of work.
- Card balance hasn't been tuned yet. In simulated random games, Fire wins most often and Earth least.
- Calm Waters' signature status doesn't do anything yet, and Tidal Surge doesn't scale with hand size.
- Bot matches aren't saved to match history.

The `docs/` folder has the full game rules, battlefield layout and card reference. Parts of it date from the capstone.

## Credits

Cores was first built in 2025 by a student capstone team. The card art, UI design and original game design come from that team. My part of the capstone was 33 commits across 13 pull requests: sign-in and profiles, the lobby, player avatars, the game log, the hand-size display, the tutorial, and fixes for duplicate card selection and the damage display. I also built the mulligan.

Everything since the capstone is by [scottlam01](https://github.com/scottlam01): the database, the security work, the bot, the engine fixes, the new cards and the tests. The team agreed to this repository being public.
