import { Link } from 'react-router-dom'

function ForbiddenPage() {
  return (
    <section className="section placeholder-page">
      <div className="container">
        <p className="section-eyebrow">403</p>
        <h1 className="section-title">Access denied</h1>
        <p className="section-subtitle">
          Your account does not have permission to view this page.
        </p>
        <Link to="/" className="btn btn-outline">
          Back to home
        </Link>
      </div>
    </section>
  )
}

export default ForbiddenPage
