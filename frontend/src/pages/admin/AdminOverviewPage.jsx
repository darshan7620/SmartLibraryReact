import { getDashboardStats } from '../../api/dashboard.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { formatCount, formatCurrency } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import StatCard from '../../components/ui/StatCard.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'

/**
 * Administrator overview backed by the database-derived dashboard statistics.
 */
function AdminOverviewPage() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useApiResource(() => getDashboardStats(), [])

  return (
    <>
      <PageHeader
        eyebrow="Admin Console"
        title={`Hello, ${user?.fullName ?? 'administrator'}`}
        subtitle="Library-wide totals, circulation, and pending work."
      />

      <AsyncSection loading={loading} error={error} onRetry={reload}>
        <div className="stat-grid">
          <StatCard label="Titles" value={formatCount(data?.totalBooks)} hint="Books in the catalogue" to="/admin/books" />
          <StatCard label="Copies" value={formatCount(data?.totalBookCopies)} hint="All physical copies" to="/admin/book-copies" />
          <StatCard label="Available" value={formatCount(data?.availableCopies)} hint="Ready to borrow" to="/admin/book-copies" />
          <StatCard label="On loan" value={formatCount(data?.borrowedCopies)} hint="Copies currently out" to="/admin/loans" />
          <StatCard
            label="Pending requests"
            value={formatCount(data?.pendingRequests)}
            hint="Awaiting a decision"
            to="/admin/requests"
            tone={(data?.pendingRequests ?? 0) > 0 ? 'warning' : 'default'}
          />
          <StatCard
            label="Active loans"
            value={formatCount(data?.activeLoans)}
            hint="Unreturned (includes overdue)"
            to="/admin/loans"
          />
          <StatCard
            label="Overdue"
            value={formatCount(data?.overdueLoans)}
            hint="Loans past due"
            to="/admin/overdue"
            tone={(data?.overdueLoans ?? 0) > 0 ? 'danger' : 'default'}
          />
          <StatCard
            label="Outstanding fines"
            value={formatCurrency(data?.outstandingFines)}
            hint="Unpaid total"
            to="/admin/fines"
            tone={(data?.outstandingFines ?? 0) > 0 ? 'danger' : 'default'}
          />
          <StatCard label="Students" value={formatCount(data?.totalStudents)} hint="Member accounts" to="/admin/students" />
          <StatCard label="Librarians" value={formatCount(data?.totalLibrarians)} hint="Staff accounts" to="/admin/librarians" />
        </div>
      </AsyncSection>
    </>
  )
}

export default AdminOverviewPage
