const syllables = {
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ', bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  shi: 'し', chi: 'ち', tsu: 'つ', dzu: 'づ', ji: 'じ',
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ', za: 'ざ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と', da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ', ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を', nn: 'ん', '-': 'ー',
}

export function romajiToHiragana(input = '') {
  const text = input.toLowerCase().replace(/[\u30a1-\u30f6]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  )
  let result = ''
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    if (rest.startsWith('n')) {
      if (rest.startsWith('nn')) {
        result += 'ん'
        i += 2
        continue
      }
      if (/^n(?![aiueoyn])/.test(rest)) {
        result += 'ん'
        i += 1
        continue
      }
    }
    if (rest.startsWith('tch')) {
      result += 'っ'
      i += 1
      continue
    }
    if (i + 1 < text.length && text[i] === text[i + 1] && /[bcdfghjklmpqrstvwxyz]/.test(text[i]) && text[i] !== 'n') {
      result += 'っ'
      i += 1
      continue
    }
    let matched = false
    for (const size of [3, 2, 1]) {
      const part = text.slice(i, i + size)
      if (syllables[part]) {
        result += syllables[part]
        i += size
        matched = true
        break
      }
    }
    if (!matched) {
      result += text[i]
      i += 1
    }
  }
  return result
}

export function normalizeKana(input = '') {
  return romajiToHiragana(input.trim().replace(/\s/g, '').replace(/　/g, ''))
}

export function primaryReading(input = '') {
  return input.split(/[・･]/, 1)[0].trim()
}

export function normalizeText(input = '') {
  return input.trim().toLocaleLowerCase('vi').normalize('NFC').replace(/\s+/g, ' ')
}
