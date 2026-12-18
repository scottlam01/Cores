import { useEffect, useState } from "react";
import { matchService } from "@/services/supabase";
import type { Match as SupabaseMatch } from "@/types/database";



interface StatsModalProps {
  onClose: () => void;
  currentUser: { id: string; username?: string } | null;
}

const StatsModal = ({ onClose, currentUser }: StatsModalProps) => {
  const [stats, setStats] = useState<{
    mostUsedElement: string;
    winCount: number;
    lossCount: number;
    cardCount: number;
  } | null>(null);

  // interface Match {
  //   player1_id: string;
  //   player2_id: string;
  //   winner_id: string | null;
  //   game_state: {
  //     player2: {
  //       id: string;
  //       deck: { element: string }[];
  //     };
  //   };
  // };

  function analyzePlayer2Stats(matches: SupabaseMatch[], player2Id: string) {
    const elementCounts: Record<string, number> = {};
    let winCount = 0;
    let lossCount = 0;
    let cardCount = 0;

    for (const match of matches) {
      const player2 = match.game_state?.player2;
      if (!player2 || player2.id !== player2Id) continue;

      // Count elements and cards
      for (const card of player2.deck || []) {
        const element = card.element;
        elementCounts[element] = (elementCounts[element] || 0) + 1;
        cardCount++;
      }

      // Win/loss logic
      if (match.winner_id === player2Id) {
        winCount++;
      } else if (match.winner_id && match.winner_id !== player2Id) {
        lossCount++;
      }
    }

    // Determine most used element
    const mostUsedElement = Object.entries(elementCounts).reduce(
      (a, b) => (b[1] > a[1] ? b : a),
      ["None", 0]
    )[0];

    return {
      mostUsedElement,
      winCount,
      lossCount,
      cardCount,
    };
  }

  useEffect(() => {
    async function fetchStats() {
      if (!currentUser) return;
      const { data: matches, error } = await matchService.getUserMatches(currentUser.id);
      if (error) {
        console.error("Failed to fetch match history", error);
        return;
      }

      const computedStats = analyzePlayer2Stats(matches!, currentUser.id);

      setStats(computedStats);
    }

    if (currentUser?.id) {
      void fetchStats();
    }
  }, [currentUser]);

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div
        style={{ backgroundColor: "rgba(11, 17, 31, 0.75)" }}
        className="absolute inset-0 bg-opacity-50 z-40 pointer-events-auto"
      ></div>

      <div className="absolute inset-0 flex justify-center items-center z-50 pointer-events-auto">
        <div className="bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-8 relative w-[500px] animate-slide-down text-white">
          <button
            onClick={onClose}
            className="absolute top-2 right-4 text-white text-2xl"
          >
            ×
          </button>
          <h2 className="text-white text-center text-2xl mb-6">{currentUser?.username} Stats</h2>

          {!stats ? (
            <div className="text-center text-gray-400">Loading stats...</div>
          ) : (
            <div className="space-y-3 text-sm">
              <div>
                <strong>Most Used Element:</strong> {stats.mostUsedElement}
              </div>
              <div>
                <strong>Wins:</strong> {stats.winCount}
              </div>
              <div>
                <strong>Losses:</strong> {stats.lossCount}
              </div>
              <div>
                <strong>Total Cards Played:</strong> {stats.cardCount}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StatsModal;
