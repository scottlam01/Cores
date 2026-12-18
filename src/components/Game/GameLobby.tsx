import { useEffect, useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMatchManagement } from '../../hooks';
import { MATCH_STATUS, REFRESH_INTERVAL } from '../../constants/game';
import { formatLogTimestamp } from '../../utils/game-helpers';
import type { Element } from '../../types/database';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { userService } from '@/services/supabase';

// Assets
import backgroundImg from '../../assets/banners_and_titles/background.png';
import logoImg from '../../assets/banners_and_titles/home_logo_and_title.png';

import fireIcon from '../../assets/icons/fire_core_icon.png';
import waterIcon from '../../assets/icons/water_core_icon.png';
import airIcon from '../../assets/icons/air_core_icon.png';
import earthIcon from '../../assets/icons/earth_core_icon.png';
import lightningIcon from '../../assets/icons/lightning_core_icon.png';
import shadowIcon from '../../assets/icons/shadow_core_icon.png';

 // Home top-bar user info/menu components and assets
 import UserMenu from '@/components/HomeScreen/UserMenu';
 import ProfileModal from '@/components/HomeScreen/ProfileModal';
 import StatsModal from '@/components/HomeScreen/StatsModal';
 import userBannerLeft from '@/assets/banners_and_titles/left_side_player_stats_home.png';
 import WaterAvatarIcon from '@/assets/avatar_icon/water_avatar_icon.png';
 import FireAvatarIcon from '@/assets/avatar_icon/fire_avatar_icon.png';
 import AirAvatarIcon from '@/assets/avatar_icon/air_avatar_icon.png';
 import EarthAvatarIcon from '@/assets/avatar_icon/earth_avatar_icon.png';
 import LightningAvatarIcon from '@/assets/avatar_icon/lightning_avatar_icon.png';
 import ShadowAvatarIcon from '@/assets/avatar_icon/shadow_avatar_icon.png';

 // Legacy element avatar tooltips (used in selector)
 import waterAvatar from '../../assets/avatar_icon/water_avatar_icon.png';
 import fireAvatar from '../../assets/avatar_icon/fire_avatar_icon.png';
 import airAvatar from '../../assets/avatar_icon/air_avatar_icon.png';
 import earthAvatar from '../../assets/avatar_icon/earth_avatar_icon.png';
 import lightningAvatar from '../../assets/avatar_icon/lightning_avatar_icon.png';
 import shadowAvatar from '../../assets/avatar_icon/shadow_avatar_icon.png';

interface User {
  id: string;
  username?: string;
  email?: string;
}

interface GameLobbyProps {
  currentUser: User | null;
}

export function GameLobby({ currentUser }: GameLobbyProps) {
  const navigate = useNavigate();
  const [selectedElement, setSelectedElement] = useState<Element>('WATER');
  const [joiningElement, setJoiningElement] = useState<Element>('EARTH');
  const [showJoinModal, setShowJoinModal] = useState<string | null>(null);
  // Replicate Home's user menu states
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);

  // Use same auth shape as Home so we can access userProfile.avatar and username
  const { userProfile, signOut, setSession, session } = useAuth();

  const {
    matches,
    loading,
    creating,
    joinLoading,
    refreshMatches,
    createMatch: createMatchHook,
    createBotMatch: createBotMatchHook,
    joinMatch: joinMatchHook
  } = useMatchManagement({ userId: currentUser?.id || '' });
 
  const elementIcons: Record<string, string> = {
    FIRE: fireIcon,
    WATER: waterIcon,
    AIR: airIcon,
    EARTH: earthIcon,
    LIGHTNING: lightningIcon,
    SHADOW: shadowIcon,
  };

  // Map avatar keys to images (same as Home)
  const userAvatarMap: Record<string, string> = {
    water: WaterAvatarIcon,
    fire: FireAvatarIcon,
    air: AirAvatarIcon,
    earth: EarthAvatarIcon,
    lightning: LightningAvatarIcon,
    shadow: ShadowAvatarIcon,
  };

  // Keep local derived values consistent with Home
  const avatarSrc = userProfile?.avatar ? userAvatarMap[userProfile.avatar] : undefined;
  const displayUsername = userProfile?.username || currentUser?.username || currentUser?.email;

  const [hostMatchId, setHostMatchId] = useState<string | null>(null);

  const handleCreateMatch = useCallback(async () => {
    const result = await createMatchHook(selectedElement);
    if (result?.success && result?.match) {
      //navigate(`/game/${result.match.id}`);
      setHostMatchId(result.match.id);
    }
  }, [createMatchHook, selectedElement]);

  const handleCreateBotMatch = useCallback(async () => {
    const result = await createBotMatchHook(selectedElement);
    if (result?.success && result?.match) {
      void navigate(`/battleground/${result.match.id}`);
    }
  }, [createBotMatchHook, selectedElement, navigate]);

  const handleJoinMatch = useCallback(async (matchId: string) => {
    const result = await joinMatchHook(matchId, joiningElement);
    if (result?.success) {
      void navigate(`/battleground/${matchId}`);
    }
    setShowJoinModal(null);
  }, [joinMatchHook, navigate, joiningElement]);

  const handleDeleteMatch = async (matchId: string) => {
  const { error } = await supabase
    .from('matches')
    .delete()
    .eq('id', matchId);
  if (error) {
    alert('Failed to delete match: ' + error.message);
  } else {
    void refreshMatches();
  }
};

  useEffect(() => {
    if (currentUser) {
      void refreshMatches();
      
      // Set up periodic refresh for matches
      const interval = setInterval(() => { void refreshMatches(); }, REFRESH_INTERVAL);
      return () => clearInterval(interval);
    }
  }, [currentUser, refreshMatches]);

  // moves host into the game screen if they are the host and an opponent has joined
  useEffect(() => {
    if (!hostMatchId) return;
    // Subscribe to updates for this match
    const channel = supabase
      .channel(`match:${hostMatchId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'matches',
          filter: `id=eq.${hostMatchId}`,
        },
        (payload) => {
          const updated = payload.new;
          // If player2_id is set, navigate to the battleground
          if (updated.player2_id) {
            void navigate(`/battleground/${hostMatchId}`);
          }
        }
      )
      .subscribe();
    // Cleanup on unmount or when hostMatchId changes
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [hostMatchId, navigate]);

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">No user selected</h2>
          <p className="text-gray-400">Please select a test user to access the game lobby.</p>
        </div>
      </div>
    );
  }

  const renderMatchStatus = (match: any) => {
    const isOwnMatch = match.player1_id === currentUser.id;
    const hasOpponent = match.player2_id !== null;
    
    if (isOwnMatch && !hasOpponent) {
      return (
        <span className="bg-yellow-600 text-white px-2 py-1 rounded text-xs">
          Waiting for opponent...
        </span>
      );
    }
    
    if (match.status === MATCH_STATUS.WAITING_FOR_PLAYER) {
      return (
        <span className="bg-green-600 text-white px-2 py-1 rounded text-xs">
          Open to join
        </span>
      );
    }
    
    return (
      <span className="bg-gray-600 text-white px-2 py-1 rounded text-xs">
        {match.status}
      </span>
    );
  };

  const renderMatchElements = (match: any) => {
    const player1Element = match.player1_element || 'WATER';
    return (
      <span className="bg-blue-700 text-white px-2 py-1 rounded text-xs">
        Host using {player1Element}
      </span>
    );
  };

  // Tooltip avatar map (for element selector tooltips)
  const avatarMap: Record<Element, string> = {
    FIRE: fireAvatar,
    WATER: waterAvatar,
    AIR: airAvatar,
    EARTH: earthAvatar,
    SHADOW: shadowAvatar,
    LIGHTNING: lightningAvatar,
  };

  const elementDescriptions: Record<Element, string> = {
    FIRE: 'Aggressive and high-damage attacks.',
    WATER: 'Balanced healing and defense.',
    AIR: 'Fast movement and evasion.',
    EARTH: 'Strong defense and control.',
    SHADOW: 'Trade your own health for big hits.',
    LIGHTNING: 'Quick, repeated light strikes.',
  };

  const renderElementSelector = () => {
    const elements: Element[] = ['FIRE', 'WATER', 'AIR', 'EARTH', 'SHADOW', 'LIGHTNING'];

    return (
      (
        <div className="grid grid-cols-3 gap-4">
          {elements.map((element) => {
            const isSelected = selectedElement === element;
      
            return (
              <div key={element} className="relative group">
                <button
                  type="button"
                  onClick={() => setSelectedElement(element)}
                  className={`
                    flex flex-col items-center justify-center p-2 rounded-2xl border-2 w-full
                    ${isSelected
                      ? 'border-cyan-400 bg-cyan-600'
                      : 'border-transparent opacity-70 hover:opacity-100'}
                  `}
                  aria-label={element}
                >
                  <img
                    src={elementIcons[element]}
                    alt={element}
                    className="w-16 h-16 object-contain mb-1"
                  />
                  <span className="text-sm text-white">{element}</span>
                </button>
      
                {/* Tooltip */}
                <div className="absolute z-30 bottom-full mb-2 w-52 left-1/2 -translate-x-1/2 rounded-lg bg-black text-white text-xs px-3 py-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 border border-cyan-400 shadow-md pointer-events-none flex flex-col items-center text-center">
                  <img
                    src={avatarMap[element]}
                    alt={`${element} avatar`}
                    className="w-20 h-20 mb-2 rounded"
                  />
                  <p>{elementDescriptions[element]}</p>
                </div>
              </div>
            );
          })}
        </div>
      )
    );
  };

  const getJoinButtonText = (match: any) => {
    if (joinLoading === match.id) return 'Joining...';
    if (match.player1_id === currentUser.id) return 'Your Match';
    return 'Join Match';
  };

  const canJoinMatch = (match: any) => {
    return match.player1_id !== currentUser.id && 
           match.status === MATCH_STATUS.WAITING_FOR_PLAYER &&
           joinLoading !== match.id;
  };

  return (
    <>
    {/* Background */}
    <div
      className="min-h-screen bg-[#0B111F] bg-cover bg-center text-white font-orbitron px-8 pt-6"
      style={{ backgroundImage: `url(${backgroundImg})` }}
    >
    {/* Top Bar mirrored from Home */}
    <div className="flex justify-between items-start">
      <img
        onClick={() => navigate('/home')}
        src={logoImg}
        alt="Cores Logo"
        className="w-72 cursor-pointer"
      />
      <div className="relative w-[320px]">
        {/* Overlayed avatar */}
        <img
          src={avatarSrc}
          alt="User Avatar"
          className="absolute top-[1.2%] left-[82%] -translate-x-1/2 w-27 h-27 rounded-lg z-10 cursor-pointer"
          onClick={() => setShowUserMenu((prev) => !prev)}
        />
        {/* Overlayed username */}
        <div
          className="absolute top-[36%] left-[36%] -translate-x-1/2 w-[200px] min-w-0 z-20 flex justify-center items-center px-2 py-1"
          style={{ pointerEvents: 'none' }}
        >
          <span
            className="block text-white drop-shadow text-center truncate whitespace-nowrap overflow-hidden"
            title={displayUsername}
            style={{ maxWidth: '100%', lineHeight: '1.2', fontSize: '0.95rem' }}
          >
            {displayUsername}
          </span>
        </div>
        {/* Underlying banner image */}
        <img
          src={userBannerLeft}
          alt="User Avatar Banner left"
          className="w-[320px] cursor-pointer"
          onClick={() => setShowUserMenu((prev) => !prev)}
        />
      </div>
      {showUserMenu && (
        <div className="absolute top-16 right-0 z-40">
          <UserMenu
            onProfileClick={() => {
              setShowProfileModal(true);
              setShowUserMenu(false);
            }}
            onStatsClick={() => {
              setShowStatsModal(true);
              setShowUserMenu(false);
            }}
            onSignOut={async () => {
              await signOut();
              void navigate('/');
            }}
          />
        </div>
      )}
    </div>

    <div className="max-w-3xl mx-auto py-10">
      <header className="mb-10 text-center">
        <h1 className="text-4xl font-bold text-white text-glow-blue-md drop-shadow-lg mb-2">Game Lobby</h1>
        <p className="text-m text-gray-300 text-glow-blue-sm">Welcome, {currentUser?.username}!</p>
        <div className="mt-4 flex justify-center">
          <a
            href="/"
            className="inline-flex items-center gap-2 bg-[#111c2e] border-2 border-cyan-400 px-6 py-3 rounded-2xl hover:bg-cyan-600 text-lg font-semibold transition-all"
            title="Return to main menu to authenticate with a different account"
            aria-label="Main Menu"
          >
            Main Menu
          </a>
        </div>
      </header>

      {/* Profile and Stats Modals (match Home behavior) */}
      {showProfileModal && (
        <ProfileModal
          onClose={() => setShowProfileModal(false)}
          currentAvatar={avatarSrc}
          currentUsername={userProfile?.username}
          onAvatarChange={async (newAvatarKey: string) => {
            if (session?.user?.id) {
              await userService.updateAvatar(session.user.id, newAvatarKey);
              const { data } = await supabase.auth.getSession();
              setSession(data.session);
            }
          }}
          onUsernameChange={() => undefined}
        />
      )}

      {showStatsModal && userProfile && (
        <StatsModal
          onClose={() => setShowStatsModal(false)}
          currentUser={userProfile}
        />
      )}

      {/* Create Match Section */}
      <section className="bg-[#111c2e] border-2 border-cyan-400 rounded-xl p-8 mb-10 min-h-[380px]">
        <h2 className="text-2xl font-bold mb-4 text-white text-glow-blue-sm">Start a New Game</h2>
        <p className="text-gray-300 mb-4">
          Create a new match and wait for an opponent to join.
        </p>
        {renderElementSelector()}
        <div className="flex justify-center">
          <button
            onClick={handleCreateMatch}
            disabled={creating}
            className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-2xl hover:bg-cyan-600 text-xl disabled:bg-gray-600 font-semibold transition-all mt-4"
            aria-label="Create new match"
          >
            {creating ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></span>
                Creating Match...
              </span>
            ) : (
              `Create Match as ${selectedElement}`
            )}
          </button>
        </div>
        <div className="flex justify-center">
          <button
            onClick={handleCreateBotMatch}
            disabled={creating}
            className="bg-[#111c2e] border-2 border-purple-400 px-8 py-3 rounded-2xl hover:bg-purple-600 text-lg disabled:bg-gray-600 font-semibold transition-all mt-3"
            aria-label="Play against the bot"
            title="Start right away against a bot that plays a random card each turn"
          >
            {`Play vs Bot as ${selectedElement}`}
          </button>
        </div>
      </section>

      {/* Available Matches Section */}
      <section className="bg-[#111c2e] border-2 border-cyan-400 rounded-2xl p-8 mb-10">
        <h2 className="text-2xl font-bold mb-4 text-glow-blue-sm">Join a Match</h2>
        {loading ? (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-cyan-400 border-t-transparent mx-auto"></div>
            <p className="mt-4 text-gray-400">Loading matches...</p>
          </div>
        ) : matches.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-400 text-lg mb-2">No matches available to join.</p>
            <p className="text-gray-500 text-sm">Create a new match to start playing!</p>
          </div>
        ) : (
          <div className="max-h-[400px] overflow-y-auto space-y-4 pr-2">
            {matches.map((match) => (
              <article
                key={match.id}
                className="bg-[#0B111F] border border-cyan-400 rounded-lg p-4 flex items-center justify-between hover:bg-gray-800 transition-all duration-200"
              >
                <div className="flex-1">
                  <h3 className="font-semibold text-lg">
                    Match by {match.player1?.username || 'Unknown Player'}
                  </h3>
                  <p className="text-gray-400 text-sm">
                    Created {formatLogTimestamp(new Date(match.created_at))}
                  </p>
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    {renderMatchStatus(match)}
                    {renderMatchElements(match)}
                  </div>
                </div>
                <div className="flex flex-row gap-2 items-end">
                {currentUser.id === match.player1_id && (
                  <button
                    onClick={() => handleDeleteMatch(match.id)}
                    className="bg-red-600 border-2 border-red-950 px-1 py-2 rounded-2xl
                              hover:bg-red-800 text-xl font-medium transition-all
                              min-w-[120px]"
                  >
                    Delete
                  </button>
                )}
                <button
                  onClick={() => canJoinMatch(match) && setShowJoinModal(match.id)}
                  className={`
                    bg-[#111c2e] border-2 border-cyan-400 px-4 py-2 rounded-2xl
                    hover:bg-cyan-600 text-xl font-medium transition-all
                    min-w-[120px]
                    ${canJoinMatch(match) ? '' : 'bg-gray-600 cursor-not-allowed'}
                  `}
                  disabled={!canJoinMatch(match)}
                  aria-label={`Join match created by ${match.player1?.username}`}
                >
                  {getJoinButtonText(match)}
                </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && matches.length > 0 && (
          <p className="text-center text-gray-500 text-sm mt-4">
            Refreshing every {REFRESH_INTERVAL / 1000} seconds...
          </p>
        )}
      </section>

      </div>

      

      {/* Join Match Modal */}
      {showJoinModal && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "#0B111FBF" }}
        >
          <div className="bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-8 max-w-md w-full">
            <h3 className="text-xl font-bold mb-4 text-white text-glow-blue-sm">Choose Your Element</h3>
            <div className="grid grid-cols-3 gap-4 mb-4">
            {(['FIRE', 'WATER', 'AIR', 'EARTH', 'SHADOW', 'LIGHTNING'] as Element[]).map((element) => {
              const isSelected = joiningElement === element;

              const elementDescriptions: Record<Element, string> = {
                FIRE: 'Aggressive and high-damage attacks.',
                WATER: 'Balanced healing and defense.',
                AIR: 'Fast movement and evasion.',
                EARTH: 'Strong defense and control.',
                SHADOW: 'Trade your own health for big hits.',
                LIGHTNING: 'Quick, repeated light strikes.',
              };
              
              const avatarMap: Record<Element, string> = {
                FIRE: fireAvatar,
                WATER: waterAvatar,
                AIR: airAvatar,
                EARTH: earthAvatar,
                SHADOW: shadowAvatar,
                LIGHTNING: lightningAvatar,
              };

              return (
                <div key={element} className="relative group">
                  <button
                    type="button"
                    onClick={() => setJoiningElement(element)}
                    className={`
                      flex flex-col items-center justify-center p-2 rounded-2xl border-2 w-full
                      ${isSelected
                        ? 'border-cyan-400 bg-cyan-600 animated-border-traverse'
                        : 'border-transparent opacity-70 hover:opacity-100'}
                    `}
                    aria-label={element}
                  >
                    <img
                      src={elementIcons[element]}
                      alt={element}
                      className={`w-16 h-16 object-contain mb-1 ${isSelected ? 'z-10' : ''}`}
                    />
                    <span className="text-sm text-white">{element}</span>
                  </button>

                  {/* Tooltip */}
                  <div className="absolute z-30 bottom-full mb-2 w-52 left-1/2 -translate-x-1/2 rounded-lg bg-black text-white text-xs px-3 py-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 border border-cyan-400 shadow-md pointer-events-none flex flex-col items-center text-center">
                    <img
                      src={avatarMap[element]}
                      alt={`${element} avatar`}
                      className="w-12 h-12 mb-2 rounded"
                    />
                    <p>{elementDescriptions[element]}</p>
                  </div>
                </div>
              );
            })}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleJoinMatch(showJoinModal)}
                disabled={joinLoading === showJoinModal}
                className={`
                  flex-1 bg-[#111c2e] border-2 border-cyan-400 px-6 py-3 rounded-2xl
                  hover:bg-cyan-600 text-lg font-semibold transition-all whitespace-nowrap
                  ${joinLoading === showJoinModal ? 'bg-gray-600 cursor-not-allowed' : ''}
                `}
              >
                {joinLoading === showJoinModal ? 'Joining...' : `Join as ${joiningElement}`}
              </button>
              <button
                onClick={() => setShowJoinModal(null)}
                className="flex-1 bg-red-600 border-red-950 border-2 hover:bg-red-800 px-6 py-3 rounded-2xl text-lg font-semibold transition-all whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex justify-center text-[#ffffff] mt-auto"> Copyright © Cores </div>
    </div>
    </>
  );
}

export default GameLobby;