import React from 'react';
import type { Card } from '../../types/database';

interface LastPlayedCardProps {
  card: Card | null;
  playerName: string;
  isCurrentUser: boolean;
}

const LastPlayedCard: React.FC<LastPlayedCardProps> = ({ card, playerName, isCurrentUser }) => {
  if (!card) {
    return (
      <div className="flex flex-col items-center space-y-2">
        <span className="text-xs font-semibold text-gray-300">
          {isCurrentUser ? 'Your Last Card' : `Opponent Last Card`}
        </span>
        <div className="w-[120px] h-[163px] bg-gray-800 border-2 border-gray-600 rounded- flex items-center justify-center opacity-50">
          <span className="text-gray-400 text-xs text-center">No card played</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative group flex flex-col items-center space-y-1">
    {/* Small default card */}
    <div
      className={`game-card ${card.element} w-[70px] h-[105px] scale-100 transition-all duration-300`}
    >
      <div className="card-content rigin-top-left">
        <div className="card-name">{card.name}</div>
        <div className="card-description">{card.description}</div>
      </div>
    </div>
  
    {/* Enlarged card on hover */}
    <div className="pointer-events-none hidden group-hover:flex fixed top-1/2 left-[300px] -translate-y-1/2 z-50">
      <div
        className={`game-card ${card.element} w-[160px] h-[240px] transform scale-100 group-hover:scale-200 transition-transform duration-300`}
      >
        <div className="card-content">
          <div className="card-name">{card.name}</div>
          <div className="card-description">{card.description}</div>
        </div>
      </div>
    </div>
  </div>
  );
};

export default LastPlayedCard;