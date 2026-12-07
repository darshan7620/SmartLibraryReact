import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <section className="section placeholder-page">
      <div className="container">
        <p className="section-eyebrow">404</p>
        <h1 className="section-title">Page not found</h1>
        <p className="section-subtitle">
          The page you are looking for does not exist or has moved.
        </p>
        <Link to="/" className="btn btn-outline">
          Back to home
        </Link>
      </div>
    </section>
  )
}

export default NotFoundPage
