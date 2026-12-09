PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS jlpt_vocabulary (
    id TEXT NOT NULL PRIMARY KEY,
    term TEXT NOT NULL CHECK (length(trim(term)) > 0),
    reading TEXT NOT NULL CHECK (length(trim(reading)) > 0),
    romaji TEXT NOT NULL CHECK (length(trim(romaji)) > 0),
    meaning TEXT NOT NULL CHECK (length(trim(meaning)) > 0),
    meaning_vi TEXT NOT NULL CHECK (length(trim(meaning_vi)) > 0),
    hanviet TEXT NOT NULL DEFAULT '',
    meaning_language TEXT NOT NULL CHECK (meaning_language = 'en'),
    level TEXT NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
    pos TEXT NOT NULL CHECK (length(trim(pos)) > 0),
    pos_codes_json TEXT NOT NULL CHECK (json_valid(pos_codes_json)),
    examples_json TEXT NOT NULL CHECK (json_valid(examples_json)),
    jmdict_id INTEGER,
    source_url TEXT NOT NULL CHECK (length(trim(source_url)) > 0),
    source_license TEXT NOT NULL CHECK (length(trim(source_license)) > 0),
    UNIQUE (term, reading, level)
);

CREATE INDEX IF NOT EXISTS idx_jlpt_vocabulary_level ON jlpt_vocabulary(level);
CREATE INDEX IF NOT EXISTS idx_jlpt_vocabulary_pos ON jlpt_vocabulary(pos);

CREATE TABLE IF NOT EXISTS ungraded_vocabulary (
    id TEXT NOT NULL PRIMARY KEY,
    term TEXT NOT NULL CHECK (length(trim(term)) > 0),
    reading TEXT NOT NULL CHECK (length(trim(reading)) > 0),
    romaji TEXT NOT NULL CHECK (length(trim(romaji)) > 0),
    meaning TEXT NOT NULL CHECK (length(trim(meaning)) > 0),
    meaning_vi TEXT NOT NULL CHECK (length(trim(meaning_vi)) > 0),
    hanviet TEXT NOT NULL DEFAULT '',
    meaning_language TEXT NOT NULL CHECK (meaning_language = 'en'),
    level TEXT NOT NULL CHECK (level = 'Ungraded'),
    pos TEXT NOT NULL CHECK (length(trim(pos)) > 0),
    pos_codes_json TEXT NOT NULL CHECK (json_valid(pos_codes_json)),
    examples_json TEXT NOT NULL CHECK (json_valid(examples_json)),
    jmdict_id INTEGER,
    source_url TEXT NOT NULL CHECK (length(trim(source_url)) > 0),
    source_license TEXT NOT NULL CHECK (length(trim(source_license)) > 0),
    UNIQUE (term, reading)
);

CREATE INDEX IF NOT EXISTS idx_ungraded_vocabulary_pos ON ungraded_vocabulary(pos);
