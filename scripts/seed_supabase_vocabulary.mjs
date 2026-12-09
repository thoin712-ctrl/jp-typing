import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const replaceExisting = process.argv.includes('--replace-existing')
const dryRun = process.argv.includes('--dry-run')
const supabaseUrl = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!dryRun && (!supabaseUrl || !serviceRoleKey)) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the shell before importing.')
}

function readJson(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8').then((text) => JSON.parse(text))
}

function normalizeJlptWord(word) {
  return {
    id: word.id,
    kanji: word.term,
    kana: word.reading,
    romaji: word.romaji,
    meaning: word.meaning_vi,
    meaning_en: word.meaning,
    meaning_language: 'vi',
    hanviet: word.hanviet,
    level: word.level,
    type: word.pos,
    pos_codes: word.pos_codes,
    examples: word.examples,
    jmdict_id: word.jmdict_id,
    source_url: word.source_url,
    source_license: word.source_license,
  }
}

function identity(word) {
  if (word.category === 'phrase' || word.type === 'Cụm từ') {
    return `phrase\u0000${word.kanji || word.kana}\u0000${word.kana}\u0000${word.level}`
  }
  if (word.category === 'kanji' || word.type === 'Kanji') {
    return `kanji\u0000${word.kanji}\u0000${word.level}`
  }
  if (word.category === 'grammar' || word.type === 'Ngữ pháp') {
    return `grammar\u0000${word.id || word.kanji}\u0000${word.level}`
  }
  return `vocabulary\u0000${word.kanji}\u0000${word.kana}\u0000${word.level}`
}

async function buildVocabulary() {
  const [jlpt, study, ungraded] = await Promise.all([
    readJson('database/vocabulary.full.json'),
    readJson('public/data/study.full.json'),
    readJson('public/data/vocabulary.ungraded.json'),
  ])
  const wordsById = new Map(jlpt.words.map((word) => {
    const normalized = normalizeJlptWord(word)
    return [normalized.id, normalized]
  }))
  const identities = new Set([...wordsById.values()].map(identity))

  for (const item of study.items) {
    const word = { ...item, meaning_en: item.meaning_en || '' }
    if (wordsById.has(word.id)) {
      wordsById.set(word.id, { ...wordsById.get(word.id), ...word })
      continue
    }
    const key = identity(word)
    if (identities.has(key)) continue
    wordsById.set(word.id, word)
    identities.add(key)
  }

  const ungradedIdentities = new Set([...wordsById.values()].map((word) => (
    word.category === 'phrase' || word.type === 'Cụm từ'
      ? identity(word)
      : `${word.kanji || word.kana}\u0000${word.kana}`
  )))
  for (const entry of ungraded.words) {
    const word = entry.pos_codes?.includes('exp')
      ? { ...entry, category: 'phrase', type: 'Cụm từ' }
      : entry
    if (wordsById.has(word.id)) continue
    const key = word.category === 'phrase' || word.type === 'Cụm từ'
      ? identity(word)
      : `${word.kanji || word.kana}\u0000${word.kana}`
    if (ungradedIdentities.has(key)) continue
    wordsById.set(word.id, word)
    ungradedIdentities.add(key)
  }

  return [...wordsById.values()]
}

async function main() {
  const words = await buildVocabulary()
  if (dryRun) {
    const categories = words.reduce((counts, word) => {
      const category = word.category || word.type || 'Chưa phân loại'
      counts[category] = (counts[category] || 0) + 1
      return counts
    }, {})
    console.log(`Validated ${words.length} records:`, categories)
    return
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const rows = words.map((word) => ({
    id: word.id,
    word,
    updated_at: new Date().toISOString(),
  }))

  for (let from = 0; from < rows.length; from += 200) {
    const { error } = await client
      .from('kotoba_vocabulary')
      .upsert(rows.slice(from, from + 200), {
        onConflict: 'id',
        ignoreDuplicates: !replaceExisting,
      })
    if (error) throw error
    console.log(`Imported ${Math.min(from + 200, rows.length)} / ${rows.length}`)
  }

  console.log(`Finished importing ${rows.length} vocabulary records${replaceExisting ? ' (existing records replaced)' : ' (existing records preserved)'}.`)
}

main().catch((error) => {
  console.error('Supabase vocabulary import failed:', error)
  process.exitCode = 1
})
