import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router";

import backgroundImg from '../assets/banners_and_titles/background.png';
import logcoCoreIcon from "../assets/images/logo_core_icon.svg"; 

const Login = () => {

  // Use global session from AuthContext
  const { session, signIn } = useAuth();

  // Track if this is the user's first login (null = loading, true/false = known)
  const [isFirstTimeUser, setIsFirstTimeUser] = useState<boolean | null>(null);
  const navigate = useNavigate();

  // Once user is logged in, check if they need to create a profile (avatar is null)
  useEffect(() => {
    const checkIfFirstTime = async () => {
      if (!session?.user?.id) return;

      // Fetch user profile data from current session
      const { data, error } = await supabase
        .from("users")
        .select("id, avatar")
        .eq("id", session.user.id)
        .single();

      // Supabase returns error if no rows found
      if (error && error.code !== "PGRST116") {
        console.error("Error checking user profile:", error);
      }

      // No user record found or avatar is null = first time
      if (!data || data.avatar === null) {
        setIsFirstTimeUser(true);
      } else {
        setIsFirstTimeUser(false);
      }
    };

    if (session) void checkIfFirstTime();
  }, [session]);


  // Redirect to profile creation if first time user
  useEffect(() => {
    if (isFirstTimeUser === true) {
      void navigate("/profileCreate");
    }
    // Redirect to home if not first time user
    else if (isFirstTimeUser === false) {
      void navigate("/home");
    }
  }, [isFirstTimeUser, navigate]);

  // Show login page if no session
  if (!session) {
    return (
      <div className="min-h-screen bg-[#0B111F] bg-cover bg-center text-white font-orbitron" style={{ backgroundImage: `url(${backgroundImg})` }}>
        <div className="flex flex-col font-orbitron justify-center min-h-screen p-8">

          <div className="flex justify-center mt-auto">
            <img src={logcoCoreIcon} className="w-50 h-auto" alt="Logo" />
          </div>

          <div className="font-bold text-8xl text-[#ffffff] text-glow-blue-lg flex justify-center py-5">
            CORES
          </div>

          <div className="flex text-2xl text-[#afafaf] text-glow-blue-sm justify-center py-5">
            Enter the battlefield...
          </div>

          <div className="flex justify-center py-20">
            <button onClick={signIn} className="flex items-center gap-2 px-10 py-5 bg-[#eeeeee] btn-glow-blue rounded-2xl shadow-sm hover:bg-[#ffffff] transition duration-200">
              <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" className="w-10 h-10" />
              <span className="px-5 font-roboto text-2xl text-gray-700 font-medium">Continue with Google</span>
            </button>
          </div>

          <div className="flex justify-center text-[#ffffff] mt-auto">
            Copyright © Cores
          </div>

        </div>
      </div>
    );
  }
};

export default Login;