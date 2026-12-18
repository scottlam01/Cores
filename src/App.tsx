import { Routes, Route } from 'react-router';
import { AuthProvider } from "./contexts/AuthContext";
import { useAuth } from "./contexts/AuthContext";
import GameLobby from './components/Game/GameLobby'
import { ErrorBoundary } from './components/ErrorBoundary'

// Pages
import Login from "./pages/Login.tsx";
import ProfileCreate from "./pages/ProfileCreate";
import Home from './pages/Home.tsx';
import Battleground from "./pages/Battleground.tsx";
import Tutorial from './pages/Tutorial.tsx';

function App() {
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
