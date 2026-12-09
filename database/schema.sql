PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS vocabulary (
    id TEXT NOT NULL PRIMARY KEY,
    term TEXT NOT NULL CHECK (length(trim(term)) > 0),
    reading TEXT NOT NULL CHECK (length(trim(reading)) > 0),
    romaji TEXT NOT NULL CHECK (length(trim(romaji)) > 0),
    meaning_vi TEXT NOT NULL CHECK (length(trim(meaning_vi)) > 0),
    meaning_language TEXT NOT NULL CHECK (meaning_language IN ('vi', 'en')),
    level TEXT NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
    pos TEXT NOT NULL CHECK (length(trim(pos)) > 0),
    source_url TEXT NOT NULL CHECK (length(trim(source_url)) > 0),
    UNIQUE (term, reading, level)
);

CREATE INDEX IF NOT EXISTS idx_vocabulary_level ON vocabulary(level);
CREATE INDEX IF NOT EXISTS idx_vocabulary_pos ON vocabulary(pos);
