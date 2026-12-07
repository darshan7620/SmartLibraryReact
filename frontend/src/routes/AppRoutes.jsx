import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from '../layouts/Layout.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import RequireRole from '../auth/RequireRole.jsx'
import HomePage from '../pages/HomePage.jsx'
import CatalogPage from '../pages/CatalogPage.jsx'
import BookDetailPage from '../pages/BookDetailPage.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import PortalLoginPage from '../pages/PortalLoginPage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import ForbiddenPage from '../pages/ForbiddenPage.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import MemberOverviewPage from '../pages/member/MemberOverviewPage.jsx'
import MyLoansPage from '../pages/member/MyLoansPage.jsx'
import MyReservationsPage from '../pages/member/MyReservationsPage.jsx'
import MyRequestsPage from '../pages/member/MyRequestsPage.jsx'
import MyFinesPage from '../pages/member/MyFinesPage.jsx'
import LibrarianOverviewPage from '../pages/librarian/LibrarianOverviewPage.jsx'
import CirculationPage from '../pages/librarian/CirculationPage.jsx'
import OverdueLoansPage from '../pages/librarian/OverdueLoansPage.jsx'
import ManageBooksPage from '../pages/librarian/ManageBooksPage.jsx'
import ManageCopiesPage from '../pages/librarian/ManageCopiesPage.jsx'
import ManageCategoriesPage from '../pages/librarian/ManageCategoriesPage.jsx'
import LibrarianReservationsPage from '../pages/librarian/LibrarianReservationsPage.jsx'
import LibrarianFinesPage from '../pages/librarian/LibrarianFinesPage.jsx'
import ManageUsersPage from '../pages/librarian/ManageUsersPage.jsx'
import BookRequestsPage from '../pages/librarian/BookRequestsPage.jsx'
import AdminOverviewPage from '../pages/admin/AdminOverviewPage.jsx'

const ADMIN_EYEBROW = 'Admin Console'

function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="catalog/:bookId" element={<BookDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="admin/login" element={<PortalLoginPage role="ADMIN" />} />
        <Route path="librarian/login" element={<PortalLoginPage role="LIBRARIAN" />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forbidden" element={<ForbiddenPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route element={<RequireRole role="MEMBER" />}>
        <Route element={<DashboardLayout role="MEMBER" />}>
          <Route path="dashboard" element={<MemberOverviewPage />} />
          <Route path="dashboard/loans" element={<MyLoansPage />} />
          <Route path="dashboard/reservations" element={<MyReservationsPage />} />
          <Route path="dashboard/requests" element={<MyRequestsPage />} />
          <Route path="dashboard/fines" element={<MyFinesPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['LIBRARIAN', 'ADMIN']} />}>
        <Route element={<DashboardLayout role="LIBRARIAN" />}>
          <Route path="librarian" element={<Navigate to="/librarian/dashboard" replace />} />
          <Route path="librarian/dashboard" element={<LibrarianOverviewPage />} />
          <Route path="librarian/circulation" element={<CirculationPage />} />
          <Route path="librarian/overdue" element={<OverdueLoansPage />} />
          <Route path="librarian/books" element={<ManageBooksPage />} />
          <Route path="librarian/book-copies" element={<ManageCopiesPage />} />
          <Route path="librarian/categories" element={<ManageCategoriesPage />} />
          <Route path="librarian/requests" element={<BookRequestsPage />} />
          <Route path="librarian/reservations" element={<LibrarianReservationsPage />} />
          <Route path="librarian/fines" element={<LibrarianFinesPage />} />
          <Route path="librarian/users" element={<ManageUsersPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="ADMIN" />}>
        <Route element={<DashboardLayout role="ADMIN" />}>
          <Route path="admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="admin/dashboard" element={<AdminOverviewPage />} />
          <Route path="admin/requests" element={<BookRequestsPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/books" element={<ManageBooksPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/book-copies" element={<ManageCopiesPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/categories" element={<ManageCategoriesPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/students" element={<ManageUsersPage eyebrow={ADMIN_EYEBROW} presetRole="MEMBER" />} />
          <Route
            path="admin/librarians"
            element={
              <ManageUsersPage
                eyebrow={ADMIN_EYEBROW}
                presetRole="LIBRARIAN"
                allowedRoles={['LIBRARIAN', 'ADMIN']}
              />
            }
          />
          <Route path="admin/loans" element={<CirculationPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/overdue" element={<OverdueLoansPage eyebrow={ADMIN_EYEBROW} />} />
          <Route path="admin/fines" element={<LibrarianFinesPage eyebrow={ADMIN_EYEBROW} />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default AppRoutes
