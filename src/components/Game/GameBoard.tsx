import { useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router';
import { gameService } from '../../services/game-service';
import type { Card } from '../../types/database';
import { useGameState } from '../../hooks';
import { GAME_PHASES, ELEMENT_COLORS } from '../../constants/game';
import { getPlayerStats, isPlayerTurn } from '../../utils/game-helpers';

interface User {
  id: string;
  username: string;
  email: string;
}

interface GameBoardProps {
  currentUser: User;
}

export function GameBoard({ currentUser }: GameBoardProps) {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const logEndRef = useRef<HTMLDivElement>(null);
  
  const {
    match,
    gameState,
    gameLog,
    selectedCard,
    loading,
    actionLoading,
    setSelectedCard,
    executeAction
  } = useGameState({ matchId, currentUserId: currentUser.id });

  const playCard = useCallback(async (card: Card) => {
    await executeAction({
      type: 'PLAY_CARD',
      matchId: matchId!,
      playerId: currentUser.id,
      data: { cardId: card.id }
    });
  }, [currentUser.id, matchId, executeAction]);

  const endTurn = useCallback(async () => {
    await executeAction({
      type: 'END_TURN',
      matchId: matchId!,
      playerId: currentUser.id
    });
  }, [currentUser.id, matchId, executeAction]);

  const forfeitGame = useCallback(async () => {
    if (confirm('Are you sure you want to forfeit this game?')) {
      await executeAction({
        type: 'FORFEIT',
        matchId: matchId!,
        playerId: currentUser.id
      });
    }
  }, [currentUser.id, matchId, executeAction]);


  useEffect(() => {
    // Auto-scroll to bottom of game log
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [gameLog]);

  const renderBattlefield = useCallback(() => {
    if (!gameState) return null;

    const playerStats = getPlayerStats(gameState, currentUser.id);
    const isPlayer1 = playerStats.currentPlayer.id === gameState.player1.id;
    
    // Create two tracks for the battlefield
    const player1Track = Array(12).fill('·');
    const player2Track = Array(12).fill('·');
    
    // Place players on their respective tracks
    if (isPlayer1) {
      player1Track[playerStats.currentPlayer.position] = 'YOU';
      player2Track[playerStats.opponent.position] = 'OPP';
    } else {
      player1Track[playerStats.opponent.position] = 'OPP';
      player2Track[playerStats.currentPlayer.position] = 'YOU';
    }
    
    // Add tokens to appropriate tracks
    gameState.tokens?.forEach(token => {
      // Determine which track based on token owner or position
      // For simplicity, we'll place barriers on both tracks at the same position
      if (token.type === 'BARRIER' && token.position < 12) {
        if (player1Track[token.position] === '·') {
          player1Track[token.position] = 'B';
        }
        if (player2Track[token.position] === '·') {
          player2Track[token.position] = 'B';
        }
      }
    });

    return (
      <div className="bg-gray-800 rounded-lg p-4 mb-6">
        <h3 className="text-lg font-bold mb-4">Battlefield - Two Track System</h3>
        
        {/* Player 1 Track */}
        <div className="mb-4">
          <div className="text-sm text-gray-400 mb-1">Player 1 Track:</div>
          
          {/* Position numbers */}
          <div className="text-xs text-gray-500 mb-1 font-mono">
            {Array.from({length: 12}, (_, i) => i.toString().padStart(2)).join('  ')}
          </div>
          
          {/* Track visualization */}
          <div className="font-mono text-lg">
            {player1Track.map((symbol, i) => (
              <span
                key={`p1-${i}`}
                className={`mr-1 ${
                  i === 0 ? 'bg-red-900' : ''
                } ${
                  symbol === 'YOU' ? 'text-blue-400 font-bold' :
                  symbol === 'OPP' ? 'text-red-400 font-bold' :
                  symbol === 'B' ? 'text-yellow-400' :
                  ''
                }`}
              >
                {symbol.padEnd(3).substring(0, 3)}
              </span>
            ))}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            <span className="text-red-400">← Edge (Loss)</span>
            <span className="float-right">Center →</span>
          </div>
        </div>
        
        {/* Player 2 Track */}
        <div>
          <div className="text-sm text-gray-400 mb-1">Player 2 Track:</div>
          
          {/* Position numbers (reversed display) */}
          <div className="text-xs text-gray-500 mb-1 font-mono">
            {Array.from({length: 12}, (_, i) => (11 - i).toString().padStart(2)).join('  ')}
          </div>
          
          {/* Track visualization (reversed display) */}
          <div className="font-mono text-lg">
            {player2Track.slice().reverse().map((symbol, i) => {
              const actualPos = 11 - i;
              return (
                <span
                  key={`p2-${actualPos}`}
                  className={`mr-1 ${
                    actualPos === 0 ? 'bg-red-900' : ''
                  } ${
                    symbol === 'YOU' ? 'text-blue-400 font-bold' :
                    symbol === 'OPP' ? 'text-red-400 font-bold' :
                    symbol === 'B' ? 'text-yellow-400' :
                    ''
                  }`}
                >
                  {symbol.padEnd(3).substring(0, 3)}
                </span>
              );
            })}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            <span>← Center</span>
            <span className="float-right text-red-400">Edge (Loss) →</span>
          </div>
        </div>
        
        <div className="mt-3 text-sm text-gray-400">
          <span className="text-blue-400">YOU</span> = You &nbsp;&nbsp;
          <span className="text-red-400">OPP</span> = Opponent &nbsp;&nbsp;
          <span className="text-yellow-400">B</span> = Barrier &nbsp;&nbsp;
          <span className="text-red-400 bg-red-900 px-1">0</span> = Edge (Loss Zone)
        </div>
      </div>
    );
  }, [gameState, currentUser.id]);

  const renderPlayerStats = useCallback(() => {
    if (!gameState) return null;

    const { currentPlayer, opponent, isYourTurn } = getPlayerStats(gameState, currentUser.id);

    return (
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className={`bg-gray-800 rounded-lg p-4 ${isYourTurn ? 'ring-2 ring-blue-500' : ''}`}>
          <h4 className="font-bold text-lg mb-2">
            You ({currentPlayer.username})
            {match && (currentPlayer.id === match.player1_id ? match.player1_element : match.player2_element) && (
              <span className={`ml-2 px-2 py-1 rounded text-xs ${
                ELEMENT_COLORS[currentPlayer.id === match.player1_id ? match.player1_element! : match.player2_element!] || 'bg-gray-700'
              }`}>
                {currentPlayer.id === match.player1_id ? match.player1_element : match.player2_element}
              </span>
            )}
          </h4>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span>HP:</span>
              <span className={currentPlayer.hp <= 10 ? 'text-red-400' : ''}>
                {currentPlayer.hp}/{currentPlayer.maxHp}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Armor:</span>
              <span>{currentPlayer.armor}</span>
            </div>
            <div className="flex justify-between">
              <span>Position:</span>
              <span>{currentPlayer.position}</span>
            </div>
            <div className="flex justify-between">
              <span>Hand:</span>
              <span>{currentPlayer.hand.length} cards</span>
            </div>
            <div className="flex justify-between">
              <span>Deck:</span>
              <span className={currentPlayer.deck.length <= 5 ? 'text-yellow-400' : ''}>
                {currentPlayer.deck.length} cards
              </span>
            </div>
            <div className="flex justify-between">
              <span>Discard:</span>
              <span>{currentPlayer.discard.length} cards</span>
            </div>
            <div className="flex justify-between">
              <span>Cards played:</span>
              <span>{currentPlayer.cardsPlayedThisTurn}/2</span>
            </div>
            {currentPlayer.canPlayAdditionalCards && (
              <div className="text-green-400 font-semibold text-center mt-2">
                Can play an additional card!
              </div>
            )}
          </div>
        </div>

        <div className={`bg-gray-800 rounded-lg p-4 ${!isYourTurn ? 'ring-2 ring-red-500' : ''}`}>
          <h4 className="font-bold text-lg mb-2">
            Opponent ({opponent.username})
            {match && (opponent.id === match.player1_id ? match.player1_element : match.player2_element) && (
              <span className={`ml-2 px-2 py-1 rounded text-xs ${
                ELEMENT_COLORS[opponent.id === match.player1_id ? match.player1_element! : match.player2_element!] || 'bg-gray-700'
              }`}>
                {opponent.id === match.player1_id ? match.player1_element : match.player2_element}
              </span>
            )}
          </h4>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span>HP:</span>
              <span className={opponent.hp <= 10 ? 'text-red-400' : ''}>
                {opponent.hp}/{opponent.maxHp}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Armor:</span>
              <span>{opponent.armor}</span>
            </div>
            <div className="flex justify-between">
              <span>Position:</span>
              <span>{opponent.position}</span>
            </div>
            <div className="flex justify-between">
              <span>Hand:</span>
              <span>{opponent.hand.length} cards</span>
            </div>
            <div className="flex justify-between">
              <span>Deck:</span>
              <span className={opponent.deck.length <= 5 ? 'text-yellow-400' : ''}>
                {opponent.deck.length} cards
              </span>
            </div>
            <div className="flex justify-between">
              <span>Discard:</span>
              <span>{opponent.discard.length} cards</span>
            </div>
            <div className="flex justify-between">
              <span>Cards played:</span>
              <span>{opponent.cardsPlayedThisTurn}/2</span>
            </div>
            {opponent.canPlayAdditionalCards && (
              <div className="text-green-400 font-semibold text-center mt-2">
                Can play an additional card!
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }, [currentUser.id, gameState, match]);

  const renderPlayerHand = useCallback(() => {
    if (!gameState) return null;

    const { currentPlayer, isYourTurn } = getPlayerStats(gameState, currentUser.id);

    return (
      <div className="bg-gray-800 rounded-lg p-4">
        <h4 className="font-bold text-lg mb-4">
          Your Hand {!isYourTurn && <span className="text-red-400">(Opponent's Turn)</span>}
        </h4>
        
        {currentPlayer.hand.length === 0 ? (
          <p className="text-gray-400 text-center py-4">No cards in hand</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {currentPlayer.hand.map((card: Card, index: number) => (
              <div
                key={`${card.id}-${index}`}
                className={`border rounded-lg p-3 transition-all ${
                  selectedCard?.id === card.id 
                    ? 'border-blue-500 bg-blue-900/50' 
                    : 'border-gray-600 hover:border-gray-500'
                } ${!isYourTurn ? 'opacity-60' : 'cursor-pointer'}`}
                onClick={() => isYourTurn && setSelectedCard(selectedCard?.id === card.id ? null : card)}
              >
                <div className="flex justify-between items-start mb-2">
                  <h5 className="font-semibold">{card.name}</h5>
                  <span 
                    className={`text-xs px-2 py-1 rounded ${
                      ELEMENT_COLORS[card.element] || 'bg-gray-700'
                    }`}
                  >
                    {card.element}
                  </span>
                </div>
                <p className="text-xs text-gray-300 mb-3 min-h-[2.5rem]">
                  {card.description}
                </p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isYourTurn) playCard(card);
                  }}
                  disabled={actionLoading || !isYourTurn}
                  className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 py-2 rounded text-sm font-semibold transition-colors"
                >
                  {actionLoading ? 'Playing...' : 'Play Card'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }, [gameState, currentUser.id, selectedCard, setSelectedCard, actionLoading, playCard]);

  const renderGameControls = useCallback(() => {
    if (!gameState) return null;

    const isYourTurn = isPlayerTurn(gameState, currentUser.id);

    return (
      <div className="bg-gray-800 rounded-lg p-4 mb-6">
        <h4 className="font-bold text-lg mb-4">Game Controls</h4>
        
        <div className="flex gap-4 items-center">
          <button
            onClick={endTurn}
            disabled={!isYourTurn || actionLoading}
            className="bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 px-6 py-2 rounded font-semibold transition-colors"
          >
            End Turn
          </button>
          
          <button
            onClick={forfeitGame}
            disabled={actionLoading || gameState.phase === GAME_PHASES.GAME_OVER}
            className="bg-red-600 hover:bg-red-700 disabled:bg-gray-600 px-6 py-2 rounded font-semibold transition-colors"
          >
            Forfeit
          </button>
          
          <div className="flex-1 text-center">
            <div className={`text-xl font-bold ${isYourTurn ? 'text-blue-400' : 'text-red-400'}`}>
              Turn {gameState.turnNumber} - {isYourTurn ? 'YOUR TURN' : "OPPONENT'S TURN"}
            </div>
            <div className="text-sm text-gray-400">
              Phase: {gameState.phase}
            </div>
          </div>
        </div>
      </div>
    );
  }, [gameState, currentUser.id, actionLoading, endTurn, forfeitGame]);

  const renderGameLog = useCallback(() => {
    return (
      <div className="bg-gray-800 rounded-lg p-4 h-96 flex flex-col">
        <h4 className="font-bold text-lg mb-4">Game Log</h4>
        <div className="flex-1 overflow-y-auto bg-gray-900 rounded p-3 text-sm font-mono">
          {gameLog.length === 0 ? (
            <div className="text-gray-500 italic">No game events yet...</div>
          ) : (
            gameLog.map((log, index) => (
              <div key={index} className="mb-1">{log}</div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </div>
    );
  }, [gameLog, logEndRef]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <h2 className="text-2xl font-bold mb-2">Loading match...</h2>
          <p className="text-gray-400">Please wait while we load your game.</p>
        </div>
      </div>
    );
  }

  if (!match || !gameState) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Match not found</h2>
          <p className="text-gray-400 mb-4">This match may have ended or doesn't exist.</p>
          <button
            onClick={() => navigate('/lobby')}
            className="bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded-lg font-semibold"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    );
  }

  // Game Over Screen
  if (gameState.phase === GAME_PHASES.GAME_OVER) {
    const gameStatus = gameService.getGameStatus(gameState);
    const { currentPlayer } = getPlayerStats(gameState, currentUser.id);
    const isWinner = gameStatus.winner === currentPlayer.username;

    return (
      <div className="min-h-screen bg-gray-900 text-white">
        <div className="container mx-auto px-4 py-8">
          <div className="text-center mb-8">
            <h1 className={`text-5xl font-bold mb-4 ${isWinner ? 'text-green-400' : 'text-red-400'}`}>
              {isWinner ? '🎉 YOU WIN! 🎉' : '💀 GAME OVER 💀'}
            </h1>
            <p className="text-xl text-gray-300">
              Winner: {gameStatus.winner} • Reason: {gameStatus.winReason}
            </p>
          </div>

          <div className="max-w-4xl mx-auto">
            {renderBattlefield()}
            {renderPlayerStats()}
            {renderGameLog()}
            
            <div className="text-center mt-8">
              <button
                onClick={() => navigate('/lobby')}
                className="bg-blue-600 hover:bg-blue-700 px-8 py-4 rounded-lg font-semibold text-lg transition-colors"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold">Cores Card Battle</h1>
          <p className="text-gray-400">
            {match.player1?.username}
            {match.player1_element && (
              <span className={`ml-2 px-2 py-1 rounded text-xs ${
                ELEMENT_COLORS[match.player1_element] || 'bg-gray-700'
              }`}>
                {match.player1_element}
              </span>
            )}
            {' vs '}
            {match.player2?.username || 'Waiting for opponent...'}
            {match.player2_element && (
              <span className={`ml-2 px-2 py-1 rounded text-xs ${
                ELEMENT_COLORS[match.player2_element] || 'bg-gray-700'
              }`}>
                {match.player2_element}
              </span>
            )}
          </p>
        </div>

        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Game State Column */}
            <div className="lg:col-span-2 space-y-6">
              {renderBattlefield()}
              {renderPlayerStats()}
              {renderGameControls()}
              {renderPlayerHand()}
            </div>

            {/* Game Log Column */}
            <div className="lg:col-span-1">
              {renderGameLog()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GameBoard;