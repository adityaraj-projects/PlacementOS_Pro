import { supabase } from '../supabaseClient'
import { offlineDb } from '../offlineDb'

export const RESOURCE_KINDS = {
  syllabus: { label: 'Syllabus', isFile: false },
  notes: { label: 'Notes', isFile: false },
  code: { label: 'Practical Code', isFile: false },
  image: { label: 'Images', isFile: true },
  pdf: { label: 'PDFs', isFile: true },
}

const BUCKET = 'skill-resources'

// A resource always belongs to one tracker row — a language or a subject.
// This composite key is how we scope everything below (list/add/delete).
const cacheKeyFor = (skillType, skillId) => `${skillType}:${skillId}`

// offlineDb's local cache is keyed per-table/user (not per-skill). Fetching
// only one skill's rows and writing that subset back would silently drop
// every other skill's cached resources on the next offline read, so we
// always fetch/cache the user's *entire* resource set here and filter to
// the requested skill in memory instead of scoping the Supabase query.
export async function getAllSkillResources(userId) {
  return offlineDb.get(
    'skill_resources',
    userId,
    async () => {
      const { data, error } = await supabase
        .from('skill_resources')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    }
  )
}

export async function getSkillResources(userId, skillType, skillId) {
  const all = await getAllSkillResources(userId)
  return (all || []).filter((r) => r.skill_type === skillType && r.skill_id === skillId)
}

// Removes every resource (and any uploaded files) belonging to a
// language/subject — call this before/alongside deleting the tracker row
// itself so resources never become orphaned and unreachable from the UI.
export async function deleteAllSkillResourcesFor(userId, skillType, skillId) {
  const resources = await getSkillResources(userId, skillType, skillId)
  await Promise.all(resources.map((r) => deleteSkillResource(userId, r)))
}

export async function addTextResource(userId, { skillType, skillId, kind, title, content, codeLanguage }) {
  const item = { skill_type: skillType, skill_id: skillId, kind, title: title || '', content: content || '', code_language: codeLanguage || null }
  return offlineDb.save(
    'skill_resources',
    userId,
    item,
    async (it) => {
      const payload = {
        user_id: userId,
        skill_type: it.skill_type,
        skill_id: it.skill_id,
        kind: it.kind,
        title: it.title,
        content: it.content,
        code_language: it.code_language,
        updated_at: new Date().toISOString(),
      }
      const { data, error } = await supabase.from('skill_resources').insert(payload).select().single()
      if (error) throw error
      return data
    }
  )
}

export async function uploadFileResource(userId, { skillType, skillId, kind, title, file }) {
  if (!file) throw new Error('No file provided')
  const path = `${userId}/${skillType}/${skillId}/${Date.now()}_${file.name}`
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file)
  if (uploadError) throw uploadError

  const item = { skill_type: skillType, skill_id: skillId, kind, title: title || file.name, file_url: path, file_name: file.name }
  try {
    return await offlineDb.save(
      'skill_resources',
      userId,
      item,
      async (it) => {
        const payload = {
          user_id: userId,
          skill_type: it.skill_type,
          skill_id: it.skill_id,
          kind: it.kind,
          title: it.title,
          file_url: it.file_url,
          file_name: it.file_name,
          updated_at: new Date().toISOString(),
        }
        const { data, error } = await supabase.from('skill_resources').insert(payload).select().single()
        if (error) throw error
        return data
      }
    )
  } catch (err) {
    // Row insert failed outright (not just offline-queued) — remove the
    // just-uploaded file so it doesn't become an orphaned, invisible object
    // in storage that the user can never see or delete.
    await supabase.storage.from(BUCKET).remove([path]).catch(() => {})
    throw err
  }
}

// Signed URLs expire, so always fetch one fresh right before opening/
// downloading a file rather than caching it alongside the resource row.
export async function getSignedFileUrl(filePath, expiresInSeconds = 300) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(filePath, expiresInSeconds)
  if (error) throw error
  return data.signedUrl
}

export async function updateTextResource(userId, id, updates) {
  return offlineDb.save(
    'skill_resources',
    userId,
    { id, ...updates },
    async () => {
      const { data, error } = await supabase
        .from('skill_resources')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    }
  )
}

export async function deleteSkillResource(userId, resource) {
  return offlineDb.delete(
    'skill_resources',
    userId,
    resource.id,
    async () => {
      if (resource.file_url) {
        // Best-effort cleanup — if the storage delete fails we still want
        // the resource row removed rather than leaving a broken/orphaned
        // reference the user can no longer see or retry deleting.
        await supabase.storage.from(BUCKET).remove([resource.file_url]).catch(() => {})
      }
      const { error } = await supabase.from('skill_resources').delete().eq('id', resource.id)
      if (error) throw error
    }
  )
}
