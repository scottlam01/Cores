import React from 'react';
import LastPlayedCard from './LastPlayedCard';
import type { GameState, Card } from '../../types/database';

interface LastPlayedCardsProps {
  gameState: GameState;
  currentUserId: string;
}

const LastPlayedCards: React.FC<LastPlayedCardsProps> = ({ gameState, currentUserId }) => {
  // Determine which player is which
  const isPlayer1 = gameState.player1.id === currentUserId;
  const currentPlayer = isPlayer1 ? gameState.player1 : gameState.player2;
  const opponent = isPlayer1 ? gameState.player2 : gameState.player1;
  
  // Get last played cards
  const currentUserLastCard = isPlayer1 ? gameState.lastPlayedCards?.player1 : gameState.lastPlayedCards?.player2;
  const opponentLastCard = isPlayer1 ? gameState.lastPlayedCards?.player2 : gameState.lastPlayedCards?.player1;

  return (
    <div className="fixed left-4 top-[41%] transform -translate-y-1/2 z-20">
    <div className="h-[250px] bg-black bg-opacity-70 rounded-lg p-2 border border-gray-700 w-[300px] overflow-y-hidden">
      <h2 className="text-sm font-bold text-white text-center mb-2">Last Played Cards</h2>
  
      <div className="flex flex-col gap-2 max-h-[250px] overflow-y-auto pr-1 scrollbar-hidden">
      <LastPlayedCard
        card={opponentLastCard || null}
        playerName={opponent.username}
        isCurrentUser={false}
      />
      <LastPlayedCard
        card={currentUserLastCard || null}
        playerName={currentPlayer.username}
        isCurrentUser={true}
      />
    </div>
    </div>
  </div>
  );
};

export default LastPlayedCards;