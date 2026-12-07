import { Link, NavLink, useNavigate } from 'react-router-dom'
import logo from '../assets/logo.svg'
import { useAuth } from '../auth/AuthContext.jsx'

function Navbar() {
  const { isAuthenticated, user, isAdmin, isLibrarian, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/')
  }

  const dashboardPath = isAdmin ? '/admin/dashboard' : isLibrarian ? '/librarian/dashboard' : '/dashboard'
  const consoleLabel = isAdmin ? 'Admin Console' : isLibrarian ? 'Librarian Console' : 'My Library'

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <img src={logo} alt="" className="brand-logo" />
          <span className="brand-name">Smart Library</span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          <NavLink to="/" className="nav-link" end>
            Home
          </NavLink>
          <NavLink to="/catalog" className="nav-link">
            Catalog
          </NavLink>
          {isAuthenticated ? (
            <NavLink to={dashboardPath} className="nav-link">
              {consoleLabel}
            </NavLink>
          ) : null}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <span className="nav-user" title={user?.email}>
                {user?.fullName}
                <span className="nav-user-role">{user?.role}</span>
              </span>
              <Link to={dashboardPath} className="btn btn-ghost">
                Dashboard
              </Link>
              <button type="button" className="btn btn-outline" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export default Navbar
