import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, Clock3, Cloud, Command, Database, Keyboard, RotateCcw, Settings2, Sparkles } from 'lucide-react'
import WordDisplay from './components/WordDisplay.jsx'
import TypingEngine from './components/TypingEngine.jsx'
import SettingsBar from './components/SettingsBar.jsx'
import DatabaseModal from './components/DatabaseModal.jsx'
import StatsModal from './components/StatsModal.jsx'
import SyncModal from './components/SyncModal.jsx'
import PracticeControls from './components/PracticeControls.jsx'
import AlphabetTab from './components/AlphabetTab.jsx'
import { clearUserData, loadPlaylists, loadProgress, loadRemoteCache, loadSettings, loadWords, savePlaylists, saveProgress, saveSettings, saveWords, wordIdentity } from './vocabularyStorage'
import { loadSeedWords, posToType } from './data/seed.js'
import { primaryReading } from './romajiConverter'
import useCloudSync from './useCloudSync'
import { fetchSharedVocabulary } from './sharedVocabulary'
import { supabaseConfigured } from './supabaseClient'

const defaultSettings = {
  version: 3,
  levels: ['N5', 'N4', 'N3', 'N2', 'N1', 'Ungraded', 'Custom'],
  type: 'Tất cả',
  mode: 'reading',
  theme: 'dark',
  visibility: { kanji: true, kana: true, romaji: false, meaning: false, hanviet: true, english: false },
}
const typeMap = { 'Từ vựng': 'Từ vựng', Kanji: 'Kanji', 'Ngữ pháp': 'Ngữ pháp', 'Cụm từ': 'Cụm từ', 'Từ láy': 'Từ láy', 'Phó từ': 'Phó từ', 'Trợ từ': 'Trợ từ', 'Động từ': 'Động từ', 'Tính từ': 'Tính từ', 'Danh từ': 'Danh từ', 'Liên từ': 'Liên từ', 'Từ loại khác': 'Từ loại khác' }

function getInitialSettings() {
  const saved = loadSettings()
  const settings = { ...defaultSettings, ...saved, visibility: { ...defaultSettings.visibility, ...(saved?.visibility || {}) } }
  if (!saved?.version) settings.visibility.kana = true
  if ((saved?.version || 0) < defaultSettings.version) {
    const levels = Array.isArray(saved?.levels) ? saved.levels : defaultSettings.levels
    settings.levels = [...new Set([...levels, 'Ungraded'])]
  }
  settings.version = defaultSettings.version
  return settings
}

function weightedChoice(words, progress, previousId) {
  if (words.length <= 1) return words[0]
  const candidates = words.filter((word) => word.id !== previousId)
  const weighted = candidates.map((word) => {
    const stats = progress[word.id] || {}
    const attempts = (stats.correct || 0) + (stats.wrong || 0)
    const errorRate = attempts ? (stats.wrong || 0) / attempts : 0
    const streak = stats.streak || 0
    const weight = Math.max(0.25, 1 + (stats.wrong || 0) * 0.6 + errorRate * 3 - streak * 0.8)
    return { word, weight }
  })
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0)
  let choice = Math.random() * total
  for (const entry of weighted) {
    choice -= entry.weight
    if (choice <= 0) return entry.word
  }
  return weighted[0].word
}

function shuffled(words) {
  const result = [...words]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function mergeSharedWords(localWords, cloudWords) {
  const merged = new Map(cloudWords.map((word) => [word.id, word]))
  for (const localWord of localWords) {
    const sharedWord = merged.get(localWord.id)
    if (!sharedWord) {
      merged.set(localWord.id, localWord)
      continue
    }
    const localTime = Date.parse(localWord._editedAt || '') || 0
    const sharedTime = Date.parse(sharedWord._editedAt || sharedWord._cloudUpdatedAt || '') || 0
    if (localWord._userEdited && localTime > sharedTime) merged.set(localWord.id, localWord)
  }
  return [...merged.values()]
}

export default function App() {
  const [words, setWords] = useState(loadWords)
  const [progress, setProgress] = useState(loadProgress)
  const [settings, setSettings] = useState(getInitialSettings)
  const [current, setCurrent] = useState(null)
  const [input, setInput] = useState('')
  const [feedback, setFeedback] = useState('')
  const [modal, setModal] = useState('')
  const [toast, setToast] = useState('')
  const [remoteStatus, setRemoteStatus] = useState('idle')
  const [ungradedStatus, setUngradedStatus] = useState('idle')
  const [reviewWordIds, setReviewWordIds] = useState(null)
  const [reviewMode, setReviewMode] = useState('')
  const [practiceRun, setPracticeRun] = useState(null)
  const [savedPlaylists, setSavedPlaylists] = useState(loadPlaylists)
  const [latestPlaylistId, setLatestPlaylistId] = useState('')
  const [autoplay, setAutoplay] = useState({ status: 'stopped', order: [], index: 0, repeat: true, awaitingAdvance: false })
  const [activeTab, setActiveTab] = useState('practice')
  const [sharedVocabularyStatus, setSharedVocabularyStatus] = useState(supabaseConfigured ? 'loading' : 'local')
  const [session, setSession] = useState({ startedAt: Date.now(), seconds: 0, correct: 0, characters: 0 })
  const [focusSignal, setFocusSignal] = useState(0)
  const initialized = useRef(false)
  const repeatQueue = useRef([])
  const ungradedLoad = useRef(null)
  const autoplayRef = useRef(autoplay)
  const autoplayTimer = useRef(null)
  const wordsByIdMap = useMemo(() => new Map(words.map((word) => [word.id, word])), [words])
  const wordsById = useRef(wordsByIdMap)
  wordsById.current = wordsByIdMap

  const reviewWordIdSet = useMemo(() => reviewWordIds ? new Set(reviewWordIds) : null, [reviewWordIds])
  const eligibleWords = useMemo(() => reviewWordIdSet
    ? words.filter((word) => reviewWordIdSet.has(word.id))
    : words.filter((word) => {
      const matchesType = settings.type === 'Tất cả'
        || (settings.type === 'Từ vựng'
          && word.category !== 'kanji'
          && word.category !== 'grammar'
          && word.category !== 'phrase'
          && word.type !== 'Kanji'
          && word.type !== 'Ngữ pháp'
          && word.type !== 'Cụm từ')
        || word.type === typeMap[settings.type]
      return settings.levels.includes(word.level) && matchesType
    }),
  [words, settings.levels, settings.type, reviewWordIdSet])
  const nextWord = useCallback((previousId, currentWords = eligibleWords, currentProgress = progress) => {
    if (!currentWords.length) { setCurrent(null); return }
    const dueIndex = repeatQueue.current.findIndex((entry) => entry.wait <= 0)
    if (dueIndex !== -1) {
      const [due] = repeatQueue.current.splice(dueIndex, 1)
      const repeated = currentWords.find((word) => word.id === due.id)
      if (repeated) {
        setCurrent(repeated)
        return
      }
    }
    repeatQueue.current = repeatQueue.current.map((entry) => ({ ...entry, wait: Math.max(0, entry.wait - 1) }))
    setCurrent(weightedChoice(currentWords, currentProgress, previousId))
  }, [eligibleWords, progress])

  useEffect(() => {
    if (practiceRun) return
    if (!eligibleWords.length) {
      setCurrent(null)
      setInput('')
      setFeedback('')
    } else if (!initialized.current || !current || !eligibleWords.some((word) => word.id === current.id)) {
      initialized.current = true
      setCurrent(weightedChoice(eligibleWords, progress, null))
      setInput('')
      setFeedback('')
    }
  }, [eligibleWords, current, progress, practiceRun])

  useEffect(() => {
    if (!current) return
    const latest = wordsByIdMap.get(current.id)
    if (latest && latest !== current) setCurrent(latest)
  }, [wordsByIdMap, current])

  useEffect(() => { saveWords(words) }, [words])
  useEffect(() => { saveProgress(progress) }, [progress])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])
  useEffect(() => {
    const timer = window.setInterval(() => setSession((value) => ({ ...value, seconds: Math.floor((Date.now() - value.startedAt) / 1000) })), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const showToast = useCallback((message) => setToast(message), [])

  useEffect(() => {
    if (!supabaseConfigured) return undefined
    let active = true
    fetchSharedVocabulary().then((sharedWords) => {
      if (!sharedWords.length) throw new Error('Bảng kotoba_vocabulary đang trống. Hãy nạp dữ liệu kho học tập trước.')
      if (!active) return
      setWords((localWords) => mergeSharedWords(localWords, sharedWords))
      setSharedVocabularyStatus('loaded')
    }).catch((error) => {
      console.error('Không thể tải kho học tập từ Supabase.', error)
      if (!active) return
      setSharedVocabularyStatus('fallback')
      showToast('Không tải được kho Supabase; đang dùng dữ liệu dự phòng trên ứng dụng.')
    })
    return () => { active = false }
  }, [showToast])

  useEffect(() => {
    if (sharedVocabularyStatus === 'loading' || sharedVocabularyStatus === 'loaded') return undefined
    let active = true
    loadSeedWords().then((seedWords) => {
      if (!active) return
      setWords((localWords) => mergeSharedWords(localWords, seedWords))
    }).catch((error) => {
      console.error('Không thể tải bộ từ vựng dự phòng.', error)
      if (active) showToast('Không tải được dữ liệu từ vựng dự phòng.')
    })
    return () => { active = false }
  }, [sharedVocabularyStatus, showToast])

  useEffect(() => () => {
    if (autoplayTimer.current) window.clearTimeout(autoplayTimer.current)
    window.speechSynthesis?.cancel()
  }, [])

  const handleSignedOut = useCallback(() => {
    clearUserData()
    setProgress({})
    setSettings(getInitialSettings())
  }, [])
  const cloudSync = useCloudSync({ words, progress, setWords, setProgress, onSignedOut: handleSignedOut })
  const updateSettings = (key, value) => setSettings((currentSettings) => ({
    ...currentSettings,
    [key]: typeof value === 'function' ? value(currentSettings[key]) : value,
  }))

  function speak() {
    if (!current || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(current.readings?.[0] || primaryReading(current.kana))
    utterance.lang = 'ja-JP'
    utterance.rate = 0.88
    window.speechSynthesis.speak(utterance)
  }

  function updateAutoplay(next) {
    const updated = typeof next === 'function' ? next(autoplayRef.current) : next
    autoplayRef.current = updated
    setAutoplay(updated)
  }

  function clearAutoplayTimer() {
    if (!autoplayTimer.current) return false
    window.clearTimeout(autoplayTimer.current)
    autoplayTimer.current = null
    return true
  }

  function stopAutoplay() {
    clearAutoplayTimer()
    window.speechSynthesis?.cancel()
    updateAutoplay({ ...autoplayRef.current, status: 'stopped', awaitingAdvance: false })
    setInput('')
    setFeedback('')
  }

  function speakAutoplayWord(wordId) {
    const word = wordsById.current.get(wordId)
    if (!word) {
      stopAutoplay()
      showToast('Không tìm thấy mục trong thứ tự phát đã lưu.')
      return
    }
    const utterance = new SpeechSynthesisUtterance(word.readings?.[0] || primaryReading(word.kana))
    utterance.lang = 'ja-JP'
    utterance.rate = 0.88
    utterance.onend = () => {
      if (autoplayRef.current.status !== 'playing') return
      autoplayTimer.current = window.setTimeout(advanceAutoplay, 2000)
    }
    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') return
      if (autoplayRef.current.status !== 'playing') return
      stopAutoplay()
      showToast('Không thể phát âm mục này bằng trình duyệt.')
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setCurrent(word)
    setInput('')
    setFeedback('')
  }

  function advanceAutoplay() {
    autoplayTimer.current = null
    const currentPlayback = autoplayRef.current
    if (currentPlayback.status !== 'playing') return
    let nextIndex = currentPlayback.index + 1
    if (nextIndex >= currentPlayback.order.length) {
      if (!currentPlayback.repeat) {
        updateAutoplay({ ...currentPlayback, status: 'stopped', awaitingAdvance: false })
        return
      }
      nextIndex = 0
    }
    updateAutoplay({ ...currentPlayback, index: nextIndex, awaitingAdvance: false })
    speakAutoplayWord(currentPlayback.order[nextIndex])
  }

  function startAutoplay(order, playlistId = '') {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      showToast('Trình duyệt này không hỗ trợ phát âm tự động.')
      return
    }
    if (!order.length) {
      showToast('Không có mục nào để phát.')
      return
    }
    clearAutoplayTimer()
    window.speechSynthesis.cancel()
    setPracticeRun(null)
    setReviewWordIds(null)
    setReviewMode('')
    repeatQueue.current = []
    updateAutoplay({
      ...autoplayRef.current,
      status: 'playing',
      order,
      index: 0,
      playlistId,
      awaitingAdvance: false,
    })
    setFocusSignal((value) => value + 1)
    speakAutoplayWord(order[0])
  }

  function startRandomAutoplay() {
    const order = shuffled(eligibleWords).map((word) => word.id)
    if (!order.length) {
      showToast('Không có mục nào trong bộ lọc hiện tại.')
      return
    }
    const playlist = {
      id: globalThis.crypto?.randomUUID?.() || `playlist-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      wordIds: order,
    }
    const nextPlaylists = [playlist, ...savedPlaylists].slice(0, 20)
    try {
      savePlaylists(nextPlaylists)
    } catch (error) {
      showToast(`Không lưu được thứ tự phát: ${error.message}`)
    }
    setSavedPlaylists(nextPlaylists)
    setLatestPlaylistId(playlist.id)
    startAutoplay(order, playlist.id)
  }

  function replayPlaylist(playlist) {
    const missingIds = playlist.wordIds.filter((id) => !wordsById.current.has(id))
    if (missingIds.length) {
      showToast(`Không thể phát lại: thiếu ${missingIds.length} mục trong kho hiện tại.`)
      return
    }
    startAutoplay(playlist.wordIds, playlist.id)
  }

  function pauseAutoplay() {
    const waitingForAdvance = clearAutoplayTimer()
    const currentPlayback = autoplayRef.current
    if (currentPlayback.status !== 'playing') return
    if (!waitingForAdvance) window.speechSynthesis?.pause()
    updateAutoplay({ ...currentPlayback, status: 'paused', awaitingAdvance: waitingForAdvance })
  }

  function resumeAutoplay() {
    const currentPlayback = autoplayRef.current
    if (currentPlayback.status !== 'paused') return
    updateAutoplay({ ...currentPlayback, status: 'playing', awaitingAdvance: false })
    if (currentPlayback.awaitingAdvance) {
      autoplayTimer.current = window.setTimeout(advanceAutoplay, 2000)
    } else {
      window.speechSynthesis?.resume()
    }
  }

  function startPracticeSession(count) {
    if (!Number.isInteger(count) || count < 1 || count > eligibleWords.length) {
      showToast(`Số lượng cần từ 1 đến ${eligibleWords.length}.`)
      return
    }
    stopAutoplay()
    repeatQueue.current = []
    setReviewWordIds(null)
    setReviewMode('')
    const selected = shuffled(eligibleWords).slice(0, count)
    const wordIds = selected.map((word) => word.id)
    setPracticeRun({ wordIds, index: 0, status: 'active' })
    setCurrent(selected[0])
    setInput('')
    setFeedback('')
    setFocusSignal((value) => value + 1)
  }

  const handleCorrect = useCallback(() => {
    if (!current) return
    setProgress((previous) => {
      const old = previous[current.id] || { seen: 0, correct: 0, wrong: 0, streak: 0 }
      return { ...previous, [current.id]: { ...old, seen: old.seen + 1, correct: old.correct + 1, streak: old.streak + 1, lastSeen: new Date().toISOString(), status: old.streak + 1 >= 3 ? 'Thành thạo' : 'Đang học' } }
    })
    setSession((old) => ({ ...old, correct: old.correct + 1, characters: old.characters + (settings.mode === 'reading' ? (current.readings?.[0] || primaryReading(current.kana)).length : current.meaning.length) }))
    speak()
  }, [current, settings.mode])

  function finishWord(action) {
    if (!current) return
    const previousId = current.id
    if (feedback !== 'correct') {
      setProgress((previous) => {
        const old = previous[previousId] || { seen: 0, correct: 0, wrong: 0, streak: 0 }
        return { ...previous, [previousId]: { ...old, seen: old.seen + 1, wrong: old.wrong + 1, streak: 0, lastSeen: new Date().toISOString(), status: old.wrong >= 1 ? 'Hay sai' : 'Đang học' } }
      })
      if (!practiceRun) {
        repeatQueue.current = repeatQueue.current.filter((entry) => entry.id !== previousId)
        repeatQueue.current.push({ id: previousId, wait: 3 + Math.floor(Math.random() * 5) })
      }
    }
    setInput('')
    setFeedback('')
    setFocusSignal((value) => value + 1)
    if (practiceRun?.status === 'active') {
      let nextIndex = practiceRun.index + 1
      while (nextIndex < practiceRun.wordIds.length && !wordsById.current.has(practiceRun.wordIds[nextIndex])) nextIndex += 1
      if (nextIndex >= practiceRun.wordIds.length) {
        setPracticeRun({ ...practiceRun, index: practiceRun.wordIds.length, status: 'complete' })
        setCurrent(null)
      } else {
        setPracticeRun({ ...practiceRun, index: nextIndex })
        setCurrent(wordsById.current.get(practiceRun.wordIds[nextIndex]))
      }
      return
    }
    nextWord(previousId)
  }

  function updateCurrentWord(updatedWord) {
    const editedWord = { ...updatedWord, _userEdited: true, _cloudSynced: false, _editedAt: new Date().toISOString() }
    setWords((existing) => existing.map((word) => word.id === editedWord.id ? editedWord : word))
    setCurrent(editedWord)
    showToast(cloudSync.user ? 'Đã lưu chỉnh sửa vào kho chung; đang đồng bộ.' : 'Đã lưu chỉnh sửa trên thiết bị này.')
  }

  function revealHint() {
    showToast(settings.mode === 'reading' ? `Gợi ý: ${primaryReading(current?.kana || '')}` : `Gợi ý: ${current?.meaning?.split(/[,/，／;；]/)[0] || ''}`)
  }

  function startReview(ids, mode) {
    const selectedIds = new Set(ids)
    const selected = words.filter((word) => selectedIds.has(word.id))
    if (!selected.length) {
      showToast('Chưa có từ để ôn tập.')
      setModal('')
      return
    }
    repeatQueue.current = []
    stopAutoplay()
    setPracticeRun(null)
    setReviewWordIds(selected.map((word) => word.id))
    setReviewMode(mode)
    setCurrent(weightedChoice(selected, progress, null))
    setInput('')
    setFeedback('')
    setFocusSignal((value) => value + 1)
    setModal('')
    showToast(mode === 'learned'
      ? `Bắt đầu ôn tập ${selected.length.toLocaleString('vi-VN')} mục đã học.`
      : `Bắt đầu ôn tập ${selected.length.toLocaleString('vi-VN')} mục hay sai.`)
  }

  function endReview() {
    repeatQueue.current = []
    setPracticeRun(null)
    setReviewWordIds(null)
    setReviewMode('')
    setInput('')
    setFeedback('')
    setFocusSignal((value) => value + 1)
  }

  async function loadUngraded() {
    if (ungradedStatus === 'loaded' || ungradedLoad.current) return ungradedLoad.current
    setUngradedStatus('loading')
    const request = (async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/vocabulary.ungraded.json`)
        if (!response.ok) throw new Error(`Từ điển JMdict trả về HTTP ${response.status}`)
        const data = await response.json()
        if (!Array.isArray(data.words) || !data.words.length) {
          throw new Error('Tệp JMdict không có danh sách từ hợp lệ.')
        }
        const ungradedWords = data.words.map((word) => word.pos_codes?.includes('exp')
          ? { ...word, category: 'phrase', type: 'Cụm từ' }
          : word)
        setWords((existing) => {
          const byId = new Map(existing.map((word) => [word.id, word]))
          const identityOf = (word) => word.category === 'phrase' || word.type === 'Cụm từ'
            ? `phrase\u0000${word.kanji || word.kana}\u0000${word.kana}\u0000${word.level}`
            : `${word.kanji || word.kana}\u0000${word.kana}`
          const identities = new Set(existing.map(identityOf))
          for (const word of ungradedWords) {
            const identity = identityOf(word)
            if (byId.has(word.id) || identities.has(identity)) continue
            byId.set(word.id, word)
            identities.add(identity)
          }
          return [...byId.values()]
        })
        setUngradedStatus('loaded')
        const phraseCount = ungradedWords.filter((word) => word.category === 'phrase').length
        showToast(`Đã nạp ${data.words.length.toLocaleString('vi-VN')} mục ngoài cấp độ, gồm ${phraseCount.toLocaleString('vi-VN')} cụm từ.`)
      } catch (error) {
        console.error('Không thể tải dữ liệu JMdict ngoài cấp độ.', error)
        setUngradedStatus('error')
        ungradedLoad.current = null
        showToast('Không tải được từ vựng ngoài cấp độ. Hãy thử lại.')
      }
    })()
    ungradedLoad.current = request
    return request
  }

  async function loadRemote() {
    setRemoteStatus('loading')
    try {
      const levelsToFetch = ['N5', 'N4', 'N3', 'N2', 'N1']
      const responses = await Promise.all(levelsToFetch.map(async (level) => {
        const response = await fetch(`https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/${level.toLowerCase()}.json`)
        if (!response.ok) throw new Error(`Nguồn dữ liệu trả về HTTP ${response.status}`)
        return response.json()
      }))
      const importedAt = new Date().toISOString()
      const currentWordsById = new Map(words.map((word) => [word.id, word]))
      const remote = responses.flatMap((entries) => entries.map((entry) => {
        const posCodes = entry.pos || []
        const existing = currentWordsById.get(entry.id)
        const englishMeaning = entry.meanings.join('; ')
        return {
          id: entry.id,
          kanji: entry.word,
          kana: entry.reading,
          romaji: entry.romaji,
          meaning: existing?.meaning || englishMeaning,
          meaning_en: englishMeaning,
          meaning_vi: existing?.meaning_vi || (existing?.meaning_language === 'vi' ? existing.meaning : ''),
          meaning_language: existing?.meaning_language || (existing?.meaning ? 'vi' : 'en'),
          hanviet: existing?.hanviet || '',
          level: entry.level,
          type: posToType(posCodes),
          pos_codes: posCodes,
          examples: entry.examples || [],
          jmdict_id: entry.jmdict_id,
          source_url: `https://github.com/evanclan/OpenJLPT/blob/main/data/json/vocab/${entry.level.toLowerCase()}.json`,
          source_license: 'CC-BY-SA-4.0',
          _userEdited: true,
          _cloudSynced: false,
          _editedAt: importedAt,
        }
      }))
      const currentIds = new Set(words.map((word) => word.id))
      const addedCount = remote.filter((word) => !currentIds.has(word.id)).length
      setWords((existing) => {
        const byId = new Map(existing.map((word) => [word.id, word]))
        for (const word of remote) {
          const currentWord = byId.get(word.id)
          byId.set(word.id, currentWord?._userEdited ? currentWord : { ...currentWord, ...word })
        }
        return [...byId.values()]
      })
      showToast(`Đã đồng bộ ${remote.length.toLocaleString('vi-VN')} từ OpenJLPT${addedCount ? `, thêm ${addedCount.toLocaleString('vi-VN')} từ mới` : ''}.`)
      setRemoteStatus('done')
    } catch (error) {
      console.error('Không thể tải dữ liệu OpenJLPT mới nhất.', error)
      setRemoteStatus('error')
      if (loadRemoteCache().length) showToast('Đang dùng dữ liệu JLPT đã lưu trên thiết bị.')
    }
  }

  useEffect(() => {
    const cached = loadRemoteCache()
    if (cached.length) {
      setWords((existing) => {
        const ids = new Set(existing.map((word) => word.id))
        return [...existing, ...cached.filter((word) => !ids.has(word.id))]
      })
    }
  }, [])
  useEffect(() => {
    if (sharedVocabularyStatus === 'loading' || sharedVocabularyStatus === 'loaded') return undefined
    let active = true
    async function loadStudyItems() {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/study.full.json`)
        if (!response.ok) throw new Error(`Bộ Kanji/ngữ pháp trả về HTTP ${response.status}`)
        const data = await response.json()
        if (!Array.isArray(data.items) || !data.items.length) {
          throw new Error('Tệp dữ liệu Kanji/ngữ pháp không có danh sách mục hợp lệ.')
        }
        const studyWords = data.items.map((item) => ({
          ...item,
          meaning_en: item.meaning_en || '',
        }))
        if (!active) return
        setWords((existing) => {
          const byId = new Map(existing.map((word) => [word.id, word]))
          const identities = new Set(existing.map(wordIdentity))
          for (const word of studyWords) {
            if (byId.has(word.id)) {
              const currentWord = byId.get(word.id)
              byId.set(word.id, currentWord?._userEdited ? currentWord : { ...currentWord, ...word })
              continue
            }
            const identity = wordIdentity(word)
            if (identities.has(identity)) continue
            byId.set(word.id, word)
            identities.add(identity)
          }
          return [...byId.values()]
        })
      } catch (error) {
        console.error('Không thể tải dữ liệu Kanji và ngữ pháp.', error)
        if (!active) return
        showToast('Không tải được dữ liệu Kanji và ngữ pháp. Hãy thử tải lại trang.')
      }
    }
    loadStudyItems()
    return () => { active = false }
  }, [showToast, sharedVocabularyStatus])
  useEffect(() => {
    if (sharedVocabularyStatus !== 'loading' && sharedVocabularyStatus !== 'loaded' && settings.levels.includes('Ungraded')) loadUngraded()
  }, [settings.levels, sharedVocabularyStatus])

  const wpm = session.seconds ? Math.round(session.characters / 5 / (session.seconds / 60)) : 0
  const seenCount = Object.values(progress).filter((entry) => entry.seen > 0).length

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Kotoba trang chủ"><span className="brand-mark">言</span><span>kotoba<span className="brand-period">.</span></span></a>
        <div className="topbar-center"><span className="live-dot" /> TẬP TRUNG <span className="topbar-divider">/</span> TIẾNG NHẬT</div>
        <div className="topbar-actions">
          <div className="session-counter"><span className="mono">{String(Math.floor(session.seconds / 60)).padStart(2, '0')}:{String(session.seconds % 60).padStart(2, '0')}</span><span>PHIÊN HỌC</span></div>
          <button className={`account-button ${cloudSync.user ? 'account-connected' : ''}`} onClick={() => setModal('sync')} title={cloudSync.user ? `Đồng bộ: ${cloudSync.user.email}` : 'Đăng nhập để đồng bộ giữa thiết bị'}><Cloud size={16} /><span>{cloudSync.user ? 'Đã kết nối' : 'Đồng bộ'}</span><i className={`account-status account-status-${cloudSync.status}`} /></button>
          <button className="top-icon" onClick={() => setModal('stats')} title="Lịch sử học tập" aria-label="Lịch sử học tập"><Clock3 size={17} /></button>
          <button className="top-icon" onClick={() => setModal('database')} title="Kho học tập" aria-label="Kho học tập"><Database size={17} /></button>
        </div>
      </header>

      <nav className="app-tabs" aria-label="Khu vực học tập">
        <button className={activeTab === 'practice' ? 'active' : ''} onClick={() => setActiveTab('practice')}>Luyện từ vựng</button>
        <button className={activeTab === 'alphabet' ? 'active' : ''} onClick={() => { stopAutoplay(); setActiveTab('alphabet') }}>Bảng chữ cái</button>
      </nav>

      {activeTab === 'practice' ? (
        <>
          <SettingsBar
            selectedLevels={settings.levels}
            setSelectedLevels={(levels) => { if (reviewMode) endReview(); setPracticeRun(null); updateSettings('levels', levels) }}
            selectedType={settings.type}
            setSelectedType={(type) => { if (reviewMode) endReview(); setPracticeRun(null); updateSettings('type', type) }}
            mode={settings.mode}
            setMode={(mode) => { updateSettings('mode', mode); setInput(''); setFeedback('') }}
            theme={settings.theme}
            setTheme={(theme) => updateSettings('theme', theme)}
            onOpenDatabase={() => setModal('database')}
            onSpeak={autoplay.status === 'stopped' ? speak : () => {}}
          />

          <PracticeControls
            eligibleCount={eligibleWords.length}
            playlists={savedPlaylists}
            latestPlaylistId={latestPlaylistId}
            autoplayStatus={autoplay.status}
            autoplayIndex={autoplay.index}
            autoplayLength={autoplay.order.length}
            repeat={autoplay.repeat}
            onStartPractice={startPracticeSession}
            onStartAutoplay={startRandomAutoplay}
            onPauseAutoplay={pauseAutoplay}
            onResumeAutoplay={resumeAutoplay}
            onStopAutoplay={stopAutoplay}
            onToggleRepeat={() => updateAutoplay((currentPlayback) => ({ ...currentPlayback, repeat: !currentPlayback.repeat }))}
            onReplayPlaylist={replayPlaylist}
          />

          <div className={`session-meta ${reviewMode ? 'is-reviewing' : ''}`}>
            <span><Sparkles size={14} /> {reviewMode === 'learned' ? 'ÔN TẬP MỤC ĐÃ HỌC' : reviewMode === 'missed' ? 'ÔN TẬP MỤC HAY SAI' : practiceRun ? `LƯỢT GÕ ${practiceRun.status === 'complete' ? 'HOÀN TẤT' : 'CÓ GIỚI HẠN'}` : sharedVocabularyStatus === 'loading' ? 'ĐANG NẠP DỮ LIỆU' : 'HỌC KHÔNG GIỚI HẠN'}</span>
            <span className="meta-separator">·</span>
            <span>{practiceRun ? `${Math.min(practiceRun.index + (practiceRun.status === 'active' ? 1 : 0), practiceRun.wordIds.length)}/${practiceRun.wordIds.length} mục trong lượt` : `${eligibleWords.length} ${reviewMode ? 'mục trong phiên ôn tập' : 'mục trong bộ lọc'}`}</span>
            {reviewMode && <button className="review-exit" onClick={endReview}>Kết thúc ôn tập</button>}
            <span className="meta-right"><span>{seenCount}</span> mục đã luyện</span>
          </div>

          {practiceRun?.status === 'complete' ? (
            <div className="empty-state practice-complete">
              <div className="empty-icon"><Sparkles size={24} /></div>
              <h2>Hoàn thành lượt gõ!</h2>
              <p>Bạn đã đi hết {practiceRun.wordIds.length} mục được chọn ngẫu nhiên.</p>
              <button className="primary-small" onClick={() => setPracticeRun(null)}>Quay lại luyện tự do</button>
            </div>
          ) : current ? (
            <div className="practice-layout">
              <div className="practice-main">
                <div className="practice-overline"><span className="overline-line" /> {autoplay.status === 'stopped' ? 'MỤC LUYỆN TIẾP THEO' : 'ĐANG TỰ ĐỘNG ĐỌC'} <span className="overline-line" /></div>
                <WordDisplay
                  word={current}
                  progress={progress[current.id]}
                  visibility={settings.visibility}
                  setVisibility={(visibility) => updateSettings('visibility', typeof visibility === 'function' ? visibility(settings.visibility) : visibility)}
                  onSpeak={autoplay.status === 'stopped' ? speak : () => {}}
                  practiceMode={settings.mode}
                  mistakes={progress[current.id]?.wrong || 0}
                  revealAll={autoplay.status !== 'stopped' || feedback === 'correct' || feedback === 'review'}
                  onUpdate={!supabaseConfigured || cloudSync.user ? updateCurrentWord : null}
                  onRequestEditAccess={supabaseConfigured && !cloudSync.user ? () => setModal('sync') : null}
                />
                {autoplay.status === 'stopped'
                  ? <TypingEngine key={`${current.id}-${settings.mode}`} word={current} mode={settings.mode} onCorrect={handleCorrect} onSkip={finishWord} onHint={revealHint} feedback={feedback} setFeedback={setFeedback} input={input} setInput={setInput} focusSignal={focusSignal} />
                  : <div className="autoplay-status" role="status">{autoplay.status === 'paused' ? 'Đã tạm dừng phát âm.' : 'Đang đọc tiếng Nhật; mục tiếp theo sẽ phát sau 2 giây.'} · {autoplay.index + 1}/{autoplay.order.length}</div>}
              </div>
              <aside className="practice-aside">
                <div className="aside-card daily-card"><div className="aside-icon"><Sparkles size={16} /></div><div className="eyebrow">MỖI LƯỢT GÕ ĐỀU CÓ Ý NGHĨA</div><p>Học bằng cách nhớ lại — không chỉ đọc lại.</p><div className="aside-line" /><div className="daily-detail"><span>ĐỘ CHÍNH XÁC</span><strong>{(() => { const entries = Object.values(progress); const correct = entries.reduce((sum, item) => sum + item.correct, 0); const wrong = entries.reduce((sum, item) => sum + item.wrong, 0); return correct + wrong ? Math.round(correct / (correct + wrong) * 100) : 0 })()}%</strong></div></div>
                <div className="aside-card shortcut-card"><div className="eyebrow">PHÍM TẮT</div><div className="shortcut-row"><span>Hiện gợi ý</span><kbd>Tab</kbd></div><div className="shortcut-row"><span>Bỏ qua từ</span><kbd>Esc</kbd></div>            <div className="shortcut-row"><span>Xem đáp án / tiếp tục</span><kbd>Enter</kbd></div><div className="shortcut-row"><span>Chế độ nhập</span><kbd><Command size={10} /> H</kbd></div></div>
                <button className="aside-stats-link" onClick={() => setModal('stats')}>Lịch sử học tập <ArrowUpRight size={14} /></button>
              </aside>
            </div>
          ) : ungradedStatus === 'loading' && settings.levels.includes('Ungraded') ? (
            <div className="empty-state"><div className="empty-icon"><Database size={24} /></div><h2>Đang tải từ vựng ngoài cấp độ</h2><p>Đang nạp bộ JMdict common-only để luyện tập.</p></div>
          ) : (
            <div className="empty-state"><div className="empty-icon"><Settings2 size={24} /></div><h2>{ungradedStatus === 'error' && settings.levels.includes('Ungraded') ? 'Không tải được bộ từ ngoài cấp độ' : 'Không tìm thấy từ phù hợp'}</h2><p>{ungradedStatus === 'error' && settings.levels.includes('Ungraded') ? 'Kiểm tra tệp dữ liệu hoặc thử tải lại.' : 'Thử chọn thêm cấp độ hoặc loại từ khác.'}</p>{ungradedStatus === 'error' && settings.levels.includes('Ungraded') ? <button className="primary-small" onClick={loadUngraded}><RotateCcw size={15} /> Thử tải lại</button> : <button className="primary-small" onClick={() => setSettings({ ...settings, levels: defaultSettings.levels, type: 'Tất cả' })}><RotateCcw size={15} /> Đặt lại bộ lọc</button>}</div>
          )}
        </>
      ) : <AlphabetTab />}

      <footer className="app-footer"><span>MADE FOR THE LOVE OF WORDS <span className="footer-heart">✳</span></span><a className="data-attribution" href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noreferrer" title="OpenJLPT, JMdict/EDRDG, Unicode Unihan, OpenCC và hanviet-pinyin-wordlist">DATA: OPENJLPT · JMdict/EDRDG · UNIHAN · OPENCC</a><span><Keyboard size={13} /> GÕ ĐỂ NHỚ · NHỚ ĐỂ DÙNG</span><button onClick={() => setModal('database')}>KHO HỌC TẬP <ArrowDown size={12} /></button></footer>

      {modal === 'database' && <DatabaseModal words={words} setWords={setWords} progress={progress} setProgress={setProgress} canEdit={!supabaseConfigured || Boolean(cloudSync.user)} isShared={supabaseConfigured} onRequestEditAccess={() => setModal('sync')} onClose={() => setModal('')} onToast={showToast} remoteStatus={remoteStatus} onLoadRemote={loadRemote} />}
      {modal === 'stats' && <StatsModal words={words} progress={progress} session={{ ...session, wpm }} onClose={() => setModal('')} onPracticeMissed={(ids) => startReview(ids, 'missed')} onPracticeLearned={(ids) => startReview(ids, 'learned')} />}
      {modal === 'sync' && <SyncModal sync={cloudSync} onClose={() => setModal('')} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  )
}
