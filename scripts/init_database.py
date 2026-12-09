import argparse
import json
import sqlite3
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = ROOT / "database" / "schema.sql"
SEED_PATH = ROOT / "database" / "vocabulary.seed.json"
DEFAULT_DB_PATH = ROOT / "database" / "kotoba.sqlite"
REQUIRED_FIELDS = (
    "id",
    "term",
    "reading",
    "romaji",
    "meaning_vi",
    "meaning_language",
    "level",
    "pos",
    "source_url",
)


def read_seed():
    with SEED_PATH.open(encoding="utf-8") as seed_file:
        seed = json.load(seed_file)

    records = seed.get("words")
    if not isinstance(records, list) or not records:
        raise ValueError("Seed JSON must contain a non-empty 'words' array.")

    ids = set()
    for index, record in enumerate(records, start=1):
        if not isinstance(record, dict):
            raise ValueError(f"Record {index} must be an object.")
        missing = [field for field in REQUIRED_FIELDS if not str(record.get(field, "")).strip()]
        if missing:
            raise ValueError(f"Record {index} is missing required values: {', '.join(missing)}")
        if record["id"] in ids:
            raise ValueError(f"Duplicate id in seed data: {record['id']}")
        ids.add(record["id"])
        if record["level"] not in {"N5", "N4", "N3", "N2", "N1"}:
            raise ValueError(f"Invalid JLPT level in record {record['id']}: {record['level']}")

    return records


def initialize_database(database_path):
    records = read_seed()
    database_path.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(database_path) as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        columns = {row[1] for row in connection.execute("PRAGMA table_info(vocabulary)")}
        if "meaning_language" not in columns:
            connection.execute(
                """
                ALTER TABLE vocabulary
                ADD COLUMN meaning_language TEXT NOT NULL DEFAULT 'vi'
                CHECK (meaning_language IN ('vi', 'en'))
                """
            )
        before = connection.total_changes
        connection.executemany(
            """
            INSERT OR IGNORE INTO vocabulary
                (id, term, reading, romaji, meaning_vi, meaning_language, level, pos, source_url)
            VALUES
                (:id, :term, :reading, :romaji, :meaning_vi, :meaning_language, :level, :pos, :source_url)
            """,
            records,
        )
        inserted = connection.total_changes - before
        total = connection.execute("SELECT COUNT(*) FROM vocabulary").fetchone()[0]
        levels = connection.execute(
            "SELECT level, COUNT(*) FROM vocabulary GROUP BY level ORDER BY level DESC"
        ).fetchall()

    return inserted, total, levels


def main():
    parser = argparse.ArgumentParser(description="Create or update the local Kotoba SQLite vocabulary database.")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="SQLite output path (default: database/kotoba.sqlite)")
    args = parser.parse_args()

    inserted, total, levels = initialize_database(args.db.resolve())
    print(f"Database: {args.db.resolve()}")
    print(f"Inserted: {inserted}; already present or duplicate: {total - inserted}; total rows: {total}")
    print("By JLPT level: " + ", ".join(f"{level}={count}" for level, count in levels))


if __name__ == "__main__":
    main()
