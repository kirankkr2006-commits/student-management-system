import { useState, useEffect } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';

const emptyMark = () => ({ subject: '', score: '' });

const toInputDate = (dateValue) => {
  if (!dateValue) return new Date().toISOString().split('T')[0];
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().split('T')[0];
  return parsed.toISOString().split('T')[0];
};

const StudentFormModal = ({ isOpen, onClose, onSubmit, initialStudent, submitting }) => {
  const isEditing = Boolean(initialStudent);

  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [enrolledAt, setEnrolledAt] = useState(toInputDate());
  const [isActive, setIsActive] = useState(true);
  const [marks, setMarks] = useState([emptyMark()]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    if (initialStudent) {
      setName(initialStudent.name || '');
      setRollNumber(initialStudent.rollNumber || '');
      setEmail(initialStudent.email || '');
      setEnrolledAt(toInputDate(initialStudent.enrolledAt));
      setIsActive(typeof initialStudent.isActive === 'boolean' ? initialStudent.isActive : true);
      setMarks(
        initialStudent.marks && initialStudent.marks.length > 0
          ? initialStudent.marks.map((m) => ({
              subject: m.subject ?? '',
              score: m.score ?? '',
            }))
          : []
      );
    } else {
      setName('');
      setRollNumber('');
      setEmail('');
      setEnrolledAt(toInputDate());
      setIsActive(true);
      setMarks([{ subject: 'Mathematics', score: '' }]);
    }
  }, [isOpen, initialStudent]);

  if (!isOpen) return null;

  const handleMarkChange = (index, field, value) => {
    setMarks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddMarkRow = () => {
    setMarks((prev) => [...prev, emptyMark()]);
  };

  const handleRemoveMarkRow = (index) => {
    setMarks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (name.trim().length < 2) {
      setFormError('Student name must be at least 2 characters.');
      return;
    }
    if (!rollNumber.trim()) {
      setFormError('Roll number is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    const cleanedMarks = [];
    for (let i = 0; i < marks.length; i += 1) {
      const subject = String(marks[i].subject || '').trim();
      const rawScore = marks[i].score;
      const hasSubject = subject.length > 0;
      const hasScore = rawScore !== '' && rawScore !== null && rawScore !== undefined;

      if (!hasSubject && !hasScore) {
        continue;
      }
      if (!hasSubject) {
        setFormError(`Mark row #${i + 1} needs a subject name.`);
        return;
      }
      const numericScore = Number(rawScore);
      if (!hasScore || Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100) {
        setFormError(`Score for "${subject}" must be between 0 and 100.`);
        return;
      }
      cleanedMarks.push({ subject, score: numericScore });
    }

    const payload = {
      name: name.trim(),
      rollNumber: rollNumber.trim(),
      email: email.trim().toLowerCase(),
      marks: cleanedMarks,
      enrolledAt: enrolledAt ? new Date(enrolledAt).toISOString() : undefined,
      isActive,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setFormError(err.message || 'Unable to save student.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="student-modal-title">
              {isEditing ? 'Edit Student Record' : 'Add New Student'}
            </h2>
            <p className="modal-subtitle">
              {isEditing
                ? 'Update student profile, enrollment status, and subject marks.'
                : 'Enter student details and academic subject marks.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
            disabled={submitting}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="student-name">Full Name *</label>
              <input
                id="student-name"
                type="text"
                placeholder="e.g. Rahul Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="student-roll">Roll Number *</label>
              <input
                id="student-roll"
                type="text"
                placeholder="e.g. CS2026-001"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="student-email">Email Address *</label>
              <input
                id="student-email"
                type="email"
                placeholder="e.g. rahul@college.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="student-enrolled">Enrolled Date</label>
              <input
                id="student-enrolled"
                type="date"
                value={enrolledAt}
                onChange={(e) => setEnrolledAt(e.target.value)}
              />
            </div>
          </div>

          <div className="toggle-row">
            <label className="checkbox-label" htmlFor="student-active">
              <input
                id="student-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Active Student Enrollment</span>
            </label>
          </div>

          <div className="marks-section">
            <div className="marks-section-header">
              <div>
                <h3>Subject Marks</h3>
                <p>Add subject names and scores (0–100)</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddMarkRow}
              >
                <Plus size={15} />
                Add Subject
              </button>
            </div>

            {marks.length === 0 ? (
              <p className="marks-empty-hint">
                No subjects added yet. Click &quot;Add Subject&quot; to record marks.
              </p>
            ) : (
              <div className="marks-rows">
                {marks.map((mark, index) => (
                  <div key={index} className="mark-row">
                    <input
                      type="text"
                      placeholder="Subject (e.g. Data Structures)"
                      value={mark.subject}
                      onChange={(e) => handleMarkChange(index, 'subject', e.target.value)}
                      aria-label={`Subject ${index + 1}`}
                    />
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="Score"
                      value={mark.score}
                      onChange={(e) => handleMarkChange(index, 'score', e.target.value)}
                      aria-label={`Score ${index + 1}`}
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      onClick={() => handleRemoveMarkRow(index)}
                      aria-label={`Remove subject ${index + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StudentFormModal;
