import BookSearch from './BookSearch.jsx'

function Hero() {
  return (
    <section className="hero" id="home">
      <div className="container hero-inner">
        <div className="hero-content">
          <p className="hero-eyebrow">Smart Library Management System</p>
          <h1 className="hero-title">
            Every book, every member, <span>one smart library</span>.
          </h1>
          <p className="hero-subtitle">
            Discover, borrow, and manage your library collection with a modern
            platform built for librarians and readers alike.
          </p>
          <BookSearch />
          <div className="hero-stats">
            <div className="hero-stat">
              <span className="hero-stat-value">24/7</span>
              <span className="hero-stat-label">Online catalog</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-value">Fast</span>
              <span className="hero-stat-label">Issue &amp; return</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-value">Organized</span>
              <span className="hero-stat-label">Member records</span>
            </div>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="shelf">
            <span className="book book-1" />
            <span className="book book-2" />
            <span className="book book-3" />
            <span className="book book-4" />
            <span className="book book-5" />
          </div>
          <div className="shelf">
            <span className="book book-5" />
            <span className="book book-3" />
            <span className="book book-1" />
            <span className="book book-4" />
          </div>
        </div>
      </div>
    </section>
  )
}

export default Hero