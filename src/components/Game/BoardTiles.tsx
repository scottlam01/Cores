const BoardTiles = () => (
    <div className="flex w-full justify-center gap-1 mt-4">
      {Array.from({ length: 14 }).map((_, idx) => (
        <img key={idx} src="../src/assets/battleground/tile.png" alt="tile" className="w-25" />
      ))}
    </div>
);

export default BoardTiles;