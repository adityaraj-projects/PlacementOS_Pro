import { useEffect, useState, useCallback, useMemo } from 'react'
import { useAuth } from '../hooks/useAuth'
import { Search, Plus, ExternalLink, Edit, Trash2, Code, FileText, AlertCircle, Copy, Check, Calendar } from 'lucide-react'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'
import { getLeetcodeProblems, addLeetcodeProblem, updateLeetcodeProblem, deleteLeetcodeProblem } from '../lib/api/leetcode'
import { awardXP } from '../lib/api/profile'
import { getLocalYYYYMMDD } from '../lib/supabaseClient'

const DIFFICULTIES = ['Easy', 'Medium', 'Hard']
const DIFFICULTY_COLORS = {
  Easy: 'var(--signal-teal, #2dd4bf)',
  Medium: 'var(--signal-amber, #fbbf24)',
  Hard: 'var(--signal-red, #f87171)',
}

const BLANK_FORM = {
  question_title: '',
  problem_number: '',
  problem_url: '',
  difficulty: 'Easy',
  solved_date: '',
  approach: '',
  code_solution: '',
  mistakes: '',
  notes: '',
  platform: 'LeetCode',
}

export default function LeetCodePage() {
  const { user } = useAuth()
  const [problems, setProblems] = useState([])
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(BLANK_FORM)
  const [expandedId, setExpandedId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!user) return
    const data = await getLeetcodeProblems(user.id)
    setProblems(Array.isArray(data) ? data : [])
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  const openNew = () => {
    setEditing(null)
    setForm({ ...BLANK_FORM, solved_date: getLocalYYYYMMDD() })
    setShowModal(true)
  }

  const openEdit = (prob, e) => {
    e.stopPropagation()
    setEditing(prob)
    setForm({
      question_title: prob.question_title || '',
      problem_number: prob.problem_number || '',
      problem_url: prob.problem_url || '',
      difficulty: prob.difficulty || 'Easy',
      solved_date: prob.solved_date || getLocalYYYYMMDD(),
      approach: prob.approach || '',
      code_solution: prob.code_solution || '',
      mistakes: prob.mistakes || '',
      notes: prob.notes || '',
      platform: prob.platform || 'LeetCode',
    })
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.question_title.trim()) return
    setSaving(true)
    try {
      if (editing) {
        const updated = await updateLeetcodeProblem(user.id, editing.id, form)
        setProblems((prev) => prev.map((p) => (p.id === editing.id ? updated : p)))
      } else {
        const created = await addLeetcodeProblem(user.id, form)
        setProblems((prev) => [created, ...prev])
        await awardXP(user.id, 25, 'LeetCode Problem Logged')
      }
      setShowModal(false)
    } catch (err) {
      console.error('Failed to save LeetCode problem:', err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id, e) => {
    e.stopPropagation()
    if (!window.confirm('Delete this LeetCode history record?')) return
    try {
      await deleteLeetcodeProblem(id)
      setProblems((prev) => prev.filter((p) => p.id !== id))
      if (expandedId === id) setExpandedId(null)
    } catch (err) {
      console.error('Delete LeetCode problem failed', err)
    }
  }

  const handleCopyCode = (id, code, e) => {
    e.stopPropagation()
    navigator.clipboard.writeText(code)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const filteredProblems = useMemo(() => {
    const query = search.toLowerCase().trim()
    if (!query) return problems

    return problems.filter((p) => {
      const title = (p.question_title || '').toLowerCase()
      const number = (p.problem_number || '').toLowerCase()
      const approach = (p.approach || '').toLowerCase()
      const mistakes = (p.mistakes || '').toLowerCase()
      const notes = (p.notes || '').toLowerCase()

      return (
        title.includes(query) ||
        number.includes(query) ||
        approach.includes(query) ||
        mistakes.includes(query) ||
        notes.includes(query)
      )
    })
  }, [problems, search])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">LeetCode History</h1>
          <p className="page-subtitle">
            Log and search your solved problems, algorithms, code solutions, and learnings.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={16} /> Log Problem
          </button>
        </div>
      </div>

      {/* Search Filter */}
      <div className="panel section-card" style={{ marginBottom: 20, padding: 12 }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: 12,
              color: 'var(--text-tertiary)',
            }}
          />
          <input
            type="text"
            className="input"
            placeholder="Search by problem title, number, approach, or notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              paddingLeft: 38,
              width: '100%',
              fontSize: 14,
            }}
          />
        </div>
      </div>

      {/* Problems Display */}
      {filteredProblems.length === 0 ? (
        <EmptyState
          icon={Code}
          title={search ? 'No matching problems found' : 'No LeetCode records yet'}
          copy={
            search
              ? 'Try adjusting your search criteria.'
              : 'Add your solved LeetCode problems to build a searchable record of your approaches and solutions.'
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredProblems.map((prob) => {
            const isExpanded = expandedId === prob.id
            const isCopied = copiedId === prob.id

            return (
              <div
                key={prob.id}
                className="panel section-card"
                style={{
                  cursor: 'pointer',
                  padding: 16,
                  transition: 'border-color 0.2s',
                  borderColor: isExpanded ? 'var(--border-active)' : 'var(--border-hairline)',
                }}
                onClick={() => setExpandedId(isExpanded ? null : prob.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13,
                        color: 'var(--text-tertiary)',
                        fontWeight: 600,
                      }}
                    >
                      {prob.problem_number ? `#${prob.problem_number}` : ''}
                    </span>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                      {prob.question_title}
                    </h3>
                    <span
                      className="tag"
                      style={{
                        background: `${DIFFICULTY_COLORS[prob.difficulty]}15`,
                        color: DIFFICULTY_COLORS[prob.difficulty],
                        border: `1px solid ${DIFFICULTY_COLORS[prob.difficulty]}30`,
                        fontSize: 11,
                        padding: '1px 6px',
                        borderRadius: 4,
                        fontWeight: 600,
                      }}
                    >
                      {prob.difficulty}
                    </span>
                    {prob.platform && (
                      <span className="tag tag-neutral" style={{ fontSize: 10 }}>
                        {prob.platform}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                    {prob.problem_url && (
                      <a
                        href={prob.problem_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="icon-btn"
                        title="Open problem link"
                        style={{ color: 'var(--signal-teal)' }}
                      >
                        <ExternalLink size={16} />
                      </a>
                    )}
                    <button className="icon-btn" onClick={(e) => openEdit(prob, e)} title="Edit record">
                      <Edit size={16} />
                    </button>
                    <button className="icon-btn" onClick={(e) => handleDelete(prob.id, e)} title="Delete record" style={{ color: 'var(--signal-red)' }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-tertiary)' }}>
                  <Calendar size={12} />
                  <span>Solved on {prob.solved_date || 'N/A'}</span>
                </div>

                {/* Expanded Details Panel */}
                {isExpanded && (
                  <div
                    style={{
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: '1px solid var(--border-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 16,
                      cursor: 'default',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Logic / Approach */}
                    {prob.approach && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <Brain size={14} style={{ color: 'var(--signal-amber)' }} />
                          <span className="label-eyebrow">Logic / Approach</span>
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0, whiteSpace: 'pre-wrap' }}>
                          {prob.approach}
                        </p>
                      </div>
                    )}

                    {/* Code Solution */}
                    {prob.code_solution && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Code size={14} style={{ color: 'var(--signal-teal)' }} />
                            <span className="label-eyebrow">Code Solution</span>
                          </div>
                          <button
                            className="btn btn-ghost"
                            onClick={(e) => handleCopyCode(prob.id, prob.code_solution, e)}
                            style={{ padding: '2px 8px', fontSize: 11, height: 24 }}
                          >
                            {isCopied ? <Check size={12} style={{ color: 'var(--signal-teal)' }} /> : <Copy size={12} />}
                            <span>{isCopied ? 'Copied!' : 'Copy Code'}</span>
                          </button>
                        </div>
                        <pre
                          style={{
                            background: 'var(--bg-base, #121214)',
                            padding: 12,
                            borderRadius: 6,
                            overflowX: 'auto',
                            margin: 0,
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <code
                            style={{
                              fontFamily: 'var(--font-mono, monospace)',
                              fontSize: 12.5,
                              color: 'var(--text-secondary)',
                              lineHeight: 1.5,
                            }}
                          >
                            {prob.code_solution}
                          </code>
                        </pre>
                      </div>
                    )}

                    {/* Mistakes / Common Pitfalls */}
                    {prob.mistakes && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <AlertCircle size={14} style={{ color: 'var(--signal-red)' }} />
                          <span className="label-eyebrow">Common Mistakes & Pitfalls</span>
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0, whiteSpace: 'pre-wrap' }}>
                          {prob.mistakes}
                        </p>
                      </div>
                    )}

                    {/* Notes */}
                    {prob.notes && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <FileText size={14} style={{ color: 'var(--text-tertiary)' }} />
                          <span className="label-eyebrow">Notes</span>
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0, whiteSpace: 'pre-wrap' }}>
                          {prob.notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <Modal
          title={editing ? 'Edit LeetCode Record' : 'Log Solved LeetCode Problem'}
          onClose={() => setShowModal(false)}
        >
          <form className="form-grid" onSubmit={handleSubmit} style={{ maxHeight: '75vh', overflowY: 'auto', paddingRight: 4 }}>
            <div className="form-row-2">
              <div>
                <label className="label-eyebrow">Problem Title *</label>
                <input
                  type="text"
                  className="input"
                  required
                  value={form.question_title}
                  onChange={(e) => setForm({ ...form, question_title: e.target.value })}
                  placeholder="e.g. Two Sum"
                />
              </div>
              <div>
                <label className="label-eyebrow">Problem Number</label>
                <input
                  type="text"
                  className="input"
                  value={form.problem_number}
                  onChange={(e) => setForm({ ...form, problem_number: e.target.value })}
                  placeholder="e.g. 1"
                />
              </div>
            </div>

            <div className="form-row-2">
              <div>
                <label className="label-eyebrow">Difficulty</label>
                <select
                  className="input select"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  style={{ cursor: 'pointer' }}
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-eyebrow">Solved Date</label>
                <input
                  type="date"
                  className="input"
                  value={form.solved_date}
                  onChange={(e) => setForm({ ...form, solved_date: e.target.value })}
                  style={{ colorScheme: 'dark' }}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div>
                <label className="label-eyebrow">Problem Link / URL</label>
                <input
                  type="url"
                  className="input"
                  value={form.problem_url}
                  onChange={(e) => setForm({ ...form, problem_url: e.target.value })}
                  placeholder="e.g. https://leetcode.com/problems/..."
                />
              </div>
              <div>
                <label className="label-eyebrow">Platform</label>
                <input
                  type="text"
                  className="input"
                  value={form.platform}
                  onChange={(e) => setForm({ ...form, platform: e.target.value })}
                  placeholder="e.g. LeetCode, CodeChef"
                />
              </div>
            </div>

            <div>
              <label className="label-eyebrow">Logic / Algorithm / Approach</label>
              <textarea
                className="input"
                rows={3}
                value={form.approach}
                onChange={(e) => setForm({ ...form, approach: e.target.value })}
                placeholder="Explain the strategy, time complexity, and data structures used..."
              />
            </div>

            <div>
              <label className="label-eyebrow">Code Solution</label>
              <textarea
                className="input"
                rows={5}
                value={form.code_solution}
                onChange={(e) => setForm({ ...form, code_solution: e.target.value })}
                placeholder="Paste your clean code solution here..."
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  fontSize: 12.5,
                }}
              />
            </div>

            <div className="form-row-2">
              <div>
                <label className="label-eyebrow">Common Pitfalls & Mistakes</label>
                <textarea
                  className="input"
                  rows={2}
                  value={form.mistakes}
                  onChange={(e) => setForm({ ...form, mistakes: e.target.value })}
                  placeholder="e.g. Edge cases like empty inputs, integer overflow..."
                />
              </div>
              <div>
                <label className="label-eyebrow">Additional Notes</label>
                <textarea
                  className="input"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Alternative solutions, optimizations to try later..."
                />
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button className="btn btn-ghost" type="button" onClick={() => setShowModal(false)} disabled={saving}>
                Cancel
              </button>
              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Record'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
