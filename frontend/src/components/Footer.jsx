import { Link } from 'react-router-dom'

function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <span className="footer-title">Smart Library</span>
          <p className="footer-tagline">
            A modern library management system for librarians and members.
          </p>
        </div>

        <div className="footer-columns">
          <div className="footer-column">
            <h4>Explore</h4>
            <Link to="/catalog">Catalog</Link>
            <Link to="/catalog">Search</Link>
          </div>
          <div className="footer-column">
            <h4>Account</h4>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </div>
          <div className="footer-column">
            <h4>Library</h4>
            <Link to="/">Home</Link>
          </div>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>&copy; {year} Smart Library. All rights reserved.</span>
        <span>Built with React</span>
      </div>
    </footer>
  )
}

export default Footer
