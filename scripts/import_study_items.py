import csv
import hashlib
import json
import re
import urllib.request
from pathlib import Path

from vocabulary_enrichment import translate_glosses


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://raw.githubusercontent.com/evanclan/OpenJLPT/main"
LEVELS = ("N5", "N4", "N3", "N2", "N1")
LICENSE = "CC-BY-SA-4.0"
CSV_PATH = ROOT / "database" / "kanji_n3_full_396.csv"
OUTPUT_PATH = ROOT / "public" / "data" / "study.full.json"
USER_PHRASES = [
    {
        "id": "phrase-user-kubi-ni-naru",
        "kanji": "首になる",
        "kana": "くびになる",
        "meaning": "bị đuổi việc; bị cho thôi việc",
        "notes": "Cụm tự nhiên là 首になる; 首になくなる không dùng với nghĩa này.",
    },
    {
        "id": "phrase-user-gussuri-nemuru",
        "kanji": "ぐっすり眠る",
        "kana": "ぐっすりねむる",
        "meaning": "ngủ say; ngủ một mạch",
        "notes": "ぐっすり diễn tả trạng thái ngủ sâu, ngon giấc.",
    },
]


def fetch_json(path):
    request = urllib.request.Request(
        f"{BASE_URL}/{path}",
        headers={"User-Agent": "Kotoba-study-items-import/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def hiragana(reading):
    return "".join(
        chr(ord(character) - 0x60)
        if "\u30a1" <= character <= "\u30f6"
        else character
        for character in reading.replace(".", "").replace("-", "").strip()
    )


def unique(values):
    return list(dict.fromkeys(value for value in values if value))


def kanji_related_words(source_words, supplemental):
    related = []
    seen = set()
    for item in [
        *({"term": term, "reading": "", "meaning": ""} for term in source_words),
        *supplemental,
    ]:
        if item["term"] in seen:
            continue
        related.append(item)
        seen.add(item["term"])
    return related


def grammar_reading(source):
    reading = source.get("reading")
    if not reading:
        reading = re.sub(
            r"[\(\uff08]([^()\uff08\uff09]*[A-Za-z][^()\uff08\uff09]*)[\)\uff09]",
            "",
            source["pattern"],
        )
    return re.sub(r"[\u301c\uff5e\u2026]", "", reading).strip()


def grammar_answer_readings(reading):
    answers = []
    for option in re.split(r"\s*/\s*", reading):
        variants = [option]
        seen = {option}
        pending = [option]
        while pending:
            value = pending.pop()
            match = re.search(r"[\(\uff08]([^()\uff08\uff09]*)[\)\uff09]", value)
            if not match:
                continue
            start, end = match.span()
            optional = value[:start] + match.group(1) + value[end:]
            omitted = value[:start] + value[end:]
            for variant in (optional, omitted):
                if variant not in seen:
                    seen.add(variant)
                    variants.append(variant)
                    pending.append(variant)
        answers.extend(
            re.sub(r"[\(\uff08\)\uff09]", "", variant)
            for variant in variants
        )
    return unique(answers)


def parse_csv_readings(value):
    values = re.split(r"[\u3001,\uff0c/\u30fb\u30fb\s]+", value.strip())
    return unique(values)


def parse_vocabulary(value, row_number):
    match = re.match(
        r"^\s*(.*?)\s*[\(\uff08]([^\)\uff09]+)[\)\uff09]\s*[-\u2013\u2014]\s*(.+?)\s*$",
        value,
    )
    if not match:
        raise ValueError(f"CSV row {row_number} has an unrecognized vocabulary: {value!r}")
    term, reading, meaning = (part.strip() for part in match.groups())
    if not term or not reading or not meaning:
        raise ValueError(f"CSV row {row_number} has an incomplete vocabulary: {value!r}")
    return term, reading, meaning


def parse_csv_items():
    if not CSV_PATH.is_file():
        raise FileNotFoundError(f"Required source CSV is missing: {CSV_PATH}")

    with CSV_PATH.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        headers = reader.fieldnames or []
        if len(headers) < 9 or headers[1] != "Kanji":
            raise ValueError("The supplied CSV does not match the expected Kanji N3 format.")
        rows = list(reader)

    if len(rows) != 396:
        raise ValueError(f"Expected 396 N3 kanji rows, received {len(rows)}.")

    kanji_rows = {}
    vocabulary = {}
    for row_number, row in enumerate(rows, start=2):
        values = list(row.values())
        character = (values[1] or "").strip()
        reading = (values[2] or "").strip()
        gloss = (values[3] or "").strip()
        if not character or not reading or not gloss:
            raise ValueError(f"CSV row {row_number} is missing a kanji, reading, or meaning.")
        if character in kanji_rows:
            raise ValueError(f"CSV row {row_number} repeats kanji {character!r}.")

        hanviet, separator, meaning_vi = gloss.partition(",")
        if not separator:
            hanviet, meaning_vi = "", gloss
        kanji_rows[character] = {
            "readings": parse_csv_readings(reading),
            "hanviet": hanviet.strip(),
            "meaning_vi": meaning_vi.strip(),
            "related_words": [],
        }

        for vocabulary_text in values[4:9]:
            if not vocabulary_text or not vocabulary_text.strip():
                continue
            term, word_reading, word_meaning = parse_vocabulary(
                vocabulary_text.strip(), row_number
            )
            identity = (term, word_reading)
            vocabulary.setdefault(
                identity,
                {
                    "term": term,
                    "reading": word_reading,
                    "meaning_vi": word_meaning,
                },
            )
            related_words = kanji_rows[character]["related_words"]
            if not any(item["term"] == term for item in related_words):
                related_words.append(
                    {"term": term, "reading": word_reading, "meaning": word_meaning}
                )

    return kanji_rows, vocabulary


def build_kanji_items(metadata, csv_kanji):
    items = []
    seen_characters = set()
    source_by_character = {}
    n3_characters = set()
    for level in LEVELS:
        rows = fetch_json(f"data/json/kanji/{level.lower()}.json")
        expected = metadata["counts"]["kanji"][level]
        if len(rows) != expected:
            raise ValueError(f"{level} kanji: expected {expected}, received {len(rows)}.")
        for source in rows:
            character = source["character"]
            if character in seen_characters:
                raise ValueError(f"OpenJLPT assigns kanji {character!r} to multiple levels.")
            seen_characters.add(character)
            source_by_character[character] = source
            if level == "N3":
                n3_characters.add(character)
            readings_display = unique(source.get("onyomi", []) + source.get("kunyomi", []))
            readings = unique(
                hiragana(reading)
                for reading in source.get("onyomi", [])
                + source.get("kunyomi", [])
                + source.get("nanori", [])
            )
            csv_data = csv_kanji.get(character) if level == "N3" else None
            if csv_data:
                readings_display = unique(readings_display + csv_data["readings"])
                readings = unique(
                    readings
                    + [hiragana(reading) for reading in csv_data["readings"]]
                )
            if not readings:
                raise ValueError(f"Kanji {character!r} has no usable reading.")
            meanings = source.get("meanings", [])
            items.append(
                {
                    "id": f"kanji-{level.lower()}-{ord(character):x}",
                    "category": "kanji",
                    "type": "Kanji",
                    "kanji": character,
                    "kana": "・".join(readings_display),
                    "readings": readings,
                    "romaji": "",
                    "meaning_en": "; ".join(meanings),
                    "meaning": csv_data["meaning_vi"] if csv_data else "",
                    "meaning_language": "vi" if csv_data else "en",
                    "hanviet": csv_data["hanviet"] if csv_data else "",
                    "level": level,
                    "onyomi": source.get("onyomi", []),
                    "kunyomi": source.get("kunyomi", []),
                    "strokes": source.get("strokes"),
                    "related_words": kanji_related_words(
                        source.get("words", []),
                        csv_data["related_words"] if csv_data else [],
                    ),
                    "source_url": (
                        "user-provided:database/kanji_n3_full_396.csv"
                        if csv_data
                        else f"{BASE_URL}/data/json/kanji/{level.lower()}.json"
                    ),
                    "source_license": (
                        "CC-BY-SA-4.0 (OpenJLPT fields); user-provided CSV fields, license unspecified"
                        if csv_data
                        else LICENSE
                    ),
                }
            )

    for character in sorted(set(csv_kanji) - n3_characters):
        csv_data = csv_kanji[character]
        source = source_by_character.get(character, {})
        readings_display = unique(
            source.get("onyomi", []) + source.get("kunyomi", []) + csv_data["readings"]
        )
        readings = unique(
            hiragana(reading)
            for reading in source.get("onyomi", [])
            + source.get("kunyomi", [])
            + source.get("nanori", [])
            + csv_data["readings"]
        )
        if not readings:
            raise ValueError(f"CSV kanji {character!r} has no usable reading.")
        related_words = kanji_related_words(
            source.get("words", []), csv_data["related_words"]
        )
        items.append(
            {
                "id": f"kanji-n3-{ord(character):x}",
                "category": "kanji",
                "type": "Kanji",
                "kanji": character,
                "kana": "・".join(readings_display),
                "readings": readings,
                "romaji": "",
                "meaning": csv_data["meaning_vi"],
                "meaning_en": "; ".join(source.get("meanings", [])),
                "meaning_language": "vi",
                "hanviet": csv_data["hanviet"],
                "level": "N3",
                "onyomi": source.get("onyomi", csv_data["readings"]),
                "kunyomi": source.get("kunyomi", []),
                "strokes": source.get("strokes"),
                "related_words": related_words,
                "source_url": (
                    "user-provided:database/kanji_n3_full_396.csv; "
                    f"{BASE_URL}/data/json/kanji/{source.get('level', 'n3').lower()}.json"
                    if source
                    else "user-provided:database/kanji_n3_full_396.csv"
                ),
                "source_license": (
                    "CC-BY-SA-4.0 (OpenJLPT fields); user-provided CSV fields, license unspecified"
                    if source
                    else "User-provided CSV; license unspecified"
                ),
            }
        )
    return items


def build_grammar_items(metadata):
    items = []
    for level in LEVELS:
        rows = fetch_json(f"data/json/grammar/{level.lower()}.json")
        expected = metadata["counts"]["grammar"][level]
        if len(rows) != expected:
            raise ValueError(f"{level} grammar: expected {expected}, received {len(rows)}.")
        for source in rows:
            pattern = source["pattern"]
            reading = grammar_reading(source)
            if not reading:
                raise ValueError(f"Grammar point {source['id']!r} has no reading.")
            display_reading = re.sub(
                r"[\(\uff08]([^()\uff08\uff09]*)[\)\uff09]", r"\1", reading
            )
            items.append(
                {
                    "id": f"grammar-{source['id']}",
                    "category": "grammar",
                    "type": "Ngữ pháp",
                    "kanji": pattern,
                    "kana": display_reading,
                    "readings": grammar_answer_readings(reading),
                    "romaji": source.get("romaji", ""),
                    "meaning": "",
                    "meaning_en": source["meaning"],
                    "meaning_language": "en",
                    "level": level,
                    "formation": source.get("formation", ""),
                    "notes": source.get("notes", ""),
                    "tags": source.get("tags", []),
                    "examples": source.get("examples", []),
                    "source_url": f"{BASE_URL}/data/json/grammar/{level.lower()}.json",
                    "source_license": LICENSE,
                }
            )
    return items


def main():
    metadata = fetch_json("data/json/meta.json")
    if metadata.get("license") != LICENSE:
        raise ValueError(f"Unexpected OpenJLPT license: {metadata.get('license')!r}")

    csv_kanji, csv_vocabulary = parse_csv_items()
    items = build_kanji_items(metadata, csv_kanji)
    items.extend(build_grammar_items(metadata))
    for term, reading in sorted(csv_vocabulary):
        word = csv_vocabulary[(term, reading)]
        digest = hashlib.sha1(f"{term}\0{reading}\0N3".encode("utf-8")).hexdigest()[:12]
        items.append(
            {
                "id": f"csv-vocab-n3-{digest}",
                "category": "vocabulary",
                "type": "Từ vựng",
                "kanji": term,
                "kana": reading,
                "romaji": "",
                "meaning": word["meaning_vi"],
                "meaning_language": "vi",
                "level": "N3",
                "hanviet": "",
                "examples": [],
                "source_url": "user-provided:database/kanji_n3_full_396.csv",
                "source_license": "User-provided CSV; license unspecified",
            }
        )
    for phrase in USER_PHRASES:
        items.append(
            {
                **phrase,
                "category": "phrase",
                "type": "Cụm từ",
                "readings": [phrase["kana"]],
                "romaji": "",
                "meaning_en": "",
                "meaning_language": "vi",
                "level": "Ungraded",
                "hanviet": "",
                "examples": [],
                "source_url": "user-provided:study-request",
                "source_license": "User-provided phrase; no external source used",
            }
        )

    translation_inputs = [
        item["meaning_en"]
        for item in items
        if item.get("meaning_en") and not item.get("meaning")
    ]
    translations = translate_glosses(translation_inputs)
    for item in items:
        if item.get("meaning_en") and not item.get("meaning"):
            item["meaning"] = translations[item["meaning_en"]]
            item["meaning_language"] = "vi"

    result = {
        "title": "Kanji, grammar, and supplemental N3 vocabulary for Kotoba",
        "openjlpt_license": LICENSE,
        "source_url": "https://github.com/evanclan/OpenJLPT",
        "supplemental_source": (
            "database/kanji_n3_full_396.csv; supplied with no author or license information"
        ),
        "translation_method": "Machine-translated English glosses; not human-reviewed.",
        "counts": {
            "kanji": sum(item["category"] == "kanji" for item in items),
            "grammar": sum(item["category"] == "grammar" for item in items),
            "supplemental_vocabulary": sum(
                item["category"] == "vocabulary" for item in items
            ),
            "user_phrases": sum(item["category"] == "phrase" for item in items),
        },
        "items": items,
    }
    OUTPUT_PATH.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(items)} study items to {OUTPUT_PATH}")
    print(json.dumps(result["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main()
