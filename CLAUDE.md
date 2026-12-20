# Cores: how to write code here

These are Scott's rules for this repo. Every session and every agent in `.claude/agents/` follows them. When a rule here conflicts with an agent file, this file wins on style; the agent file wins on its own job (for example, the reviewer stays read-only).

When you edit an existing file, apply these rules to the lines you add or change. Don't restyle the rest of the file unless Scott asks.

## Formatting

- Semicolons at the end of statements.
- Single quotes for strings. Use template literals when a string needs a value inside it.
- 2-space indent.
- Keep lines at 100 characters or fewer.
- Trailing commas in multi-line arrays, objects, parameters and imports.
- No trailing spaces at the end of lines.
- Always use braces on `if`, `else`, `for` and `while`, even for one line:

  ```ts
  if (player2?.id !== player2Id) {
    continue;
  }
  ```

## Naming

- Use full, descriptive names: `attacker`, `damage`, `calculateDamage`, not `p`, `dmg`, `calc`. Short names are fine only as a loop index (`i`) in a short loop.
- Files: kebab-case for modules (`turn-manager.ts`), PascalCase for components (`GameLobby.tsx`), `useSomething.ts` for hooks.
- Variables and functions are `camelCase`. Components, classes, types and interfaces are `PascalCase`. Constants are `UPPER_SNAKE_CASE`.
- Booleans start with `is`, `has`, `can` or `should` (`isMyTurn`, `hasBarrier`).
- Fields that come from the database keep their `snake_case` names (`action_limit`, `effect_steps`). Don't rename existing fields only for style.
- Use the in-game wording for cards and game terms, exactly as players see it (Dampened, Barrier, shove, Tidal Surge).

## Imports

- Use relative paths (`'../utils/uuid'`). Don't switch to the `@/` alias.

## Comments

- Comment each step of a function so a reader can follow it in plain English, even when the code looks obvious:

  ```ts
  // Clear the next-card modifiers at the start of the turn
  gameState.pending_next_card_modifiers = [];

  // Draw a card, except on each player's first turn
  if (gameState.turnNumber > 2) {
  ```

- When a line exists because of a game rule, name the rule in the comment.
- Exported functions and classes get a short `/** */` comment saying what they do.
- No commented-out code. Delete it; git keeps the history.
- Keep comments true. If you change code, update its comment.

## Functions and logic

- Split a long function into named helpers when it makes the steps easier to follow. Stop before it turns into many tiny helpers that send the reader jumping around. If a helper is used once and is only two or three lines, keep it inline.
- Nested `if`/`else` is fine and preferred over packing conditions into one clever line:

  ```ts
  if (gameState.turnNumber > 2) {
    if (!currentPlayer.fusionPenalty) {
      this.drawCard(currentPlayer);
    } else {
      currentPlayer.fusionPenalty = false;
    }
  }
  ```

- Prefer a plain `for` loop over a clever `reduce` or chained one-liner when the loop is easier to read.
- Game numbers (track length, starting HP, hand size, positions) go in `src/constants/game.ts` as named constants. Don't write them inline.
- Use `??` for fallbacks, not `||`, so `0` and `''` aren't treated as missing. When changing an existing `||`, check that `0` or `''` can't reach it, because the behavior changes.
- The game engine changes `gameState` in place and returns it. Keep that style in `src/game-engine/`.

## Types

- Don't add `any`. Give Supabase data a type, even a partial one (`match.game_state as GameState`). If you truly can't, explain why in a comment on that line.
- Small one-off types can be written inline, for example in `useState<{ winCount: number } | null>`. Use a named `interface` when the type is reused or has more than a few fields.
- No `@ts-ignore` or `eslint-disable` without a comment explaining why.

## React

- Components are arrow functions with a default export:

  ```tsx
  const StatsModal = ({ onClose, currentUser }: StatsModalProps) => {
    ...
  };

  export default StatsModal;
  ```

- Put pure logic (calculations, data shaping) outside the component, so it can be tested. Above each helper, say which component uses it:

  ```tsx
  // Used by StatsModal: counts wins, losses and the most used element.
  function analyzePlayerStats(matches: Match[], playerId: string) { ... }
  ```

  Move a helper to `src/utils/` only when more than one file uses it.

- Fetch data with React Query (`useQuery`, `useMutation`), not `useEffect` plus `useState`. Add a comment saying the data loads asynchronously, and handle the loading and error states:

  ```tsx
  // Loads asynchronously: matches is undefined until the request finishes.
  const { data: matches, isLoading, error } = useQuery({
    queryKey: ['matches', userId],
    queryFn: () => matchService.getMatches(userId),
  });
  ```

## Errors and logging

- When a Supabase call or other operation fails, throw an `Error` with a clear message that includes the cause. Let the screen or the error boundary show it. Don't log and return an empty value as if nothing went wrong.

  ```ts
  if (error) {
    throw new Error(`Failed to load matches: ${error.message}`);
  }
  ```

- `console.log` may stay in committed code when it helps follow the game. Use `console.warn` and `console.error` for real problems.
- Don't write a `catch` that swallows an error silently.

## Tests

- Tests use Vitest and live in `__tests__/` next to the code.
- Name tests in plain English describing the behavior. Word them so they don't need escaped quotes:

  ```ts
  it('skips the draw on the first turn for both players', ...)
  ```

- Write each test card or state as a full object in the test, so the test can be read on its own:

  ```ts
  const fireball = {
    id: 1001,
    name: 'Test Card',
    element: 'FIRE',
    description: 'test',
    effect_steps: [{ type: 'DAMAGE', value: 3 }],
  };
  ```

  Existing tests that use helpers can stay as they are.

- Write a test for every change to the game engine or to card effects, and for every bug fix (the test should fail before the fix). Other code doesn't need tests unless Scott asks.
- Never skip, delete or loosen a test to make it pass.

## Commits

- Never commit or push without Scott's OK. Ask for each one separately.
- Use a conventional prefix with a scope, then a short imperative summary. Add a body explaining why when it isn't obvious:

  ```
  feat(engine): make barriers block shoves

  A shoved player used to pass through a barrier. Now the barrier stops
  them and the player who breaks it takes the damage.
  ```

  Prefixes: `feat`, `fix`, `refactor`, `test`, `docs`, `style`, `chore`. Scopes: `engine`, `cards`, `db`, `ui`, `auth`, `docs`.

- One logical change per commit. Keep formatting, refactors and new features in separate commits.
- Before asking to commit, run the `cores-reviewer` agent, or at least `npm run type-check`, `npm run lint`, `npm test` and `npm run build`.

## When to stop and ask Scott

Stop and ask before going further when:

- A card's text and its effect rows disagree and it's unclear which is right.
- A game rule isn't covered by `docs/game-rules.md`.
- The change needs a database change: schema, RLS policy, grant or function.
- You'd rename or move files, or refactor more than the task needs.
- You'd change an existing test's expected result.
- The change affects what players see: layout, colors, spacing or wording.
- The task could reasonably mean two different things.
- You're unsure about anything else. Ask rather than guess.

You can go ahead without asking, and tell Scott afterward, when you:

- Add an npm package (say which one and why).
- Delete code that is clearly unused (say what you removed).
