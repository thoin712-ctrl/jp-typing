import ast
import csv
import io
import json
import os
import re
import time
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TRANSLATION_CACHE = ROOT / "database" / "translations.vi.json"
HANVIET_CACHE = ROOT / "database" / "hanviet_chars.json"
GOOGLE_TRANSLATE_URL = "https://translate.googleapis.com/translate_a/single"
UNIHAN_URL = "https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip"
JP_SHINJITAI_URL = (
    "https://raw.githubusercontent.com/BYVoid/OpenCC/master/"
    "data/dictionary/JPShinjitaiCharacters.txt"
)
HANVIET_PINYIN_URL = (
    "https://raw.githubusercontent.com/ph0ngp/hanviet-pinyin-wordlist/"
    "b9923df92c8b55f013001390e37cddd35e986dc1/hanviet.csv"
)


def _read_json(path):
    if not path.exists():
        return {}
    with path.open(encoding="utf-8") as source:
        value = json.load(source)
    if not isinstance(value, dict):
        raise ValueError(f"{path} must contain a JSON object")
    return value


def _write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = path.with_suffix(path.suffix + ".tmp")
    temporary_path.write_text(
        json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    for attempt in range(4):
        try:
            os.replace(temporary_path, path)
            return
        except PermissionError:
            if attempt == 3:
                break
            time.sleep(0.2)
    path.write_text(
        json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    temporary_path.unlink()


def _fetch_bytes(url):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Kotoba-vocabulary-enrichment/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def _translate_batch(phrases):
    query = "\n".join(phrases)
    params = urllib.parse.urlencode(
        {"client": "gtx", "sl": "en", "tl": "vi", "dt": "t", "q": query}
    )
    request = urllib.request.Request(
        f"{GOOGLE_TRANSLATE_URL}?{params}",
        headers={"User-Agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(request, timeout=45) as response:
        translated = json.loads(response.read().decode("utf-8"))
    if not translated or not isinstance(translated[0], list):
        raise ValueError("Translation service returned an unexpected response")
    lines = "".join(
        segment[0]
        for segment in translated[0]
        if isinstance(segment, list) and segment and isinstance(segment[0], str)
    ).splitlines()
    if len(lines) != len(phrases) or any(not line.strip() for line in lines):
        raise ValueError(
            f"Translation service returned {len(lines)} lines for {len(phrases)} glosses"
        )
    return [line.strip() for line in lines]


def _translation_input(phrase):
    return "; ".join(
        re.sub(r"^to\s+", "", gloss.strip(), flags=re.IGNORECASE)
        for gloss in phrase.split(";")
    )


def translate_glosses(phrases):
    cached = _read_json(TRANSLATION_CACHE)
    translations = cached.get("translations", {}) if cached.get("version") == 2 else {}
    missing = list(dict.fromkeys(
        phrase for phrase in phrases
        if isinstance(phrase, str) and phrase.strip() and not translations.get(phrase)
    ))

    batches = []
    current = []
    current_length = 0
    for phrase in missing:
        if current and (current_length + len(phrase) + 1 > 2200 or len(current) >= 60):
            batches.append(current)
            current = []
            current_length = 0
        current.append(phrase)
        current_length += len(phrase) + 1
    if current:
        batches.append(current)

    for batch_index, batch in enumerate(batches, start=1):
        try:
            results = _translate_batch([_translation_input(phrase) for phrase in batch])
        except ValueError:
            results = []
            for phrase in batch:
                results.extend(_translate_batch([_translation_input(phrase)]))
                time.sleep(0.1)
        for phrase, result in zip(batch, results):
            translations[phrase] = result
        _write_json(
            TRANSLATION_CACHE,
            {"version": 2, "translations": translations},
        )
        print(
            f"Translated batch {batch_index}/{len(batches)} "
            f"({len(translations)} cached glosses)"
        )
        time.sleep(0.1)

    missing_results = [
        phrase for phrase in phrases
        if not isinstance(phrase, str) or not translations.get(phrase)
    ]
    if missing_results:
        raise ValueError(f"Could not translate {len(missing_results)} vocabulary glosses")
    return translations


def _pinyin_key(value):
    decomposed = unicodedata.normalize("NFD", value.lower())
    tone = 0
    base = []
    tone_marks = {"\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4}
    for character in decomposed:
        if unicodedata.combining(character):
            tone = tone_marks.get(character, tone)
        else:
            base.append(character)
    normalized = "".join(base).replace("ü", "v").replace("u:", "v")
    return normalized + (str(tone) if tone else "")


def _han_characters():
    archive = zipfile.ZipFile(io.BytesIO(_fetch_bytes(UNIHAN_URL)))
    readings = {}
    variants = {}
    for line in archive.read("Unihan_Readings.txt").decode("utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) != 3:
            continue
        character = chr(int(fields[0][2:], 16))
        if fields[1] in {"kVietnamese", "kMandarin"}:
            readings.setdefault(character, {})[fields[1]] = fields[2]
    for line in archive.read("Unihan_Variants.txt").decode("utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) != 3 or fields[1] not in {
            "kTraditionalVariant",
            "kSimplifiedVariant",
        }:
            continue
        character = chr(int(fields[0][2:], 16))
        variants.setdefault(character, set()).update(
            chr(int(codepoint, 16))
            for codepoint in re.findall(r"U\+([0-9A-Fa-f]{4,6})", fields[2])
        )
    for line in _fetch_bytes(JP_SHINJITAI_URL).decode("utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        fields = line.split()
        if len(fields) > 1:
            variants.setdefault(fields[0], set()).update(fields[1:])
    return readings, variants


def build_hanviet_map():
    cached = _read_json(HANVIET_CACHE)
    if cached.get("version") == 2:
        return cached["characters"]

    with urllib.request.urlopen(HANVIET_PINYIN_URL, timeout=45) as response:
        csv_text = response.read().decode("utf-8-sig")
    pinyin_readings = {}
    for row in csv.DictReader(io.StringIO(csv_text)):
        hanviet = ast.literal_eval(row["hanviet"])
        if row["pinyin"] != "*":
            pinyin_readings.setdefault((row["char"], row["pinyin"]), []).extend(hanviet)

    readings, variants = _han_characters()
    char_map = {}
    for character, values in readings.items():
        vietnamese = values.get("kVietnamese", "").split()
        if vietnamese:
            char_map[character] = vietnamese[0]
            continue
        mandarin = values.get("kMandarin", "").split()
        for pronunciation in mandarin:
            options = pinyin_readings.get((character, _pinyin_key(pronunciation)))
            if options:
                char_map[character] = options[0]
                break

    variant_graph = {character: set(values) for character, values in variants.items()}
    for character, values in variants.items():
        for variant in values:
            variant_graph.setdefault(variant, set()).add(character)
    for character, variants_for_character in variant_graph.items():
        if character in char_map:
            continue
        for variant in variants_for_character:
            if variant in char_map:
                char_map[character] = char_map[variant]
                break

    _write_json(HANVIET_CACHE, {"version": 2, "characters": char_map})
    return char_map


def hanviet_for_term(term, char_map):
    han_characters = [
        character
        for character in term
        if 0x3400 <= ord(character) <= 0x4DBF
        or 0x4E00 <= ord(character) <= 0x9FFF
        or 0xF900 <= ord(character) <= 0xFAFF
        or 0x20000 <= ord(character) <= 0x2FA1F
    ]
    if not han_characters or any(character not in char_map for character in han_characters):
        return ""
    return " ".join(char_map[character] for character in han_characters)
