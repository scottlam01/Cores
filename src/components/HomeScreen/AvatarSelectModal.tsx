import waterIcon from '../../assets/avatar_icon/water_avatar_icon.png';
import fireIcon from '../../assets/avatar_icon/fire_avatar_icon.png';
import airIcon from '../../assets/avatar_icon/air_avatar_icon.png';
import earthIcon from '../../assets/avatar_icon/earth_avatar_icon.png';
import lightningIcon from '../../assets/avatar_icon/lightning_avatar_icon.png';
import shadowIcon from '../../assets/avatar_icon/shadow_avatar_icon.png';

const avatars = [
  { id: "water", src: waterIcon },
  { id: "fire", src: fireIcon },
  { id: "air", src: airIcon },
  { id: "earth", src: earthIcon },
  { id: "lightning", src: lightningIcon },
  { id: "shadow", src: shadowIcon }
];

interface AvatarSelectModalProps {
  onClose: () => void;
  onSelect: (avatarId: string) => void;
}

const AvatarSelectModal = ({ onClose, onSelect }: AvatarSelectModalProps) => (
  // Fullscreen overlay for the modal
  <div className="fixed inset-0 z-60 flex items-center justify-center pointer-events-auto" >
    <div
      className="absolute inset-0 bg-cover bg-center pointer-events-none"
    ></div>
    {/* Modal content container */}
    <div className="bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-8 relative w-[600px] h-[450px] z-70 animate-slide-down">
      {/* Close button in the top-right corner */}
      <button onClick={onClose} className="absolute top-2 right-4 text-white text-2xl">×</button>
      <h2 className="text-white text-center text-2xl mb-6">Select an Avatar</h2>
      {/* Grid of avatar options */}
      <div className="grid grid-cols-3 gap-4">
        {avatars.map(avatar => (
        <img
          key={avatar.id}
          src={avatar.src}
          alt={avatar.id}
          className="w-32 h-32 object-contain rounded-lg cursor-pointer transition-transform duration-200 hover:scale-125"
          onClick={() => onSelect(avatar.id)}
        />
        ))}
      </div>
    </div>
  </div>
);

export default AvatarSelectModal;