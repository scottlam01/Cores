import profileIcon from '../../assets/icons/profile.png';
import settingsIcon from '../../assets/icons/settings.png';
import logoutIcon from '../../assets/icons/logout.png';

interface UserMenuProps {
  onProfileClick: () => void;
  onSignOut: () => void | Promise<void>;
  onStatsClick: () => void;
}

const UserMenu = ({ onProfileClick, onSignOut, onStatsClick }: UserMenuProps) => {
  return (
    <div className="absolute top-20 right-20 z-40 bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-6 w-48 shadow-xl animate-slide-down">
      <ul className="text-white space-y-2">
        <li
          className="flex items-center gap-2 cursor-pointer hover:text-cyan-300"
          onClick={onProfileClick}
        >
          <img src={profileIcon} alt="profile" /> Profile
        </li>
        <li
          className="flex items-center gap-2 cursor-pointer hover:text-cyan-300"
          onClick={onStatsClick}
        >
          <img src={settingsIcon} alt="settings" /> Stats
        </li>
        <li
          className="flex items-center gap-2 cursor-pointer hover:text-cyan-300"
          onClick={onSignOut}
        >
          <img src={logoutIcon} alt="logout" /> Logout
        </li>
      </ul>
    </div>
  );
};

export default UserMenu;
