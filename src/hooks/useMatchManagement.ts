import { useState, useCallback, useEffect } from 'react';
import { gameService } from '../services/game-service';
import type { Match, Element } from '../types/database';

interface UseMatchManagementProps {
  userId: string;
}

interface MatchResult {
  success: boolean;
  match?: Match;
  error?: string;
}

interface JoinResult {
  success: boolean;
  error?: string;
}

interface UseMatchManagementReturn {
  matches: Match[];
  loading: boolean;
  creating: boolean;
  joinLoading: string | null;
  createMatch: (element?: Element) => Promise<MatchResult | null>;
  createBotMatch: (element?: Element) => Promise<MatchResult | null>;
  joinMatch: (matchId: string, element?: Element) => Promise<JoinResult | null>;
  refreshMatches: () => Promise<void>;
}

export function useMatchManagement({ userId }: UseMatchManagementProps): UseMatchManagementReturn {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joinLoading, setJoinLoading] = useState<string | null>(null);

  const fetchMatches = useCallback(async () => {
    try {
      const availableMatches = await gameService.getAvailableMatches();
      setMatches(availableMatches);
    } catch (error) {
      console.error('Error fetching matches:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const createMatch = useCallback(async (element?: Element): Promise<MatchResult | null> => {
    if (!userId) return null;
    
    setCreating(true);
    try {
      const result = await gameService.createMatch(userId, element);
      
      if (!result.success && result.error) {
        alert(result.error);
      }
      
      return result;
    } catch (error) {
      console.error('Error creating match:', error);
      alert('Failed to create match');
      return null;
    } finally {
      setCreating(false);
    }
  }, [userId]);

  const createBotMatch = useCallback(async (element?: Element): Promise<MatchResult | null> => {
    if (!userId) return null;

    setCreating(true);
    try {
      const result = await gameService.createBotMatch(userId, element);
      if (!result.success && result.error) {
        alert(result.error);
      }
      return result;
    } catch (error) {
      console.error('Error creating bot match:', error);
      alert('Failed to create bot match');
      return null;
    } finally {
      setCreating(false);
    }
  }, [userId]);

  const joinMatch = useCallback(async (matchId: string, element?: Element): Promise<JoinResult | null> => {
    if (!userId) return null;
    
    setJoinLoading(matchId);
    try {
      const result = await gameService.joinMatch(matchId, userId, element);
      
      if (!result.success && result.error) {
        alert(result.error);
      }
      
      return result;
    } catch (error) {
      console.error('Error joining match:', error);
      alert('Failed to join match');
      return null;
    } finally {
      setJoinLoading(null);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) {
      void fetchMatches();
      
      // Set up periodic refresh for matches
      const interval = setInterval(() => { void fetchMatches(); }, 5000);
      return () => clearInterval(interval);
    }
  }, [userId, fetchMatches]);

  return {
    matches,
    loading,
    creating,
    joinLoading,
    createMatch,
    createBotMatch,
    joinMatch,
    refreshMatches: fetchMatches
  };
}