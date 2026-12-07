import { useEffect, useState } from 'react'
import { AuthProvider } from './auth/AuthContext.jsx'
import AppRoutes from './routes/AppRoutes.jsx'
import Alert from './components/ui/Alert.jsx'
import Spinner from './components/ui/Spinner.jsx'
import { initializeDb } from './storage/db.js'
import { getErrorMessage } from './utils/errors.js'

/**
 * Application bootstrap.
 *
 * The Local Storage document must exist before any auth or data-dependent screen
 * renders, because first-run seeding is asynchronous (PBKDF2 password hashing).
 * The existing loading/alert presentation is reused; no page or layout changes.
 */
function App() {
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    initializeDb()
      .then(() => {
        if (active) setStatus('ready')
      })
      .catch((cause) => {
        if (!active) return
        setError(cause)
        setStatus('failed')
      })
    return () => {
      active = false
    }
  }, [])

  if (status === 'loading') {
    return (
      <div className="route-loading">
        <Spinner label="Preparing your library…" />
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <section className="section">
        <div className="container">
          <Alert tone="error">
            The library data could not be opened. {getErrorMessage(error)}
          </Alert>
        </div>
      </section>
    )
  }

  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}

export default App
