# Cores Battlefield Layout

## Overview
The battlefield uses a two-track system where each player has their own track. Both players start at position 11 (the center) and move towards their respective position 0 (the edge).

## Visual Representation

```
Player 1 Track:  0  1  2  3  4  5  6  7  8  9  10 11
                [X][ ][ ][ ][ ][ ][ ][ ][ ][ ][ ][*]
                 ^                                 ^
                 |                                 |
            P1 loses here                    P1 starts here
            
Player 2 Track:                                   11 10  9  8  7  6  5  4  3  2  1  0
                                                  [*][ ][ ][ ][ ][ ][ ][ ][ ][ ][ ][X]
                                                   ^                                 ^
                                                   |                                 |
                                              P2 starts here                   P2 loses here
```

Or visualized as a single line:
```
0  1  2  3  4  5  6  7  8  9  10 11 11 10  9  8  7  6  5  4  3  2  1  0
<----------- Player 1 track -------][------- Player 2 track ----------->
```

- `[X]` = Loss zones (position 0 for both players)
- `[*]` = Starting position for both players (position 11)
- `[ ]` = Normal battlefield positions

## Movement Mechanics

### Key Concepts
- **Both players use the same position numbers** (11 to 0)
- **Forward** always means moving towards position 0 (the losing edge)
- **Backward** always means moving towards position 11 (back to center)

### Move
- Direction can be specified:
  - `FORWARD`: Moves towards position 0 (decreases position number)
  - `BACKWARD`: Moves towards position 11 (increases position number, max 11)
  - `TOWARDS_OPPONENT`: Same as BACKWARD. You move toward 11, where the two tracks meet, and stop there
  - `AWAY_FROM_OPPONENT`: Same as FORWARD. You move toward your own edge at 0
  - Cards that say "back" use BACKWARD, so they also move you toward 11

### Shove
- **Shoves always push the opponent FORWARD on their track**
- This means shoving decreases the opponent's position number
- Shoving is always bad for the opponent as it pushes them towards their losing edge

## Distance and Adjacency

The two tracks meet end to end at their 11s, so distance runs across both of them.

- Spaces between the players = (11 − player 1's position) + (11 − player 2's position)
- **Adjacent** means no spaces between, so both players are on 11. That's how every match starts
- "3 or more spaces away" counts steps from one player to the other. Side by side is 1 step, so one player on 11 and the other on 9 is 3 steps away
- A barrier counts as "between" the players when its square lies anywhere from one player to the other, including their own squares

## Win Conditions
1. **HP Depletion**: First player to reach 0 HP loses
2. **Knocked Off Board**: 
   - Any player who reaches position 0 or below loses
   - If both reach 0 on the same move, player 1's edge is checked first, so player 2 wins

## Example Game Flow
```
Turn 1: P1 at 11, P2 at 11
- P1 plays "Howling Gale" (SHOVE 3)
- P2 is pushed forward to position 8 (11 - 3)

Turn 2: P1 at 11, P2 at 8
- P2 plays "Step Back" (2 spaces)
- P2 moves backward to position 10 (8 + 2)

Turn 3: P1 at 11, P2 at 10
- P1 plays another "Howling Gale" (SHOVE 3)
- P2 is pushed forward to position 7 (10 - 3)
```

## Strategic Considerations
- Starting at position 11 gives you maximum distance from the edge
- Forward movement is risky but may be necessary for certain card effects
- Backward movement is defensive, helping you stay away from the edge
- Shove cards become more dangerous as opponents get closer to position 0
- Managing your position while pressuring your opponent is key to victory