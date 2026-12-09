import vocabularyDataUrl from '../../database/vocabulary.full.json?url'

export function posToType(codes = []) {
  if (codes.some((code) => code.startsWith('v'))) return 'Động từ'
  if (codes.some((code) => code.startsWith('adj'))) return 'Tính từ'
  if (codes.some((code) => code === 'adv' || code === 'adv-to')) return 'Phó từ'
  if (codes.includes('prt')) return 'Trợ từ'
  if (codes.includes('conj')) return 'Liên từ'
  if (codes.some((code) => ['n', 'n-pref', 'n-suf', 'pn', 'num', 'ctr'].includes(code))) return 'Danh từ'
  return 'Từ loại khác'
}

export async function loadSeedWords() {
  const response = await fetch(vocabularyDataUrl)
  if (!response.ok) throw new Error(`Bộ từ vựng dự phòng trả về HTTP ${response.status}`)
  const data = await response.json()
  if (!Array.isArray(data.words) || !data.words.length) {
    throw new Error('Bộ từ vựng dự phòng không có danh sách hợp lệ.')
  }
  return data.words.map((word) => ({
    id: word.id,
    kanji: word.term,
    kana: word.reading,
    romaji: word.romaji,
    meaning: word.meaning_vi,
    meaning_en: word.meaning,
    meaning_language: 'vi',
    hanviet: word.hanviet,
    level: word.level,
    type: word.pos,
    pos_codes: word.pos_codes,
    examples: word.examples,
    jmdict_id: word.jmdict_id,
    source_url: word.source_url,
    source_license: word.source_license,
    _seed: true,
  }))
}
