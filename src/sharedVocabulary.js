import { supabaseClient } from './supabaseClient'

const PAGE_SIZE = 1000
const PAGE_CONCURRENCY = 4
const WRITE_BATCH_SIZE = 200

function sharedWordFromRow(row) {
  return {
    ...row.word,
    _cloudSynced: true,
    _cloudUpdatedAt: row.updated_at,
  }
}

export async function fetchSharedVocabulary(levels) {
  if (!supabaseClient) throw new Error('Chưa cấu hình kết nối Supabase.')
  if (!levels.length) return []

  const { count, error: countError } = await supabaseClient
    .from('kotoba_vocabulary')
    .select('id', { count: 'exact', head: true })
    .in('word->>level', levels)
  if (countError) throw countError
  if (count === null) throw new Error('Không xác định được số mục trong kho Supabase.')

  const words = []
  for (let batchStart = 0; batchStart < count; batchStart += PAGE_SIZE * PAGE_CONCURRENCY) {
    const offsets = Array.from(
      { length: Math.min(PAGE_CONCURRENCY, Math.ceil((count - batchStart) / PAGE_SIZE)) },
      (_, index) => batchStart + index * PAGE_SIZE,
    )
    const pages = await Promise.all(offsets.map(async (from) => {
      const { data, error } = await supabaseClient
        .from('kotoba_vocabulary')
        .select('word, updated_at')
        .in('word->>level', levels)
        .order('id')
        .range(from, from + PAGE_SIZE - 1)

      if (error) throw error
      return data.map(sharedWordFromRow)
    }))
    words.push(...pages.flat())
  }
  return words
}

export async function fetchSharedVocabularyByIds(ids) {
  if (!supabaseClient) throw new Error('Chưa cấu hình kết nối Supabase.')

  const words = []
  for (let offset = 0; offset < ids.length; offset += WRITE_BATCH_SIZE * PAGE_CONCURRENCY) {
    const batches = Array.from(
      { length: Math.min(PAGE_CONCURRENCY, Math.ceil((ids.length - offset) / WRITE_BATCH_SIZE)) },
      (_, index) => ids.slice(offset + index * WRITE_BATCH_SIZE, offset + (index + 1) * WRITE_BATCH_SIZE),
    )
    const pages = await Promise.all(batches.map(async (batch) => {
      const { data, error } = await supabaseClient
        .from('kotoba_vocabulary')
        .select('word, updated_at')
        .in('id', batch)

      if (error) throw error
      return data.map(sharedWordFromRow)
    }))
    words.push(...pages.flat())
  }
  return words
}

export async function saveSharedVocabulary(words, userId) {
  if (!supabaseClient || !userId) throw new Error('Cần đăng nhập để sửa kho từ dùng chung.')

  const updatedAt = new Date().toISOString()
  const rows = words.map((word) => {
    const { _cloudSynced, _cloudUpdatedAt, ...sharedWord } = word
    return {
      id: word.id,
      word: sharedWord,
      updated_at: word._editedAt || updatedAt,
      updated_by: userId,
    }
  })

  for (let from = 0; from < rows.length; from += WRITE_BATCH_SIZE) {
    const { error } = await supabaseClient
      .from('kotoba_vocabulary')
      .upsert(rows.slice(from, from + WRITE_BATCH_SIZE), { onConflict: 'id' })
    if (error) throw error
  }
}
