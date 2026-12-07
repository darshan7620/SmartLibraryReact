import { Link } from 'react-router-dom'

function StatCard({ label, value, hint, to, tone = 'default' }) {
  const content = (
    <>
      <span className="stat-label">{label}</span>
      <span className={`stat-value stat-value-${tone}`}>{value}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </>
  )

  if (to) {
    return (
      <Link to={to} className="stat-card stat-card-link">
        {content}
      </Link>
    )
  }

  return <div className="stat-card">{content}</div>
}

export default StatCard
