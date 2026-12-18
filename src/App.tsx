import { Routes, Route } from 'react-router';
import { AuthProvider } from "./contexts/AuthContext";
import { useAuth } from "./contexts/AuthContext";
import { useState } from 'react'
import GameLobby from './components/Game/GameLobby'
import GameBoard from './components/Game/GameBoard'
import Profile from './components/Profile/Profile'
import Navigation from './components/Navigation/Navigation'
import { ErrorBoundary } from './components/ErrorBoundary'

// Pages
import Login from "./pages/Login.tsx";
import ProfileCreate from "./pages/ProfileCreate";
import Home from './pages/Home.tsx';
import Battleground from "./pages/Battleground.tsx";
import Tutorial from './pages/Tutorial.tsx';

function App() {
  // const [selectedUser, setSelectedUser] = useState<User | null>(null)

  /* OMAR - Test Engine UI */

  // User selection screen (replaces authentication)
  // if (!selectedUser) {
  //   return (
  //     <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
  //       <div className="text-center">
  //         <h1 className="text-4xl font-bold mb-8">Cores Card Battle</h1>
  //         <h2 className="text-2xl mb-8">Select Test User</h2>
  //         <div className="space-y-4">
  //           {TEST_USERS.map(user => (
  //             <button
  //               key={user.id}
  //               onClick={() => setSelectedUser(user)}
  //               className="block w-full max-w-sm mx-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg text-lg font-medium transition-colors"
  //             >
  //               {user.username}
  //             </button>
  //           ))}
  //         </div>
  //         <p className="mt-6 text-gray-400">
  //           Choose a user to test multiplayer functionality
  //         </p>
  //       </div>
  //     </div>
  //   )
  // }

  const { session, userProfile } = useAuth();
  const currentUser = session?.user
    ? {
        id: session.user.id,
        username: userProfile?.username || session.user.email,
        email: session.user.email,
      }
    : null;

  return (
    <AuthProvider>
      <ErrorBoundary>
        <div className="min-h-screen bg-gray-900">
          <main>
            <Routes>
              <Route path = "/" element={<Login />}/>
              <Route path = "/profileCreate" element={<ProfileCreate />}/>
              <Route path = "/lobby" element={<GameLobby currentUser={currentUser} />}/>
              <Route path = "/home" element={<Home />}/>
              {/* <Route path = "/game/:matchId" element={<Battleground currentUser={currentUser} />}/> */}
              <Route path = "/game/:matchId" element={<Battleground />}/>
              <Route path="/battleground/:matchId" element={<Battleground />} />
              <Route path='/tutorial' element={<Tutorial />}/>
            </Routes>
          </main>
        </div>
      </ErrorBoundary>
    </AuthProvider>
  )
}

export default App
