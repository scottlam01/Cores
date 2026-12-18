# Cores - Development Guide

## Table of Contents
1. [Development Setup](#development-setup)
2. [Project Architecture](#project-architecture)
3. [Code Organization](#code-organization)
4. [Game Engine Architecture](#game-engine-architecture)
5. [Testing Strategy](#testing-strategy)
6. [Contributing Guidelines](#contributing-guidelines)
7. [Deployment](#deployment)

## Development Setup

### Prerequisites

- **Node.js**: Version 20 or higher (Vite 6 and Vitest need it)
- **npm**: Comes with Node
- **Git**: For version control
- **VS Code**: Recommended IDE with TypeScript support
- **A Supabase project**: The free tier is enough
- **Supabase CLI**: Optional. Only `npm run supabase:types` uses it

### Initial Setup

1. **Clone the Repository**
   ```bash
   git clone https://github.com/scottlam01/Cores.git
   cd Cores
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   Copy `.env.example` to `.env` and fill in your Supabase project URL and anon key.

4. **Database Setup**
   In the Supabase SQL Editor, run `supabase/cores-setup.sql`. It creates the tables, access rules, functions and all 90 cards. See the README for the Google sign-in setup.

5. **Start Development Server**
   ```bash
   npm run dev
   ```

## Project Architecture

### Technology Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| Frontend Framework | React 19 | UI components and state management |
| Language | TypeScript (strict) | Type safety and better DX |
| Build Tool | Vite 6 | Fast HMR and optimized builds |
| Styling | Tailwind CSS 4 | Utility-first CSS framework |
| State Management | React Hooks + Context | Component state and global state |
| Backend | Supabase | Database, real-time, and auth |
| Routing | React Router 7 | Client-side routing |
| Tests | Vitest | Game engine and card tests |
| Hosting | Vercel | Builds and serves the site from `main` |

### Directory Structure

```
src/
├── pages/               # One file per screen
│   ├── Login.tsx
│   ├── ProfileCreate.tsx
│   ├── Home.tsx
│   ├── Tutorial.tsx
│   └── Battleground.tsx # The match screen
├── components/          # React components
│   ├── Game/            # Lobby and last-played-card panels
│   ├── HomeScreen/      # Deck picker, profile, stats and user menu
│   └── ErrorBoundary.tsx
├── contexts/
│   └── AuthContext.tsx  # Sign-in state and the player's profile
├── game-engine/         # Core game logic
│   ├── game-engine.ts   # Main engine class
│   ├── game-engine-adapter.ts  # Converts between saved and engine state
│   ├── effect-resolver.ts
│   ├── condition-evaluator.ts  # "If adjacent" and other conditions
│   ├── status-manager.ts
│   ├── turn-manager.ts
│   └── __tests__/       # Vitest tests
├── parsers/             # Turns card rows into effect steps
├── hooks/               # Custom React hooks
│   ├── useGameState.ts
│   └── useMatchManagement.ts
├── services/            # External service integrations
│   ├── supabase.ts      # Supabase client
│   └── game-service.ts  # Game API wrapper
├── constants/           # Game constants, bot settings
├── types/               # TypeScript definitions
│   ├── database.ts      # Database schema types
│   └── effect-system.ts # Game system types
└── utils/               # Helper functions
supabase/
└── cores-setup.sql      # Builds the whole database
```

## Code Organization

### Component Structure

Components follow this pattern:

```typescript
// GameComponent.tsx
import { useState, useEffect } from 'react'
import type { ComponentProps } from './types'

interface GameComponentProps {
  // Props definition
}

export default function GameComponent({ prop1, prop2 }: GameComponentProps) {
  // State hooks
  const [state, setState] = useState()
  
  // Effect hooks
  useEffect(() => {
    // Side effects
  }, [dependencies])
  
  // Event handlers
  const handleEvent = () => {
    // Handler logic
  }
  
  // Render
  return (
    <div>
      {/* Component UI */}
    </div>
  )
}
```

### Type Safety Guidelines

1. **Always define interfaces for props**
   ```typescript
   interface Props {
     user: User
     onUpdate: (user: User) => void
   }
   ```

2. **Use type imports**
   ```typescript
   import type { User, Match } from '../types/database'
   ```

3. **Avoid `any` type**
   ```typescript
   // Bad
   const data: any = fetchData()
   
   // Good
   const data: GameState = fetchData()
   ```

4. **Use type guards**
   ```typescript
   function isPlayer1(
     gameState: GameState, 
     playerId: string
   ): boolean {
     return gameState.player1.id === playerId
   }
   ```

## Game Engine Architecture

### Core Components

#### 1. GameEngine Class
Central orchestrator that manages game flow and integrates all subsystems.

```typescript
class GameEngine {
  private statusManager: StatusManager
  private effectResolver: EffectResolver
  private turnManager: TurnManager
  private logger: GameLogger
  
  initializeGame(player1Data, player2Data): GameState
  playCard(gameState, cardId): Promise<GameState>
  mulligan(gameState, playerId, choice): { gameState, log }
  endTurn(gameState): GameState
}
```

The app doesn't call `GameEngine` directly. `GameEngineAdapter` sits in front of it: it turns the saved match state into engine state, runs the action, and turns the result back, keeping engine-only details in the saved state's `engine` field.

```typescript
class GameEngineAdapter {
  initializeMatch(player1, player2, deck1, deck2): Promise<GameState>
  processAction(gameState, action): Promise<{ success, gameState, logs }>
}
```

#### 2. Effect Resolution System
Handles card effects with proper sequencing and validation.

```typescript
class EffectResolver {
  async resolveCard(
    card: Card, 
    gameState: GameState, 
    playerId: string
  ): Promise<EffectExecutionResult>
}
```

#### 3. Status Management
Tracks and applies status effects, buffs, and debuffs.

```typescript
class StatusManager {
  applyStatus(
    gameState: GameState,
    targetId: string,
    statusName: string,
    duration: number
  ): void
}
```

#### 4. Turn Management
Controls turn flow, action limits, and phase transitions.

```typescript
class TurnManager {
  canPlayCard(
    gameState: GameState,
    playerId: string,
    cardId?: number
  ): ValidationResult
  
  processCardPlay(
    gameState: GameState,
    extraPlay: boolean
  ): GameState
}
```

### Game State Flow

```
Initialize Game
    ↓
Deal Starting Hands
    ↓
┌─→ Start Turn
│     ↓
│   Draw Phase
│     ↓
│   Main Phase ←─┐
│     ↓         │
│   Play Card ──┘
│     ↓
│   End Turn
│     ↓
└─── Check Win
      ↓
    Game Over
```

### Effect Resolution Pipeline

1. **Validation** - Check if effect can be executed
2. **Pre-execution** - Apply modifiers (signatures, buffs)
3. **Execution** - Apply effect to game state
4. **Post-execution** - Trigger reactive effects
5. **Logging** - Record effect for history

## Testing Strategy

### Unit Testing

`npm test` runs 60 Vitest tests in `src/game-engine/__tests__/`. `real-cards.test.ts` reads the real card list straight from `supabase/cores-setup.sql`, so a change to a card's data is tested along with the engine:

```typescript
// real-cards.test.ts
it('Tidal Surge deals 2 plus 1 for each other card in hand', async () => {
  let s = await setup(['Tidal Surge'], ['Meditate'])
  s.player1.hand = [card('Tidal Surge'), card('Meditate'), card('Drench'), card('Undertow')]
  s = await play(s, 'p1', 'Tidal Surge')

  expect(s.player2.hp).toBe(20 - 2 - 3)
})
```

### Integration Testing

There are no component or browser tests yet. Screens are checked by hand against the live site. A good next step would be React Testing Library tests for the match screen, or a Playwright run against a test Supabase project.

## Contributing Guidelines

- Work on a branch and open a pull request into `main`
- Run `npm run type-check`, `npm run lint` and `npm test` before you push
- Add a test in `real-cards.test.ts` when you change how a card works
- If you change card data, update `supabase/cores-setup.sql`, and give the live database a small `UPDATE` script rather than re-running the whole file
- Never commit `.env`

## Deployment

### Build Process

```bash
# Type check
npm run type-check

# Lint
npm run lint

# Build production bundle
npm run build
```

Vercel builds and deploys the site on every push to `main`. It needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set in the project's environment variables.

### Debug Mode

Enable debug logging:
```typescript
const engine = new GameEngine(true) // logging is on by default
console.log(engine.exportLogs())
```