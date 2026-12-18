import airIcon from '../../assets/icons/air_core_icon.png';
import earthIcon from '../../assets/icons/earth_core_icon.png';
import fireIcon from '../../assets/icons/fire_core_icon.png';
import waterIcon from '../../assets/icons/water_core_icon.png';

const SelectDeckModal = ({ onClose }: { onClose: () => void }) => {
  const decks = [
    { id: 'air', icon: airIcon },
    { id: 'earth', icon: earthIcon },
    { id: 'fire', icon: fireIcon },
    { id: 'water', icon: waterIcon }
  ];

  return (
    <div className="fixed bg-[#0B111F] bg-opacity-100 flex justify-center items-center z-50 inset-0">
      <div className="bg-[#0B111F] border-2 border-cyan-400 rounded-xl p-8 relative w-[600px]">
        <button onClick={onClose} className="absolute top-2 right-4 text-white text-2xl">×</button>
        <h2 className="text-white text-center text-2xl mb-6">Select your deck</h2>
        <div className="grid grid-cols-2 gap-6 place-items-center">
          {decks.map((deck) => (
            <img
              key={deck.id}
              src={deck.icon}
              alt={`${deck.id} deck`}
              className="w-30 cursor-pointer hover:scale-110 transition-transform"
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default SelectDeckModal;
