import argparse
import json
import sqlite3
import urllib.request
from collections import Counter
from pathlib import Path

from vocabulary_enrichment import build_hanviet_map, hanviet_for_term, translate_glosses


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://raw.githubusercontent.com/evanclan/OpenJLPT/main"
LEVELS = ("N5", "N4", "N3", "N2", "N1")
LICENSE = "CC-BY-SA-4.0"
DATA_PATH = ROOT / "database" / "vocabulary.full.json"
DB_PATH = ROOT / "database" / "kotoba.sqlite"
SCHEMA_PATH = ROOT / "database" / "full_schema.sql"
LICENSE_PATH = ROOT / "database" / "OPENJLPT_LICENSE"
NOTICE_PATH = ROOT / "database" / "OPENJLPT_NOTICE.md"
UNIHAN_LICENSE_PATH = ROOT / "database" / "UNIHAN_LICENSE"
HANVIET_PINYIN_LICENSE_PATH = ROOT / "database" / "HANVIET_PINYIN_LICENSE"
HANVIET_PINYIN_LICENSE_URL = (
    "https://raw.githubusercontent.com/ph0ngp/hanviet-pinyin-wordlist/"
    "b9923df92c8b55f013001390e37cddd35e986dc1/LICENSE"
)
OPENCC_LICENSE_PATH = ROOT / "database" / "OPENCC_LICENSE"


def fetch_bytes(url):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Kotoba-JLPT-vocabulary-import/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def pos_label(codes):
    if any(code.startswith("v") for code in codes):
        return "Động từ"
    if any(code.startswith("adj") for code in codes):
        return "Tính từ"
    if any(code in {"adv", "adv-to"} for code in codes):
        return "Phó từ"
    if "prt" in codes:
        return "Trợ từ"
    if "conj" in codes:
        return "Liên từ"
    if any(code in {"n", "n-pref", "n-suf", "pn", "num", "ctr"} for code in codes):
        return "Danh từ"
    return "Từ loại khác"


def fetch_dataset():
    metadata = json.loads(fetch_bytes(f"{BASE_URL}/data/json/meta.json"))
    if metadata.get("license") != LICENSE:
        raise ValueError(f"Unexpected OpenJLPT data license: {metadata.get('license')!r}")

    all_words = []
    counts = {}
    for level in LEVELS:
        url = f"{BASE_URL}/data/json/vocab/{level.lower()}.json"
        source_rows = json.loads(fetch_bytes(url))
        expected = metadata["counts"]["vocab"][level]
        if len(source_rows) != expected:
            raise ValueError(f"{level}: expected {expected} records, received {len(source_rows)}")

        for source in source_rows:
            required = ("id", "word", "reading", "romaji", "meanings", "level")
            missing = [field for field in required if not source.get(field)]
            if missing:
                raise ValueError(f"{level} record is missing required source fields: {', '.join(missing)}")
            if source["level"] != level:
                raise ValueError(f"Level mismatch for source record {source['id']}")

            codes = source.get("pos") or []
            meanings = source["meanings"]
            examples = source.get("examples") or []
            record = {
                "id": source["id"],
                "term": source["word"],
                "reading": source["reading"],
                "romaji": source["romaji"],
                "meaning": "; ".join(meanings),
                "meanings": meanings,
                "meaning_language": "en",
                "level": level,
                "pos": pos_label(codes),
                "pos_codes": codes,
                "examples": examples,
                "source_url": url,
                "source_license": LICENSE,
            }
            if source.get("jmdict_id") is not None:
                record["jmdict_id"] = source["jmdict_id"]
            all_words.append(record)

        counts[level] = len(source_rows)

    identities = {(row["term"], row["reading"], row["level"]) for row in all_words}
    ids = {row["id"] for row in all_words}
    expected_total = metadata["counts"]["vocab"]["total"]
    if len(all_words) != expected_total or len(identities) != expected_total or len(ids) != expected_total:
        raise ValueError("The source vocabulary contains duplicate or missing records.")

    return metadata, all_words, counts


def write_json(metadata, words):
    result = {
        "title": "OpenJLPT vocabulary for Kotoba",
        "version": metadata["version"],
        "license": LICENSE,
        "attribution": (
            "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict/KANJIDIC2 (EDRDG), "
            "Jonathan Waller's JLPT lists, and Tatoeba. Vietnamese glosses are machine-translated "
            "from English. Han-Viet readings derive from Unicode Unihan and the MIT-licensed "
            "hanviet-pinyin-wordlist. See the database notices."
        ),
        "translation_method": "Machine-translated English glosses; not human-reviewed.",
        "hanviet_source": (
            "Unicode Unihan kVietnamese/kMandarin and ph0ngp/hanviet-pinyin-wordlist. "
            "Only terms whose Han characters all have a mapped reading are populated."
        ),
        "source_url": "https://github.com/evanclan/OpenJLPT",
        "counts": metadata["counts"]["vocab"],
        "words": words,
    }
    DATA_PATH.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def write_licenses():
    LICENSE_PATH.write_bytes(fetch_bytes(f"{BASE_URL}/LICENSE"))
    NOTICE_PATH.write_bytes(fetch_bytes(f"{BASE_URL}/NOTICE.md"))
    UNIHAN_LICENSE_PATH.write_bytes(fetch_bytes("https://www.unicode.org/license.txt"))
    HANVIET_PINYIN_LICENSE_PATH.write_bytes(fetch_bytes(HANVIET_PINYIN_LICENSE_URL))
    OPENCC_LICENSE_PATH.write_bytes(
        fetch_bytes("https://raw.githubusercontent.com/BYVoid/OpenCC/master/LICENSE")
    )


def write_database(words):
    with sqlite3.connect(DB_PATH) as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        columns = {
            row[1] for row in connection.execute("PRAGMA table_info(jlpt_vocabulary)")
        }
        if "meaning_vi" not in columns:
            connection.execute(
                "ALTER TABLE jlpt_vocabulary ADD COLUMN meaning_vi TEXT NOT NULL DEFAULT ''"
            )
        if "hanviet" not in columns:
            connection.execute(
                "ALTER TABLE jlpt_vocabulary ADD COLUMN hanviet TEXT NOT NULL DEFAULT ''"
            )
        connection.executemany(
            """
            INSERT OR IGNORE INTO jlpt_vocabulary
                (id, term, reading, romaji, meaning, meaning_vi, hanviet, meaning_language,
                 level, pos, pos_codes_json, examples_json, jmdict_id, source_url, source_license)
            VALUES
                (:id, :term, :reading, :romaji, :meaning, :meaning_vi, :hanviet,
                 :meaning_language, :level, :pos, :pos_codes_json, :examples_json,
                 :jmdict_id, :source_url, :source_license)
            """,
            (
                {
                    **word,
                    "pos_codes_json": json.dumps(word["pos_codes"], ensure_ascii=False),
                    "examples_json": json.dumps(word["examples"], ensure_ascii=False),
                    "jmdict_id": word.get("jmdict_id"),
                }
                for word in words
            ),
        )
        connection.executemany(
            """
            UPDATE jlpt_vocabulary
            SET meaning = :meaning, meaning_vi = :meaning_vi, hanviet = :hanviet
            WHERE id = :id
            """,
            words,
        )
        total = connection.execute("SELECT COUNT(*) FROM jlpt_vocabulary").fetchone()[0]
        untranslated = connection.execute(
            "SELECT COUNT(*) FROM jlpt_vocabulary WHERE length(trim(meaning_vi)) = 0"
        ).fetchone()[0]
        by_level = dict(
            connection.execute(
                "SELECT level, COUNT(*) FROM jlpt_vocabulary GROUP BY level"
            ).fetchall()
        )
        expected = len(words)
        if total < expected or untranslated:
            raise ValueError(
                f"Database has {total} rows and {untranslated} untranslated rows; "
                f"expected at least {expected} translated records"
            )
        return total, by_level


def main():
    global DB_PATH, DATA_PATH
    parser = argparse.ArgumentParser(
        description="Fetch the complete licensed OpenJLPT N5–N1 vocabulary and load it into SQLite."
    )
    parser.add_argument("--db", type=Path, default=DB_PATH, help="SQLite output path")
    parser.add_argument("--json", type=Path, default=DATA_PATH, help="Full JSON output path")
    args = parser.parse_args()

    DB_PATH = args.db.resolve()
    DATA_PATH = args.json.resolve()
    metadata, words, counts = fetch_dataset()
    translations = translate_glosses([word["meaning"] for word in words])
    hanviet_map = build_hanviet_map()
    for word in words:
        word["meaning_en"] = word["meaning"]
        word["meaning_vi"] = translations[word["meaning"]]
        word["hanviet"] = hanviet_for_term(word["term"], hanviet_map)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    write_json(metadata, words)
    write_licenses()
    total, db_counts = write_database(words)
    print(f"Source: {BASE_URL}")
    print(f"License: {LICENSE}")
    print(f"Fetched: {len(words)} words ({', '.join(f'{key}={value}' for key, value in counts.items())})")
    print(f"Vietnamese translations: {len(translations)} unique glosses")
    print(f"Han-Viet mapped: {sum(bool(word['hanviet']) for word in words)}/{len(words)} words")
    print(f"SQLite: {DB_PATH} (table jlpt_vocabulary, total rows {total})")
    print(f"Database counts: {db_counts}")


if __name__ == "__main__":
    main()
