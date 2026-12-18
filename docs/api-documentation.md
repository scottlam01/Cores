# Cores - API Documentation

## Table of Contents
1. [Overview](#overview)
2. [Authentication](#authentication)
3. [Game Service API](#game-service-api)
4. [Real-time Events](#real-time-events)
5. [Database Schema](#database-schema)
6. [Error Handling](#error-handling)

## Overview

The Cores frontend interacts with a Supabase backend that provides:
- PostgreSQL database for game state persistence
- Real-time subscriptions for multiplayer gameplay
- Authentication with Google sign-in
- RESTful API through Supabase client

### Base Configuration

```typescript
// src/services/supabase.ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
```

## Authentication

### Overview
Our application uses **Supabase Authentication** to manage user sign-ups and sign-ins with a third party provider, **Google**. Email sign-in is turned off.

### How It Works

When a player signs in with **Google** for the first time:

- Supabase creates an entry in the `auth.users` table.
- The app sends them to the profile setup screen, where they pick a username and an avatar.
- Saving that screen creates their row in our `users` table with an upsert (`userService.updateUsername`, then `userService.updateAvatar` in `src/services/supabase.ts`).

There's no `handle_new_user()` trigger any more. The 2025 version had one, but the current setup script (`supabase/cores-setup.sql`) creates the profile from the app instead.

### Trigger Function Behavior

One trigger links the two tables: `on_auth_user_deleted`. When an account is deleted from `auth.users`, `delete_profile_for_auth_user()` removes the matching `users` row. Matches that player hosted go with it, and matches they joined keep going with their name unlinked.

#### User Fields:

- `id`: Matches the `auth.users.id` UUID.
- `username`: Chosen on the profile setup screen. 1 to 50 characters, no spaces, and unique.
- `avatar`: One of `water`, `fire`, `air`, `earth`, `lightning` or `shadow`.
- `is_bot`: `true` only for the built-in bot opponent (id `00000000-0000-4000-8000-000000000b07`).

### Test Users
There are no fixed test users any more. To play without a second account, create a match against the bot from the lobby.

## Game Service API

All of these live on `gameService` in `src/services/game-service.ts`. They don't throw. Each one returns an object with `success`, and `error` holds a message when something goes wrong.

### Match Management

#### Create Match
```typescript
async createMatch(playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }>
```
Creates a new match and sets the player as player1.

**Parameters:**
- `playerId`: The ID of the user creating the match
- `element`: The element chosen by the player

**Returns:** The created match, or an error message

#### Create Bot Match
```typescript
async createBotMatch(playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }>
```
Creates a match against the bot and starts it straight away. The bot picks a random element.

#### Join Match
```typescript
async joinMatch(matchId: string, playerId: string, element?: Element): Promise<{ success: boolean; match?: Match; error?: string }>
```
Joins an existing match as player2 and starts the game.

**Parameters:**
- `matchId`: The ID of the match to join
- `playerId`: The ID of the user joining
- `element`: The element chosen by the joining player

#### Get Available Matches
```typescript
async getAvailableMatches(): Promise<Match[]>
```
Retrieves all matches waiting for a second player.

**Returns:** Array of available matches

#### Get Match
```typescript
async getMatchDetails(matchId: string): Promise<Match | null>
```
Retrieves a specific match by ID, through the `get_match_details` database function. If both players are in but the game hasn't started, it starts it.

### Game Actions

#### Play Card
```typescript
async executeAction(action: GameAction): Promise<{ success: boolean; gameState?: GameState; logs?: string[]; error?: string }>

await gameService.executeAction({
  type: 'PLAY_CARD',
  matchId,
  playerId,
  data: { cardId }
})
```
Every move goes through `executeAction`. It loads the saved game state, runs the move through the game engine, saves the new state and broadcasts it to the other player. A card play is also written to `match_history` by the `play_card` database function.

**Parameters:**
- `matchId`: The match ID
- `playerId`: The player making the move
- `cardId`: The ID of the card to play

#### End Turn
```typescript
await gameService.executeAction({ type: 'END_TURN', matchId, playerId })
```
Ends the current player's turn.

#### Forfeit Match
```typescript
await gameService.executeAction({ type: 'FORFEIT', matchId, playerId })
```
Forfeits the match, declaring the other player as winner.

#### Mulligan
```typescript
await gameService.executeAction({ type: 'MULLIGAN', matchId, playerId, data: { cardId } })
```
Swaps one card in the starting hand for a new one. Allowed once per game, before your first card.

### Card Data

#### Get All Cards
```typescript
async getAllCards(): Promise<{ data: Card[] | null; error: any }>
```
Retrieves all available cards with their effects. This one is on `cardService` in `src/services/supabase.ts`. Decks are built separately: `createDeck` in the game service loads one element's cards straight from the `cards` table.

**Returns:** Array of card objects with nested effects

## Real-time Events

### Match Updates Subscription
```typescript
subscribeToMatch(matchId: string, onUpdate: (payload: any) => void): void
unsubscribeFromMatch(): void
```

Subscribe to real-time updates for a specific match. The service listens on the channel `match:<matchId>` for two things: `game_action` broadcasts sent after each move, and database updates to that row of `matches`. It keeps one channel open at a time, so subscribing to a new match closes the old one.

**Example:**
```typescript
gameService.subscribeToMatch(matchId, (payload) => {
  // payload.new holds the updated match row for database updates
  void refreshMatch()
})

// Cleanup
gameService.unsubscribeFromMatch()
```

### Match History Subscription
There's no subscription for match history. Card plays are saved to the `match_history` table as they happen. Bot moves aren't saved, because the bot has no sign-in account.

## Database Schema

### Core Tables

#### users
```typescript
interface User {
  id: string                // UUID
  auth_user_id: string     // Same as id (kept for older code)
  username: string         // Display name
  avatar?: string          // water, fire, air, earth, lightning or shadow
  is_bot: boolean          // true only for the bot opponent
  created_at: string       // Timestamp
  last_active: string      // Timestamp
}
```

#### matches
```typescript
interface Match {
  id: string                    // UUID
  player1_id: string           // User ID
  player2_id?: string          // User ID (null if waiting)
  status: MatchStatus          // Game status
  current_player?: 'player1' | 'player2'
  winner_id?: string           // User ID of winner
  game_state?: GameState       // JSONB game state
  turn_number: number
  player1_element?: Element
  player2_element?: Element
  created_at: string
  updated_at: string
}
```

#### cards
```typescript
interface Card {
  id: number               // Card ID
  name: string            // Card name
  element: Element        // FIRE, WATER, AIR, EARTH, SHADOW, LIGHTNING
  description: string     // Card description
  extra_play: boolean     // Lets you play another card this turn
  effects?: CardEffect[]  // Related effects
}
```

#### card_effects
```typescript
interface CardEffect {
  id: number
  card_id: number
  type: EffectType          // MOVE, DEAL, HEAL, SHOVE, DRAW, DISCARD, LOSE, GAIN, APPLY, PLACE, DESTROY, SIGNATURE, EXTRA_PLAY
  target?: EffectTarget     // SELF, OPPONENT or BOTH
  effect_value?: number
  execution_order: number
  condition?: string        // e.g. "If adjacent", "If opponent HP ≤ 10"
  additional_data?: string  // JSON text: direction, status, signature bonus and so on
}
```

### Game State Structure

```typescript
interface GameState {
  player1: PlayerState
  player2: PlayerState
  field: FieldState
  currentTurn: 'player1' | 'player2'
  turnNumber: number
  phase: GamePhase
  tokens: FieldToken[]
  activeEffects: ActiveEffect[]
  fusionHistory: FusionRecord[]
  turnTimer: TurnTimerState
  effectLog: EffectLogEntry[]
  engine?: {                       // game engine state saved between moves
    activeEffects: unknown[]       // statuses such as Dampened
    pending_next_card_modifiers: unknown[]  // signature bonuses waiting for your next card
    action_limit: number           // plays allowed this turn
    actions_used: number           // plays used this turn
    damage_plays?: { playerId: string; turn: number }[]  // for "if the opponent attacked last turn"
  }
}
```

#### PlayerState
```typescript
interface PlayerState {
  id: string
  username: string
  hp: number
  maxHp: number
  position: number              // 0-11 on your own track (11 = centre)
  hand: Card[]
  deck: Card[]
  discard: Card[]
  armor: number
  cardsPlayedThisTurn: number
  canPlayAdditionalCards: boolean
  canMulligan?: boolean         // true until the mulligan is used or skipped
  signatureActive?: SignatureEffect
  fusionPenalty?: boolean
}
```

## Error Handling

### Common Error Codes

There are no error codes. The service returns `success: false` with a plain message in `error`. The messages you're most likely to see:

| Message | Description | Resolution |
|------|-------------|------------|
| `No active match` | No match is open in the service | Open the match page first |
| `Match not found` | Match ID doesn't exist | Verify match ID |
| `No actions remaining (1/1)` | You've used your plays this turn | End your turn |
| `Card not found in hand` | Card not in hand or invalid | Check card availability |
| `Could not load the cards for one of the chosen elements` | That element has no cards in the database | Run `supabase/cores-setup.sql` |

### Error Response Format
```typescript
{ success: false, error: string }
```

### Example Error Handling
```typescript
const result = await gameService.executeAction({ type: 'PLAY_CARD', matchId, playerId, data: { cardId } })
if (!result.success) {
  showNotification("That move didn't work: " + result.error)
}
```

## Type Definitions

All TypeScript type definitions are available in:
- `/src/types/database.ts` - Database schema types
- `/src/types/effect-system.ts` - Effect system types
- `/src/game-engine/types.ts` - Game engine types

## Best Practices

1. **Always handle real-time disconnections**
   ```typescript
   channel.on('error', (error) => {
     console.error('Subscription error:', error)
     // Implement reconnection logic
   })
   ```

2. **Unsubscribe from channels when component unmounts**
   ```typescript
   useEffect(() => {
     const channel = subscribeToMatch(...)
     return () => channel.unsubscribe()
   }, [matchId])
   ```

3. **Remember the browser decides each move**
   - The game engine runs in the player's browser, and the result is saved straight to the database
   - Database rules stop players editing other people's matches, but not their own match state
   - Moving the engine into a Supabase Edge Function would let the server check every move

4. **Handle loading and error states**
   ```typescript
   const [loading, setLoading] = useState(true)
   const [error, setError] = useState<Error | null>(null)
   ```

5. **Use TypeScript types consistently**
   - Import types from defined type files
   - Avoid using `any` type
   - Leverage type guards for runtime checks