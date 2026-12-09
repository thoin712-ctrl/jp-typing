import { useCallback, useEffect, useRef, useState } from 'react'
import { supabaseClient, supabaseConfigured } from './supabaseClient'
import { wordIdentity, wordsForCloud } from './vocabularyStorage'
import { saveSharedVocabulary } from './sharedVocabulary'

function mergeWords(localWords, cloudWords) {
  const merged = [...localWords]
  const byId = new Map(merged.map((word, index) => [word.id, index]))
  const identities = new Set(merged.map(wordIdentity))

  for (const cloudWord of cloudWords) {
    const index = byId.get(cloudWord.id)
    if (index !== undefined) {
      const localWord = merged[index]
      const localTime = Date.parse(localWord._editedAt || '') || 0
      const cloudTime = Date.parse(cloudWord._editedAt || '') || 0
      if (cloudTime > localTime) merged[index] = cloudWord
      continue
    }

    const identity = wordIdentity(cloudWord)
    if (identities.has(identity)) continue
    byId.set(cloudWord.id, merged.length)
    identities.add(identity)
    merged.push(cloudWord)
  }

  return merged
}

function mergeProgress(localProgress, cloudProgress) {
  const merged = { ...cloudProgress }

  for (const [id, localEntry] of Object.entries(localProgress)) {
    const cloudEntry = cloudProgress[id]
    if (!cloudEntry) {
      merged[id] = localEntry
      continue
    }

    const localIsNewer = Date.parse(localEntry.lastSeen || '') >= Date.parse(cloudEntry.lastSeen || '')
    merged[id] = {
      ...cloudEntry,
      ...localEntry,
      seen: Math.max(localEntry.seen || 0, cloudEntry.seen || 0),
      correct: Math.max(localEntry.correct || 0, cloudEntry.correct || 0),
      wrong: Math.max(localEntry.wrong || 0, cloudEntry.wrong || 0),
      streak: localIsNewer ? localEntry.streak : cloudEntry.streak,
      lastSeen: localIsNewer ? localEntry.lastSeen : cloudEntry.lastSeen,
      status: localIsNewer ? localEntry.status : cloudEntry.status,
    }
  }

  return merged
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

export default function useCloudSync({ words, progress, setWords, setProgress, onSignedOut }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(supabaseConfigured ? 'loading' : 'unconfigured')
  const [lastSyncedAt, setLastSyncedAt] = useState('')
  const [error, setError] = useState('')
  const latestData = useRef({ words, progress })
  const activeUserId = useRef(null)
  const syncInFlight = useRef(null)

  latestData.current = { words, progress }

  const syncAccount = useCallback(async (accountId) => {
    if (!supabaseClient || !accountId) return
    if (syncInFlight.current) return syncInFlight.current

    const request = (async () => {
      setStatus('syncing')
      setError('')
      const { data: cloudData, error: loadError } = await supabaseClient
        .from('kotoba_user_data')
        .select('words, progress, updated_at')
        .eq('user_id', accountId)
        .maybeSingle()

      if (loadError) throw loadError

      const localData = latestData.current
      const legacyWords = Array.isArray(cloudData?.words) ? cloudData.words : []
      const cloudWords = legacyWords.map((word) => ({
          ...word,
          _userEdited: true,
          _cloudSynced: false,
          _editedAt: word._editedAt || new Date().toISOString(),
        }))
      const cloudProgress = cloudData?.progress && typeof cloudData.progress === 'object'
        ? cloudData.progress
        : {}
      const mergedWords = mergeWords(localData.words, cloudWords)
      const mergedProgress = mergeProgress(localData.progress, cloudProgress)
      const pendingWords = new Map(wordsForCloud(mergedWords).map((word) => [word.id, word]))
      for (const word of cloudWords) {
        if (!pendingWords.has(word.id)) pendingWords.set(word.id, word)
      }
      const dirtyWords = [...pendingWords.values()]
      const needsProgressWrite = !cloudData || !sameValue(mergedProgress, cloudProgress)

      if (needsProgressWrite) {
        const { error: saveError } = await supabaseClient
          .from('kotoba_user_data')
          .upsert({
            user_id: accountId,
            words: legacyWords,
            progress: mergedProgress,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'user_id' })

        if (saveError) throw saveError
      }

      if (dirtyWords.length) await saveSharedVocabulary(dirtyWords, accountId)
      const dirtyIds = new Set(dirtyWords.map((word) => word.id))
      const syncedWords = mergedWords.map((word) => dirtyIds.has(word.id)
        ? { ...word, _cloudSynced: true, _cloudUpdatedAt: word._editedAt || new Date().toISOString() }
        : word)

      if (cloudWords.length) {
        const { error: saveError } = await supabaseClient
          .from('kotoba_user_data')
          .upsert({
            user_id: accountId,
            words: [],
            progress: mergedProgress,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'user_id' })

        if (saveError) throw saveError
      }

      if (!sameValue(syncedWords, localData.words)) setWords(syncedWords)
      if (!sameValue(mergedProgress, localData.progress)) setProgress(mergedProgress)
      setLastSyncedAt(new Date().toISOString())
      setStatus('synced')
    })()

    syncInFlight.current = request
    try {
      await request
    } catch (syncError) {
      setError(syncError.message || 'Không thể đồng bộ dữ liệu.')
      setStatus('error')
      throw syncError
    } finally {
      syncInFlight.current = null
    }
  }, [setProgress, setWords])

  useEffect(() => {
    if (!supabaseClient) return undefined
    const channel = supabaseClient
      .channel('kotoba-shared-vocabulary')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kotoba_vocabulary' }, (payload) => {
        if (!payload.new?.word) return
        const sharedWord = {
          ...payload.new.word,
          _cloudSynced: true,
          _cloudUpdatedAt: payload.new.updated_at,
        }
        setWords((current) => {
          const index = current.findIndex((word) => word.id === sharedWord.id)
          if (index < 0) return [...current, sharedWord]
          if (current[index]._cloudSynced === false) return current
          const next = [...current]
          next[index] = sharedWord
          return next
        })
      })
      .subscribe((channelStatus) => {
        if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
          console.error(`Kênh cập nhật kho từ Supabase: ${channelStatus}`)
        }
      })
    return () => { supabaseClient.removeChannel(channel) }
  }, [setWords])

  useEffect(() => {
    if (!supabaseClient) return undefined

    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user || null
      setUser(nextUser)

      if (nextUser) {
        activeUserId.current = nextUser.id
        window.setTimeout(() => {
          syncAccount(nextUser.id).catch((syncError) => {
            console.error('Không thể đồng bộ dữ liệu học tập lên Supabase.', syncError)
          })
        }, 0)
      } else {
        activeUserId.current = null
        setStatus('idle')
        if (event === 'SIGNED_OUT') onSignedOut()
      }
    })

    return () => subscription.unsubscribe()
  }, [onSignedOut, syncAccount])

  useEffect(() => {
    if (!user) return undefined
    const timer = window.setTimeout(() => {
      syncAccount(user.id).catch((syncError) => {
        console.error('Không thể đồng bộ thay đổi mới lên Supabase.', syncError)
      })
    }, 900)
    return () => window.clearTimeout(timer)
  }, [words, progress, user, syncAccount])

  useEffect(() => {
    if (!user) return undefined
    const timer = window.setInterval(() => {
      syncAccount(user.id).catch((syncError) => {
        console.error('Không thể kiểm tra dữ liệu đồng bộ trên Supabase.', syncError)
      })
    }, 30000)
    return () => window.clearInterval(timer)
  }, [user, syncAccount])

  const signIn = useCallback(async (email, password) => {
    if (!supabaseClient) throw new Error('Chưa cấu hình kết nối Supabase.')
    const { error: authError } = await supabaseClient.auth.signInWithPassword({ email, password })
    if (authError) throw authError
  }, [])

  const signUp = useCallback(async (email, password) => {
    if (!supabaseClient) throw new Error('Chưa cấu hình kết nối Supabase.')
    const { data, error: authError } = await supabaseClient.auth.signUp({ email, password })
    if (authError) throw authError
    return data
  }, [])

  const signOut = useCallback(async () => {
    if (!supabaseClient) return
    if (activeUserId.current) await syncAccount(activeUserId.current)
    const { error: authError } = await supabaseClient.auth.signOut()
    if (authError) throw authError
  }, [syncAccount])

  return {
    configured: supabaseConfigured,
    user,
    status,
    error,
    lastSyncedAt,
    signIn,
    signUp,
    signOut,
    syncNow: () => user ? syncAccount(user.id) : Promise.resolve(),
  }
}
