import React from "react";

// Components
import BoardTiles from "./BoardTiles";

const Track = () => {
    return (
        <>
          {/* Characters */}
        <div className="absolute top-[38%] left-1/2 transform -translate-x-1/2 flex gap-10 z-10">
            <img src="../src/assets/avatars_full/water_av_right.png" alt="Player" className="w-20" />
            <img src="../src/assets/avatars_full/fire_av_left.png" alt="Opponent" className="w-20" />
        </div>

        <div className="absolute top-[52%] left-1/2 transform -translate-x-1/2">
            <BoardTiles />
        </div>
        </>

)};

export default Track;