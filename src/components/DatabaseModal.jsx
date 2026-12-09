import { useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import { wordIdentity } from '../vocabularyStorage'

const blankWord = { kanji: '', kana: '', romaji: '', meaning: '', hanviet: '', level: 'Custom', type: 'Danh từ' }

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

export default function DatabaseModal({ words, progress, selectedLevels, canEdit, isShared, onRequestEditAccess, onClose, onToast, onAddWords, onRetryLoad }) {
  const [form, setForm] = useState(blankWord)
  const [paste, setPaste] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function addWords(incoming) {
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
    setBusy(true)
    try {
      await onAddWords(additions)
    } finally {
      setBusy(false)
    }
    onToast(`Đã thêm ${additions.length} từ vào kho.`)
    setError('')
  }

  async function addSingle(event) {
    event.preventDefault()
    try {
      if (!form.kanji || !form.kana || !form.meaning) throw new Error('Hãy nhập Kanji, cách đọc và nghĩa.')
      await addWords([{ ...form, id: `custom-${Date.now()}` }])
      setForm(blankWord)
    } catch (caught) { setError(caught.message) }
  }

  async function importPaste() {
    try {
      await addWords(parseText(paste))
      setPaste('')
    } catch (caught) { setError(caught.message) }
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
        <header className="modal-header"><div><div className="eyebrow">{isShared ? 'KHO HỌC TẬP SUPABASE' : 'CHƯA KẾT NỐI SUPABASE'}</div><h2 id="database-title">Kho học tập <span>{words.length.toLocaleString('vi-VN')} mục đã tải</span></h2></div><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button></header>
        <div className="database-scroll">
          {!isShared && <div className="sync-notice database-edit-notice"><strong>Chưa cấu hình kết nối Supabase</strong><p>Kho từ vựng được đọc và lưu trực tiếp trong Supabase.</p><button className="primary-small" onClick={onRequestEditAccess}>Cấu hình Supabase</button></div>}
          {isShared && !canEdit && <div className="sync-notice database-edit-notice"><strong>Kho chung chỉ sửa được khi đăng nhập</strong><p>Mọi thay đổi sẽ được lưu và chia sẻ trực tiếp qua Supabase.</p><button className="primary-small" onClick={onRequestEditAccess}>Đăng nhập để sửa</button></div>}
          <section className="db-section">
            <div className="section-heading"><span>01</span><h3>Thêm một mục mới</h3></div>
            <form className="word-form" onSubmit={addSingle}>
              <input disabled={!canEdit || busy} aria-label="Kanji" placeholder="Kanji *" value={form.kanji} onChange={(e) => setForm({ ...form, kanji: e.target.value })} />
              <input disabled={!canEdit || busy} aria-label="Hiragana" placeholder="Hiragana *" value={form.kana} onChange={(e) => setForm({ ...form, kana: e.target.value })} />
              <input disabled={!canEdit || busy} aria-label="Romaji" placeholder="Romaji" value={form.romaji} onChange={(e) => setForm({ ...form, romaji: e.target.value })} />
              <input disabled={!canEdit || busy} aria-label="Nghĩa tiếng Việt" placeholder="Nghĩa tiếng Việt *" value={form.meaning} onChange={(e) => setForm({ ...form, meaning: e.target.value })} />
              <input disabled={!canEdit || busy} aria-label="Hán Việt" placeholder="Hán Việt" value={form.hanviet} onChange={(e) => setForm({ ...form, hanviet: e.target.value })} />
              <select disabled={!canEdit || busy} aria-label="Cấp độ" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>{['Custom', 'Ungraded', 'N5', 'N4', 'N3', 'N2', 'N1'].map((level) => <option key={level} value={level}>{level === 'Ungraded' ? 'Ngoài cấp độ' : level}</option>)}</select>
              <select disabled={!canEdit || busy} aria-label="Loại mục" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['Danh từ', 'Động từ', 'Tính từ', 'Phó từ', 'Từ láy', 'Trợ từ', 'Liên từ', 'Từ loại khác', 'Từ vựng', 'Cụm từ', 'Kanji', 'Ngữ pháp'].map((type) => <option key={type}>{type}</option>)}</select>
              <button className="primary-small" type="submit" disabled={!canEdit || busy}><Plus size={15} /> {busy ? 'Đang lưu…' : 'Thêm mục'}</button>
            </form>
          </section>
          <section className="db-section">
            <div className="section-heading"><span>02</span><h3>Nhập nhiều mục</h3></div>
            <p className="db-help">Dán dữ liệu phân cách bằng <code>|</code> hoặc dấu phẩy. Thứ tự cột: Kanji/cụm từ | Hiragana | Romaji | Nghĩa Việt | Cấp độ | Loại mục | Hán Việt (tùy chọn). Ví dụ: ぐっすり眠る | ぐっすりねむる | | ngủ say | Ngoài cấp độ | Cụm từ.</p>
            <textarea className="paste-area" disabled={!canEdit || busy} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'食べる | たべる | taberu | ăn | N5 | Động từ'} rows={3} />
            <div className="import-actions">
              <button className="primary-small" disabled={!canEdit || busy} onClick={importPaste}>{busy ? 'Đang lưu…' : 'Thêm các mục vào Supabase'}</button>
              <span className="format-hint">Dán nội dung phân cách bằng dấu | hoặc dấu phẩy</span>
            </div>
          </section>
          {!words.length && isShared && <section className="db-section">
            {selectedLevels.length
              ? <><p className="db-help">Chưa có mục nào trong cấp độ đã chọn hoặc chưa tải được.</p><button className="secondary-button" onClick={onRetryLoad}>Tải lại cấp độ đã chọn</button></>
              : <p className="db-help">Chưa chọn cấp độ; kho từ sẽ chỉ được đọc sau khi bạn chọn cấp độ ở thanh lọc.</p>}
          </section>}
          <section className="db-footer"><div><strong>Sao lưu tiến trình</strong><span>Xuất từ vựng, Kanji, ngữ pháp và lịch sử học thành một tệp JSON.</span></div><button className="secondary-button" onClick={exportFile}><Download size={15} /> Xuất bản sao</button></section>
          {error && <div className="inline-error" role="alert">{error}</div>}
        </div>
      </section>
    </div>
  )
}
