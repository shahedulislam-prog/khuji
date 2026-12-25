#!/usr/bin/env python3
"""
KHUJI Dhaka OSM Overpass Ingestion Pipeline (Weeks 1-2 Core Beta)
- Fetches Dhaka POIs for the locked launch vertical across launch thanas.
- Enforces config/takedowns.json suppression list.
- Enforces the 5% Shrink Guardrail: aborts if incoming count drops >5% below active OSM count.
- Upserts cleanly via (source_provider, source_external_id) with Bengali/Banglish normalization parity.
"""

import json
import os
import re
import sys
import time
import unicodedata
import uuid
from pathlib import Path
from typing import Dict, List, Optional

import requests

try:
    import psycopg
except ImportError:
    psycopg = None  # Allows dry-run / CI syntax verification without psycopg

ROOT = Path(__file__).resolve().parent.parent
TAKEDOWNS_PATH = ROOT / "config" / "takedowns.json"
SYNONYMS_PATH = ROOT / "config" / "banglish-synonyms.json"
THANAS_PATH = ROOT / "config" / "dhaka-42-thanas.geojson"

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
VERTICAL_AMENITY_MAP = {
    "dining": ["restaurant", "cafe", "fast_food", "bakery", "ice_cream"],
    "retail": ["supermarket", "clothes", "electronics", "books"],
    "clinics": ["clinic", "dentist", "pharmacy", "hospital"],
}

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def uuidv7_str() -> str:
    """Generate RFC 9562 UUIDv7 string in pure Python."""
    ts_ms = int(time.time() * 1000)
    rand_bits = uuid.uuid4().int & ((1 << 74) - 1)
    val = (ts_ms << 80) | (0x7 << 76) | ((rand_bits >> 62) << 64) | (0x2 << 62) | (rand_bits & ((1 << 62) - 1))
    return str(uuid.UUID(int=val))


def load_normalizer():
    cfg = json.loads(SYNONYMS_PATH.read_text(encoding="utf-8"))
    synonyms: Dict[str, str] = cfg["synonyms"]
    stop_words = {w.lower() for w in cfg["stopWords"]}

    def normalize_bn_text(raw: str) -> str:
        text = unicodedata.normalize("NFC", raw or "")
        text = text.replace("\u09a1\u09bc", "\u09dc").replace("\u09a2\u09bc", "\u09dd").replace("\u09af\u09bc", "\u09df")
        text = text.replace("\u09ce", "\u09a4\u09cd")
        text = text.translate(BN_DIGITS).lower()
        text = re.sub(r"[^\u0980-\u09ffa-z0-9\s]", " ", text)
        tokens = [t for t in text.split() if t and t not in stop_words]
        out: List[str] = []
        for tok in tokens:
            mapped = synonyms.get(tok)
            if mapped:
                out.append(mapped)
                if re.search(r"[\u0980-\u09ff]", tok) and mapped != tok:
                    out.append(tok)
            else:
                out.append(tok)
        return " ".join(dict.fromkeys(out))

    return normalize_bn_text


def detect_thana_slug(lat: float, lng: float, thanas: List[dict]) -> str:
    for feat in thanas:
        ring = feat["geometry"]["coordinates"][0]
        lngs = [p[0] for p in ring]
        lats = [p[1] for p in ring]
        if min(lngs) <= lng <= max(lngs) and min(lats) <= lat <= max(lats):
            return feat["properties"]["slug"]
    return "dhaka-central"


def to_slug(name_en: str, area_slug: str, ext_id: str) -> str:
    clean = re.sub(r"[^a-z0-9\s-]", "", f"{name_en} {area_slug}".lower()).strip()
    clean = re.sub(r"[\s-]+", "-", clean)[:64]
    suffix = re.sub(r"\D", "", ext_id)[-4:] or "0001"
    return f"{clean}-{suffix}"


def fetch_osm_dhaka_pois(vertical: str) -> List[dict]:
    amenities = "|".join(VERTICAL_AMENITY_MAP.get(vertical, VERTICAL_AMENITY_MAP["dining"]))
    # Bounding box covering Dhaka Metropolitan (Gulshan, Banani, Dhanmondi, Uttara, Mirpur, Old Dhaka)
    query = f"""
    [out:json][timeout:45];
    (
      node["amenity"~"^({amenities})$"](23.69,90.33,23.91,90.47);
      way["amenity"~"^({amenities})$"](23.69,90.33,23.91,90.47);
    );
    out center 2500;
    """
    resp = requests.post(OVERPASS_URL, data={"data": query}, timeout=60)
    resp.raise_for_status()
    return resp.json().get("elements", [])


def main() -> int:
    vertical = os.environ.get("KHUJI_VERTICAL", "dining")
    db_url = os.environ.get("DATABASE_URL_DIRECT")
    dry_run = os.environ.get("DRY_RUN", "false").lower() == "true"

    takedowns = json.loads(TAKEDOWNS_PATH.read_text(encoding="utf-8"))
    suppressed_ext = set(takedowns.get("suppressed_external_ids", []))
    suppressed_slugs = set(takedowns.get("suppressed_slugs", []))
    thanas = json.loads(THANAS_PATH.read_text(encoding="utf-8"))["features"]
    normalize_bn_text = load_normalizer()

    print(f"[seed-dhaka-osm] Fetching Dhaka POIs for vertical={vertical}...")
    elements = fetch_osm_dhaka_pois(vertical)

    records = []
    for el in elements:
        tags = el.get("tags", {})
        name_en = tags.get("name:en") or tags.get("name")
        if not name_en:
            continue
        ext_id = f"{el['type']}/{el['id']}"
        if ext_id in suppressed_ext:
            continue

        lat = el.get("lat") or el.get("center", {}).get("lat")
        lng = el.get("lon") or el.get("center", {}).get("lon")
        if lat is None or lng is None:
            continue

        area_slug = detect_thana_slug(float(lat), float(lng), thanas)
        slug = to_slug(name_en, area_slug, ext_id)
        if slug in suppressed_slugs:
            continue

        name_bn: Optional[str] = tags.get("name:bn")
        category_slug = "cafes" if tags.get("amenity") in ("cafe", "restaurant", "fast_food", "bakery") else vertical
        address_en = ", ".join(
            part for part in [tags.get("addr:housenumber"), tags.get("addr:street"), area_slug.title(), "Dhaka"] if part
        )

        search_norm = normalize_bn_text(f"{name_en} {name_bn or ''} {area_slug} {category_slug} {address_en}")
        records.append({
            "id": uuidv7_str(),
            "slug": slug,
            "name_en": name_en.strip(),
            "name_bn": name_bn.strip() if name_bn else None,
            "category_slug": category_slug,
            "area_slug": area_slug,
            "address_en": address_en,
            "lat": float(lat),
            "lng": float(lng),
            "search_normalized": search_norm,
            "source_external_id": ext_id,
        })

    print(f"[seed-dhaka-osm] Prepared {len(records)} clean Dhaka records.")
    if dry_run or not db_url:
        print("[seed-dhaka-osm] DRY_RUN or DATABASE_URL_DIRECT unset; exiting without DB write.")
        return 0

    if psycopg is None:
        raise RuntimeError("psycopg is required for database writes.")

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            # 5% Shrink Guardrail
            cur.execute("SELECT COUNT(*) FROM businesses WHERE source_provider = 'osm' AND status = 'active'")
            existing_count = cur.fetchone()[0]
            if existing_count > 50 and len(records) < int(existing_count * 0.95):
                raise RuntimeError(
                    f"5% SHRINK GUARDRAIL TRIGGERED: incoming={len(records)} vs existing_osm={existing_count}. Aborting."
                )

            # Seed static Dhaka thana polygons idempotently
            for feat in thanas:
                props = feat["properties"]
                cur.execute(
                    """
                    INSERT INTO dhaka_thanas (slug, name_en, name_bn, geom)
                    VALUES (%s, %s, %s, ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326))
                    ON CONFLICT (slug) DO UPDATE SET geom = EXCLUDED.geom
                    """,
                    (props["slug"], props["name_en"], props["name_bn"], json.dumps(feat["geometry"])),
                )

            for r in records:
                cur.execute(
                    """
                    INSERT INTO businesses (
                      id, slug, name_en, name_bn, category_slug, area_slug,
                      address_en, location, search_normalized,
                      source_provider, source_external_id, geocoded_by
                    ) VALUES (
                      %s::uuid, %s, %s, %s, %s, %s,
                      %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, %s,
                      'osm', %s, 'osm'
                    )
                    ON CONFLICT (source_provider, source_external_id)
                    WHERE source_external_id IS NOT NULL
                    DO UPDATE SET
                      name_en = EXCLUDED.name_en,
                      name_bn = COALESCE(EXCLUDED.name_bn, businesses.name_bn),
                      search_normalized = EXCLUDED.search_normalized,
                      updated_at = NOW()
                    """,
                    (
                        r["id"], r["slug"], r["name_en"], r["name_bn"], r["category_slug"], r["area_slug"],
                        r["address_en"], r["lng"], r["lat"], r["search_normalized"], r["source_external_id"],
                    ),
                )
        conn.commit()

    print(f"[seed-dhaka-osm] Successfully upserted {len(records)} Dhaka OSM listings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
