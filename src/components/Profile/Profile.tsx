interface User {
  id: string
  username: string
  email: string
}

interface ProfileProps {
  user: User
}

export default function Profile({ user }: ProfileProps) {
  const stats = {
    totalMatches: 0,
    wins: 0,
    losses: 0,
    winRate: 0
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 text-white">
      <h1 className="text-3xl font-bold text-center mb-8">Player Profile</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Information */}
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4">Profile Information</h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Email
              </label>
              <div className="w-full p-2 border border-gray-600 rounded bg-gray-700 text-gray-300">
                {user.email}
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">
                Username
              </label>
              <div className="w-full p-2 border border-gray-600 rounded bg-gray-700 text-gray-300">
                {user.username}
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">
                User ID
              </label>
              <div className="w-full p-2 border border-gray-600 rounded bg-gray-700 text-gray-300 font-mono text-sm">
                {user.id}
              </div>
            </div>
          </div>
        </div>
        
        {/* Game Statistics */}
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4">Game Statistics</h2>
          
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="font-medium">Total Matches:</span>
              <span>{stats.totalMatches}</span>
            </div>
            
            <div className="flex justify-between">
              <span className="font-medium">Wins:</span>
              <span className="text-green-600">{stats.wins}</span>
            </div>
            
            <div className="flex justify-between">
              <span className="font-medium">Losses:</span>
              <span className="text-red-600">{stats.losses}</span>
            </div>
            
            <div className="flex justify-between">
              <span className="font-medium">Win Rate:</span>
              <span>{stats.winRate.toFixed(1)}%</span>
            </div>
          </div>
          
          <div className="text-center mt-4 p-4 bg-blue-900 rounded">
            <p className="text-blue-400">
              Ready to test multiplayer! Head to the lobby to start your first match.
            </p>
          </div>
        </div>
      </div>
      
      {/* Test User Info */}
      <div className="bg-gray-800 rounded-lg p-6 mt-6">
        <h2 className="text-xl font-bold mb-4">Test Mode</h2>
        <div className="bg-yellow-900 border border-yellow-700 rounded p-4">
          <p className="text-yellow-200">
            <strong>Authentication Disabled:</strong> You are using a test user for multiplayer testing.
            Switch users using the "Switch User" button in the navigation to test real-time multiplayer functionality.
          </p>
        </div>
      </div>
    </div>
  )
}