import { listBooks } from '../../api/books.js'
import { listLoans, listOverdueLoans } from '../../api/loans.js'
import { listReservations } from '../../api/reservations.js'
import { listFines } from '../../api/fines.js'
import { listUsers } from '../../api/users.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import StatCard from '../../components/ui/StatCard.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'

function LibrarianOverviewPage() {
  const { user } = useAuth()

  const books = useApiResource(() => listBooks({ size: 1 }), [])
  const activeLoans = useApiResource(() => listLoans({ status: 'ACTIVE', size: 1 }), [])
  const overdue = useApiResource(() => listOverdueLoans({ size: 1 }), [])
  const reservations = useApiResource(() => listReservations({ size: 1 }), [])
  const unpaidFines = useApiResource(() => listFines({ status: 'UNPAID', size: 1 }), [])
  const users = useApiResource(() => listUsers({ size: 1 }), [])

  const loading =
    books.loading ||
    activeLoans.loading ||
    overdue.loading ||
    reservations.loading ||
    unpaidFines.loading ||
    users.loading
  const error =
    books.error || activeLoans.error || overdue.error || reservations.error || unpaidFines.error || users.error

  function reloadAll() {
    books.reload()
    activeLoans.reload()
    overdue.reload()
    reservations.reload()
    unpaidFines.reload()
    users.reload()
  }

  const overdueCount = overdue.data?.totalElements ?? 0

  return (
    <>
      <PageHeader
        eyebrow="Librarian Console"
        title={`Hello, ${user?.fullName ?? 'librarian'}`}
        subtitle="An at-a-glance view of the library's operations."
      />

      <AsyncSection loading={loading} error={error} onRetry={reloadAll}>
        <div className="stat-grid">
          <StatCard
            label="Books"
            value={books.data?.totalElements ?? 0}
            hint="Titles in the catalogue"
            to="/librarian/books"
          />
          <StatCard
            label="Active loans"
            value={activeLoans.data?.totalElements ?? 0}
            hint="Copies currently out"
            to="/librarian/circulation"
          />
          <StatCard
            label="Overdue"
            value={overdueCount}
            hint="Loans past due"
            to="/librarian/overdue"
            tone={overdueCount > 0 ? 'danger' : 'default'}
          />
          <StatCard
            label="Reservations"
            value={reservations.data?.totalElements ?? 0}
            hint="Total on record"
            to="/librarian/reservations"
          />
          <StatCard
            label="Unpaid fines"
            value={unpaidFines.data?.totalElements ?? 0}
            hint="Awaiting settlement"
            to="/librarian/fines"
            tone={(unpaidFines.data?.totalElements ?? 0) > 0 ? 'danger' : 'default'}
          />
          <StatCard
            label="Users"
            value={users.data?.totalElements ?? 0}
            hint="Members and librarians"
            to="/librarian/users"
          />
        </div>
      </AsyncSection>
    </>
  )
}

export default LibrarianOverviewPage
