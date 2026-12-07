const toneRole = {
  error: 'alert',
  success: 'status',
  info: 'status',
}

function Alert({ tone = 'info', children, onDismiss }) {
  if (!children) return null
  const role = toneRole[tone] ?? 'status'
  return (
    <div className={`alert alert-${tone}`} role={role}>
      <div className="alert-body">{children}</div>
      {onDismiss ? (
        <button
          type="button"
          className="alert-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss message"
        >
          ×
        </button>
      ) : null}
    </div>
  )
}

export default Alert
