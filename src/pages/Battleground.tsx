import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { useGameState } from "../hooks/useGameState";
import { getPlayerStats, canStillPlayThisTurn, safeLogHtml } from "../utils/game-helpers";
import { TURN_DURATION, GAME_PHASE, BOT_USER_ID, BOT_THINK_MS } from "../constants/game";
import type { Card } from "../types/database";
import LastPlayedCards from "../components/Game/LastPlayedCards";

// Assets
// Backgrounds
import battlegroundBg from '../assets/battleground/background_with_mat.png';
import roundIndicator from '../assets/battleground/round_indicator.png';
import endTurnButton from '../assets/buttons/button_small.png';
import drawPile from '../assets/battleground/draw_pile.png';

// Avatar Icons for player stats UI (removed to avoid confusion on battlefield)
// import WaterAvatarIcon from "../assets/avatar_icon/water_avatar_icon.png";
// import FireAvatarIcon from "../assets/avatar_icon/fire_avatar_icon.png";
// import AirAvatarIcon from "../assets/avatar_icon/air_avatar_icon.png";
// import EarthAvatarIcon from "../assets/avatar_icon/earth_avatar_icon.png";
// import LightningAvatarIcon from "../assets/avatar_icon/lightning_avatar_icon.png";
// import ShadowAvatarIcon from "../assets/avatar_icon/shadow_avatar_icon.png";

// Avatars - Left Facing
import waterLeft from '../assets/avatars_full/water_av_left.png';
import fireLeft from '../assets/avatars_full/fire_av_left.png';
import earthLeft from '../assets/avatars_full/earth_av_left.png';
import airLeft from '../assets/avatars_full/air_av_left.png';
import lightningLeft from '../assets/avatars_full/lightning_av_left.png';
import shadowLeft from '../assets/avatars_full/shadow_av_left.png';

// Avatars - Right Facing
import waterRight from '../assets/avatars_full/water_av_right.png';
import fireRight from '../assets/avatars_full/fire_av_right.png';
import earthRight from '../assets/avatars_full/earth_av_right.png';
import airRight from '../assets/avatars_full/air_av_right.png';
import lightningRight from '../assets/avatars_full/lightning_av_right.png';
import shadowRight from '../assets/avatars_full/shadow_av_right.png';


const Battleground = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const currentUser = session?.user;
  const [timeLeft, setTimeLeft] = useState(TURN_DURATION);
  const [isLogOpen, setIsLogOpen] = useState(true);
  const endGameTriggeredRef = useRef(false);
  const [showHurryUp, setShowHurryUp] = useState(false);
  const [showOptionalDiscardPrompt, setShowOptionalDiscardPrompt] = useState(false);
  const [hasMadeDiscardDecisionByPlayerId, setHasMadeDiscardDecisionByPlayerId] = useState<Record<string, boolean>>({});
  const [isDiscarding, setIsDiscarding] = useState(false);
  const hasPromptedDiscardRef = useRef<Record<string, boolean>>({});
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Ghost HP bars state (single declaration block)
  const [youHpGhostPct, setYouHpGhostPct] = useState(100);
  const [opponentHpGhostPct, setOpponentHpGhostPct] = useState(100);
  const [youGhostMode, setYouGhostMode] = useState<'damage' | 'heal' | null>(null);
  const [opponentGhostMode, setOpponentGhostMode] = useState<'damage' | 'heal' | null>(null);
  const [pendingYouGhostPct, setPendingYouGhostPct] = useState<number | null>(null);
  const [pendingOpponentGhostPct, setPendingOpponentGhostPct] = useState<number | null>(null);
  const youGhostUpdateTimeoutRef = useRef<number | null>(null);
  const opponentGhostUpdateTimeoutRef = useRef<number | null>(null);
  const prevYouHpRef = useRef<number | null>(null);
  const prevOpponentHpRef = useRef<number | null>(null);
  const ghostUpdateTimeoutRef = useRef<number | null>(null);
  const ghostModeResetTimeoutRef = useRef<number | null>(null);

 
  
  
 // Shove animation flags (boolean toggles ensure className changes to re-trigger CSS)
 const [youShakeArm, setYouShakeArm] = useState(false);
 const [opponentShakeArm, setOpponentShakeArm] = useState(false);
 
 // Get game state using the correct API
 const {
   match,
   gameState,
   gameLog,
   selectedCard,
   loading,
   actionLoading,
   setSelectedCard,
   executeAction,
   ui
 } = useGameState({
   matchId: matchId || '',
   currentUserId: currentUser?.id || ''
 });


  // auto scroll log
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [gameLog]);

  // Discard
  useEffect(() => {
    if (!gameState || !currentUser) return;
  
    const { isYourTurn, currentPlayer } = getPlayerStats(gameState, currentUser.id);
    const isFirstTurnForYou = currentPlayer.cardsPlayedThisTurn === 0 && currentPlayer.hand.length > 0;
    const isMainPhase = gameState.phase === GAME_PHASE.MAIN;
  
    // Offer the mulligan while the saved game state still allows it, so it
    // can't be used twice (for example by reloading the page).
    if (
      isYourTurn &&
      isMainPhase &&
      isFirstTurnForYou &&
      currentPlayer.canMulligan === true &&
      !hasMadeDiscardDecisionByPlayerId[currentUser.id] &&
      !hasPromptedDiscardRef.current[currentUser.id]
    ) {
      setShowOptionalDiscardPrompt(true);
      hasPromptedDiscardRef.current[currentUser.id] = true;
    }
  }, [gameState, currentUser, hasMadeDiscardDecisionByPlayerId]);

 // Detect opponent forfeit and show countdown for the remaining player
 useEffect(() => {
    if (!gameState || !currentUser) return;
    const you = getPlayerStats(gameState, currentUser.id).currentPlayer;
    const foe = getPlayerStats(gameState, currentUser.id).opponent;

    // If opponent forfeits or reaches terminal state (hp 0/position 0 with forfeit event),
    // show a 5s overlay before navigating back to lobby.
    // Here we use gameState.phase === GAME_PHASE.GAME_OVER or foe.hp===0/position===0 while you still have hp/position > 0.
    if ((gameState.phase === GAME_PHASE.GAME_OVER || foe.hp === 0 || foe.position === 0) && (you.hp > 0 && you.position > 0)) {
      setOpponentForfeitVisible(true);
      setOpponentForfeitCountdown(5);
      const interval = setInterval(() => {
        setOpponentForfeitCountdown(prev => {
          if (prev === null) return null;
          if (prev <= 1) {
            clearInterval(interval);
            setOpponentForfeitVisible(false);
            void navigate('/lobby');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setOpponentForfeitVisible(false);
      setOpponentForfeitCountdown(null);
    }
  }, [gameState, currentUser, navigate]);
  
 // Ghost HP effect: lag overlay and cyan main bar that catches up
 useEffect(() => {
   if (!gameState || !currentUser) return;
   const { currentPlayer: you, opponent: foe } = getPlayerStats(gameState, currentUser.id);
 
   const youPct = Math.max(0, Math.min(100, (you.hp / you.maxHp) * 100));
   const foePct = Math.max(0, Math.min(100, (foe.hp / foe.maxHp) * 100));
 
   // Initialize once
   if (prevYouHpRef.current === null) {
     setYouHpGhostPct(youPct);
     prevYouHpRef.current = you.hp;
   }
   if (prevOpponentHpRef.current === null) {
     setOpponentHpGhostPct(foePct);
     prevOpponentHpRef.current = foe.hp;
   }
 
   // You delta
if (prevYouHpRef.current !== you.hp) {
  const delta = you.hp - (prevYouHpRef.current ?? you.hp);
  if (delta < 0) {
    setYouGhostMode('damage');
    setYouHpGhostPct((prev) => Math.max(prev, youPct));
    setPendingYouGhostPct(youPct); // <-- set pending
  } else if (delta > 0) {
    setYouGhostMode('heal');
    setYouHpGhostPct((prev) => Math.min(prev, youPct));
    setPendingYouGhostPct(youPct); // <-- set pending
  }
  window.clearTimeout(ghostModeResetTimeoutRef.current ?? undefined);
  ghostModeResetTimeoutRef.current = window.setTimeout(() => {
    setYouGhostMode(null);
  }, 720);
  prevYouHpRef.current = you.hp;
}

// Opponent delta
if (prevOpponentHpRef.current !== foe.hp) {
  const delta = foe.hp - (prevOpponentHpRef.current ?? foe.hp);
  if (delta < 0) {
    setOpponentGhostMode('damage');
    setOpponentHpGhostPct((prev) => Math.max(prev, foePct));
    setPendingOpponentGhostPct(foePct); // <-- set pending
  } else if (delta > 0) {
    setOpponentGhostMode('heal');
    setOpponentHpGhostPct((prev) => Math.min(prev, foePct));
    setPendingOpponentGhostPct(foePct); // <-- set pending
  }
  window.clearTimeout(ghostModeResetTimeoutRef.current ?? undefined);
  ghostModeResetTimeoutRef.current = window.setTimeout(() => {
    setOpponentGhostMode(null);
  }, 720);
  prevOpponentHpRef.current = foe.hp;
}
 
   return () => {
     if (ghostUpdateTimeoutRef.current) {
       window.clearTimeout(ghostUpdateTimeoutRef.current);
     }
     if (ghostModeResetTimeoutRef.current) {
       window.clearTimeout(ghostModeResetTimeoutRef.current);
     }
   };
 }, [gameState, currentUser]);

 useEffect(() => {
  if (pendingYouGhostPct !== null) {
    youGhostUpdateTimeoutRef.current && window.clearTimeout(youGhostUpdateTimeoutRef.current);
    youGhostUpdateTimeoutRef.current = window.setTimeout(() => {
      console.log('Setting ghost pct to', pendingYouGhostPct);
      setYouHpGhostPct(pendingYouGhostPct);
      setPendingYouGhostPct(null);
    }, 450);
    return () => {
      youGhostUpdateTimeoutRef.current && window.clearTimeout(youGhostUpdateTimeoutRef.current);
    };
  }
}, [pendingYouGhostPct]);

useEffect(() => {
  if (pendingOpponentGhostPct !== null) {
    opponentGhostUpdateTimeoutRef.current && window.clearTimeout(opponentGhostUpdateTimeoutRef.current);
    opponentGhostUpdateTimeoutRef.current = window.setTimeout(() => {
      setOpponentHpGhostPct(pendingOpponentGhostPct);
      setPendingOpponentGhostPct(null);
    }, 450);
    return () => {
      opponentGhostUpdateTimeoutRef.current && window.clearTimeout(opponentGhostUpdateTimeoutRef.current);
    };
  }
}, [pendingOpponentGhostPct]);
 
 // Detect shove effect from last action and shake only the target.
 // Use arm booleans to change class string and allow retrigger; clear after animation ends.
 useEffect(() => {
   if (!gameState || !currentUser) return;
   const last = (gameState as any).lastAction;
   
   // Debug logging
   console.log('Checking for shove effect:', { last, gameState });
   
   if (!last || last.type !== 'PLAY_CARD' || !last.data) return;
   
   // Check for shove in multiple possible formats
   const isShove = last.data.effect === 'SHOVE' ||
                   last.data.effect === 'shove' ||
                   (typeof last.data.effect === 'string' && last.data.effect.toLowerCase().includes('shove')) ||
                   (last.data.cardEffect && (last.data.cardEffect === 'SHOVE' || last.data.cardEffect === 'shove')) ||
                   (last.data.effects && Array.isArray(last.data.effects) && last.data.effects.some((effect: unknown) =>
                     typeof effect === 'string' && effect.toLowerCase().includes('shove')));
   
   console.log('Is shove effect?', isShove, 'Effect data:', last.data.effect);
   
   if (!isShove || !last.data.targetId) return;
 
   const targetId = last.data.targetId as string;
   const { currentPlayer: you, opponent: foe } = getPlayerStats(gameState, currentUser.id);
   
   console.log('Shove detected! Target:', targetId, 'You:', you.id, 'Opponent:', foe.id);
   
   if (you.id === targetId) {
     // set true, then schedule clear to ensure next shove retriggers even if consecutive
     console.log('Applying shove animation to YOU');
     setYouShakeArm(true);
     setTimeout(() => setYouShakeArm(false), 600); // Match animation duration
   } else if (foe.id === targetId) {
     console.log('Applying shove animation to OPPONENT');
     setOpponentShakeArm(true);
     setTimeout(() => setOpponentShakeArm(false), 600); // Match animation duration
   }
 }, [gameState, currentUser]);

 // Alternative shove detection via game log
 useEffect(() => {
   if (!gameState || !currentUser || !gameLog) return;
   
   // Check the last few log entries for shove-related text
   const recentLogs = gameLog.slice(-3);
   const shoveKeywords = ['shove', 'pushed', 'knockback', 'knock back'];
   
   recentLogs.forEach(logEntry => {
     if (typeof logEntry === 'string') {
       const lowerLog = logEntry.toLowerCase();
       const hasShoveKeyword = shoveKeywords.some(keyword => lowerLog.includes(keyword));
       
       if (hasShoveKeyword) {
         console.log('Shove detected in game log:', logEntry);
         const { currentPlayer: you, opponent: foe } = getPlayerStats(gameState, currentUser.id);
         
         // Try to determine target from log content
         if (lowerLog.includes(you.username.toLowerCase()) || lowerLog.includes('you')) {
           console.log('Applying shove animation to YOU from game log');
           setYouShakeArm(true);
           setTimeout(() => setYouShakeArm(false), 600);
         } else if (lowerLog.includes(foe.username.toLowerCase()) || lowerLog.includes('opponent')) {
           console.log('Applying shove animation to OPPONENT from game log');
           setOpponentShakeArm(true);
           setTimeout(() => setOpponentShakeArm(false), 600);
         } else {
           // If unclear, apply to both to be safe
           console.log('Applying shove animation to BOTH from game log');
           setYouShakeArm(true);
           setOpponentShakeArm(true);
           setTimeout(() => {
             setYouShakeArm(false);
             setOpponentShakeArm(false);
           }, 600);
         }
       }
     }
   });
 }, [gameLog, gameState, currentUser]);
 

  // Sequential deal-in animation for newly added cards
  const prevHandRef = useRef<number[]>([]);
  useEffect(() => {
    if (!gameState || !currentUser) return;
    const { currentPlayer } = getPlayerStats(gameState, currentUser.id);
    const currentIds = currentPlayer.hand.map(c => c.id);
    const prevIds = prevHandRef.current;

    // Identify new cards (present now but not before)
    const newIds = currentIds.filter(id => !prevIds.includes(id));

    // Animate them one-by-one with a small stagger
    if (newIds.length > 0) {
      let delay = 0;
      newIds.forEach((id) => {
        setTimeout(() => {
          const el = document.getElementById(`card-${id}`);
          if (el) {
            el.classList.add('deal-in');
            // remove the class after animation for reusability
            setTimeout(() => el.classList.remove('deal-in'), 600);
          }
        }, delay);
        delay += 180; // stagger
      });
    }

    // Update ref
    prevHandRef.current = currentIds;
  }, [gameState, currentUser]);

  // Turn timer: count down once per second while it's your turn.
  // The countdown only changes state; ending the turn happens in a separate
  // effect below so it can't fire twice (React may run state updaters twice).
  const isMyTimedTurn =
    !!gameState &&
    gameState.phase === GAME_PHASE.MAIN &&
    getPlayerStats(gameState, currentUser?.id || '').isYourTurn;

  useEffect(() => {
    if (!isMyTimedTurn) {
      setTimeLeft(TURN_DURATION);
      setShowHurryUp(false);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [isMyTimedTurn]);

  // Handle Discard
  const handleCardDiscard = useCallback(async (cardId: number) => {
    if (!gameState || !currentUser) return;
  
    // One MULLIGAN action swaps the card and draws a replacement.
    await executeAction({
      type: 'MULLIGAN',
      matchId: matchId!,
      playerId: currentUser.id,
      data: { cardId }
    });
  
    setIsDiscarding(false);
    setHasMadeDiscardDecisionByPlayerId(prev => ({
      ...prev,
      [currentUser.id]: true
    }));
  }, [gameState, currentUser, matchId, executeAction]);

  // Turning down the mulligan uses it up, so the offer doesn't come back.
  const skipMulligan = useCallback(async () => {
    if (!currentUser) return;
    setHasMadeDiscardDecisionByPlayerId(prev => ({ ...prev, [currentUser.id]: true }));
    await executeAction({
      type: 'MULLIGAN',
      matchId: matchId!,
      playerId: currentUser.id,
      data: { skip: true }
    });
  }, [currentUser, matchId, executeAction]);

  // Handle end turn
  const handleEndTurn = useCallback(async () => {
    if (!gameState || !currentUser) return;
    
    await executeAction({
      type: 'END_TURN',
      matchId: matchId!,
      playerId: currentUser.id
    });
    setTimeLeft(TURN_DURATION);
  }, [gameState, currentUser, matchId, executeAction]);

  // Bot opponent. In a match against the bot, the host's browser plays the
  // bot's turn: wait a moment, play a random card from its hand, then end
  // its turn. Runs once per bot turn (keyed by turn number).
  const isBotMatch = match?.player2_id === BOT_USER_ID;
  const botTurnKey =
    gameState &&
    isBotMatch &&
    gameState.phase === GAME_PHASE.MAIN &&
    gameState.currentTurn === 'player2' &&
    gameState.player1.id === currentUser?.id
      ? gameState.turnNumber
      : null;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const executeActionRef = useRef(executeAction);
  executeActionRef.current = executeAction;
  const botTurnHandledRef = useRef<number | null>(null);
  const botTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (botTurnKey === null || botTurnHandledRef.current === botTurnKey) return;
    botTurnHandledRef.current = botTurnKey;

    botTimerRef.current = window.setTimeout(() => {
      // Use one executeAction for both steps, like the Play button does.
      const run = executeActionRef.current;
      const hand = gameStateRef.current?.player2.hand ?? [];
      void (async () => {
        // Play a random card; keep going while the bot still has plays left
        // this turn (SIGNATURE and extra-play cards), up to 3 cards.
        let cards = hand;
        let last: typeof gameState = null;
        for (let i = 0; i < 3 && cards.length > 0; i++) {
          const card = cards[Math.floor(Math.random() * cards.length)];
          last = await run({ type: 'PLAY_CARD', matchId: matchId!, playerId: BOT_USER_ID, data: { cardId: card.id } });
          if (!last || !canStillPlayThisTurn(last, 'player2')) break;
          cards = last.player2.hand;
          await new Promise(resolve => setTimeout(resolve, BOT_THINK_MS));
        }
        // End the bot's turn unless its last card ended the game.
        if (!last || (last.phase === GAME_PHASE.MAIN && last.currentTurn === 'player2')) {
          await run({ type: 'END_TURN', matchId: matchId!, playerId: BOT_USER_ID });
        }
      })();
    }, BOT_THINK_MS);
  }, [botTurnKey, matchId]);

  useEffect(() => () => {
    if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
  }, []);

  // Show the hurry-up warning in the last 10 seconds and end the turn once
  // when time runs out.
  const autoEndFiredRef = useRef(false);
  useEffect(() => {
    if (!isMyTimedTurn) {
      autoEndFiredRef.current = false;
      return;
    }
    setShowHurryUp(timeLeft > 0 && timeLeft <= 10);
    if (timeLeft === 0 && !autoEndFiredRef.current) {
      autoEndFiredRef.current = true;
      setShowHurryUp(false);
      void handleEndTurn();
    }
  }, [timeLeft, isMyTimedTurn, handleEndTurn]);

  // Handle forfeit
  const [opponentForfeitCountdown, setOpponentForfeitCountdown] = useState<number | null>(null);
  const [opponentForfeitVisible, setOpponentForfeitVisible] = useState(false);

  const handleForfeit = useCallback(async () => {
    if (!currentUser || !confirm('Are you sure you want to forfeit this game?')) return;
    
    await executeAction({
      type: 'FORFEIT',
      matchId: matchId!,
      playerId: currentUser.id
    });

    // Immediately navigate forfeiting player to lobby
    await navigate('/lobby');
  }, [currentUser, matchId, executeAction, navigate]);

  const handleEndGame = useCallback(async () => {
    if (!currentUser) return;
  
    await executeAction({
      type: 'FORFEIT',
      matchId: matchId!,
      playerId: currentUser.id
    });
  
    await navigate('/lobby');
  }, [currentUser, matchId, executeAction, navigate]);
  

  // Loading state
  if (loading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-gray-900 text-white">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-xl">Loading battlefield...</p>
        </div>
      </div>
    );
  }

  const avatarLeftMap = {
    WATER: waterLeft,
    FIRE: fireLeft,
    EARTH: earthLeft,
    AIR: airLeft,
    LIGHTNING: lightningLeft,
    SHADOW: shadowLeft
  };
  
  const avatarRightMap = {
    WATER: waterRight,
    FIRE: fireRight,
    EARTH: earthRight,
    AIR: airRight,
    LIGHTNING: lightningRight,
    SHADOW: shadowRight
  };
  
  type AvatarElement = keyof typeof avatarLeftMap;
  interface PlayerWithDeck { deck: { element: string }[] }
  const getPlayerAvatarLeft = (player: PlayerWithDeck) => avatarLeftMap[player.deck[0].element as AvatarElement];
  const getPlayerAvatarRight = (player: PlayerWithDeck) => avatarRightMap[player.deck[0].element as AvatarElement];

  // No game state
  if (!gameState || !currentUser) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-gray-900 text-white">
        <div className="text-center">
          <p className="text-yellow-500 text-xl mb-4">Game not found</p>
          <button
            onClick={() => navigate('/lobby')}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    );
  }

  const { currentPlayer, opponent, isYourTurn } = getPlayerStats(gameState, currentUser.id);

  if (
    (currentPlayer?.position === 0 || currentPlayer?.hp === 0 ||
     opponent?.position === 0 || opponent?.hp === 0) &&
    !endGameTriggeredRef.current
  ) {
    endGameTriggeredRef.current = true;
  
    setTimeout(() => {
      void handleEndGame();
    }, 5000);
  }

  return (
    <div
      className="relative w-full h-screen bg-cover bg-center overflow-hidden font-orbitron"
      style={{ backgroundImage: `url(${battlegroundBg})` }}
    >
      {/* Top UI - Enhanced Player Statistics */}
      <div className="absolute top-4 left-4">
        <div className="w-[300px] h-[130px] bg-[#2b2730] border-[3px] border-[#00f0ff] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] bg-opacity-75 p-3 text-white mb-20">
          <div className="flex flex-row items-start">
            {/* Opponent Stats only (avatar removed) */}
            <div>
              <div className="text-lg font-bold mb-2">{opponent.username} (Opponent)</div>
              <div className="flex items-center mb-1">
                <span className="text-xs mr-2">HP:</span>
                <div className="w-24 bg-gray-700 rounded-full h-2 mr-2 relative overflow-hidden">
                  <div
                    className="h-2 rounded-full absolute left-0 top-0 transition-[width] duration-[900ms] ease-out"
                    style={{
                      width: `${opponentHpGhostPct}%`,
                      backgroundColor: opponentGhostMode === 'damage' ? '#ef4444' : opponentGhostMode === 'heal' ? '#34d399' : '#34d399'
                    }}
                  />
                  <div
                    className="h-2 rounded-full absolute left-0 top-0 transition-[width] duration-300"
                    style={{
                      width: `${(opponent.hp / opponent.maxHp) * 100}%`,
                      backgroundColor: '#23F5F9'
                    }}
                  />
                </div>
                <span className="text-sm">{opponent.hp}/{opponent.maxHp}</span>
              </div>
              <div className="text-sm">
                Armor: <span className="user_status_text">{opponent.armor}</span> | Hand: <span className="user_status_text">{opponent.hand.length}</span>
              </div>
            </div>
          </div>
        </div>

      {/* Announce Winner and return to Lobby */}
      {(opponent.position === 0 || opponent.hp === 0) && (
        <div className="w-[275px] bg-black bg-opacity-75 rounded-lg shadow-lg text-white text-xs px-3 py-2 space-y-1">
          <div className="text-red-400 font-bold">{opponent.username} is Defeated!</div>
          <div className="text-green-400 font-bold">{currentPlayer.username} is Victorious!</div>
          <div className="text-sm text-yellow-300 font-bold mt-2">
            Exiting to Lobby in 5s
          </div>
        </div>
      )}
      {(currentPlayer.position === 0 || currentPlayer.hp === 0) && (
        <div className="w-[275px] bg-black bg-opacity-75 rounded-lg shadow-lg text-white text-xs px-3 py-2 space-y-1">
          <div className="text-red-400 font-bold">{currentPlayer.username} is Defeated!</div>
          <div className="text-green-400 font-bold">{opponent.username} is Victorious!</div>
          <div className="text-sm text-yellow-300 font-bold mt-2">
            Exiting to Lobby in 5s
          </div>
        </div>
      )}
    </div>
      
      
      {/* Current Player Stats */}
      <div className="absolute top-4 right-4 w-5/24 ">
       <div className="w-[300px] h-[130px] bg-[#2b2730] border-[3px] border-[#00f0ff] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] bg-opacity-75 p-3 text-white mb-20 ml-auto">
        <div className="flex flex-row items-start">
          {/* Stats only (avatar removed) */}
          <div>
            <div className="text-lg font-bold mb-2">{currentPlayer.username} (You)</div>
            <div className="flex items-center mb-1">
              <span className="text-xs mr-2">HP:</span>
              <div className="w-24 bg-gray-700 rounded-full h-2 mr-2 relative overflow-hidden">
                <div
                  className="h-2 rounded-full absolute left-0 top-0 transition-[width] duration-[900ms] ease-out"
                  style={{
                    width: `${youHpGhostPct}%`,
                    backgroundColor: youGhostMode === 'damage' ? '#ef4444' : youGhostMode === 'heal' ? '#34d399' : '#34d399'
                  }}
                />
                <div
                  className="h-2 rounded-full absolute left-0 top-0 transition-[width] duration-300"
                  style={{
                    width: `${(currentPlayer.hp / currentPlayer.maxHp) * 100}%`,
                    backgroundColor: '#23F5F9'
                  }}
                />
              </div>
              <span className="text-sm">{currentPlayer.hp}/{currentPlayer.maxHp}</span>
            </div>
            <div className="text-sm">
              Armor: <span className="user_status_text">{currentPlayer.armor}</span> | Hand: <span className="user_status_text">{currentPlayer.hand.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Game Log */}
      <div className=" bg-black bg-opacity-75 rounded-lg shadow-lg overflow-hidden transition-all duration-300 ml-auto">
        {/* Toggle Header */}
        <div
          className="cursor-pointer px-3 py-2 text-white text-xs font-bold border-b border-gray-600 flex justify-between items-center"
          onClick={() => setIsLogOpen(!isLogOpen)}
        >
          <span>Game Log</span>
          <span>{isLogOpen ? '▲' : '▼'}</span>
        </div>

      {/* Log Content */}
      <div
        className={`transition-all duration-300 ease-in-out ${
          isLogOpen ? 'max-h-[25vh] opacity-100' : 'max-h-0 opacity-0'
        } overflow-y-auto px-3 py-2 text-white text-xs font-montserrat`}
      >
        {gameLog.length > 0 ? (
          <>
            {gameLog.map((entry, index) => (
              <div
    key={index}
    className="mb-1"
    dangerouslySetInnerHTML={{ __html: safeLogHtml(entry) }}
  />
            ))}
            <div ref={logEndRef} />
          </>
        ) : (
          <div className="italic text-gray-400">No log entries yet.</div>
        )}
      </div>
      </div>
      </div>

      {/* Round Indicator - centered with player info */}
      <div className="absolute top-4 left-1/2 transform -translate-x-1/2">
        <div
          className="round-indicator-container text-white text-center"
          style={{
            backgroundImage: `url(${roundIndicator})`,
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'center',
            width: '175px',
            height: '175px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div className="text-xl font-bold text-white" style={{transform: 'translateY(20px)', fontSize: "30px"}}>{gameState.turnNumber || 1}</div>
        </div>
      </div>
      

      {/* Turn Timer - stacked vertically on right side */}
      <div className="absolute top-1/2 right-10 transform translate-y-26 -translate-x-4">
        <div className="text-3xl font-bold text-white text-center px-4 py-5 rounded-lg">
          {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
        </div>
      </div>

      {/* End Turn / Play Card CTA - morphs based on selection */}
      <div className="absolute bottom-1 right-30 transform translate-x-30 -translate-y-[55px]">
        <button
          onClick={async () => {
            if (!isYourTurn || gameState.phase !== GAME_PHASE.MAIN || actionLoading) return;
            if (isDiscarding) return;
            if (selectedCard) {
              const afterPlay = await executeAction({
                type: 'PLAY_CARD',
                matchId: matchId!,
                playerId: currentUser.id,
                data: { cardId: selectedCard.id }
              });
              // A SIGNATURE or extra-play card lets you play again this turn;
              // only end the turn automatically when no plays are left.
              if (afterPlay && canStillPlayThisTurn(afterPlay, afterPlay.currentTurn) &&
                  afterPlay[afterPlay.currentTurn].id === currentUser.id) {
                return;
              }
              await executeAction({
                type: 'END_TURN',
                matchId: matchId!,
                playerId: currentUser.id
              });
            } else {
              await executeAction({
                type: 'END_TURN',
                matchId: matchId!,
                playerId: currentUser.id
              });
            }
            setTimeLeft(TURN_DURATION);
          }}
          disabled={!isYourTurn || gameState.phase !== GAME_PHASE.MAIN || actionLoading}
          className={`transition-all duration-200 relative ${selectedCard && !isDiscarding ? 'scale-105' : ''}`}
          style={{
            backgroundImage: `url(${endTurnButton})`,
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'center',
            width: '215px',
            height: '71px',
            border: 'none',
            cursor: !isYourTurn || gameState.phase !== GAME_PHASE.MAIN || actionLoading ? 'not-allowed' : 'pointer',
            opacity: !isYourTurn || gameState.phase !== GAME_PHASE.MAIN || actionLoading ? '0.5' : '1',
            position: 'relative',
            padding: 0
          }}
          aria-label={selectedCard && !isDiscarding ? 'Play Card' : 'End Turn'}
        >
          <span
            className={`absolute inset-0 flex items-center justify-center text-white font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] transition-opacity duration-200 ${selectedCard && !isDiscarding ? 'opacity-100' : 'opacity-0'}`}
            style={{ fontSize: '20px', letterSpacing: '0.8px', lineHeight: 1, textAlign: 'center' }}
          >
            Play Card
          </span>
          <span
            className={`absolute inset-0 flex items-center justify-center text-white font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] transition-opacity duration-200 ${selectedCard && !isDiscarding ? 'opacity-0' : 'opacity-100'}`}
            style={{ fontSize: '20px', letterSpacing: '0.8px', lineHeight: 1, textAlign: 'center' }}
          >
            End Turn
          </span>
        </button>
        
        {/* Forfeit Button - centered underneath End Turn button */}
        <div className="flex justify-center mt-4">
          <div className="relative inline-block group">
            <button
              onClick={handleForfeit}
              disabled={actionLoading || gameState.phase === GAME_PHASE.GAME_OVER}
              className="px-4 py-2 bg-red-900 hover:bg-red-800 disabled:bg-gray-600 text-white rounded-lg font-bold focus:outline-none focus:ring-2 focus:ring-red-400"
              aria-describedby="forfeit-tooltip"
              aria-label="Forfeit: Concede the match and return to the lobby"
            >
              Forfeit
            </button>
            {/* Custom tooltip bubble */}
            <div
              id="forfeit-tooltip"
              role="tooltip"
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 mt-2 z-50 hidden group-hover:block group-focus-within:block bg-[#111c2e] border border-cyan-400 text-white text-sm px-3 py-2 rounded-lg shadow-lg whitespace-nowrap"
            >
              Concede & return to the lobby
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#111c2e] border-l border-t border-cyan-400 rotate-45"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Hurry Up Center Overlay */}
      {showHurryUp && isYourTurn && gameState.phase === GAME_PHASE.MAIN && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-40">
          <div className="flex flex-col items-center justify-center">
            <div
              className="text-white font-extrabold drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]"
              style={{
                fontSize: '64px',
                letterSpacing: '1.5px',
                animation: 'pulse-red 1.2s ease-in-out infinite',
                textAlign: 'center'
              }}
            >
              Hurry Up!
            </div>
            <div
              className="text-white font-extrabold drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] mt-2"
              style={{
                fontSize: '48px',
                letterSpacing: '1.2px',
                animation: 'pulse-red 1.2s ease-in-out infinite',
                textAlign: 'center'
              }}
            >
              {timeLeft}
            </div>
          </div>
        </div>
      )}

      {/* Opponent Forfeit Overlay for non-forfeiting player */}
      {opponentForfeitVisible && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-50">
          <div className="flex flex-col items-center justify-center">
            <div
              className="text-white font-extrabold drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] text-center"
              style={{
                fontSize: '48px',
                letterSpacing: '1.2px'
              }}
            >
              Opponent Forfeit<br/>Returning to Lobby
            </div>
            <div
              className="text-yellow-300 font-extrabold mt-3"
              style={{ fontSize: '36px', letterSpacing: '1px' }}
            >
              {opponentForfeitCountdown ?? 5}
            </div>
          </div>
        </div>
      )}

      {/* Battlefield Track */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
      <div className="bg-opacity-75 rounded-lg p-4 text-white overflow-x-auto whitespace-nowrap">
      <div className="flex justify-center items-center space-x-8 mb-40">
          {/* Opponent */}
          <div
            className={`flex flex-col items-center relative ${opponentGhostMode === 'damage' ? 'avatar-damage' : opponentGhostMode === 'heal' ? 'avatar-heal' : ''} ${opponentShakeArm ? 'avatar-shove' : ''}`}
          >
            <img
              src={getPlayerAvatarRight(opponent)}
              alt="Player 2"
              className="w-[174px] h-[261px]"
            />
            {/* Use breathing pattern for damage; remove flash overlay */}
            {opponent.position === 0 || opponent.position === 1 ?
            // Red border if position 1 or 0
            <div className="w-[275px] h-[50px] bg-[#2b2730] border-[3px] border-[#f20000] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] flex items-center justify-center text-center">
                Position: {opponent.position}
              </div>
              :
              <div className="w-[275px] h-[50px] bg-[#2b2730] border-[3px] border-[#00f0ff] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] flex items-center justify-center text-center">
                  Position: {opponent.position}
                </div>
            }
            
          </div>

          {/* Current Player*/}
          <div
            className={`flex flex-col items-center relative ${youGhostMode === 'damage' ? 'avatar-damage' : youGhostMode === 'heal' ? 'avatar-heal' : ''} ${youShakeArm ? 'avatar-shove' : ''}`}
            onAnimationEnd={(e) => {
              if ((e.target as HTMLElement).classList.contains('avatar-shove')) {
                setYouShakeArm(false);
              }
            }}
          >
            <img
              src={getPlayerAvatarLeft(currentPlayer)}
              alt="Player 1"
              className="w-[174px] h-[261px]"
            />
            {/* Use breathing pattern for damage; remove flash overlay */}
             {currentPlayer.position === 0 || currentPlayer.position === 1 ?
            // Red border if position 1 or 0
            <div className="w-[275px] h-[50px] bg-[#2b2730] border-[3px] border-[#f20000] rounded-[16px] shadow-[0_0_12px_rgba(242,0,0,0.5)] flex items-center justify-center text-center">
                Position: {currentPlayer.position}
              </div>
              :
              <div className="w-[275px] h-[50px] bg-[#2b2730] border-[3px] border-[#00f0ff] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] flex items-center justify-center text-center">
                  Position: {currentPlayer.position}
                </div>
            }
          </div>
  
          {/* Discard confirmation bar removed here; single instance is rendered below the hand instruction */}
        </div>
      </div>
    </div>

    {showOptionalDiscardPrompt && !hasMadeDiscardDecisionByPlayerId[currentUser?.id] && (
      <div className="absolute bottom-40 left-1/2 transform -translate-x-1/2  bg-[#2b2730] border-[3px] border-[#00f0ff] rounded-[16px] shadow-[0_0_12px_rgba(0,240,255,0.5)] bg-opacity-75 p-4 m-4 text-white font-bold text-center z-50">
        <p className="mb-2">Mulligan: swap one card for a new draw? (once per game)</p>
        <div className="flex gap-4 justify-center">
          <button
            onClick={() => {
              setShowOptionalDiscardPrompt(false);
              setIsDiscarding(true);
              // Also surface instruction above hand (rendered conditionally)
            }}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded"
          >
            Yes, discard
          </button>
          <button
            onClick={() => {
              setShowOptionalDiscardPrompt(false);
              void skipMulligan();
            }}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 rounded"
          >
            No thanks
          </button>
        </div>
      </div>
    )}


      {/* Enhanced Hand */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 w-[900px]">
        {/* Discard instruction when discarding */}
        {isDiscarding && (
          <div className="text-center text-yellow-300 font-bold mb-2 text-lg animate-pulse">
            Choose a card to discard
          </div>
        )}
        {/* Discard confirmation bar directly under instruction */}
        {isDiscarding && selectedCard && (
          <div className="mb-2 flex items-center justify-center gap-3">
            <span className="text-yellow-300 font-semibold">Discard this card?</span>
            <button
              className="px-3 py-2 bg-red-600 hover:bg-red-700 rounded text-white font-bold"
              onClick={async () => {
                if (!isYourTurn || !selectedCard) return;
                const discardId = selectedCard.id; // snapshot to avoid race/DOM reuse
                ui?.stageHideCard(discardId);
                const el = document.getElementById(`card-${discardId}`);
                if (el) {
                  el.classList.add('animate-to-discard');
                }
                setSelectedCard(null);
                await handleCardDiscard(discardId);
              }}
              disabled={actionLoading}
            >
              Yes, discard
            </button>
            <button
              className="px-3 py-2 bg-green-700 hover:bg-green-800 rounded text-white font-bold"
              onClick={() => {
                setSelectedCard(null);
                setIsDiscarding(false);
                void skipMulligan();
              }}
              disabled={actionLoading}
            >
              Cancel
            </button>
          </div>
        )}
        <div className="card-hand relative flex justify-center gap-3">
          {currentPlayer.hand.map((card: Card, idx: number) => {
            const isSelected = (selectedCard as any)?.handIdx === idx;
            const isHidden = (ui?.hiddenCardIds ? ui.hiddenCardIds.has(card.id) : false);
            const selectedForDiscard = isDiscarding && isSelected;
            return (
              <div
                key={idx}
                id={`card-${idx}`}
                className={[
                  // base
                  'game-card',
                  card.element,
                  !isYourTurn ? 'disabled' : '',
                  // layout and interaction
                  'relative overflow-visible transition-transform duration-200',
                  // establish stacking context and default z
                  'isolate z-0',
                  // improve hit-testing by giving consistent base width; adjust to your card CSS if needed
                  'w-[180px]',
                  // pointer control
                  isHidden ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto',
                  // hover/selected transforms and z-index to keep the active card on top of neighbors
                  (isSelected || selectedForDiscard)
                    ? 'translate-y-[-28px] scale-[1.26] bg-[rgba(0,255,247,0.35)] z-30'
                    : 'hover:translate-y-[-12px] hover:scale-[1.22] hover:z-20',
                ].join(' ')}
                onClick={(e) => {
                  // ensure only this card handles the click
                  e.stopPropagation();
                  if (!isYourTurn) return;
                  setSelectedCard(isSelected ? null : { ...(card as any), handIdx: idx });
                }}
                // help browsers with transforms to avoid fractional hitbox glitches
                style={{ willChange: 'transform' }}
              >
                {/* Cyan glow overlay for visibility on top of template */}
                {(isSelected || selectedForDiscard) && (
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[12px] z-40"
                    style={{
                      boxShadow: '0 0 40px 14px rgba(0,255,247,0.55)',
                      borderRadius: '12px'
                    }}
                  />
                )}
                <div className="card-content relative z-10">
                  <div className="card-name">{card.name}</div>
                  <div className={`card-element ${card.element}`}>
                    {card.element}
                  </div>
                  <div className="card-description">{card.description}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Removed duplicate discard confirmation bar; it's now under the instruction above the hand */}


      {/* Draw Pile */}
      <div className="absolute bottom-4 left-20">
        <img className="w-[207px] h-[285px]" src={drawPile} alt="Draw Pile" />
      </div>


      {/* Last Played Cards - Left Side */}
      <LastPlayedCards
        gameState={gameState}
        currentUserId={currentUser.id}
      />
     {/* Keyframes for Hurry Up breathing effect */}
     <style>
       {`
         @keyframes pulse-red {
           0% { transform: scale(1); color: #ffffff; text-shadow: 0 0 10px rgba(255,0,0,0.25), 0 0 20px rgba(255,0,0,0.18); }
           50% { transform: scale(1.08); color: #ff4d4f; text-shadow: 0 0 24px rgba(255,0,0,0.55), 0 0 48px rgba(255,0,0,0.35); }
           100% { transform: scale(1); color: #ffffff; text-shadow: 0 0 10px rgba(255,0,0,0.25), 0 0 20px rgba(255,0,0,0.18); }
         }
       `}
     </style>
   </div>
 );
};

export default Battleground;