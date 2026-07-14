import { supabase, getAuthenticatedUserId } from '../supabaseClient'
import { offlineDb } from '../offlineDb'

export async function getLeetcodeProblems(userId) {
  return offlineDb.get(
    'leetcode_problems',
    userId,
    async () => {
      const { data, error } = await supabase
        .from('leetcode_problems')
        .select('*')
        .eq('user_id', userId)
        .order('solved_date', { ascending: false })
      if (error) throw error
      return data
    }
  )
}

export async function addLeetcodeProblem(userId, problem) {
  return offlineDb.save(
    'leetcode_problems',
    userId,
    problem,
    async (item) => {
      const { id, created_at, updated_at, ...payload } = item
      const { data, error } = await supabase
        .from('leetcode_problems')
        .insert({ ...payload, user_id: userId })
        .select()
        .single()
      if (error) throw error
      return data
    }
  )
}

export async function updateLeetcodeProblem(userId, id, updates) {
  return offlineDb.save(
    'leetcode_problems',
    userId,
    { id, ...updates },
    async (item) => {
      // Strip created_at and updated_at if they were on the object
      const { created_at, updated_at, ...payload } = item
      const { data, error } = await supabase
        .from('leetcode_problems')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    }
  )
}

export async function deleteLeetcodeProblem(id) {
  const userId = await getAuthenticatedUserId()
  return offlineDb.delete(
    'leetcode_problems',
    userId,
    id,
    async () => {
      const { error } = await supabase.from('leetcode_problems').delete().eq('id', id)
      if (error) throw error
    }
  )
}
