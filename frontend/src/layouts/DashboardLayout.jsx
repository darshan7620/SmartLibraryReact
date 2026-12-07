import { NavLink, Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar.jsx'
import { useAuth } from '../auth/AuthContext.jsx'

const memberLinks = [
  { to: '/dashboard', label: 'Overview', end: true },
  { to: '/dashboard/loans', label: 'My Loans' },
  { to: '/dashboard/reservations', label: 'My Reservations' },
  { to: '/dashboard/requests', label: 'My Requests' },
  { to: '/dashboard/fines', label: 'My Fines' },
]

const librarianLinks = [
  { to: '/librarian/dashboard', label: 'Overview', end: true },
  { to: '/librarian/circulation', label: 'Circulation' },
  { to: '/librarian/overdue', label: 'Overdue Loans' },
  { to: '/librarian/books', label: 'Books' },
  { to: '/librarian/book-copies', label: 'Book Copies' },
  { to: '/librarian/categories', label: 'Categories' },
  { to: '/librarian/requests', label: 'Book Requests' },
  { to: '/librarian/reservations', label: 'Reservations' },
  { to: '/librarian/fines', label: 'Fines' },
  { to: '/librarian/users', label: 'Users' },
]

const adminLinks = [
  { to: '/admin/dashboard', label: 'Overview', end: true },
  { to: '/admin/requests', label: 'Book Requests' },
  { to: '/admin/books', label: 'Books' },
  { to: '/admin/book-copies', label: 'Book Copies' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/students', label: 'Students' },
  { to: '/admin/librarians', label: 'Librarians' },
  { to: '/admin/loans', label: 'Circulation' },
  { to: '/admin/overdue', label: 'Overdue Loans' },
  { to: '/admin/fines', label: 'Fines' },
]

const linksByRole = {
  MEMBER: memberLinks,
  LIBRARIAN: librarianLinks,
  ADMIN: adminLinks,
}

const roleLabel = {
  MEMBER: 'Member',
  LIBRARIAN: 'Librarian',
  ADMIN: 'Administrator',
}

function DashboardLayout({ role }) {
  const { user } = useAuth()
  const links = linksByRole[role] ?? memberLinks

  return (
    <div className="app-shell">
      <Navbar />
      <div className="dashboard">
        <aside className="dashboard-sidebar" aria-label="Dashboard navigation">
          <div className="dashboard-user">
            <span className="dashboard-user-name">{user?.fullName}</span>
            <span className="dashboard-user-role">{roleLabel[role] ?? 'Member'}</span>
          </div>
          <nav className="dashboard-nav">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `dashboard-nav-link${isActive ? ' active' : ''}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="dashboard-main" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default DashboardLayout
