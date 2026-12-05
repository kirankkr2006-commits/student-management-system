import { useState, useEffect, useCallback } from 'react';
import {
  GraduationCap,
  Users,
  UserCheck,
  Plus,
  Search,
  Pencil,
  Trash2,
  LogOut,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import studentService, { extractErrorMessage } from '../api/studentService';
import StudentFormModal from '../components/StudentFormModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';

const formatDate = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const computeAverage = (student) => {
  if (typeof student.averageScore === 'number') return student.averageScore;
  if (!student.marks || student.marks.length === 0) return 0;
  const total = student.marks.reduce((sum, item) => sum + Number(item.score || 0), 0);
  return Number((total / student.marks.length).toFixed(2));
};

const DashboardPage = () => {
  const { user, logout } = useAuth();

  const [students, setStudents] = useState([]);
  const [stats, setStats] = useState({ totalStudents: 0, activeStudents: 0 });
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('-enrolledAt');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [toast, setToast] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [submittingForm, setSubmittingForm] = useState(false);

  const [studentToDelete, setStudentToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const response = await studentService.getStudents({
        page,
        limit,
        search: debouncedSearch,
        sort,
        isActive: statusFilter === 'all' ? undefined : statusFilter,
      });

      setStudents(response.data || []);
      setPagination({
        currentPage: response.currentPage || page,
        limit: response.limit || limit,
        totalCount: response.totalCount ?? 0,
        totalPages: response.totalPages || 1,
      });
      setStats({
        totalStudents: response.stats?.totalStudents ?? response.totalCount ?? 0,
        activeStudents: response.stats?.activeStudents ?? 0,
      });
    } catch (err) {
      setFetchError(extractErrorMessage(err, 'Failed to load students from the server.'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, sort, statusFilter]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const handleOpenCreate = () => {
    setEditingStudent(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (student) => {
    setEditingStudent(student);
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload) => {
    setSubmittingForm(true);
    try {
      if (editingStudent) {
        const targetId = editingStudent._id || editingStudent.id;
        await studentService.replaceStudent(targetId, payload);
        showToast('success', `Updated record for ${payload.name}.`);
      } else {
        await studentService.createStudent(payload);
        showToast('success', `Added ${payload.name} to the student directory.`);
      }
      setFormOpen(false);
      setEditingStudent(null);
      await fetchStudents();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save student record.');
      showToast('error', msg);
      throw new Error(msg);
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleToggleActive = async (student) => {
    const targetId = student._id || student.id;
    const nextStatus = !student.isActive;
    setTogglingId(targetId);
    try {
      await studentService.updateStudent(targetId, { isActive: nextStatus });
      showToast(
        'success',
        `${student.name} marked as ${nextStatus ? 'Active' : 'Inactive'}.`
      );
      await fetchStudents();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to update student status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!studentToDelete) return;
    const targetId = studentToDelete._id || studentToDelete.id;
    const deletedName = studentToDelete.name;
    setDeleting(true);
    try {
      await studentService.deleteStudent(targetId);
      setStudentToDelete(null);
      showToast('success', `Deleted ${deletedName} successfully.`);
      if (students.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await fetchStudents();
      }
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to delete student record.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="dashboard-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <div className="brand-badge brand-badge-sm">
              <GraduationCap size={22} />
            </div>
            <div>
              <span className="brand-title">Student Management System</span>
              <span className="brand-sub">Academic Records &amp; Marks API</span>
            </div>
          </div>

          <div className="topbar-user">
            <div className="user-pill">
              <span className="user-avatar">
                {(user?.name || user?.email || 'U').charAt(0).toUpperCase()}
              </span>
              <div className="user-meta">
                <strong>{user?.name || 'Administrator'}</strong>
                <span>{user?.email}</span>
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {toast && (
          <div
            className={`toast-banner ${toast.type === 'error' ? 'alert-error' : 'alert-success'}`}
            role="status"
          >
            <span>{toast.message}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <section className="page-header">
          <div>
            <h1>Student Directory</h1>
            <p>Manage enrollments, subject marks, and academic status in real time.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={18} />
            Add Student
          </button>
        </section>

        <section className="stats-grid" aria-label="Student statistics">
          <article className="stat-card">
            <div className="stat-icon stat-icon-indigo">
              <Users size={22} />
            </div>
            <div>
              <span className="stat-label">Total Students</span>
              <strong className="stat-value">{stats.totalStudents}</strong>
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-icon stat-icon-emerald">
              <UserCheck size={22} />
            </div>
            <div>
              <span className="stat-label">Active Students</span>
              <strong className="stat-value">{stats.activeStudents}</strong>
            </div>
          </article>
        </section>

        <section className="card table-section">
          <div className="toolbar">
            <div className="search-box">
              <Search size={17} className="search-icon" />
              <input
                type="search"
                placeholder="Search students by name..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search students by name"
              />
            </div>

            <div className="toolbar-controls">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by status"
              >
                <option value="all">All Statuses</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
              </select>

              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                aria-label="Sort students"
              >
                <option value="-enrolledAt">Newest Enrolled</option>
                <option value="-marks">Marks: High to Low</option>
                <option value="marks">Marks: Low to High</option>
                <option value="name">Name: A to Z</option>
                <option value="-name">Name: Z to A</option>
              </select>

              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
              </select>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={fetchStudents}
                disabled={loading}
                title="Refresh list"
              >
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="state-box" role="status">
              <div className="spinner" />
              <p>Loading student records...</p>
            </div>
          ) : fetchError ? (
            <div className="state-box state-error" role="alert">
              <p>{fetchError}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={fetchStudents}>
                Retry
              </button>
            </div>
          ) : students.length === 0 ? (
            <div className="state-box">
              <h3>No students found</h3>
              <p>
                {debouncedSearch || statusFilter !== 'all'
                  ? 'Try clearing your search query or status filter.'
                  : 'Get started by adding your first student record.'}
              </p>
              {!debouncedSearch && statusFilter === 'all' && (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenCreate}>
                  <Plus size={16} />
                  Add Student
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="table-responsive">
                <table className="students-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Roll No.</th>
                      <th>Marks &amp; Avg</th>
                      <th>Enrolled</th>
                      <th>Status</th>
                      <th className="actions-col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => {
                      const id = student._id || student.id;
                      const avg = computeAverage(student);
                      return (
                        <tr key={id}>
                          <td data-label="Student">
                            <div className="student-cell">
                              <strong>{student.name}</strong>
                              <span>{student.email}</span>
                            </div>
                          </td>
                          <td data-label="Roll No.">
                            <code className="roll-badge">{student.rollNumber}</code>
                          </td>
                          <td data-label="Marks & Avg">
                            <div className="marks-cell">
                              <span className="avg-pill">Avg: {avg}%</span>
                              <div className="marks-chips">
                                {student.marks && student.marks.length > 0 ? (
                                  student.marks.map((m, idx) => (
                                    <span key={idx} className="mark-chip">
                                      {m.subject}: {m.score}
                                    </span>
                                  ))
                                ) : (
                                  <span className="muted-text">No marks</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td data-label="Enrolled">{formatDate(student.enrolledAt)}</td>
                          <td data-label="Status">
                            <button
                              type="button"
                              className={`status-badge ${
                                student.isActive ? 'status-active' : 'status-inactive'
                              }`}
                              onClick={() => handleToggleActive(student)}
                              disabled={togglingId === id}
                              title="Click to toggle active status"
                            >
                              {togglingId === id
                                ? 'Updating...'
                                : student.isActive
                                  ? 'Active'
                                  : 'Inactive'}
                            </button>
                          </td>
                          <td data-label="Actions" className="actions-col">
                            <div className="row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => handleOpenEdit(student)}
                                aria-label={`Edit ${student.name}`}
                                title="Edit student"
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn icon-btn-danger"
                                onClick={() => setStudentToDelete(student)}
                                aria-label={`Delete ${student.name}`}
                                title="Delete student"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pagination-bar">
                <span className="pagination-info">
                  Showing page <strong>{pagination.currentPage}</strong> of{' '}
                  <strong>{pagination.totalPages}</strong> ({pagination.totalCount} matching{' '}
                  {pagination.totalCount === 1 ? 'record' : 'records'})
                </span>

                <div className="pagination-buttons">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={pagination.currentPage <= 1}
                  >
                    <ChevronLeft size={16} />
                    Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    disabled={pagination.currentPage >= pagination.totalPages}
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      <StudentFormModal
        isOpen={formOpen}
        onClose={() => {
          if (!submittingForm) {
            setFormOpen(false);
            setEditingStudent(null);
          }
        }}
        onSubmit={handleFormSubmit}
        initialStudent={editingStudent}
        submitting={submittingForm}
      />

      <DeleteConfirmModal
        student={studentToDelete}
        onCancel={() => {
          if (!deleting) setStudentToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        deleting={deleting}
      />
    </div>
  );
};

export default DashboardPage;
