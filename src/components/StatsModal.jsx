import { BarChart3, Clock3, RotateCcw, Target, X } from 'lucide-react'

function formatTime(seconds) {
  if (!seconds) return '—'
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export default function StatsModal({ words, progress, session, onClose, onPracticeMissed, onPracticeLearned }) {
  const practiced = Object.values(progress).filter((entry) => entry.seen > 0)
  const learned = words.filter((word) => (progress[word.id]?.seen || 0) > 0)
  const totalCorrect = practiced.reduce((sum, entry) => sum + entry.correct, 0)
  const totalWrong = practiced.reduce((sum, entry) => sum + entry.wrong, 0)
  const accuracy = totalCorrect + totalWrong ? Math.round(totalCorrect / (totalCorrect + totalWrong) * 100) : 0
  const recent = words
    .map((word) => ({ word, stats: progress[word.id] || {} }))
    .filter(({ stats }) => stats.seen > 0 && Number.isFinite(Date.parse(stats.lastSeen)))
    .sort((a, b) => Date.parse(b.stats.lastSeen) - Date.parse(a.stats.lastSeen))
    .slice(0, 5)
  const missed = words.map((word) => ({ word, stats: progress[word.id] || {} })).filter(({ stats }) => stats.wrong > 0).sort((a, b) => (b.stats.wrong - a.stats.wrong) || ((a.stats.correct || 0) - (b.stats.correct || 0))).slice(0, 5)

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-panel stats-modal" role="dialog" aria-modal="true" aria-labelledby="stats-title">
        <header className="modal-header"><div><div className="eyebrow">YOUR LEARNING JOURNEY</div><h2 id="stats-title">Lịch sử học tập</h2></div><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button></header>
        <div className="stats-scroll">
          <div className="stat-grid">
            <article className="stat-card"><BookIcon /><strong>{practiced.length}</strong><span>MỤC ĐÃ GẶP</span><small>trong {words.length} mục khả dụng</small></article>
            <article className="stat-card"><Target size={17} /><strong>{accuracy}<i>%</i></strong><span>ĐỘ CHÍNH XÁC</span><small>{totalCorrect} đúng · {totalWrong} sai</small></article>
            <article className="stat-card"><BarChart3 size={17} /><strong>{session.wpm}</strong><span>TỐC ĐỘ WPM</span><small>từ/phút phiên này</small></article>
            <article className="stat-card"><Clock3 size={17} /><strong>{formatTime(session.seconds)}</strong><span>THỜI GIAN HỌC</span><small>phiên hiện tại</small></article>
          </div>
          <section className="history-section">
            <div className="missed-title"><div><div className="eyebrow">HOẠT ĐỘNG GẦN ĐÂY</div><h3>Mục vừa luyện</h3></div><span className="missed-count">{recent.length} mục</span></div>
            {recent.length ? <div className="history-list">{recent.map(({ word, stats }) => <div className="history-row" key={word.id}><div className="history-word"><strong lang="ja">{word.kanji || word.kana}</strong><span lang="ja">{word.kana} · {word.meaning}</span></div><div className="history-result"><span className="history-correct">{stats.correct || 0} đúng</span><span className="history-wrong">{stats.wrong || 0} sai</span><time dateTime={stats.lastSeen}>{new Date(stats.lastSeen).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div></div>)}</div> : <div className="empty-missed">Chưa có lịch sử luyện tập — hãy bắt đầu với một mục nhé.</div>}
            <button className="practice-learned" disabled={!learned.length} onClick={() => onPracticeLearned(learned.map((word) => word.id))}><RotateCcw size={15} /> Ôn tập tất cả {learned.length.toLocaleString('vi-VN')} mục đã học</button>
          </section>
          <section className="missed-section">
            <div className="missed-title"><div><div className="eyebrow">GỢI Ý ÔN TẬP</div><h3>Hay gõ sai nhất</h3></div><span className="missed-count">{missed.length} mục</span></div>
            {missed.length ? <div className="missed-list">{missed.map(({ word, stats }) => <div className="missed-row" key={word.id}><div className="missed-word"><strong lang="ja">{word.kanji}</strong><span>{word.meaning}</span></div><span className="missed-reading" lang="ja">{word.kana}</span><span className="missed-errors">{stats.wrong} lỗi</span></div>)}</div> : <div className="empty-missed">Chưa có mục sai — cứ tiếp tục luyện tập nhé.</div>}
            <button className="practice-missed" disabled={!missed.length} onClick={() => onPracticeMissed(missed.map((item) => item.word.id))}><RotateCcw size={15} /> Luyện tập riêng các mục hay sai</button>
          </section>
        </div>
      </section>
    </div>
  )
}

function BookIcon() {
  return <span className="stat-book-icon">本</span>
}
