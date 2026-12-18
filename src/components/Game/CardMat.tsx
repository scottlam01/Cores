const CardMat = () => {
    return (
        <>
        {/* Draw Pile */}
        <div className="absolute bottom-0 left-12 p-5 z-10">
            <img src="../src/assets/battleground/Draw Pile.png" alt="Draw Pile" className="w-50" />
        </div>
        <div className="absolute bottom-15 right-40 text-white text-xl z-10">
            {/* End Turn Button */}
            <div className="text-center text-2xl mb-2 mr-5">1:00</div>
        </div>
        <img src="../src/assets/battleground/end_turn_button.png" alt="End Turn" className="w-24 cursor-pointer" />
    </>
)};

export default CardMat;