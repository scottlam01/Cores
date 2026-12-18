import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "../services/supabase";
import type { Session } from "@supabase/supabase-js";

// Define the shape of our AuthContext
interface AuthContextType {
  session: Session | null;
  setSession: (session: Session | null) => void;
  signOut: () => Promise<void>;
  signIn: () => Promise<void>;
  userProfile: any;
  // Re-read the profile, e.g. right after the player saves a new avatar
  refreshProfile: () => Promise<void>;
}

/**
 * AuthContext
 * 1. Provides authentication state and actions (sign in, sign out, etc.)
 * 2. Provides user userProfile data across the app
 * Use the `useAuth` hook to access the context in your components.
 */

// Create the context with an undefined default (will error if used outside provider)
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// AuthProvider wraps the app and provides auth state and actions
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  // Fetch the user userProfile from Supabase
  const userId = session?.user?.id;
  const refreshProfile = useCallback(async () => {
    if (userId) {
      const { data } = await supabase
        .from("users")
        .select("*")
        .eq("id", userId)
        .single();
      setUserProfile(data);
    } else {
      setUserProfile(null);
    }
  }, [userId]);

  useEffect(() => {
    void refreshProfile();
  }, [session, refreshProfile]);

  // On mount, get the current session and subscribe to auth state changes
  useEffect(() => {
    void supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Sign in with Google, always show account picker
  const signIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        // Come back to the site the player signed in from (local or live)
        redirectTo: window.location.origin,
        // Always show the Google account picker
        queryParams: { prompt: 'select_account' }
      }
    });
  };

  // Sign out the user
  const signOut = async () => {
    await supabase.auth.signOut();
  };

  // Provide session state and auth actions to all children
  return (
    <AuthContext.Provider value={{ session, setSession, signOut, signIn, userProfile, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

// Hook to use the AuthContext in any component
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
