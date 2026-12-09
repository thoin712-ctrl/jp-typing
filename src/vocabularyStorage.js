import { seedWords } from './data/seed'

const WORDS_KEY = 'kotoba-typing-words-v1'
const PROGRESS_KEY = 'kotoba-typing-progress-v1'
const SETTINGS_KEY = 'kotoba-typing-settings-v1'
const REMOTE_CACHE_KEY = 'kotoba-typing-remote-v1'
const BUILT_IN_WORD_IDS = new Set(seedWords.map((word) => word.id))
const BUILT_IN_WORDS_BY_ID = new Map(seedWords.map((word) => [word.id, word]))
const IMPORTED_DATA_ID_PREFIXES = ['kanji-', 'grammar-', 'csv-vocab-n3-', 'phrase-user-', 'jmdict-common-']

export function wordIdentity(word) {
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

function read(key, fallback) {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch (error) {
    console.error(`Không thể đọc dữ liệu ${key} từ localStorage.`, error)
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.error(`Không thể lưu dữ liệu ${key} vào localStorage.`, error)
    throw new Error('Bộ nhớ trình duyệt đã đầy hoặc không khả dụng. Hãy xuất dữ liệu để sao lưu.')
  }
}

export function loadWords() {
  const saved = read(WORDS_KEY, null)
  const savedWords = Array.isArray(saved) ? saved : []
  const wordsById = new Map(savedWords.map((word) => [
    word.id,
    word.id?.startsWith('remote-') && !word.meaning_language
      ? { ...word, meaning_language: 'en', type: 'Chưa phân loại' }
      : word,
  ]))
  for (const word of seedWords) {
    const savedWord = wordsById.get(word.id)
    wordsById.set(word.id, savedWord ? { ...word, ...savedWord } : word)
  }
  const loadedSeedWords = seedWords.map((word) => wordsById.get(word.id))
  const seedIds = new Set(seedWords.map((word) => word.id))
  const identities = new Set(loadedSeedWords.map(wordIdentity))
  const additionalWords = [...wordsById.values()].filter((word) => {
    const identity = wordIdentity(word)
    if (seedIds.has(word.id) || identities.has(identity)) return false
    identities.add(identity)
    return true
  })
  return [...loadedSeedWords, ...additionalWords]
}

export function saveWords(words) {
  write(WORDS_KEY, words.filter(isLocallySavedWord))
}

function isLocallySavedWord(word) {
  if (BUILT_IN_WORD_IDS.has(word.id)) {
    return JSON.stringify(word) !== JSON.stringify(BUILT_IN_WORDS_BY_ID.get(word.id))
  }
  if (IMPORTED_DATA_ID_PREFIXES.some((prefix) => word.id?.startsWith(prefix))) {
    return Boolean(word._userEdited)
  }
  return true
}

export function wordsForCloud(words) {
  return words.filter((word) => {
    if (word.id?.startsWith('remote-')) return Boolean(word._userEdited)
    return isLocallySavedWord(word)
  })
}

export function clearUserData() {
  localStorage.removeItem(WORDS_KEY)
  localStorage.removeItem(PROGRESS_KEY)
  localStorage.removeItem(SETTINGS_KEY)
}

export function loadProgress() {
  return read(PROGRESS_KEY, {})
}

export function saveProgress(progress) {
  write(PROGRESS_KEY, progress)
}

export function loadSettings() {
  return read(SETTINGS_KEY, null)
}

export function saveSettings(settings) {
  write(SETTINGS_KEY, settings)
}

export function loadRemoteCache() {
  return read(REMOTE_CACHE_KEY, [])
}

export function saveRemoteCache(words) {
  write(REMOTE_CACHE_KEY, words)
}

export function exportBackup(words, progress) {
  return {
    app: 'Kotoba Typing',
    version: 1,
    exportedAt: new Date().toISOString(),
    words,
    progress,
  }
}

export function importBackup(data) {
  const words = Array.isArray(data) ? data : data?.words
  if (!Array.isArray(words)) throw new Error('Tệp JSON cần chứa mảng words hoặc một mảng từ vựng.')
  return words
}
