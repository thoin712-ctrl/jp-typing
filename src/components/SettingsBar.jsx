import { BookOpen, ChevronDown, Moon, Sun, Volume2 } from 'lucide-react'

const levels = ['N5', 'N4', 'N3', 'N2', 'N1', 'Ungraded', 'Custom']
const types = ['Tất cả', 'Từ vựng', 'Cụm từ', 'Kanji', 'Ngữ pháp', 'Từ láy', 'Phó từ', 'Trợ từ', 'Động từ', 'Tính từ', 'Danh từ', 'Liên từ', 'Từ loại khác']

export default function SettingsBar({ selectedLevels, setSelectedLevels, selectedType, setSelectedType, mode, setMode, theme, setTheme, onOpenDatabase, onSpeak }) {
  return (
    <div className="settings-bar">
      <div className="filter-group">
        <span className="filter-label">CẤP ĐỘ</span>
        <div className="level-select">
          {levels.map((level) => <button key={level} className={`level-option ${selectedLevels.includes(level) ? 'selected' : ''}`} onClick={() => setSelectedLevels((current) => current.includes(level) ? current.filter((value) => value !== level) : [...current, level])}>{level === 'Custom' ? 'Riêng' : level === 'Ungraded' ? 'Ngoài' : level}</button>)}
        </div>
      </div>
      <div className="filter-group type-filter">
        <span className="filter-label">LOẠI MỤC</span>
        <label className="select-wrap"><select value={selectedType} onChange={(event) => setSelectedType(event.target.value)}>{types.map((type) => <option key={type}>{type}</option>)}</select><ChevronDown size={14} /></label>
      </div>
      <div className="settings-spacer" />
      <div className="mode-toggle">
        <button className={mode === 'reading' ? 'active' : ''} onClick={() => setMode('reading')}><span lang="ja">あ</span> Cách đọc</button>
        <button className={mode === 'meaning' ? 'active' : ''} onClick={() => setMode('meaning')}><BookOpen size={14} /> Nghĩa</button>
      </div>
      <button className="icon-button theme-toggle" aria-label="Đổi giao diện sáng tối" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
      <button className="icon-button sound-toggle" title="Phát âm" aria-label="Phát âm từ hiện tại" onClick={onSpeak}><Volume2 size={17} /></button>
      <button className="icon-button database-shortcut" title="Quản lý kho học tập" aria-label="Mở kho học tập" onClick={onOpenDatabase}><BookOpen size={17} /><span>Kho học tập</span></button>
    </div>
  )
}
