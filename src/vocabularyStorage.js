const WORDS_KEY = 'kotoba-typing-words-v1'
const PROGRESS_KEY = 'kotoba-typing-progress-v1'
const SETTINGS_KEY = 'kotoba-typing-settings-v1'
const REMOTE_CACHE_KEY = 'kotoba-typing-remote-v1'
const PLAYLISTS_KEY = 'kotoba-typing-playlists-v1'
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
    {
      ...word,
      ...(word.id?.startsWith('remote-') && !word.meaning_language ? { meaning_language: 'en', type: 'Chưa phân loại' } : {}),
      _userEdited: true,
      _cloudSynced: false,
    },
  ]))
  const identities = new Set()
  const savedWordsWithoutDuplicates = [...wordsById.values()].filter((word) => {
    const identity = wordIdentity(word)
    if (identities.has(identity)) return false
    identities.add(identity)
    return true
  })
  return savedWordsWithoutDuplicates
}

export function saveWords(words) {
  write(WORDS_KEY, words.filter(isLocallySavedWord))
}

function isLocallySavedWord(word) {
  if (word._cloudSynced) return false
  if (word._seed) return Boolean(word._userEdited)
  if (IMPORTED_DATA_ID_PREFIXES.some((prefix) => word.id?.startsWith(prefix))) {
    return Boolean(word._userEdited)
  }
  return true
}

export function wordsForCloud(words) {
  return words.filter((word) => {
    if (word._cloudSynced) return false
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

export function loadPlaylists() {
  const saved = read(PLAYLISTS_KEY, [])
  return Array.isArray(saved)
    ? saved.filter((playlist) => playlist && typeof playlist.id === 'string' && Array.isArray(playlist.wordIds))
    : []
}

export function savePlaylists(playlists) {
  write(PLAYLISTS_KEY, playlists.slice(0, 20))
}

export function loadRemoteCache() {
  return read(REMOTE_CACHE_KEY, [])
}

export function saveRemoteCache(words) {
  write(REMOTE_CACHE_KEY, words)
}

export function exportBackup(words, progress) {
  const exportedWords = words.map(({ _cloudSynced, _cloudUpdatedAt, _seed, ...word }) => word)
  return {
    app: 'Kotoba Typing',
    version: 1,
    exportedAt: new Date().toISOString(),
    words: exportedWords,
    progress,
  }
}

export function importBackup(data) {
  const words = Array.isArray(data) ? data : data?.words
  if (!Array.isArray(words)) throw new Error('Tệp JSON cần chứa mảng words hoặc một mảng từ vựng.')
  return words
}
