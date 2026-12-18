import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { userService } from "../services/supabase";

// Assets
import water from '../assets/avatar_icon/water_avatar_icon.png';
import fire from '../assets/avatar_icon/fire_avatar_icon.png';
import air from '../assets/avatar_icon/air_avatar_icon.png';
import earth from '../assets/avatar_icon/earth_avatar_icon.png';
import lightning from '../assets/avatar_icon/lightning_avatar_icon.png';
import shadow from '../assets/avatar_icon/shadow_avatar_icon.png';
import logoCoreIcon from "../assets/icons/logo_core_icon.png";
import coresIcon from "../assets/banners_and_titles/CORES.png";


const avatars = [
  { id: "water", src: water },
  { id: "fire", src: fire },
  { id: "air", src: air},
  { id: "earth", src: earth },
  { id: "lightning", src: lightning },
  { id: "shadow", src: shadow }
];

const ProfileCreate = () => {
  const { session, refreshProfile } = useAuth();
  const [username, setUsername] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleAvatarClick = (id: string) => {
    setSelectedAvatar(id);
  };

  const handleEnterBattle = async () => {
  if (!username || !selectedAvatar) {
    alert("Please enter a username and select an avatar.");
    return;
  }

  if (username.length > 50) {
    alert("Username must be 50 characters or less.");
    return;
  }

  if (username.includes(" ")) {
    alert("Usernames cannot contain spaces. Please choose another.");
    return;
  }

  // Check for duplicate username
  const { data: existingUser, error: fetchError } = await userService.getUserByUsername(username);

  if (fetchError) {
    alert("Error checking username. Please try again.");
    return;
  }

  if (existingUser && existingUser.id !== session?.user?.id) {
    alert("That username is already taken. Please choose another.");
    return;
  }

  if (!session?.user?.id) {
    alert("No user session found.");
    return;
  }

  // Update username
  const { error: usernameError } = await userService.updateUsername(session.user.id, username);
  // Update avatar
  const { error: avatarError } = await userService.updateAvatar(session.user.id, selectedAvatar);

  if (usernameError) {
    if (usernameError.message?.includes("duplicate")) {
      alert("That username is already taken. Please choose another.");
    } else if (usernameError.message?.includes("value too long")) {
      alert("Username must be 50 characters or less.");
    } else {
      alert("Failed to save username: " + usernameError.message);
    }
    return;
  }
  if (avatarError) {
    alert("Failed to save avatar: " + avatarError.message);
    return;
  }

  // Load the saved username and avatar before showing the home screen,
  // otherwise it opens with the old, empty profile.
  await refreshProfile();
  void navigate("/home");
};

  return (
    <div className="min-h-screen bg-[#0B111F] text-white flex flex-col items-center justify-center bg-[url('../src/assets/banners_and_titles/background.png')] bg-cover">
      <img src={logoCoreIcon} alt="Cores Logo" className="w-50 mb-4" />
      <h1 className="text-5xl font-bold text-cyan-300 drop-shadow-lg mb-6"><img src={coresIcon} alt="logo" /></h1>

      <input
        type="text"
        placeholder="Enter a Username"
        className="bg-[#111c2e] border-2 border-cyan-400 text-white px-6 py-3 rounded-lg text-lg focus:outline-none w-80 mb-6"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />

      <p className="text-lg mb-4 text-gray-300">Choose an avatar</p>
      <div className="grid grid-cols-6 gap-4 mb-6">
        {avatars.map((avatar) => (
          <div
            key={avatar.id}
            onClick={() => handleAvatarClick(avatar.id)}
            className={`border-4 rounded-lg p-1 cursor-pointer transition-all ${selectedAvatar === avatar.id
                ? "border-cyan-300 shadow-lg"
                : "border-transparent"
              }`}
          >
            <img src={avatar.src} alt={avatar.id} className="w-32 h-32 object-contain" />
          </div>
        ))}
      </div>

      <button
        onClick={handleEnterBattle}
        className="bg-[#111c2e] border-2 border-cyan-400 px-6 py-3 rounded-lg text-lg text-white hover:bg-cyan-600 transition-all"
      >
        Enter the Battle
      </button>

      <p className="mt-6 text-sm text-gray-500">Copyright © Cores</p>
    </div>
  );
}

export default ProfileCreate;