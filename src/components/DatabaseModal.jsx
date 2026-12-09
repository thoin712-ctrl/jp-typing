import { useRef, useState } from 'react'
import { Download, FileUp, Plus, X } from 'lucide-react'
import { posToType } from '../data/seed.js'
import { wordIdentity } from '../vocabularyStorage'

const blankWord = { kanji: '', kana: '', romaji: '', meaning: '', hanviet: '', level: 'Custom', type: 'Danh từ' }
const columns = ['kanji', 'kana', 'romaji', 'meaning', 'level', 'type']

function normalizeLevel(level) {
  if (/^N[1-5]$/i.test(level || '')) return level.toUpperCase()
  return ['Ungraded', 'Ngoài cấp độ'].includes(level) ? 'Ungraded' : 'Custom'
}

function parseText(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length > 0 && /kanji/i.test(lines[0]) && /meaning|nghĩa/i.test(lines[0])) lines.shift()
  return lines.map((line, index) => {
    const delimiter = line.includes('|') ? '|' : ','
    const parts = []
    let value = ''
    let quoted = false
    for (let position = 0; position < line.length; position += 1) {
      const character = line[position]
      if (character === '"' && line[position + 1] === '"' && quoted) {
        value += '"'
        position += 1
      } else if (character === '"') quoted = !quoted
      else if (character === delimiter && !quoted) {
        parts.push(value)
        value = ''
      } else value += character
    }
    parts.push(value)
    if (parts.length < 4) throw new Error(`Dòng ${index + 1} cần ít nhất 4 cột: Kanji | Hiragana | Romaji | Nghĩa.`)
    const [kanji, kana, romaji, meaning, level = 'Custom', type = 'Danh từ', hanviet = ''] = parts.map((part) => part.trim())
    return { kanji, kana, romaji, meaning, level: normalizeLevel(level), type: type || 'Danh từ', hanviet }
  })
}

function normalizeImportedWord(input, index) {
  const { _cloudSynced, _cloudUpdatedAt, _seed, ...word } = input
  const meaning = word.meaning_vi || (word.meaning_language === 'vi' && word.meaning) || word.meaning || word.meaning_en || word.meanings?.join('; ') || ''
  const type = word.type || (Array.isArray(word.pos) ? posToType(word.pos) : word.pos) || (Array.isArray(word.pos_codes) ? posToType(word.pos_codes) : 'Chưa phân loại')
  return {
    ...word,
    id: word.id || `import-${Date.now()}-${index}`,
    kanji: word.kanji || word.term || '',
    kana: word.kana || word.reading || '',
    romaji: word.romaji || '',
    meaning,
    level: normalizeLevel(word.level),
    type,
    category: word.category || (type === 'Cụm từ' ? 'phrase' : undefined),
    meaning_language: word.meaning_language || (word.meaning_vi ? 'vi' : word.meaning_en ? 'en' : 'vi'),
  }
}

export default function DatabaseModal({ words, setWords, progress, setProgress, canEdit, isShared, onRequestEditAccess, onClose, onToast, remoteStatus, onLoadRemote }) {
  const [form, setForm] = useState(blankWord)
  const [paste, setPaste] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  function addWords(incoming) {
    if (!canEdit) throw new Error('Hãy đăng nhập để thêm mục vào kho dùng chung.')
    if (!Array.isArray(incoming)) throw new Error('Dữ liệu cần là một mảng mục học tập.')
    const valid = incoming.filter((word) => word.kanji && word.kana && word.meaning).map((word) => ({
      ...word,
      category: word.category || (word.type === 'Cụm từ' ? 'phrase' : undefined),
      meaning_language: word.meaning_language || 'vi',
    }))
    if (!valid.length) throw new Error('Không tìm thấy từ hợp lệ. Kanji, cách đọc và nghĩa là bắt buộc.')
    const existingIds = new Set(words.map((word) => word.id))
    const existingEntries = new Set(words.map(wordIdentity))
    const editedAt = new Date().toISOString()
    const additions = valid.map((word, index) => ({
      ...word,
      id: word.id || `custom-${Date.now()}-${index}`,
      _userEdited: true,
      _cloudSynced: false,
      _editedAt: editedAt,
    })).filter((word) => {
      const identity = wordIdentity(word)
      if (existingIds.has(word.id) || existingEntries.has(identity)) return false
      existingIds.add(word.id)
      existingEntries.add(identity)
      return true
    })
    if (!additions.length) throw new Error('Các từ này đã có trong kho.')
    setWords([...words, ...additions])
    onToast(`Đã thêm ${additions.length} từ vào kho.`)
    setError('')
  }

  function addSingle(event) {
    event.preventDefault()
    try {
      if (!form.kanji || !form.kana || !form.meaning) throw new Error('Hãy nhập Kanji, cách đọc và nghĩa.')
      addWords([{ ...form, id: `custom-${Date.now()}` }])
      setForm(blankWord)
    } catch (caught) { setError(caught.message) }
  }

  function importPaste() {
    try { addWords(parseText(paste)) } catch (caught) { setError(caught.message) }
  }

  async function importFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const data = file.name.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseText(text)
      const incomingWords = Array.isArray(data) ? data : data.words
      addWords(incomingWords.map(normalizeImportedWord))
      if (!Array.isArray(data) && data.progress && typeof data.progress === 'object') {
        setProgress((current) => ({ ...current, ...data.progress }))
        onToast('Đã nhập dữ liệu và tiến trình học.')
      }
    } catch (caught) { setError(caught.message || 'Không thể đọc tệp. Hãy kiểm tra định dạng JSON/CSV.') }
    event.target.value = ''
  }

  function exportFile() {
    const exportWords = words.map(({ _cloudSynced, _cloudUpdatedAt, _seed, ...word }) => word)
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), words: exportWords, progress }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kotoba-backup.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-panel database-modal" role="dialog" aria-modal="true" aria-labelledby="database-title">
        <header className="modal-header"><div><div className="eyebrow">{isShared ? 'KHO HỌC TẬP CHUNG' : 'KHO TRÊN THIẾT BỊ NÀY'}</div><h2 id="database-title">Kho học tập <span>{words.length.toLocaleString('vi-VN')} mục</span></h2></div><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button></header>
        <div className="database-scroll">
          {!canEdit && <div className="sync-notice database-edit-notice"><strong>Kho chung chỉ sửa được khi đăng nhập</strong><p>Mọi thay đổi sẽ được chia sẻ với những người dùng khác.</p><button className="primary-small" onClick={onRequestEditAccess}>Đăng nhập để sửa</button></div>}
          <section className="db-section">
            <div className="section-heading"><span>01</span><h3>Thêm một mục mới</h3></div>
            <form className="word-form" onSubmit={addSingle}>
              <input disabled={!canEdit} aria-label="Kanji" placeholder="Kanji *" value={form.kanji} onChange={(e) => setForm({ ...form, kanji: e.target.value })} />
              <input disabled={!canEdit} aria-label="Hiragana" placeholder="Hiragana *" value={form.kana} onChange={(e) => setForm({ ...form, kana: e.target.value })} />
              <input disabled={!canEdit} aria-label="Romaji" placeholder="Romaji" value={form.romaji} onChange={(e) => setForm({ ...form, romaji: e.target.value })} />
              <input disabled={!canEdit} aria-label="Nghĩa tiếng Việt" placeholder="Nghĩa tiếng Việt *" value={form.meaning} onChange={(e) => setForm({ ...form, meaning: e.target.value })} />
              <input disabled={!canEdit} aria-label="Hán Việt" placeholder="Hán Việt" value={form.hanviet} onChange={(e) => setForm({ ...form, hanviet: e.target.value })} />
              <select disabled={!canEdit} aria-label="Cấp độ" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>{['Custom', 'Ungraded', 'N5', 'N4', 'N3', 'N2', 'N1'].map((level) => <option key={level} value={level}>{level === 'Ungraded' ? 'Ngoài cấp độ' : level}</option>)}</select>
              <select disabled={!canEdit} aria-label="Loại mục" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['Danh từ', 'Động từ', 'Tính từ', 'Phó từ', 'Từ láy', 'Trợ từ', 'Liên từ', 'Từ loại khác', 'Từ vựng', 'Cụm từ', 'Kanji', 'Ngữ pháp'].map((type) => <option key={type}>{type}</option>)}</select>
              <button className="primary-small" type="submit" disabled={!canEdit}><Plus size={15} /> Thêm mục</button>
            </form>
          </section>
          <section className="db-section">
            <div className="section-heading"><span>02</span><h3>Nhập nhiều mục</h3></div>
            <p className="db-help">Dán dữ liệu phân cách bằng <code>|</code> hoặc dấu phẩy. Thứ tự cột: Kanji/cụm từ | Hiragana | Romaji | Nghĩa Việt | Cấp độ | Loại mục | Hán Việt (tùy chọn). Ví dụ: ぐっすり眠る | ぐっすりねむる | | ngủ say | Ngoài cấp độ | Cụm từ.</p>
            <textarea className="paste-area" disabled={!canEdit} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'食べる | たべる | taberu | ăn | N5 | Động từ'} rows={3} />
            <div className="import-actions">
              <button className="secondary-button" disabled={!canEdit} onClick={() => fileRef.current?.click()}><FileUp size={15} /> Chọn CSV / JSON</button>
              <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" hidden onChange={importFile} />
              <button className="primary-small" disabled={!canEdit} onClick={importPaste}>Nhập dữ liệu</button>
              <span className="format-hint">Hỗ trợ .csv · .json</span>
            </div>
          </section>
          <section className="db-section">
            <div className="section-heading"><span>03</span><h3>Mở rộng dữ liệu</h3></div>
            <p className="db-help">Kho có 2.383 Kanji, 526 mẫu ngữ pháp N5–N1 và hơn 16.000 từ ngoài JLPT; CSV N3 bổ sung 396 mục Kanji cùng từ ví dụ. JMdict có thêm 421 mục được phân loại là cụm từ/biểu thức, chọn “Cụm từ” ở bộ lọc để xem. Đã thêm ví dụ 首になる (bị đuổi việc) và ぐっすり眠る (ngủ say). {isShared ? 'Người dùng đã đăng nhập có thể thêm cụm/câu và sửa dữ liệu để chia sẻ với mọi người.' : 'Chỉnh sửa được lưu trên thiết bị này.'} Giấy phép và nguồn ở database/SOURCES.md.</p>
            <button className="secondary-button" onClick={onLoadRemote} disabled={!canEdit || remoteStatus === 'loading'}>{remoteStatus === 'loading' ? 'Đang đồng bộ toàn bộ từ…' : 'Cập nhật bộ từ OpenJLPT'}</button>
            {remoteStatus === 'error' && <span className="remote-note error-note">Nguồn dữ liệu chưa truy cập được. Kho từ có sẵn vẫn sử dụng bình thường.</span>}
            {remoteStatus === 'done' && <span className="remote-note">Đã cập nhật dữ liệu mở rộng.</span>}
          </section>
          <section className="db-footer"><div><strong>Sao lưu tiến trình</strong><span>Xuất từ vựng, Kanji, ngữ pháp và lịch sử học thành một tệp JSON.</span></div><button className="secondary-button" onClick={exportFile}><Download size={15} /> Xuất bản sao</button></section>
          {error && <div className="inline-error" role="alert">{error}</div>}
        </div>
      </section>
    </div>
  )
}
