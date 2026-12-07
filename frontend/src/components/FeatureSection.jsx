import FeatureCard from './FeatureCard.jsx'

function CatalogIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4Z" />
      <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6Z" />
    </svg>
  )
}

function BorrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 8h12l-1.2-3H6.2Z" />
      <path d="M5 8v11h14V8" />
      <path d="M9 12h6" />
    </svg>
  )
}

function MembersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3" />
      <path d="M3 19a6 6 0 0 1 12 0" />
      <path d="M16 6a3 3 0 0 1 0 6" />
      <path d="M21 19a5 5 0 0 0-4-4.9" />
    </svg>
  )
}

function ToolsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a4 4 0 0 0-5 5L4 17v3h3l5.7-5.7a4 4 0 0 0 5-5l-2.4 2.4-2.3-2.3Z" />
    </svg>
  )
}

const features = [
  {
    title: 'Smart Catalog',
    description:
      'Browse and search a well-organized collection of books across every category and genre.',
    icon: <CatalogIcon />,
  },
  {
    title: 'Simple Borrowing',
    description:
      'Issue and return books with clear loan tracking, so every copy is always accounted for.',
    icon: <BorrowIcon />,
  },
  {
    title: 'Member Management',
    description:
      'Keep tidy member profiles and membership records for students, staff, and the public.',
    icon: <MembersIcon />,
  },
  {
    title: 'Librarian Tools',
    description:
      'Purpose-built workflows that give librarians a fast, reliable way to run daily operations.',
    icon: <ToolsIcon />,
  },
]

function FeatureSection() {
  return (
    <section className="section" id="features">
      <div className="container">
        <div className="section-heading">
          <p className="section-eyebrow">Why Smart Library</p>
          <h2 className="section-title">Everything a modern library needs</h2>
          <p className="section-subtitle">
            A clean foundation designed to grow with your library, one phase at a time.
          </p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <FeatureCard key={feature.title} {...feature} />
          ))}
        </div>
      </div>
    </section>
  )
}

export default FeatureSection