import { useMemo, useState } from 'react'
import { Volume2 } from 'lucide-react'

const basicRows = [
  { label: 'あ行', hiragana: ['あ', 'い', 'う', 'え', 'お'], katakana: ['ア', 'イ', 'ウ', 'エ', 'オ'], romaji: ['a', 'i', 'u', 'e', 'o'] },
  { label: 'か行', hiragana: ['か', 'き', 'く', 'け', 'こ'], katakana: ['カ', 'キ', 'ク', 'ケ', 'コ'], romaji: ['ka', 'ki', 'ku', 'ke', 'ko'] },
  { label: 'さ行', hiragana: ['さ', 'し', 'す', 'せ', 'そ'], katakana: ['サ', 'シ', 'ス', 'セ', 'ソ'], romaji: ['sa', 'shi', 'su', 'se', 'so'] },
  { label: 'た行', hiragana: ['た', 'ち', 'つ', 'て', 'と'], katakana: ['タ', 'チ', 'ツ', 'テ', 'ト'], romaji: ['ta', 'chi', 'tsu', 'te', 'to'] },
  { label: 'な行', hiragana: ['な', 'に', 'ぬ', 'ね', 'の'], katakana: ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'], romaji: ['na', 'ni', 'nu', 'ne', 'no'] },
  { label: 'は行', hiragana: ['は', 'ひ', 'ふ', 'へ', 'ほ'], katakana: ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'], romaji: ['ha', 'hi', 'fu', 'he', 'ho'] },
  { label: 'ま行', hiragana: ['ま', 'み', 'む', 'め', 'も'], katakana: ['マ', 'ミ', 'ム', 'メ', 'モ'], romaji: ['ma', 'mi', 'mu', 'me', 'mo'] },
  { label: 'や行', hiragana: ['や', '', 'ゆ', '', 'よ'], katakana: ['ヤ', '', 'ユ', '', 'ヨ'], romaji: ['ya', '', 'yu', '', 'yo'] },
  { label: 'ら行', hiragana: ['ら', 'り', 'る', 'れ', 'ろ'], katakana: ['ラ', 'リ', 'ル', 'レ', 'ロ'], romaji: ['ra', 'ri', 'ru', 're', 'ro'] },
  { label: 'わ行', hiragana: ['わ', '', '', '', 'を'], katakana: ['ワ', '', '', '', 'ヲ'], romaji: ['wa', '', '', '', 'wo'] },
]
const nasal = { hiragana: 'ん', katakana: 'ン', romaji: 'n' }
const voicedRows = [
  { label: 'が行', hiragana: ['が', 'ぎ', 'ぐ', 'げ', 'ご'], katakana: ['ガ', 'ギ', 'グ', 'ゲ', 'ゴ'], romaji: ['ga', 'gi', 'gu', 'ge', 'go'] },
  { label: 'ざ行', hiragana: ['ざ', 'じ', 'ず', 'ぜ', 'ぞ'], katakana: ['ザ', 'ジ', 'ズ', 'ゼ', 'ゾ'], romaji: ['za', 'ji', 'zu', 'ze', 'zo'] },
  { label: 'だ行', hiragana: ['だ', 'ぢ', 'づ', 'で', 'ど'], katakana: ['ダ', 'ヂ', 'ヅ', 'デ', 'ド'], romaji: ['da', 'ji', 'zu', 'de', 'do'] },
  { label: 'ば行', hiragana: ['ば', 'び', 'ぶ', 'べ', 'ぼ'], katakana: ['バ', 'ビ', 'ブ', 'ベ', 'ボ'], romaji: ['ba', 'bi', 'bu', 'be', 'bo'] },
  { label: 'ぱ行', hiragana: ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'], katakana: ['パ', 'ピ', 'プ', 'ペ', 'ポ'], romaji: ['pa', 'pi', 'pu', 'pe', 'po'] },
]
const combinationRows = [
  { label: 'きゃ行', hiragana: ['きゃ', 'きゅ', 'きょ'], katakana: ['キャ', 'キュ', 'キョ'], romaji: ['kya', 'kyu', 'kyo'] },
  { label: 'しゃ行', hiragana: ['しゃ', 'しゅ', 'しょ'], katakana: ['シャ', 'シュ', 'ショ'], romaji: ['sha', 'shu', 'sho'] },
  { label: 'ちゃ行', hiragana: ['ちゃ', 'ちゅ', 'ちょ'], katakana: ['チャ', 'チュ', 'チョ'], romaji: ['cha', 'chu', 'cho'] },
  { label: 'にゃ行', hiragana: ['にゃ', 'にゅ', 'にょ'], katakana: ['ニャ', 'ニュ', 'ニョ'], romaji: ['nya', 'nyu', 'nyo'] },
  { label: 'ひゃ行', hiragana: ['ひゃ', 'ひゅ', 'ひょ'], katakana: ['ヒャ', 'ヒュ', 'ヒョ'], romaji: ['hya', 'hyu', 'hyo'] },
  { label: 'みゃ行', hiragana: ['みゃ', 'みゅ', 'みょ'], katakana: ['ミャ', 'ミュ', 'ミョ'], romaji: ['mya', 'myu', 'myo'] },
  { label: 'りゃ行', hiragana: ['りゃ', 'りゅ', 'りょ'], katakana: ['リャ', 'リュ', 'リョ'], romaji: ['rya', 'ryu', 'ryo'] },
  { label: 'ぎゃ行', hiragana: ['ぎゃ', 'ぎゅ', 'ぎょ'], katakana: ['ギャ', 'ギュ', 'ギョ'], romaji: ['gya', 'gyu', 'gyo'] },
  { label: 'じゃ行', hiragana: ['じゃ', 'じゅ', 'じょ'], katakana: ['ジャ', 'ジュ', 'ジョ'], romaji: ['ja', 'ju', 'jo'] },
  { label: 'びゃ行', hiragana: ['びゃ', 'びゅ', 'びょ'], katakana: ['ビャ', 'ビュ', 'ビョ'], romaji: ['bya', 'byu', 'byo'] },
  { label: 'ぴゃ行', hiragana: ['ぴゃ', 'ぴゅ', 'ぴょ'], katakana: ['ピャ', 'ピュ', 'ピョ'], romaji: ['pya', 'pyu', 'pyo'] },
]

function rowCells(row, script) {
  const kana = row[script]
  return kana.map((character, index) => ({ character, romaji: row.romaji[index] }))
}

function shuffled(entries) {
  const result = [...entries]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function speak(character) {
  if (!window.speechSynthesis) return false
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(character)
  utterance.lang = 'ja-JP'
  utterance.rate = 0.8
  window.speechSynthesis.speak(utterance)
  return true
}

export default function AlphabetTab() {
  const [script, setScript] = useState('hiragana')
  const [quiz, setQuiz] = useState(null)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState('')
  const [speechError, setSpeechError] = useState(false)
  const scriptLabel = script === 'hiragana' ? 'Hiragana' : 'Katakana'

  const allEntries = useMemo(() => [
    ...basicRows.flatMap((row) => rowCells(row, script)).filter((cell) => cell.character),
    { character: nasal[script], romaji: nasal.romaji },
    ...voicedRows.flatMap((row) => rowCells(row, script)).filter((cell) => cell.character),
    ...combinationRows.flatMap((row) => rowCells(row, script)).filter((cell) => cell.character),
  ], [script])

  function startQuiz() {
    setQuiz({ entries: shuffled(allEntries), index: 0, correct: 0, complete: false })
    setAnswer('')
    setFeedback('')
  }

  function submitAnswer(event) {
    event.preventDefault()
    if (!quiz || quiz.complete || quiz.answered || !answer.trim()) return
    const currentEntry = quiz.entries[quiz.index]
    if (answer.trim().toLowerCase() !== currentEntry.romaji) {
      setFeedback('wrong')
      return
    }
    const isLast = quiz.index + 1 === quiz.entries.length
    setQuiz({ ...quiz, correct: quiz.correct + 1, answered: true, complete: isLast })
    setFeedback('correct')
  }

  function nextQuizQuestion() {
    if (!quiz || quiz.complete || !quiz.answered) return
    setQuiz({ ...quiz, index: quiz.index + 1, answered: false })
    setAnswer('')
    setFeedback('')
  }

  return (
    <section className="alphabet-page">
      <header className="alphabet-heading">
        <div>
          <div className="eyebrow">BƯỚC ĐẦU TIẾNG NHẬT</div>
          <h1>Học bảng chữ cái</h1>
          <p>Chọn một chữ để nghe cách phát âm. Bắt đầu với 46 âm cơ bản, sau đó học âm đục và âm ghép.</p>
        </div>
        <div className="alphabet-script-toggle" role="group" aria-label="Chọn bảng chữ cái">
          {['hiragana', 'katakana'].map((value) => (
            <button key={value} className={script === value ? 'active' : ''} onClick={() => { setScript(value); setQuiz(null); setFeedback('') }}>
              {value === 'hiragana' ? 'ひらがな' : 'カタカナ'}<span>{value === 'hiragana' ? 'Hiragana' : 'Katakana'}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="alphabet-content">
        <div className="alphabet-main">
          <section className="kana-section">
            <div className="kana-section-heading"><h2>Âm cơ bản</h2><span>Gojuon · 46 âm</span></div>
            <div className="kana-chart">
              {basicRows.map((row) => (
                <div className="kana-row" key={row.label}>
                  <strong>{row.label}</strong>
                  {rowCells(row, script).map((cell, index) => cell.character
                    ? <KanaCell key={cell.character} {...cell} onSpeak={setSpeechError} />
                    : <div key={`${row.label}-${index}`} className="kana-empty" aria-hidden="true" />)}
                </div>
              ))}
              <div className="kana-row"><strong>ん</strong><KanaCell {...{ character: nasal[script], romaji: nasal.romaji }} onSpeak={setSpeechError} /></div>
            </div>
            <p className="kana-note">ん / ン là âm mũi “n”, được đặt riêng ở cuối bảng.</p>
          </section>

          <section className="kana-section">
            <div className="kana-section-heading"><h2>Âm đục và bán đục</h2><span>Dakuten · Handakuten</span></div>
            <div className="kana-chart">
              {voicedRows.map((row) => (
                <div className="kana-row" key={row.label}>
                  <strong>{row.label}</strong>
                  {rowCells(row, script).map((cell) => <KanaCell key={cell.character} {...cell} onSpeak={setSpeechError} />)}
                </div>
              ))}
            </div>
          </section>

          <section className="kana-section">
            <div className="kana-section-heading"><h2>Âm ghép</h2><span>Yoon · kết hợp với ゃ / ゅ / ょ nhỏ</span></div>
            <div className="kana-chart combination-chart">
              {combinationRows.map((row) => (
                <div className="kana-row" key={row.label}>
                  <strong>{row.label}</strong>
                  {rowCells(row, script).map((cell) => <KanaCell key={cell.character} {...cell} onSpeak={setSpeechError} />)}
                </div>
              ))}
            </div>
          </section>
          {speechError && <p className="alphabet-speech-error" role="status">Trình duyệt này không hỗ trợ phát âm.</p>}
        </div>

        <aside className="alphabet-quiz">
          <div className="eyebrow">LUYỆN NHỚ</div>
          <h2>Gõ Romaji</h2>
          <p>Nhìn chữ {scriptLabel} rồi gõ cách đọc bằng chữ cái Latin.</p>
          {!quiz ? (
            <button className="primary-small" onClick={startQuiz}>Bắt đầu kiểm tra</button>
          ) : quiz.complete ? (
            <div className="quiz-complete"><strong>Hoàn thành!</strong><span>Đúng {quiz.correct}/{quiz.entries.length} chữ.</span><button className="primary-small" onClick={startQuiz}>Luyện lại</button></div>
          ) : (
            <>
              <div className="quiz-progress">{quiz.index + 1} / {quiz.entries.length}</div>
              <button className="quiz-character" onClick={() => setSpeechError(!speak(quiz.entries[quiz.index].character))}>
                {quiz.entries[quiz.index].character}<Volume2 size={17} />
              </button>
              <form className="quiz-form" onSubmit={submitAnswer}>
                <label htmlFor="kana-romaji-answer">Cách đọc</label>
                <input id="kana-romaji-answer" autoComplete="off" autoCapitalize="off" disabled={quiz.answered} value={answer} onChange={(event) => { setAnswer(event.target.value); setFeedback('') }} placeholder="ví dụ: ka" />
                {feedback === 'wrong' && <span className="quiz-feedback wrong">Chưa đúng. Đáp án: {quiz.entries[quiz.index].romaji}</span>}
                {feedback === 'correct' && <span className="quiz-feedback correct">Chính xác!</span>}
                {quiz.answered
                  ? <button className="primary-small" type="button" onClick={nextQuizQuestion}>Tiếp tục</button>
                  : <button className="primary-small" type="submit">Kiểm tra</button>}
              </form>
            </>
          )}
        </aside>
      </div>
    </section>
  )
}

function KanaCell({ character, romaji, onSpeak }) {
  return (
    <button
      className="kana-cell"
      type="button"
      title={`Nghe ${character} (${romaji})`}
      onClick={() => onSpeak(!speak(character))}
    >
      <span>{character}</span><small>{romaji}</small>
    </button>
  )
}
