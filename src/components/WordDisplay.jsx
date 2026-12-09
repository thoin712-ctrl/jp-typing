import { useEffect, useState } from 'react'
import { Check, Eye, EyeOff, Pencil, X, Volume2 } from 'lucide-react'

function splitList(value) {
  return value.split(/[,;|、]+/).map((part) => part.trim()).filter(Boolean)
}

function draftFromWord(word) {
  return {
    kanji: word.kanji || '',
    kana: word.kana || '',
    readings: (word.readings || []).join(', '),
    romaji: word.romaji || '',
    meaning: word.meaning || '',
    meaning_en: word.meaning_en || '',
    meaning_language: word.meaning_language || 'vi',
    hanviet: word.hanviet || '',
    level: word.level || 'Custom',
    type: word.type || 'Từ vựng',
    category: word.category || 'vocabulary',
    onyomi: (word.onyomi || []).join(', '),
    kunyomi: (word.kunyomi || []).join(', '),
    formation: word.formation || '',
    notes: word.notes || '',
    tags: (word.tags || []).join(', '),
    strokes: word.strokes ?? '',
    related_words: (word.related_words || [])
      .map((item) => [item.term, item.reading, item.meaning].filter(Boolean).join(' | '))
      .join('\n'),
    examples: (word.examples || [])
      .map((item) => [item.ja, item.en].filter(Boolean).join(' | '))
      .join('\n'),
    pos_codes: (word.pos_codes || []).join(', '),
    source_url: word.source_url || '',
    source_license: word.source_license || '',
  }
}

function updatedWordFromDraft(word, draft) {
  const examples = draft.examples.split(/\r?\n/).map((line, index) => {
    const [ja = '', en = ''] = line.split('|').map((part) => part.trim())
    return { ...(word.examples?.[index] || {}), ja, en }
  }).filter((example) => example.ja || example.en)
  const relatedWords = draft.related_words.split(/\r?\n/).map((line) => {
    const [term = '', reading = '', meaning = ''] = line.split('|').map((part) => part.trim())
    return { term, reading, meaning }
  }).filter((item) => item.term)
  const strokes = draft.strokes === '' ? null : Number(draft.strokes)
  if (strokes !== null && (!Number.isInteger(strokes) || strokes < 0)) {
    throw new Error('Số nét phải là số nguyên không âm.')
  }
  return {
    ...word,
    _userEdited: true,
    kanji: draft.kanji.trim(),
    kana: draft.kana.trim(),
    readings: splitList(draft.readings),
    romaji: draft.romaji.trim(),
    meaning: draft.meaning.trim(),
    meaning_en: draft.meaning_en.trim(),
    meaning_language: draft.meaning_language,
    hanviet: draft.hanviet.trim(),
    level: draft.level,
    type: draft.type,
    category: draft.category,
    onyomi: splitList(draft.onyomi),
    kunyomi: splitList(draft.kunyomi),
    formation: draft.formation.trim(),
    notes: draft.notes.trim(),
    tags: splitList(draft.tags),
    strokes,
    related_words: relatedWords,
    examples,
    pos_codes: splitList(draft.pos_codes),
    source_url: draft.source_url.trim(),
    source_license: draft.source_license.trim(),
  }
}

export default function WordDisplay({ word, progress, visibility, setVisibility, onSpeak, practiceMode, mistakes, revealAll, onUpdate, onRequestEditAccess }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => draftFromWord(word))
  const [editError, setEditError] = useState('')
  const [saving, setSaving] = useState(false)
  const promptVisibility = revealAll
    ? { kanji: true, hanviet: true, kana: true, romaji: true, meaning: true, english: true }
    : visibility
  const promptFields = [
    promptVisibility.kanji && { value: word.kanji, className: 'prompt-kanji', lang: 'ja' },
    promptVisibility.hanviet && { value: word.hanviet || '—', className: `prompt-hanviet ${word.hanviet ? '' : 'prompt-hanviet-empty'}`, lang: 'vi' },
    promptVisibility.kana && { value: word.kana, className: 'prompt-kana', lang: 'ja' },
    promptVisibility.romaji && { value: word.romaji || '—', className: 'prompt-romaji' },
    promptVisibility.meaning && { value: word.meaning, className: 'prompt-meaning', lang: word.meaning_language === 'en' ? 'en' : 'vi' },
    promptVisibility.english && { value: word.meaning_en || '—', className: 'prompt-meaning-source', lang: 'en' },
  ].filter((field) => field?.value)

  useEffect(() => {
    setDraft(draftFromWord(word))
    setEditing(false)
    setEditError('')
  }, [word.id, word])

  async function saveEdit(event) {
    event.preventDefault()
    if (!draft.kanji.trim() || !draft.kana.trim() || !draft.meaning.trim()) {
      setEditError('Kanji/cụm từ, cách đọc và nghĩa không được để trống.')
      return
    }
    setSaving(true)
    try {
      await onUpdate(updatedWordFromDraft(word, draft))
      setEditing(false)
      setEditError('')
    } catch (error) {
      setEditError(error.message || 'Không thể lưu thay đổi lên Supabase.')
    } finally {
      setSaving(false)
    }
  }

  function setField(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  return (
    <section className="word-card">
      <div className="word-card-top">
        <div className="word-tags">
          <span className={`level-tag level-${word.level.toLowerCase()}`}>{word.level === 'Custom' ? 'RIÊNG' : word.level === 'Ungraded' ? 'NGOÀI JLPT' : word.level}</span>
          <span className="type-tag">{word.type}</span>
        </div>
        <div className="word-record mono">
          <span><span className="record-dot right-dot" />{progress?.correct || 0}</span>
          <span><span className="record-dot wrong-dot" />{progress?.wrong || 0}</span>
        </div>
      </div>

      <div className="prompt-area">
        <div className="prompt-label">{practiceMode === 'meaning' ? (word.meaning_language === 'en' ? 'TYPE THE ENGLISH MEANING' : 'GÕ NGHĨA TIẾNG VIỆT') : 'GÕ CÁCH ĐỌC'}</div>
        <div className="prompt-text prompt-content">
          {promptFields.length
            ? promptFields.map((field) => <span key={field.className} className={field.className} lang={field.lang}>{field.value}</span>)
            : <span className="prompt-empty">Bật một mục hiển thị để xem gợi ý</span>}
        </div>
      </div>

      <div className="word-sound"><button className="icon-button speak-button" aria-label="Nghe phát âm" onClick={onSpeak}><Volume2 size={17} /></button></div>
      {revealAll && (
        <div className="revealed-word-details">
          {word.examples?.length > 0 && (
            <section className="revealed-detail-section">
              <strong>{word.category === 'grammar' || word.type === 'Ngữ pháp' ? 'Ví dụ ngữ pháp' : 'Ví dụ'}</strong>
              {word.examples.map((example, index) => (
                <div className="revealed-example" key={`${word.id}-example-${index}`}>
                  <p lang="ja">{example.ja}</p>
                  {example.en && <span>{example.en}</span>}
                  {example.tatoeba_id && <a href={`https://tatoeba.org/sentences/show/${example.tatoeba_id}`} target="_blank" rel="noreferrer">Tatoeba #{example.tatoeba_id}</a>}
                </div>
              ))}
            </section>
          )}
          {(word.category === 'kanji' || word.type === 'Kanji') && (
            <section className="revealed-detail-section">
              <strong>Thông tin Kanji{word.strokes ? ` · ${word.strokes} nét` : ''}</strong>
              {word.onyomi?.length > 0 && <p>Onyomi: {word.onyomi.join('、')}</p>}
              {word.kunyomi?.length > 0 && <p>Kunyomi: {word.kunyomi.join('、')}</p>}
              {word.related_words?.length > 0 && <p>Từ liên quan: {word.related_words.map((entry) => `${entry.term}${entry.reading ? ` (${entry.reading})` : ''}${entry.meaning ? ` — ${entry.meaning}` : ''}`).join('、')}</p>}
            </section>
          )}
          {(word.category === 'grammar' || word.type === 'Ngữ pháp') && (
            <section className="revealed-detail-section">
              <strong>Cách dùng và ghi chú</strong>
              {word.formation && <p>Cấu trúc: {word.formation}</p>}
              {word.notes && <p>{word.notes}</p>}
              {word.tags?.length > 0 && <p>Chủ đề: {word.tags.join(', ')}</p>}
            </section>
          )}
          {word.notes && word.category !== 'grammar' && word.type !== 'Ngữ pháp' && (
            <section className="revealed-detail-section"><strong>Ghi chú</strong><p>{word.notes}</p></section>
          )}
          {word.pos_codes?.length > 0 && <p className="revealed-meta">Mã từ loại: {word.pos_codes.join(', ')}</p>}
          {word.source_url && <p className="revealed-meta">Nguồn: {word.source_url}</p>}
          {word.source_license && <p className="revealed-meta">Giấy phép: {word.source_license}</p>}
        </div>
      )}

      {mistakes > 0 && <div className="mistake-note">Từ này sẽ quay lại sau vài lượt <span>↻ {mistakes} lần sai</span></div>}

      {(onUpdate || onRequestEditAccess) && (
        <div className="word-edit-area">
          {!onUpdate ? (
            <button type="button" className="edit-word-button" onClick={onRequestEditAccess}><Pencil size={13} /> Đăng nhập để sửa kho chung</button>
          ) : !editing ? (
            <button type="button" className="edit-word-button" onClick={() => setEditing(true)}><Pencil size={13} /> Sửa dữ liệu mục này</button>
          ) : (
            <form className="word-editor" onSubmit={saveEdit}>
              <div className="word-editor-heading"><strong>Chỉnh sửa thuộc tính</strong><button type="button" className="icon-button" aria-label="Hủy sửa" onClick={() => { setEditing(false); setDraft(draftFromWord(word)); setEditError('') }}><X size={15} /></button></div>
              <label>Kanji / cụm từ<input disabled={saving} value={draft.kanji} onChange={(event) => setField('kanji', event.target.value)} /></label>
              <label>Cách đọc<input disabled={saving} value={draft.kana} onChange={(event) => setField('kana', event.target.value)} /></label>
              <label>Các đáp án đọc khác<input disabled={saving} value={draft.readings} onChange={(event) => setField('readings', event.target.value)} placeholder="cách nhau bằng dấu phẩy" /></label>
              <label>Romaji<input disabled={saving} value={draft.romaji} onChange={(event) => setField('romaji', event.target.value)} /></label>
              <label>Nghĩa tiếng Việt<textarea disabled={saving} rows={2} value={draft.meaning} onChange={(event) => setField('meaning', event.target.value)} /></label>
              <label>Nghĩa gốc / English<textarea disabled={saving} rows={2} value={draft.meaning_en} onChange={(event) => setField('meaning_en', event.target.value)} /></label>
              <label>Ngôn ngữ nghĩa chính<select disabled={saving} value={draft.meaning_language} onChange={(event) => setField('meaning_language', event.target.value)}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
              <label>Hán Việt<input disabled={saving} value={draft.hanviet} onChange={(event) => setField('hanviet', event.target.value)} /></label>
              <label>Cấp độ<select disabled={saving} value={draft.level} onChange={(event) => setField('level', event.target.value)}>{['N5', 'N4', 'N3', 'N2', 'N1', 'Ungraded', 'Custom'].map((level) => <option key={level}>{level}</option>)}</select></label>
              <label>Loại mục<select disabled={saving} value={draft.type} onChange={(event) => setField('type', event.target.value)}>{['Từ vựng', 'Cụm từ', 'Kanji', 'Ngữ pháp', 'Danh từ', 'Động từ', 'Tính từ', 'Phó từ', 'Từ láy', 'Trợ từ', 'Liên từ', 'Từ loại khác', 'Chưa phân loại'].map((type) => <option key={type}>{type}</option>)}</select></label>
              <label>Nhóm dữ liệu<select disabled={saving} value={draft.category} onChange={(event) => setField('category', event.target.value)}>{['vocabulary', 'phrase', 'kanji', 'grammar'].map((category) => <option key={category}>{category}</option>)}</select></label>
              <label>Onyomi<input disabled={saving} value={draft.onyomi} onChange={(event) => setField('onyomi', event.target.value)} /></label>
              <label>Kunyomi<input disabled={saving} value={draft.kunyomi} onChange={(event) => setField('kunyomi', event.target.value)} /></label>
              <label>Số nét<input disabled={saving} type="number" min="0" step="1" value={draft.strokes} onChange={(event) => setField('strokes', event.target.value)} /></label>
              <label>Cấu trúc<textarea disabled={saving} rows={2} value={draft.formation} onChange={(event) => setField('formation', event.target.value)} /></label>
              <label>Ghi chú<textarea disabled={saving} rows={2} value={draft.notes} onChange={(event) => setField('notes', event.target.value)} /></label>
              <label>Chủ đề / tags<input disabled={saving} value={draft.tags} onChange={(event) => setField('tags', event.target.value)} /></label>
              <label>Từ liên quan<textarea disabled={saving} rows={3} value={draft.related_words} onChange={(event) => setField('related_words', event.target.value)} placeholder="mỗi dòng: từ | cách đọc | nghĩa" /></label>
              <label>Ví dụ<textarea disabled={saving} rows={4} value={draft.examples} onChange={(event) => setField('examples', event.target.value)} placeholder="mỗi dòng: câu tiếng Nhật | nghĩa tiếng Việt/Anh" /></label>
              <label>Mã từ loại<input disabled={saving} value={draft.pos_codes} onChange={(event) => setField('pos_codes', event.target.value)} /></label>
              <label>Nguồn dữ liệu<input disabled={saving} value={draft.source_url} onChange={(event) => setField('source_url', event.target.value)} /></label>
              <label>Giấy phép<input disabled={saving} value={draft.source_license} onChange={(event) => setField('source_license', event.target.value)} /></label>
              {editError && <div className="inline-error" role="alert">{editError}</div>}
              <div className="word-editor-actions"><button type="button" className="secondary-button" disabled={saving} onClick={() => { setEditing(false); setDraft(draftFromWord(word)); setEditError('') }}>Hủy</button><button type="submit" className="primary-small" disabled={saving}><Check size={14} /> {saving ? 'Đang lưu…' : 'Lưu lên Supabase'}</button></div>
            </form>
          )}
        </div>
      )}

      <div className="visibility-controls">
        <span className="visibility-title">HIỂN THỊ</span>
        {[
          ['kanji', 'Kanji'], ['hanviet', 'Hán Việt'], ['kana', 'Kana'], ['romaji', 'Romaji'], ['meaning', 'Nghĩa Việt'], ['english', 'English'],
        ].map(([key, label]) => (
          <button key={key} className={`visibility-chip ${visibility[key] ? 'is-visible' : ''}`} onClick={() => setVisibility((current) => ({ ...current, [key]: !current[key] }))}>
            {visibility[key] ? <Eye size={13} /> : <EyeOff size={13} />}{label}
          </button>
        ))}
      </div>
    </section>
  )
}
