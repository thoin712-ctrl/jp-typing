# Vocabulary data provenance

## Complete JLPT dataset

`vocabulary.full.json` and the SQLite table `jlpt_vocabulary` contain the complete OpenJLPT vocabulary dataset for N5–N1, fetched from the [OpenJLPT repository](https://github.com/evanclan/OpenJLPT). The data is licensed under CC BY-SA 4.0; attribution, upstream notices, and the license text are included in `OPENJLPT_NOTICE.md` and `OPENJLPT_LICENSE`.

The source provides English glosses, Japanese readings, romaji, part-of-speech codes, and examples where available. The original English gloss remains in `meaning`/`meaning_en`; `meaning_vi` is machine-translated from it using Google's public translation endpoint. These Vietnamese translations are not human-reviewed and can contain context errors; the English source remains available for comparison. `translations.vi.json` caches the translations so rerunning the import only translates new glosses.

The bundled snapshot has a non-empty Vietnamese translation for all 7,811 records (7,451 unique gloss strings). Han-Viet is populated for 5,955 records; 1,155 kana-only entries and 701 entries with unmapped Kanji characters have no Han-Viet value.

Han-Viet readings are derived from Unicode Unihan's `kVietnamese`/`kMandarin` fields, Japanese character variants from OpenCC's `JPShinjitaiCharacters.txt`, and the MIT-licensed `hanviet-pinyin-wordlist`. The corresponding notices/licenses are retained in `UNIHAN_LICENSE`, `OPENCC_LICENSE`, and `HANVIET_PINYIN_LICENSE`. A row receives `hanviet` only when every Kanji character has a mapped reading; kana-only terms and unmapped characters have an empty value rather than a guessed reading.

Some records do not have a sourced example sentence, represented as an empty examples array rather than invented text. JLPT level lists are community-maintained and are not an official JLPT vocabulary specification.

The app bundles the dataset so it works offline on first launch. The database modal can fetch current upstream level files when a network connection is available.

## Kanji and grammar

`public/data/study.full.json` contains the N5–N1 kanji and grammar datasets from [OpenJLPT](https://github.com/evanclan/OpenJLPT), licensed under CC BY-SA 4.0. Kanji readings, glosses, grammar explanations, and examples are included with attribution to OpenJLPT and its upstream sources; English glosses are machine-translated to Vietnamese and are not human-reviewed. The app fetches this static file so it does not inflate the JavaScript bundle. It also includes two user-requested phrase examples (`首になる`, normalized from the supplied `首になくなる`, and `ぐっすり眠る`); these are identified as user-provided rather than OpenJLPT content.

The supplied `kanji_n3_full_396.csv` adds all 396 N3 kanji and its vocabulary examples to the same study pool. Where a character is assigned to another level by OpenJLPT, its original item is kept and an additional N3 item is added. The CSV author and license were not included with the file, so those CSV-derived fields are identified as user-provided with an unspecified license; no open-license claim is made for them.

Regenerate the combined study snapshot with:

```powershell
python scripts/import_study_items.py
```

The importer fetches and verifies the OpenJLPT CC BY-SA 4.0 data and translates uncached glosses using the existing translation cache.

## Ungraded vocabulary

`public/data/vocabulary.ungraded.json` adds common Japanese vocabulary outside JLPT levels from the English-language, common-only JMdict distribution published by `jmdict-simplified`. The importer removes entries already present in OpenJLPT and translates the English glosses to Vietnamese using the existing resumable translation cache. The original English gloss remains available for comparison. These translations are machine-generated and not human-reviewed.

The JMdict snapshot is kept in a separate static JSON file and fetched only when the `Ngoài` filter is selected, so it does not inflate the initial JavaScript bundle. Its records use the `Ungraded` level and are stored separately in the SQLite `ungraded_vocabulary` table. The importer contains 421 records tagged as expressions (`exp`); in the app these are classified as `Cụm từ` and can be filtered separately from ordinary vocabulary. The JMdict-derived data are under CC BY-SA 4.0; see [JMDICT_NOTICE.md](./JMDICT_NOTICE.md) for attribution and license details.

## Supabase shared vocabulary

The Supabase importer combines the complete OpenJLPT snapshot,
`public/data/study.full.json`, and `public/data/vocabulary.ungraded.json` into
the public-read `kotoba_vocabulary` table. It retains source URLs and license
fields on each record. Existing records are preserved by default so importing
an updated source does not overwrite community edits; `--replace-existing`
intentionally replaces records with the bundled source versions. Signed-in
users can add or edit shared records, while anonymous users can only read.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for SQL setup and the safe local import
command. The Supabase service-role key is for the local import only and must
never be exposed to the browser or committed.

Refresh the bundled common-only snapshot and its SQLite table with:

```powershell
python scripts/import_jmdict_common.py
```

## SQLite schema and import

The `jlpt_vocabulary` table requires non-empty source and Vietnamese meaning fields, stores the original English gloss in `meaning`, and stores Han-Viet in `hanviet`. Example/POS arrays are JSON; the table has both a primary key and a unique `(term, reading, level)` constraint. The importer uses `INSERT OR IGNORE` and refreshes translated fields for existing rows.

From the project root, run:

```powershell
python scripts/import_openjlpt.py
```

This refreshes `database/vocabulary.full.json`, `database/kotoba.sqlite`, translation/Han-Viet caches, and the upstream license notices. It requires internet access to fetch OpenJLPT and the reference datasets; untranslated glosses are sent to the public Google translation endpoint. Optional `--json` and `--db` arguments can direct the data outputs to alternate paths.

## Original app starter data

`vocabulary.seed.json` and `schema.sql` are retained as the original Vietnamese starter set. It is separate from the complete, English-gloss OpenJLPT dataset.
