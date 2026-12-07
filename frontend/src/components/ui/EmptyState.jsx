function EmptyState({ title, message, action }) {
  return (
    <div className="empty-state">
      <p className="empty-state-title">{title}</p>
      {message ? <p className="empty-state-message">{message}</p> : null}
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  )
}

export default EmptyState
