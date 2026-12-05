import { AlertTriangle, X } from 'lucide-react';

const DeleteConfirmModal = ({ student, onCancel, onConfirm, deleting }) => {
  if (!student) return null;

  return (
    <div className="modal-backdrop" onClick={onCancel} role="presentation">
      <div
        className="modal-card modal-card-sm"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
      >
        <div className="modal-header">
          <div className="delete-title-wrap">
            <span className="danger-icon-circle">
              <AlertTriangle size={20} />
            </span>
            <h2 id="delete-modal-title">Delete Student</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onCancel}
            aria-label="Close confirmation"
            disabled={deleting}
          >
            <X size={20} />
          </button>
        </div>

        <p className="confirm-body">
          Are you sure you want to permanently remove{' '}
          <strong>{student.name}</strong> ({student.rollNumber})? This action cannot be
          undone.
        </p>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Student'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmModal;
