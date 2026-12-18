import { useState, useEffect } from "react";
import { userService } from '../../services/supabase';
import AvatarSelectModal from "./AvatarSelectModal";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from '../../services/supabase';


interface ProfileModalProps {
  onClose: () => void;
  currentAvatar?: string;
  currentUsername?: string;
  onAvatarChange: (avatarId: string) => void | Promise<void>;
  onUsernameChange?: (username: string) => void;
}

const ProfileModal = ({ onClose, currentAvatar, currentUsername, onAvatarChange, onUsernameChange }: ProfileModalProps) => {

  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const { session, setSession } = useAuth();

  // Autofill username when modal opens or currentUsername changes
  useEffect(() => {
    setNewUsername(currentUsername || "");
  }, [currentUsername]);

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div
        style={{ backgroundColor: "rgba(11, 17, 31, 0.75)" }}
        className="absolute inset-0 bg-opacity-50 z-40 pointer-events-auto"
      ></div>
      <div className="absolute inset-0 flex justify-center items-center z-50 pointer-events-auto">
        <div className="bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-8 relative w-[500px] animate-slide-down">
          <button onClick={onClose} className="absolute top-2 right-4 text-white text-2xl">×</button>
          <h2 className="text-white text-center text-2xl mb-6">Profile</h2>

          {/* Avatar box */}
          <div
            className="mx-auto flex items-center justify-center mb-4"
            onClick={() => setShowAvatarModal(true)}
            title="Click to change avatar"
          >
            <img
              src={currentAvatar}
              alt="Current Avatar"
              className="w-50 h-50 object-contain rounded-lg transition-transform duration-200 hover:scale-110 cursor-pointer"
            />
          </div>
          
        {/* Username input */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Change username"
            className="bg-[#111c2e] border-2 border-cyan-400 text-white px-4 py-2 rounded-lg text-lg focus:outline-none w-full"
            value={newUsername}
            onChange={e => setNewUsername(e.target.value)}
            maxLength={50}
            disabled={isUpdating}
          />
          {usernameError && (
            <div className="text-red-400 mt-1 text-sm">{usernameError}</div>
          )}
          <button
            className="mt-2 bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 rounded-lg w-50 disabled:opacity-50 block mx-auto"
            onClick={async () => {
              setUsernameError(null);
              if (!newUsername) {
                setUsernameError("Username cannot be empty.");
                return;
              }
              if (newUsername.length > 50) {
                setUsernameError("Username must be 50 characters or less.");
                return;
              }
              if (newUsername.includes(" ")) {
                setUsernameError("Usernames cannot contain spaces.");
                return;
              }
              if (!session) {
                setUsernameError("You need to be signed in to change your username.");
                return;
              }
              setIsUpdating(true);
              // Check for duplicate username
              const { data: existingUser, error: fetchError } = await userService.getUserByUsername(newUsername);
              if (fetchError) {
                setUsernameError("Error checking username. Please try again.");
                setIsUpdating(false);
                return;
              }
              if (existingUser) {
                setUsernameError("That username is already taken.");
                setIsUpdating(false);
                return;
              }
              // Update username
              const { error: updateError } = await userService.updateUsername(session.user.id, newUsername);
              if (updateError) {
                setUsernameError("Failed to update username.");
                setIsUpdating(false);
                return;
              }
              // After successful update
              setIsUpdating(false);
              // Refresh session/userProfile in AuthContext
              const { data } = await supabase.auth.getSession();
              setSession(data.session);
              // Optionally notify parent if needed
              if (typeof onUsernameChange === "function") {
                onUsernameChange(newUsername);
              }
            }}
            disabled={isUpdating}
          >
            Save Username
          </button>
        </div>
        </div>

        {/* Avatar selection modal */}
        {showAvatarModal && (
          <AvatarSelectModal
            onClose={() => setShowAvatarModal(false)}
            onSelect={avatar => {
              void onAvatarChange(avatar);
              setShowAvatarModal(false);
            }}
          />
        )}

      </div>
    </div>
  );
};

export default ProfileModal;