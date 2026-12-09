import io
import json
import re
import sqlite3
import urllib.request
import zipfile
from pathlib import Path

from vocabulary_enrichment import build_hanviet_map, hanviet_for_term, translate_glosses


ROOT = Path(__file__).resolve().parents[1]
JLPT_PATH = ROOT / "database" / "vocabulary.full.json"
OUTPUT_PATH = ROOT / "public" / "data" / "vocabulary.ungraded.json"
DATABASE_PATH = ROOT / "database" / "kotoba.sqlite"
SCHEMA_PATH = ROOT / "database" / "full_schema.sql"
RELEASE_API = "https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest"
SOURCE_REPOSITORY = "https://github.com/scriptin/jmdict-simplified"
SOURCE_PROJECT = "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project"
SOURCE_LICENSE = "CC-BY-SA-4.0"
SOURCE_LICENSE_URL = "https://www.edrdg.org/edrdg/licence.html"

KANA_ROMAJI = {
    "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
    "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko",
    "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho",
    "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu", "よ": "yo",
    "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro",
    "わ": "wa", "ゐ": "wi", "ゑ": "we", "を": "wo", "ん": "n",
    "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
    "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
    "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
    "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
    "ゔ": "vu", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ゎ": "wa",
}

YOON_ENDINGS = {"ゃ": ("ya", "a"), "ゅ": ("yu", "u"), "ょ": ("yo", "o")}
YOON_ROMAJI = {
    f"{base}{small}": f"{romaji}{vowel if romaji in {'sh', 'j', 'ch'} else glide}"
    for base, romaji in {
        "き": "k", "ぎ": "g", "し": "sh", "じ": "j", "ち": "ch",
        "ぢ": "j", "に": "n", "ひ": "h", "び": "b", "ぴ": "p",
        "み": "m", "り": "r",
    }.items()
    for small, (glide, vowel) in YOON_ENDINGS.items()
}

EXTRA_ROMAJI = {
    "いぇ": "ye", "うぃ": "wi", "うぇ": "we", "うぉ": "wo",
    "きぇ": "kye", "ぎぇ": "gye", "しぇ": "she", "じぇ": "je",
    "ちぇ": "che", "にぇ": "nye", "ひぇ": "hye", "びぇ": "bye",
    "ぴぇ": "pye", "みぇ": "mye", "りぇ": "rye", "つぁ": "tsa",
    "つぃ": "tsi", "つぇ": "tse", "つぉ": "tso", "ふぁ": "fa",
    "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo", "ふゅ": "fyu",
}
YOON_ROMAJI.update(EXTRA_ROMAJI)


def fetch_json(url):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Kotoba-JMdict-import/1.0", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch_common_words():
    release = fetch_json(RELEASE_API)
    asset = next(
        (
            item for item in release.get("assets", [])
            if item.get("name", "").startswith("jmdict-eng-common-")
            and item.get("name", "").endswith(".json.zip")
        ),
        None,
    )
    if asset is None:
        raise ValueError("Latest JMdict release does not contain its common English JSON archive.")

    request = urllib.request.Request(
        asset["browser_download_url"],
        headers={"User-Agent": "Kotoba-JMdict-import/1.0"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        archive_bytes = response.read()
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        json_files = [name for name in archive.namelist() if name.endswith(".json")]
        if len(json_files) != 1:
            raise ValueError(f"Expected one JSON file in JMdict archive, found {len(json_files)}.")
        data = json.loads(archive.read(json_files[0]).decode("utf-8"))
    if data.get("commonOnly") is not True or not isinstance(data.get("words"), list):
        raise ValueError("Downloaded JMdict data is not the expected common-only dictionary.")
    return release, data


def primary_reading(reading):
    return re.split(r"[・･]", reading, maxsplit=1)[0].strip()


def to_hiragana(text):
    normalized = []
    for character in text:
        codepoint = ord(character)
        if 0x30A1 <= codepoint <= 0x30F6:
            normalized.append(chr(codepoint - 0x60))
        else:
            normalized.append(character)
    return "".join(normalized)


def kana_to_romaji(reading):
    kana = to_hiragana(reading)
    result = []
    index = 0
    while index < len(kana):
        character = kana[index]
        if character == "っ":
            next_pair = kana[index + 1:index + 3]
            next_syllable = YOON_ROMAJI.get(next_pair) or KANA_ROMAJI.get(kana[index + 1:index + 2], "")
            if next_syllable:
                result.append("t" if next_syllable.startswith("ch") else next_syllable[0])
            index += 1
            continue
        pair = kana[index:index + 2]
        if pair in YOON_ROMAJI:
            result.append(YOON_ROMAJI[pair])
            index += 2
            continue
        if character == "ん":
            next_character = kana[index + 1:index + 2]
            result.append("nn" if next_character in "あいうえおやゆよ" else "n")
        elif character == "ー":
            previous = next((letter for letter in reversed("".join(result)) if letter in "aeiou"), "")
            result.append(previous)
        else:
            result.append(KANA_ROMAJI.get(character, character))
        index += 1
    return "".join(result)


def select_writing(entry):
    forms = entry.get("kanji", [])
    common = [form for form in forms if form.get("common")]
    return (common or forms)[0]["text"] if forms else ""


def select_reading(entry, writing):
    readings = entry.get("kana", [])
    applicable = [
        item for item in readings
        if not item.get("appliesToKanji")
        or "*" in item["appliesToKanji"]
        or not writing
        or writing in item["appliesToKanji"]
    ]
    common = [item for item in applicable if item.get("common")]
    selected = (common or applicable or readings)
    return primary_reading(selected[0]["text"]) if selected else ""


def english_glosses(entry):
    glosses = []
    for sense in entry.get("sense", []):
        for gloss in sense.get("gloss", []):
            text = gloss.get("text", "").strip()
            if gloss.get("lang") == "eng" and text and text not in glosses:
                glosses.append(text)
    return glosses[:4]


def pos_codes(entry):
    codes = []
    for sense in entry.get("sense", []):
        for code in sense.get("partOfSpeech", []):
            if code not in codes:
                codes.append(code)
    return codes


def pos_label(codes):
    if any(code.startswith("v") for code in codes):
        return "Động từ"
    if any(code.startswith("adj") for code in codes):
        return "Tính từ"
    if any(code.startswith("adv") for code in codes):
        return "Phó từ"
    if any(code == "prt" for code in codes):
        return "Trợ từ"
    if any(code == "conj" for code in codes):
        return "Liên từ"
    if any(code.startswith(("n", "pn", "num", "ctr")) for code in codes):
        return "Danh từ"
    return "Từ loại khác"


def read_jlpt_identities():
    with JLPT_PATH.open(encoding="utf-8") as source:
        data = json.load(source)
    return {(word["term"], word["reading"]) for word in data["words"]}


def build_records(source_words, known_identities, char_map):
    records = []
    identities = set(known_identities)
    for entry in source_words:
        term = select_writing(entry)
        reading = select_reading(entry, term)
        glosses = english_glosses(entry)
        identity = (term or reading, reading)
        if not reading or not glosses or identity in identities:
            continue
        identities.add(identity)
        codes = pos_codes(entry)
        meaning_en = "; ".join(glosses)
        records.append({
            "id": f"jmdict-common-{entry['id']}",
            "kanji": term or reading,
            "kana": reading,
            "romaji": kana_to_romaji(reading),
            "meaning": "",
            "meaning_en": meaning_en,
            "meaning_language": "vi",
            "hanviet": hanviet_for_term(term, char_map) if term else "",
            "level": "Ungraded",
            "type": pos_label(codes),
            "pos_codes": codes,
            "examples": [],
            "jmdict_id": entry["id"],
            "source_url": SOURCE_PROJECT,
            "source_license": SOURCE_LICENSE,
        })
    return records


def write_database(records):
    with sqlite3.connect(DATABASE_PATH) as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        parameters = [
            {
                **record,
                "term": record["kanji"],
                "reading": record["kana"],
                "meaning": record["meaning_en"],
                "meaning_vi": record["meaning"],
                "meaning_language": "en",
                "pos": record["type"],
                "pos_codes_json": json.dumps(record["pos_codes"], ensure_ascii=False),
                "examples_json": json.dumps(record["examples"], ensure_ascii=False),
            }
            for record in records
        ]
        before = connection.total_changes
        connection.executemany(
            """
            INSERT OR IGNORE INTO ungraded_vocabulary
                (id, term, reading, romaji, meaning, meaning_vi, hanviet, meaning_language,
                 level, pos, pos_codes_json, examples_json, jmdict_id, source_url, source_license)
            VALUES
                (:id, :term, :reading, :romaji, :meaning, :meaning_vi, :hanviet, :meaning_language,
                 :level, :pos, :pos_codes_json, :examples_json, :jmdict_id, :source_url, :source_license)
            """,
            parameters,
        )
        inserted = connection.total_changes - before
        connection.executemany(
            """
            UPDATE ungraded_vocabulary
            SET meaning = :meaning, meaning_vi = :meaning_vi, hanviet = :hanviet
            WHERE id = :id
            """,
            parameters,
        )
        total = connection.execute("SELECT COUNT(*) FROM ungraded_vocabulary").fetchone()[0]
    return inserted, total


def main():
    release, dictionary = fetch_common_words()
    known_identities = read_jlpt_identities()
    records = build_records(dictionary["words"], known_identities, build_hanviet_map())
    if not records:
        raise ValueError("No new JMdict records remain after removing JLPT duplicates.")

    translations = translate_glosses([record["meaning_en"] for record in records])
    for record in records:
        record["meaning"] = translations[record["meaning_en"]]

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    result = {
        "title": "JMdict common Japanese vocabulary without JLPT level",
        "source": SOURCE_REPOSITORY,
        "source_project": SOURCE_PROJECT,
        "source_license": SOURCE_LICENSE,
        "source_license_url": SOURCE_LICENSE_URL,
        "dictionary_version": release.get("tag_name", dictionary.get("version", "")),
        "dictionary_date": dictionary.get("dictDate", ""),
        "common_source_entries": len(dictionary["words"]),
        "excluded_overlapping_or_invalid": len(dictionary["words"]) - len(records),
        "count": len(records),
        "words": records,
    }
    OUTPUT_PATH.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    inserted, database_total = write_database(records)
    print(f"Source common entries: {len(dictionary['words'])}")
    print(f"Overlapping or invalid entries skipped: {result['excluded_overlapping_or_invalid']}")
    print(f"Ungraded entries written: {len(records)}")
    print(f"SQLite rows inserted: {inserted}; total ungraded rows: {database_total}")
    print(f"Output: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
