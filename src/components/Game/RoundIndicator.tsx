const RoundIndicator = () => {
    return (
        <div className="absolute top-6 left-1/2 transform -translate-x-1/2">
            <img src="../src/assets/battleground/round_indicator.png" alt="Round" className="w-45" />
            <p className="text-white text-center text-2xl font-bold -mt-20">0</p>
        </div>
    );
}

export default RoundIndicator