import React from "react";

// Components
const PlayerStatIndicators = ({ position }) => {
    return (
        <>
        {/* Characters */}
        <img
            src={position === "right" ? "../src/assets/battleground/left_battle_player_stats.png" : "../src/assets/battleground/right_battle_player_stats.png"}
            alt="Player Stats"
            className="w-80"
        />
        </>
)}

export default PlayerStatIndicators;