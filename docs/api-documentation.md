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
- Authentication services (currently bypassed for testing)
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
Our application uses **Supabase Authentication** to manage user sign-ups and sign-ins with a third party provider, **Google**.

### How It Works

When a new user signs up or logs in with **Google**:

- Supabase creates an entry in the `auth.users` table.
- A trigger function called `handle_new_user()` automatically runs after a new auth user is created.

### Trigger Function Behavior

The `handle_new_user` trigger inserts a record into our custom `users` table, which links the Supabase `auth.users` table to our app’s user system.

#### User Fields:

- `id`: Matches the `auth.users.id` UUID.
- `username`: Initially genearted in the format, `user_<first_8_characters_of_user_id>`, logic below:

```sql
COALESCE(
  NEW.raw_user_meta_data->>'username',
  'user_' || substr(NEW.id::text, 1, 8)
)

### Test Users
```typescript
const TEST_USERS = [
  { id: '11111111-1111-1111-1111-111111111111', username: 'TestPlayer1' },
  { id: '22222222-2222-2222-2222-222222222222', username: 'TestPlayer2' }
]
```

## Game Service API

### Match Management

#### Create Match
```typescript
async createMatch(userId: string, element: Element): Promise<Match>
```
Creates a new match and sets the player as player1.

**Parameters:**
- `userId`: The ID of the user creating the match
- `element`: The element chosen by the player

**Returns:** The created match object

#### Join Match
```typescript
async joinMatch(matchId: string, userId: string, element: Element): Promise<Match>
```
Joins an existing match as player2 and starts the game.

**Parameters:**
- `matchId`: The ID of the match to join
- `userId`: The ID of the user joining
- `element`: The element chosen by the joining player

#### Get Available Matches
```typescript
async getAvailableMatches(): Promise<Match[]>
```
Retrieves all matches waiting for a second player.

**Returns:** Array of available matches

#### Get Match
```typescript
async getMatch(matchId: string): Promise<Match>
```
Retrieves a specific match by ID.

### Game Actions

#### Play Card
```typescript
async playCard(
  matchId: string, 
  playerId: string, 
  cardId: number
): Promise<void>
```
Plays a card from the player's hand.

**Parameters:**
- `matchId`: The match ID
- `playerId`: The player making the move
- `cardId`: The ID of the card to play

#### End Turn
```typescript
async endTurn(matchId: string, playerId: string): Promise<void>
```
Ends the current player's turn.

#### Forfeit Match
```typescript
async forfeitMatch(matchId: string, playerId: string): Promise<void>
```
Forfeits the match, declaring the other player as winner.

### Card Data

#### Get All Cards
```typescript
async getAllCards(): Promise<Card[]>
```
Retrieves all available cards with their effects.

**Returns:** Array of card objects with nested effects

## Real-time Events

### Match Updates Subscription
```typescript
subscribeToMatch(
  matchId: string,
  callback: (payload: RealtimePostgresChangesPayload<Match>) => void
): RealtimeChannel
```

Subscribe to real-time updates for a specific match.

**Example:**
```typescript
const channel = gameService.subscribeToMatch(matchId, (payload) => {
  if (payload.eventType === 'UPDATE') {
    setMatch(payload.new)
  }
})

// Cleanup
channel.unsubscribe()
```

### Match History Subscription
```typescript
subscribeToMatchHistory(
  matchId: string,
  callback: (payload: RealtimePostgresChangesPayload<MatchHistory>) => void
): RealtimeChannel
```

Subscribe to match history events for replay and logging.

## Database Schema

### Core Tables

#### users
```typescript
interface User {
  id: string                // UUID
  auth_user_id: string     // Reference to auth.users
  username: string         // Display name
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
  element: Element        // FIRE, WATER, AIR, EARTH
  description: string     // Card description
  effects?: CardEffect[]  // Related effects
}
```

#### card_effects
```typescript
interface CardEffect {
  id: number
  card_id: number
  type: EffectType
  target?: EffectTarget
  effect_value?: number
  direction?: Direction
  execution_order: number
  condition?: string
  additional_data?: string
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
}
```

#### PlayerState
```typescript
interface PlayerState {
  id: string
  username: string
  hp: number
  maxHp: number
  position: number              // 0-11 on battlefield
  hand: Card[]
  deck: Card[]
  discard: Card[]
  armor: number
  cardsPlayedThisTurn: number
  canPlayAdditionalCards: boolean
  signatureActive?: SignatureEffect
  fusionPenalty?: boolean
}
```

## Error Handling

### Common Error Codes

| Code | Description | Resolution |
|------|-------------|------------|
| `MATCH_NOT_FOUND` | Match ID doesn't exist | Verify match ID |
| `NOT_YOUR_TURN` | Attempting action out of turn | Wait for your turn |
| `INVALID_CARD` | Card not in hand or invalid | Check card availability |
| `MATCH_FULL` | Attempting to join full match | Find another match |
| `INVALID_ACTION` | Action not allowed in current state | Check game phase |

### Error Response Format
```typescript
interface GameError {
  code: string
  message: string
  context?: any
}
```

### Example Error Handling
```typescript
try {
  await gameService.playCard(matchId, playerId, cardId)
} catch (error) {
  if (error.code === 'NOT_YOUR_TURN') {
    showNotification("It's not your turn!")
  } else {
    showNotification("An error occurred: " + error.message)
  }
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

3. **Validate game state on client**
   - Don't trust client-side state completely
   - Server should validate all actions
   - Use optimistic updates carefully

4. **Handle loading and error states**
   ```typescript
   const [loading, setLoading] = useState(true)
   const [error, setError] = useState<Error | null>(null)
   ```

5. **Use TypeScript types consistently**
   - Import types from defined type files
   - Avoid using `any` type
   - Leverage type guards for runtime checks