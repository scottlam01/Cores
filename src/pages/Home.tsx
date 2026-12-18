

import { useState, useEffect } from 'react';
import { userService } from '../services/supabase';
import { supabase } from '../services/supabase';
import { cardService } from '../services/supabase';
import { gameService } from '../services/game-service';
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router";

// Components
import SelectDeckModal from '../components/HomeScreen/SelectDeckModal';
import UserMenu from '../components/HomeScreen/UserMenu';
import ProfileModal from '../components/HomeScreen/ProfileModal';
import StatsModal from '@/components/HomeScreen/StatsModal';

// Assets
import WaterAvatarIcon from "@/assets/avatar_icon/water_avatar_icon.png";
import FireAvatarIcon from "@/assets/avatar_icon/fire_avatar_icon.png";
import AirAvatarIcon from "@/assets/avatar_icon/air_avatar_icon.png";
import EarthAvatarIcon from "@/assets/avatar_icon/earth_avatar_icon.png";
import LightningAvatarIcon from "@/assets/avatar_icon/lightning_avatar_icon.png";
import ShadowAvatarIcon from "@/assets/avatar_icon/shadow_avatar_icon.png";
import BackgroundImage from "@/assets/banners_and_titles/background.png"
import coresLogo from "@/assets/banners_and_titles/home_logo_and_title.png"
import drawPile from "@/assets/battleground/draw_pile.png";
import userBannerLeft from '@/assets/banners_and_titles/left_side_player_stats_home.png';


const Home = () => {
    const [connectionStatus, setConnectionStatus] = useState<string>('Checking...');
    const [cardCount, setCardCount] = useState<number>(0);

    const [showDeckModal, setShowDeckModal] = useState(false);
    const [showUserMenu, setShowUserMenu] = useState(false);
    const [showProfileModal, setShowProfileModal] = useState(false);
    const [showStatsModal, setShowStatsModal] = useState(false);  
    const { session, signOut, userProfile, setSession } = useAuth();
    const navigate = useNavigate();

    const avatarMap: Record<string, string> = {
    water: WaterAvatarIcon,
    fire: FireAvatarIcon,
    air: AirAvatarIcon,
    earth: EarthAvatarIcon,
    lightning: LightningAvatarIcon,
    shadow:ShadowAvatarIcon
    };
      

    // Redirect to login if session is null (user signed out)
    useEffect(() => {
        if (session === null) {
            navigate("/");
        }
    }, [session, navigate]);

    // Changes the avatar on this screen and db when the user selects a new avatar in the ProfileModal
    const handleAvatarChange = async (newAvatarKey: string) => {
      if (session?.user?.id) {
        await userService.updateAvatar(session.user.id, newAvatarKey);
        // Refresh session to trigger userProfile re-fetch
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      }
    };


    useEffect(() => {
        const testSupabaseConnectionUseEffect = async () => {
          await testSupabaseConnection();
        }
        
        testSupabaseConnectionUseEffect().catch((error) => {
          console.error('Failed to connect to Supabase:', error);
        });
    }, []);

    const testSupabaseConnection = async () => {
        try {
            // Test basic connection
            const { data, error } = await supabase.from('cards').select('count', { count: 'exact' });
            
            if (error) {
                setConnectionStatus(`Error: ${error.message}`);
                return;
            }

            setConnectionStatus('Connected to Supabase');
            
            // Test card service
            const { data: cards, error: cardsError } = await cardService.getAllCards();
            if (cardsError) {
                console.error('Cards error:', cardsError);
            } else {
                setCardCount(cards?.length || 0);
            }
            
        } catch (error) {
            setConnectionStatus(`Connection failed: ${error}`);
        }
    };

    const handleTestMatch = async () => {
      if (!session?.user?.id) {
          alert('Please log in to create a test match');
          return;
      }

      try {
          // Create a test match with just the current player
          const result = await gameService.createMatch(session.user.id, 'FIRE');
          
          if (result.success && result.match) {
              // Initialize the game immediately with a mock player 2
              const initResult = await gameService.initializeGame(result.match);
              
              if (initResult.success) {
                  // Navigate to the battleground with the new match ID
                  navigate(`/battleground/${result.match.id}`);
              } else {
                  alert('Failed to initialize test match: ' + (initResult.error || 'Unknown error'));
              }
          } else {
              alert('Failed to create test match: ' + (result.error || 'Unknown error'));
          }
      } catch (error) {
          console.error('Error creating test match:', error);
          alert('Failed to create test match');
      }
  };

    const handleTutorial = async () => {
      await navigate(`/tutorial`);
    };

    return (
        // <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
        //     <h1>Cores Game - Supabase Integration Test</h1>
            
        //     <div style={{ marginTop: '20px' }}>
        //         <h2>Database Connection:</h2>
        //         <p style={{
        //             color: connectionStatus.includes('✅') ? 'green' : 'red',
        //             fontWeight: 'bold'
        //         }}>
        //             {connectionStatus}
        //         </p>
        //     </div>

        //     {cardCount > 0 && (
        //         <div style={{ marginTop: '20px' }}>
        //             <h2>Cards Loaded:</h2>
        //             <p style={{ color: 'green', fontWeight: 'bold' }}>
        //                 ✅ Successfully loaded {cardCount} cards from the database
        //             </p>
        //         </div>
        //     )}

        //     <div style={{ marginTop: '30px', padding: '15px', backgroundColor: '#f0f8ff', border: '1px solid #ccc', borderRadius: '5px' }}>
        //         <h3>Migration Status:</h3>
        //         <p>✅ SQL migrations completed</p>
        //         <p>✅ Dependencies installed</p>
        //         <p>✅ Development server running</p>
        //         <p>✅ Supabase client configured</p>
        //         <p>✅ TypeScript types generated</p>
        //         <p>✅ Service l ayer created</p>
        //     </div>

        //     <div style={{ marginTop: '20px' }}>
        //         <button
        //             onClick={testSupabaseConnection}
        //             style={{
        //                 padding: '10px 20px',
        //                 backgroundColor: '#007bff',
        //                 color: 'white',
        //                 border: 'none',
        //                 borderRadius: '5px',
        //                 cursor: 'pointer'
        //             }}
        //         >
        //             Test Connection Again
        //         </button>
        //     </div>
        // </div>
        <div className="min-h-screen bg-[#0B111F] bg-cover bg-center text-white font-orbitron px-8 pt-6"
        style={{ backgroundImage: `url(${BackgroundImage})` }}>
   
      {/* Top Bar */}
      <div className="flex justify-between items-start">
        <img
          src={coresLogo}
          alt="Cores Logo"
          className="w-72"
        />
        <div className="relative w-[320px]">
        {/* Overlayed avatar - just the image */}
        <img
          src={userProfile?.avatar ? avatarMap[userProfile.avatar] : undefined}
          alt="User Avatar"
          className="absolute top-[1.2%] left-[82%] -translate-x-1/2 w-27 h-27 rounded-lg z-10 cursor-pointer"
          onClick={() => setShowUserMenu((prev) => !prev)}
        />
        {/* Overlayed username */}
       <div
          className="absolute top-[36%] left-[36%] -translate-x-1/2 w-[200px] min-w-0 z-20 flex justify-center items-center px-2 py-1"
          style={{ pointerEvents: "none" }}
        >
          <span
            className="block text-white drop-shadow text-center truncate whitespace-nowrap overflow-hidden"
            title={userProfile?.username}
            style={{
              maxWidth: "100%",
              lineHeight: "1.2",
              fontSize: "0.95rem",
            }}
          >
            {userProfile?.username}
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
              onProfileClick={() =>{
                setShowProfileModal(true)
                setShowUserMenu(false)
              }}
              onStatsClick={() => {
                setShowStatsModal(true)
                setShowUserMenu(false)
              }}
              onSignOut={signOut} // Sign out function from AuthContext
            />
          </div>
        )}
      </div>
    
      {/* Main Section */}
      <div className="flex items-center justify-center gap-20 mt-20">
        {/* Deck Area */}
        <div className="flex flex-col items-center">
          <img
            src={drawPile}
            alt="Deck"
            className="w-52"
          />
        </div>
    
        {/* Match Buttons */}
        <div className="flex flex-col gap-6">
          <button 
          className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-xl hover:bg-cyan-600 text-xl"
          onClick={() => navigate("/lobby")}>
            Game Lobby
          </button>

          {/* ==== Unlikely to be used ==== */}
          {/* <button 
          className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-xl hover:bg-cyan-600 text-xl"
          onClick={() => navigate("/lobby")}
          >
            Join Match
          </button>

          <button className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-xl hover:bg-cyan-600 text-xl" onClick={() => setShowDeckModal(true)}>
            Select Deck
          </button> */}
          {/* ============================= */}

          {/* Test Matches */}
          {/* <button className="bg-[#111c2e] border-2 border-orange-400 px-12 py-4 rounded-xl hover:bg-orange-600 text-xl" onClick={handleTestMatch}>
            Test Match
          </button> */}

          {/* Tutorial */}
          <button className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-xl hover:bg-cyan-600 text-xl" onClick={handleTutorial}>
            Tutorial
          </button>

          {/* Custom Match not */}
          {/* <button className="bg-[#111c2e] border-2 border-cyan-400 px-12 py-4 rounded-xl hover:bg-cyan-600 text-xl">
            Custom Match
          </button> */}
        </div>
        {showDeckModal && <SelectDeckModal onClose={() => setShowDeckModal(false)} />}
        {showProfileModal && (
          <ProfileModal
            onClose={() => setShowProfileModal(false)}
            currentAvatar={userProfile?.avatar ? avatarMap[userProfile.avatar] : undefined}
            currentUsername={userProfile?.username}
            onAvatarChange={handleAvatarChange}
            onUsernameChange={() => {}}
          />
        )}
        {showStatsModal && (
          <StatsModal
          onClose={() => setShowStatsModal(false)}
            currentUser={userProfile}
          />
        )}
        {/* {showSettingsModal && <SettingsModal onClose={() => setShowSettingsModal(false)} />} */}
      </div>
    
      {/* Footer */}
      <footer className="text-center mt-70 text-sm text-gray-500">
        Copyright © Cores
      </footer>
    </div>
    );
}

export default Home;