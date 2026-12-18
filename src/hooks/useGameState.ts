import { useState, useCallback, useEffect, useRef } from 'react';
import { gameService } from '../services/game-service';
import type { Match, GameState, Card } from '../types/database';
import type { GameAction } from '../game-engine/types';

interface UseGameStateProps {
  matchId: string | undefined;
  currentUserId: string;
}

interface UseGameStateReturn {
  match: Match | null;
  gameState: GameState | null;
  loading: boolean;
  actionLoading: boolean;
  selectedCard: Card | null;
  gameLog: string[];
  setSelectedCard: (card: Card | null) => void;
  // Resolves to the new game state, or null if the action failed or was skipped.
  executeAction: (action: GameAction) => Promise<GameState | null>;
  addToLog: (message: string) => void;

  // UI state helpers for animations/flows
  ui: {
    // cards that are temporarily hidden (e.g., discarding or being replaced) until server confirms
    hiddenCardIds: Set<number>;
    // queue of cards being dealt for staged animations
    dealingQueue: number[];
    // whether user is in discard pick mode
    discarding: boolean;
    setDiscarding: (v: boolean) => void;
    // helper to stage-hide a card id
    stageHideCard: (id: number) => void;
    // clear staged hides by id
    clearHidden: (id: number) => void;
    // push deal queue
    enqueueDeal: (ids: number[]) => void;
    // pop one from deal queue
    dequeueDeal: () => number | undefined;
  };
}

export function useGameState({ matchId, currentUserId }: UseGameStateProps): UseGameStateReturn {
  const [match, setMatch] = useState<Match | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [gameLog, setGameLog] = useState<string[]>([]);
  const [discarding, setDiscarding] = useState(false);

  const hiddenCardIdsRef = useRef<Set<number>>(new Set());
  const dealingQueueRef = useRef<number[]>([]);

  const addToLog = useCallback((message: string) => {
    setGameLog(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  }, []);

  const stageHideCard = useCallback((id: number) => {
    hiddenCardIdsRef.current.add(id);
    // force a state bump by copying gameState to new reference when available
    setGameState(prev => (prev ? { ...prev } as GameState : prev));
  }, []);

  const clearHidden = useCallback((id: number) => {
    if (hiddenCardIdsRef.current.has(id)) {
      hiddenCardIdsRef.current.delete(id);
      setGameState(prev => (prev ? { ...prev } as GameState : prev));
    }
  }, []);

  const enqueueDeal = useCallback((ids: number[]) => {
    dealingQueueRef.current.push(...ids);
    setGameState(prev => (prev ? { ...prev } as GameState : prev));
  }, []);

  const dequeueDeal = useCallback(() => {
    const id = dealingQueueRef.current.shift();
    setGameState(prev => (prev ? { ...prev } as GameState : prev));
    return id;
  }, []);

  const executeAction = useCallback(async (action: GameAction): Promise<GameState | null> => {
    if (!gameState || actionLoading) return null;

    setActionLoading(true);
    try {
      const result = await gameService.executeAction(action);
      
      if (result.success && result.gameState) {
        // On success, clear hidden placeholders that no longer exist in hand
        const newState = result.gameState;

        // Reveal any hidden ids that aren't in either player's hand anymore
        const allHands = new Set<number>([
          ...newState.player1.hand.map(c => c.id),
          ...newState.player2.hand.map(c => c.id),
        ]);
        [...hiddenCardIdsRef.current].forEach(id => {
          if (!allHands.has(id)) hiddenCardIdsRef.current.delete(id);
        });

        setGameState(newState);
        if (result.logs) {
          result.logs.forEach(log => addToLog(log));
        }
        setSelectedCard(null);
        return newState;
      } else {
        addToLog(`Action failed: ${result.error}`);
        return null;
      }
    } catch (error) {
      console.error('Error executing action:', error);
      addToLog(`Error: ${String(error)}`);
      return null;
    } finally {
      setActionLoading(false);
    }
  }, [gameState, actionLoading, addToLog]);

  const initializeMatch = useCallback(async () => {
    if (!matchId) return;

    try {
      const matchDetails = await gameService.getMatchDetails(matchId);
      
      if (!matchDetails) {
        console.error('Match details not found for ID:', matchId);
        addToLog(`Error: Match ${matchId} not found in database`);
        setLoading(false);
        return;
      }

      setMatch(matchDetails);
      
      if (matchDetails.game_state) {
        setGameState(matchDetails.game_state);
        addToLog(`Match loaded: ${matchDetails.player1?.username} vs ${matchDetails.player2?.username || 'Waiting...'}`);
      } else {
        addToLog(`Waiting for game to start...`);
      }
    } catch (error) {
      console.error('Error loading match:', error);
      addToLog(`Error loading match: ${String(error)}`);
      setLoading(false);
    } finally {
      setLoading(false);
    }
  }, [matchId, addToLog]);

  const setupRealtimeSubscription = useCallback(() => {
    if (!matchId) return;
    gameService.subscribeToMatch(matchId, (payload) => {
      if (payload.new?.game_state) {
        setGameState(payload.new.game_state);
        setMatch(prev => prev ? { ...prev, ...payload.new } : prev);
      }
      
      if (payload.payload?.logs) {
        payload.payload.logs.forEach((log: string) => addToLog(log));
      }
    });
  }, [matchId, addToLog]);

  useEffect(() => {
    if (!matchId || !currentUserId) return;

    void initializeMatch();
    setupRealtimeSubscription();

    return () => {
      gameService.unsubscribeFromMatch();
    };
  }, [matchId, currentUserId, initializeMatch, setupRealtimeSubscription]);

  return {
    match,
    gameState,
    loading,
    actionLoading,
    selectedCard,
    gameLog,
    setSelectedCard,
    executeAction,
    addToLog,
    ui: {
      hiddenCardIds: hiddenCardIdsRef.current,
      dealingQueue: dealingQueueRef.current,
      discarding,
      setDiscarding,
      stageHideCard,
      clearHidden,
      enqueueDeal,
      dequeueDeal,
    }
  };
}