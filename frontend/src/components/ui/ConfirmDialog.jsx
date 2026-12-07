import { useState } from 'react'
import Modal from './Modal.jsx'
import Alert from './Alert.jsx'
import { getErrorMessage } from '../../utils/errors.js'

/**
 * Confirmation dialog for destructive or irreversible actions. The confirm
 * handler may be async; the dialog stays open and shows the error if it fails.
 */
function ConfirmDialog({
  title = 'Please confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleConfirm() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal
      title={title}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={handleConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      {error ? <Alert tone="error">{error}</Alert> : null}
      <p className="confirm-message">{message}</p>
    </Modal>
  )
}

export default ConfirmDialog
