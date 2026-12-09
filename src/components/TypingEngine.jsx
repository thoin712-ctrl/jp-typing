import { useEffect, useRef } from 'react'
import { Check, Lightbulb, SkipForward } from 'lucide-react'
import { normalizeKana, normalizeText, primaryReading, romajiToHiragana } from '../romajiConverter'

function acceptedAnswers(word, mode) {
  if (mode === 'reading') {
    const readings = word.readings?.length ? word.readings : [primaryReading(word.kana)]
    return readings.map(normalizeKana).filter(Boolean)
  }
  return word.meaning.split(/[,/，／;；]/).map(normalizeText).filter(Boolean)
}

export default function TypingEngine({ word, mode, onCorrect, onSkip, onHint, feedback, setFeedback, input, setInput, focusSignal }) {
  const inputRef = useRef(null)
  const answers = acceptedAnswers(word, mode)
  const converted = mode === 'reading' ? normalizeKana(input) : normalizeText(input)
  const completed = feedback === 'correct'
  const reviewing = feedback === 'review'
  const answered = completed || reviewing

  useEffect(() => { inputRef.current?.focus() }, [focusSignal, word.id, mode])

  useEffect(() => {
    if (completed) return
    if (answers.some((answer) => answer === converted && converted.length > 0)) {
      setFeedback('correct')
      onCorrect()
    }
  }, [answers, converted, completed, onCorrect, setFeedback])

  function handleChange(event) {
    const value = event.target.value
    setInput(value)
    setFeedback('')
    const current = mode === 'reading' ? normalizeKana(value) : normalizeText(value)
    if (current.length && !answers.some((answer) => answer.startsWith(current))) {
      setFeedback('wrong')
    }
  }

  function handleKeyDown(event) {
    if (answered) {
      if (event.key === 'Enter') {
        event.preventDefault()
        onSkip('next')
      }
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (input.trim()) setFeedback('review')
      else onSkip('skip')
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      onSkip('skip')
      return
    }
    if (event.key === 'Tab' || (event.ctrlKey && event.key.toLowerCase() === 'h')) {
      event.preventDefault()
      onHint()
    }
  }

  const expected = answers[0] || ''
  const chars = mode === 'reading' ? [...converted] : [...input]

  return (
    <section className="typing-section">
      <div className="typing-feedback" aria-live="polite">
        {completed
          ? <><Check size={15} /> CHÍNH XÁC · ENTER ĐỂ TIẾP TỤC</>
          : reviewing
            ? <span className="feedback-wrong">ĐÃ HIỆN ĐÁP ÁN VÀ THÔNG TIN · ENTER ĐỂ TIẾP TỤC</span>
            : feedback === 'wrong'
              ? <span className="feedback-wrong">CHƯA ĐÚNG · NHẤN ENTER ĐỂ HIỆN ĐÁP ÁN</span>
              : <span>NHẬP ĐÁP ÁN CỦA BẠN</span>}
      </div>
      <div className={`typing-box ${feedback === 'wrong' ? 'has-error' : ''} ${completed ? 'is-complete' : ''}`} onClick={() => inputRef.current?.focus()}>
        <div className={`typed-preview ${mode === 'reading' ? 'japanese-type' : ''}`} aria-hidden="true">
          {chars.map((char, index) => {
            const isCorrect = expected[index] === char || (mode === 'meaning' && answers.some((answer) => answer[index] === char))
            return <span key={`${index}-${char}`} className={completed || isCorrect ? 'char-correct' : 'char-wrong'}>{char}</span>
          })}
          {reviewing && <><span className="review-separator"> → </span>{[...expected].map((char, index) => <span key={`answer-${index}`} className="char-correct">{char}</span>)}</>}
          <span className="typing-caret" />
        </div>
        <input
          ref={inputRef}
          value={input}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck="false"
          readOnly={answered}
          aria-label={mode === 'reading' ? 'Gõ cách đọc bằng romaji hoặc kana' : word.meaning_language === 'en' ? 'Type the English meaning' : 'Gõ nghĩa tiếng Việt'}
          placeholder={mode === 'reading' ? 'taberu → たべる' : word.meaning_language === 'en' ? 'type the English meaning…' : 'gõ nghĩa tiếng Việt…'}
          className="typing-input"
        />
      </div>
      <div className="typing-hints">
        <span>{mode === 'reading' ? <><kbd>romaji</kbd> tự chuyển thành hiragana · gõ <kbd>nn</kbd> để tạo ん</> : <>Nhiều nghĩa được phân cách bằng dấu phẩy, dấu / hoặc dấu chấm phẩy</>}</span>
        {mode === 'reading' && <span className="converter-preview">{input ? `↳ ${romajiToHiragana(input)}` : ''}</span>}
      </div>
      <div className="typing-actions">
        {!answered && <button className="action-button hint-action" onClick={onHint}><Lightbulb size={15} /> Gợi ý <kbd>Tab</kbd></button>}
        {!answered && <button className="action-button skip-action" onClick={() => onSkip('skip')}><SkipForward size={15} /> Bỏ qua <kbd>Esc</kbd></button>}
        <button className="next-action" onClick={() => {
          if (answered) onSkip('next')
          else if (input.trim()) setFeedback('review')
          else onSkip('skip')
        }}>{answered ? 'Mục tiếp theo' : input.trim() ? 'Hiện đáp án' : 'Bỏ qua'} <span>↵</span></button>
      </div>
    </section>
  )
}
