import { useAuth } from '../../auth/AuthContext.jsx'
import { listMyLoans } from '../../api/loans.js'
import { listMyReservations } from '../../api/reservations.js'
import { listMyFines } from '../../api/fines.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { formatCurrency } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import StatCard from '../../components/ui/StatCard.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'

function MemberOverviewPage() {
  const { user } = useAuth()

  const loans = useApiResource(() => listMyLoans({ size: 100, sort: 'id,desc' }), [])
  const reservations = useApiResource(() => listMyReservations({ size: 100, sort: 'id,desc' }), [])
  const fines = useApiResource(() => listMyFines({ size: 100, sort: 'id,desc' }), [])

  const loanItems = loans.data?.content ?? []
  const reservationItems = reservations.data?.content ?? []
  const fineItems = fines.data?.content ?? []

  const activeLoans = loanItems.filter((loan) => loan.status === 'ACTIVE' && !loan.overdue).length
  const overdueLoans = loanItems.filter((loan) => loan.overdue).length
  const activeReservations = reservationItems.filter((item) =>
    ['WAITING', 'READY_FOR_PICKUP'].includes(item.effectiveStatus || item.status),
  ).length
  const unpaidFines = fineItems.filter((fine) => fine.status === 'UNPAID')
  const unpaidTotal = unpaidFines.reduce((sum, fine) => sum + Number(fine.amount ?? 0), 0)

  const loading = loans.loading || reservations.loading || fines.loading
  const error = loans.error || reservations.error || fines.error

  function reloadAll() {
    loans.reload()
    reservations.reload()
    fines.reload()
  }

  return (
    <>
      <PageHeader
        eyebrow="My Library"
        title={`Welcome, ${user?.fullName?.split(' ')[0] ?? 'reader'}`}
        subtitle="A snapshot of your borrowing activity."
      />

      <AsyncSection loading={loading} error={error} onRetry={reloadAll}>
        <div className="stat-grid">
          <StatCard
            label="Active loans"
            value={activeLoans}
            hint="Currently borrowed"
            to="/dashboard/loans"
          />
          <StatCard
            label="Overdue"
            value={overdueLoans}
            hint="Past their due date"
            to="/dashboard/loans"
            tone={overdueLoans > 0 ? 'danger' : 'default'}
          />
          <StatCard
            label="Reservations"
            value={activeReservations}
            hint="Waiting or ready"
            to="/dashboard/reservations"
          />
          <StatCard
            label="Outstanding fines"
            value={formatCurrency(unpaidTotal)}
            hint={`${unpaidFines.length} unpaid`}
            to="/dashboard/fines"
            tone={unpaidFines.length > 0 ? 'danger' : 'default'}
          />
        </div>
      </AsyncSection>
    </>
  )
}

export default MemberOverviewPage
