import Spinner from './Spinner.jsx'
import Alert from './Alert.jsx'
import { getErrorMessage } from '../../utils/errors.js'

/**
 * Renders a loading spinner or an error alert around async content, and lets
 * the caller retry a failed request.
 */
function AsyncSection({ loading, error, onRetry, loadingLabel = 'Loading…', children }) {
  if (loading) {
    return (
      <div className="async-loading">
        <Spinner label={loadingLabel} />
      </div>
    )
  }

  if (error) {
    return (
      <Alert tone="error">
        <span>{getErrorMessage(error)}</span>
        {onRetry ? (
          <button type="button" className="btn btn-outline btn-sm alert-action" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </Alert>
    )
  }

  return children
}

export default AsyncSection
