import { useEffect, useState, useCallback } from 'react'
import { FileText, Code2, Image as ImageIcon, FileSpreadsheet, Trash2, Download } from 'lucide-react'
import Modal from '../ui/Modal'
import EmptyState from '../ui/EmptyState'
import { useAuth } from '../../hooks/useAuth'
import {
  RESOURCE_KINDS, getSkillResources, addTextResource, uploadFileResource,
  getSignedFileUrl, deleteSkillResource,
} from '../../lib/api/skillResources'

const KIND_ICON = { syllabus: FileText, notes: FileText, code: Code2, image: ImageIcon, pdf: FileSpreadsheet }

// One modal covers all resource kinds for a single language/subject — the
// tabs just filter the same already-loaded list, so switching kinds never
// re-fetches.
export default function SkillResourcesModal({ skillType, skillId, skillName, onClose }) {
  const { user } = useAuth()
  const userId = user?.id

  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)
  const [kind, setKind] = useState('syllabus')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [codeLanguage, setCodeLanguage] = useState('')
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // Bumped whenever the file input needs to be blanked (after a successful
  // add, or when switching kinds) — a plain setFile(null) doesn't clear the
  // native <input type="file">'s displayed value, so re-picking the same
  // file wouldn't fire onChange again.
  const [fileInputKey, setFileInputKey] = useState(0)

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    try {
      const list = await getSkillResources(userId, skillType, skillId)
      setResources(list)
    } finally {
      setLoading(false)
    }
  }, [userId, skillType, skillId])

  useEffect(() => { load() }, [load])

  const meta = RESOURCE_KINDS[kind]
  const kindResources = resources.filter((r) => r.kind === kind)

  const resetForm = () => { setTitle(''); setContent(''); setCodeLanguage(''); setFile(null); setError(''); setFileInputKey((k) => k + 1) }

  const handleAdd = async () => {
    if (!userId) return
    setError('')
    try {
      setSaving(true)
      if (meta.isFile) {
        if (!file) { setError('Choose a file first.'); return }
        const created = await uploadFileResource(userId, { skillType, skillId, kind, title, file })
        setResources((prev) => [created, ...prev])
      } else {
        if (!content.trim()) { setError('Add some content first.'); return }
        const created = await addTextResource(userId, { skillType, skillId, kind, title, content, codeLanguage })
        setResources((prev) => [created, ...prev])
      }
      resetForm()
    } catch (err) {
      console.error('Add skill resource failed', err)
      setError(err?.message || 'Failed to save. Check console for details.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (resource) => {
    if (!userId) return
    if (!confirm(`Delete "${resource.title || meta.label}"? This can't be undone.`)) return
    await deleteSkillResource(userId, resource)
    setResources((prev) => prev.filter((r) => r.id !== resource.id))
  }

  const handleOpenFile = async (resource) => {
    try {
      const url = await getSignedFileUrl(resource.file_url)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      console.error('Failed to open file', err)
      alert('Could not open file. Check console for details.')
    }
  }

  const addLabel = meta.label.endsWith('s') ? meta.label.slice(0, -1) : meta.label

  return (
    <Modal title={`Resources — ${skillName}`} onClose={onClose}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {Object.entries(RESOURCE_KINDS).map(([key, m]) => {
          const Icon = KIND_ICON[key]
          return (
            <button
              key={key}
              type="button"
              className={`btn ${kind === key ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => { setKind(key); resetForm() }}
            >
              <Icon size={14} /> {m.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <p className="page-subtitle">Loading…</p>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, maxHeight: 280, overflowY: 'auto' }}>
            {kindResources.length === 0 ? (
              <EmptyState title={`No ${meta.label.toLowerCase()} yet`} copy={`Add your first ${meta.label.toLowerCase()} for ${skillName} below.`} />
            ) : (
              kindResources.map((r) => (
                <div key={r.id} className="list-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexDirection: 'column' }}>
                  <div style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10 }}>
                    <div style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{r.title || r.file_name || meta.label}</div>
                    {meta.isFile && (
                      <button className="btn btn-ghost" onClick={() => handleOpenFile(r)}><Download size={14} /> Open</button>
                    )}
                    <button className="icon-btn" onClick={() => handleDelete(r)} aria-label="Delete"><Trash2 size={14} /></button>
                  </div>
                  {!meta.isFile && r.content && (
                    <pre style={{ width: '100%', fontSize: 12.5, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)', margin: 0 }}>
                      {r.content}
                    </pre>
                  )}
                  {r.code_language && <span className="tag tag-neutral">{r.code_language}</span>}
                </div>
              ))
            )}
          </div>

          <div className="panel section-card" style={{ padding: 14 }}>
            <label className="label-eyebrow">Title (optional)</label>
            <input className="input" style={{ marginTop: 6, marginBottom: 10 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`e.g. ${skillName} — Unit 1`} />

            {meta.isFile ? (
              <>
                <label className="label-eyebrow">{kind === 'pdf' ? 'Choose a PDF' : 'Choose an image'}</label>
                <input
                  key={fileInputKey}
                  className="input" style={{ marginTop: 6 }} type="file"
                  accept={kind === 'pdf' ? 'application/pdf' : 'image/*'}
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </>
            ) : (
              <>
                {kind === 'code' && (
                  <>
                    <label className="label-eyebrow">Language</label>
                    <input className="input" style={{ marginTop: 6, marginBottom: 10 }} value={codeLanguage} onChange={(e) => setCodeLanguage(e.target.value)} placeholder="e.g. Python" />
                  </>
                )}
                <label className="label-eyebrow">{kind === 'syllabus' ? 'Syllabus text' : kind === 'notes' ? 'Notes' : 'Code'}</label>
                <textarea
                  className="input" style={{ marginTop: 6, fontFamily: kind === 'code' ? 'monospace' : 'inherit' }}
                  rows={kind === 'code' ? 8 : 5}
                  value={content} onChange={(e) => setContent(e.target.value)}
                  placeholder={kind === 'syllabus' ? 'Paste or type the syllabus…' : kind === 'notes' ? 'Write your notes…' : 'Paste your practical code…'}
                />
              </>
            )}

            {error && <p style={{ color: 'var(--signal-red)', fontSize: 12.5, marginTop: 8 }}>{error}</p>}
            <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={handleAdd} disabled={saving || !userId}>
              {saving ? 'Saving…' : `Add ${addLabel}`}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
