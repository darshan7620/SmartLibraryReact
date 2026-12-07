import { Link } from 'react-router-dom'
import Hero from '../components/Hero.jsx'
import FeatureSection from '../components/FeatureSection.jsx'

function HomePage() {
  return (
    <>
      <Hero />
      <FeatureSection />
      <section className="cta">
        <div className="container cta-inner">
          <h2 className="cta-title">Ready to modernize your library?</h2>
          <p className="cta-subtitle">
            Create an account and bring your collection online with Smart Library.
          </p>
          <div className="cta-actions">
            <Link to="/register" className="btn btn-primary">
              Create an account
            </Link>
            <Link to="/login" className="btn btn-outline">
              Login
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

export default HomePage