# Cores - Game Rules & Mechanics

## Table of Contents
1. [Game Objective](#game-objective)
2. [Game Setup](#game-setup)
3. [Turn Structure](#turn-structure)
4. [Card Types & Effects](#card-types--effects)
5. [Win Conditions](#win-conditions)
6. [Advanced Mechanics](#advanced-mechanics)
7. [Status Effects](#status-effects)
8. [Fusion System](#fusion-system)

## Game Objective

Defeat your opponent by either:
- Reducing their HP to 0
- Knocking them off the battlefield (position 0)

## Game Setup

1. **Starting Positions**: Both players begin at position 11, the centre end of their own track, standing side by side
2. **Starting HP**: Each player starts with 20 HP
3. **Starting Hand**: Each player draws 3 cards
4. **Deck**: Each player picks one element and draws from its 15 cards. Draws are random and the deck never runs out, so you can draw the same card more than once
5. **Mulligan**: Once per game, before you play your first card, you can swap one card in your hand for a new one

## Turn Structure

### 1. Draw Phase
- Draw 1 card from your deck
- Neither player draws on their first turn
- Maximum hand size: 5 cards. If your hand is full, you don't draw

### 2. Main Phase
- Play cards (default: 1 card per turn)
- Some cards grant extra plays via SIGNATURE effects. Every SIGNATURE card, and Rapid Fire, lets you play one more card that turn
- Resolve all card effects in sequence
- Your turn ends by itself once you have no plays left, or when you press End Turn

### 3. End Phase
- Resolve end-of-turn effects
- Check win conditions
- Turn passes to opponent

## Card Types & Effects

### Effect Keywords

| Keyword | Description |
|---------|-------------|
| **DEAL** | Deal damage to target |
| **HEAL** | Restore HP to target |
| **MOVE** | Move on the battlefield |
| **SHOVE** | Push opponent forward (toward their edge) |
| **DRAW** | Draw cards from deck |
| **DISCARD** | Discard cards from hand |
| **GAIN** | Gain armor or other benefits |
| **LOSE** | Lose HP yourself. Armor doesn't block it |
| **APPLY** | Apply status effects |
| **PLACE** | Place a barrier token |
| **DESTROY** | Remove barriers from the field |
| **SIGNATURE** | Modifies your next card this turn |
| **EXTRA PLAY** | Lets you play another card this turn |

### Direction Types
- **TOWARDS_OPPONENT**: Move toward position 11, the centre where the two tracks meet. You can't go past 11
- **AWAY_FROM_OPPONENT**: Move toward position 0, your own edge
- **back**: Cards that say "MOVE Self ... back" move you toward 11, away from your edge
- **SHOVE** always pushes the opponent toward their position 0

### Target Types
- **SELF**: Affects you
- **OPPONENT**: Affects your opponent
- **BOTH**: Affects both players

## Win Conditions

### HP Depletion
- First player to reach 0 HP loses
- Damage can come from card effects or self-damage

### Knocked Off Board
- Players who reach position 0 or below lose
- Being shoved, or moving away from the opponent, can cause this
- Strategic positioning is crucial

## Advanced Mechanics

### Signature Effects
- Some cards have SIGNATURE keyword
- Adds an effect to your next card played this turn, and gives you the extra play to use it
- Effects stack if multiple signatures are played
- Must be used in the same turn. Any bonus you don't use is lost when the turn ends

### Barriers
- Created by Earth cards (Rock Wall, Stonewall) and Lightning's Storm Fence
- Placed on your own square
- Block movement: if the opponent shoves you toward your edge, you stop on your barrier's square and the barrier breaks
- Whoever breaks or destroys an opponent's barrier takes 1 damage for each one
- Crumble destroys one barrier, the opponent's first. Eclipse destroys every barrier on the field
- Boulder Toss deals 2 extra damage while a barrier sits between the players

### Armor
- Soaks up incoming damage point for point before your HP goes down
- Some armor deals damage back when broken (Fortify, Lightning Rod, Patient Defense, Steady Stance)
- Stacks with multiple sources
- LOSE HP effects skip armor

### Adjacency
- Some effects require being adjacent to opponent
- Distance is counted across both tracks: spaces between you = (11 − your position) + (11 − their position)
- Adjacent = no spaces between you, which means both players are on 11
- "N or more spaces away" counts steps from you to them, so side by side is 1 away
- Important for close-combat cards

## Status Effects

### Dampened
- Duration: 1 turn
- Effect: The next hit the dampened player deals is halved. A card that hits several times, like Chain Lightning, only has its first hit halved
- Applied by Drench, Calm Waters (Water) and Siphon Light (Shadow)

### Movement Lock
- The player can't move or be moved during their next turn
- Applied by Earthen Grasp (Earth) and Paralyze (Lightning)

### Immovable
- SHOVE can't move you until your next turn
- Applied by Root Down (Earth)

### Ignore Negative Status
- Your next card ignores statuses like Dampened
- Applied by Unbreakable (Earth)

### Damage Buff
- Increases damage dealt
- Can be applied by signature effects

## Fusion System

> Not in the game yet. The rules below are the original design, and the code only has placeholders for it.

### How Fusion Works
1. Sacrifice 3 cards from hand
2. Draw 1 card from deck
3. Skip your next draw phase (fusion penalty)
4. Can only fuse once per turn

### When to Use Fusion
- When hand is full of situational cards
- To dig for specific answers
- As a last resort when behind

### Fusion Strategy
- Consider card advantage loss
- Time fusion before critical turns
- Balance risk vs. reward