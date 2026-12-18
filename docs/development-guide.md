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

- **Node.js**: Version 18.0.0 or higher
- **npm**: Version 8.0.0 or higher
- **Git**: For version control
- **VS Code**: Recommended IDE with TypeScript support
- **Supabase CLI**: For local development

### Initial Setup

1. **Clone the Repository**
   ```bash
   git clone <repository-url>
   cd cores-frontend
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   Create a `.env.local` file in the root directory:
   ```env
   VITE_SUPABASE_URL=your-supabase-project-url
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

4. **Database Setup**
   ```bash
   # Run migrations
   npm run migrate:db
   
   # Populate card data
   npm run setup:db
   ```

5. **Start Development Server**
   ```bash
   npm run dev
   ```

## Project Architecture

### Technology Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| Frontend Framework | React 18 | UI components and state management |
| Language | TypeScript | Type safety and better DX |
| Build Tool | Vite | Fast HMR and optimized builds |
| Styling | Tailwind CSS | Utility-first CSS framework |
| State Management | React Hooks + Context | Component state and global state |
| Backend | Supabase | Database, real-time, and auth |
| Routing | React Router v6 | Client-side routing |

### Directory Structure

```
src/
├── components/           # React components
│   ├── Game/            # Game-specific components
│   │   ├── GameBoard.tsx
│   │   └── GameLobby.tsx
│   ├── Navigation/      # Navigation components
│   └── Profile/         # User profile components
├── game-engine/         # Core game logic
│   ├── game-engine.ts   # Main engine class
│   ├── effect-resolver.ts
│   ├── status-manager.ts
│   └── ...
├── hooks/               # Custom React hooks
│   ├── useGameState.ts
│   └── useMatchManagement.ts
├── services/            # External service integrations
│   ├── supabase.ts      # Supabase client
│   └── game-service.ts  # Game API wrapper
├── types/               # TypeScript definitions
│   ├── database.ts      # Database schema types
│   └── effect-system.ts # Game system types
└── utils/               # Helper functions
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
  
  initializeGame(): GameState
  playCard(): Promise<GameState>
  endTurn(): GameState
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

Test individual components and functions:

```typescript
// game-engine.test.ts
describe('GameEngine', () => {
  it('should initialize game with correct starting state', () => {
    const engine = new GameEngine()
    const gameState = engine.initializeGame(player1, player2)
    
    expect(gameState.player1.hp).toBe(20)
    expect(gameState.player1.position).toBe(11)
  })
})
```

### Integration Testing

Test component interactions:

```typescript
// GameBoard.test.tsx
describe('GameBoard', () => {
  it('should update when card is played', async () => {
    render(<GameBoard match={mockMatch} />)
    
    const card = screen.getByTestId('card-1')
    fireEvent.click(card)
    
    await waitFor(() => {
      expect(screen.getByText('19 HP')).toBeInTheDocument()
    })
  })
})
```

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

### Debug Mode

Enable debug logging:
```typescript
const engine = new GameEngine(true) // Enable logging
console.log(engine.exportLogs())
```