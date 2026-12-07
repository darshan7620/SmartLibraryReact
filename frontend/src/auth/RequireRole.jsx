import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import Spinner from '../components/ui/Spinner.jsx'

function loginPathFor(allowed) {
  if (allowed.includes('ADMIN') && allowed.includes('LIBRARIAN')) {
    return '/librarian/login'
  }
  if (allowed.includes('LIBRARIAN')) {
    return '/librarian/login'
  }
  if (allowed.includes('ADMIN')) {
    return '/admin/login'
  }
  if (allowed.includes('MEMBER')) {
    return '/login'
  }
  return '/login'
}

/**
 * Guards a route subtree for specific roles. Accepts either a single `role` or
 * an array of `roles`. The role is read from the authenticated identity, not
 * from any client-supplied value.
 */
function RequireRole({ role, roles, loginPath }) {
  const { isAuthenticated, role: currentRole, loading } = useAuth()
  const location = useLocation()

  const allowed = roles ?? (role ? [role] : [])

  if (loading) {
    return (
      <div className="route-loading">
        <Spinner label="Checking your session…" />
      </div>
    )
  }

  if (!isAuthenticated) {
    const target = loginPath ?? loginPathFor(allowed)
    return <Navigate to={target} state={{ from: location }} replace />
  }

  if (!allowed.includes(currentRole)) {
    return <Navigate to="/forbidden" replace />
  }

  return <Outlet />
}

export default RequireRole
