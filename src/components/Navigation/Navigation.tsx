import { Link, useLocation } from 'react-router';

interface User {
  id: string
  username: string
  email: string
}

interface NavigationProps {
  user: User
  onLogout: () => void
}

export default function Navigation({ user, onLogout }: NavigationProps) {
  const location = useLocation()

  const isActive = (path: string) => location.pathname === path

  return (
    <nav className="bg-gray-800 text-white shadow-lg">
      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4">
            <Link to="/" className="text-xl font-bold text-blue-400">
              -Cores-
            </Link>
            <div className="flex space-x-2">
              <Link
                to="/"
                className={`px-3 py-2 rounded-md text-sm font-medium ${
                  isActive('/')
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                }`}
              >
                -Game Lobby-
              </Link>
              <Link
                to="/profile"
                className={`px-3 py-2 rounded-md text-sm font-medium ${
                  isActive('/profile')
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                }`}
              >
                Profile-
              </Link>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <span className="text-gray-300">
              {user.username}
            </span>
            <button
              onClick={onLogout}
              className="bg-red-600 hover:bg-red-700 px-3 py-2 rounded-md text-sm font-medium"
            >
              -Switch User-
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}