# -*- coding: utf-8 -*-
"""
SUUMO 미토역(JR 조반선) 맨션·단독주택(월세 10~23만엔) 매물을 수집해
기존 향릉주판 원시 데이터(primary_data/koryo_mito_raw.json)와 통합한다.

출력 파일 (상대 경로):
  - primary_data/suumo_mito_raw.json (불변 원시 스냅샷)
  - secondary_data/mito_properties.csv (utf-8-sig, 통합 평면 테이블)
  - secondary_data/mito_properties.json (통합 구조화 JSON)
  - secondary_data/mito_properties_data.js (file:// fallback JS)
  - intermediate_results/suumo_merge_summary.json
"""

from __future__ import annotations

import csv
import json
import math
import re
import sys
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, urljoin

import requests
from lxml import html as lhtml

BASE_URL = "https://suumo.jp"
SEARCH_URL = (
    "https://suumo.jp/jj/chintai/ichiran/FR301FC001/"
    "?ar=030&bs=040&ra=008&cb=10.0&ct=23.0&et=9999999&cn=9999999"
    "&mb=0&mt=9999999&shkr1=03&shkr2=03&shkr3=03&shkr4=03&fw2="
    "&ek=050037080&rn=0500&ts=1&ts=3"
)
SEARCH_URL_UNDER10 = (
    "https://suumo.jp/jj/chintai/ichiran/FR301FC001/"
    "?ar=030&bs=040&ra=008&cb=0.0&ct=10.0&et=15&cn=9999999"
    "&mb=0&mt=9999999&shkr1=03&shkr2=03&shkr3=03&shkr4=03&fw2="
    "&ek=050037080&rn=0500&ts=1&ts=3"
)
COUPLE_LAYOUT_KEYS = ("1LDK", "2DK", "2LDK", "3DK", "3LDK", "4DK", "4LDK", "SLDK", "SDK")


def is_couple_layout(layout: str) -> bool:
    t = (layout or "").upper().replace(" ", "")
    return any(k in t for k in COUPLE_LAYOUT_KEYS)


def load_suumo_coord_cache(path: Path) -> dict[tuple[str, str], tuple[float, float, str]]:
    cache: dict[tuple[str, str], tuple[float, float, str]] = {}
    if not path.exists():
        return cache
    try:
        items = json.loads(path.read_text(encoding="utf-8")).get("items", [])
        for it in items:
            lat, lng = it.get("lat"), it.get("lng")
            if lat is None or lng is None:
                continue
            key = (norm_space(it.get("building_name")), norm_space(it.get("address")))
            if key not in cache:
                cache[key] = (float(lat), float(lng), it.get("coord_source") or "suumo_kankyo")
    except Exception:
        pass
    return cache


def load_existing_building_ids(path: Path) -> dict[str, str]:
    mapping: dict[str, str] = {}
    if not path.exists():
        return mapping
    try:
        buildings = json.loads(path.read_text(encoding="utf-8")).get("buildings", [])
        for b in buildings:
            ck = b.get("coord_key")
            bid = b.get("building_id")
            if ck and bid:
                mapping[ck] = bid
    except Exception:
        pass
    return mapping

MITO_STATION = {
    "name_ko": "JR 미토역",
    "name_ja": "水戸駅",
    "station_code": "1122917",
    "lat": 36.3708,
    "lng": 140.4760,
}

LAT_RANGE = (36.30, 36.44)
LNG_RANGE = (140.38, 140.56)
REQUEST_DELAY_SEC = 0.5
JST = timezone(timedelta(hours=9))

ALLOWED_CATEGORIES = {
    "賃貸マンション": "맨션",
    "賃貸一戸建て": "단독주택",
}


def norm_space(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.replace("\u3000", " ")).strip()


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def parse_rent_man(text: str) -> float | None:
    if not text:
        return None
    t = text.replace(",", "").strip()
    m = re.search(r"(\d+(?:\.\d+)?)\s*万", t)
    if m:
        return float(m.group(1))
    m_yen = re.search(r"(\d+(?:\.\d+)?)\s*円", t)
    if m_yen:
        return round(float(m_yen.group(1)) / 10000.0, 4)
    return None


def parse_yen(text: str) -> int:
    if not text or text.strip() in {"-", "−", "なし", "無料"}:
        return 0
    t = text.replace(",", "").strip()
    m_man = re.search(r"(\d+(?:\.\d+)?)\s*万", t)
    if m_man:
        return int(round(float(m_man.group(1)) * 10000))
    m_yen = re.search(r"(\d+)\s*円", t)
    if m_yen:
        return int(m_yen.group(1))
    return 0


def parse_area_sqm(text: str) -> float | None:
    if not text:
        return None
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:m2|m²|㎡)", text, re.I)
    return float(m.group(1)) if m else None


def parse_walk_minutes_mito(access_list: list[str]) -> int | None:
    """버스 환승 없이 미토역 직접 도보일 때만 분(int)을 반환한다."""
    for a in access_list:
        if "水戸" in a and "バス" not in a:
            m = re.search(r"歩\s*(\d+)\s*分", a)
            if m:
                return int(m.group(1))
    return None


def parse_floors(structure_text: str, building_type: str) -> int:
    if structure_text:
        m = re.search(r"地上\s*(\d+)\s*階", structure_text)
        if m:
            return max(1, min(int(m.group(1)), 35))
        m2 = re.search(r"(\d+)\s*階建", structure_text)
        if m2:
            return max(1, min(int(m2.group(1)), 35))
    return 2 if building_type == "단독주택" else 4


def classify_koryo_type(item: dict[str, Any]) -> str:
    txt = f"{item.get('building_name', '')} {item.get('title', '')} {item.get('structure', '')}"
    if any(k in txt for k in ("一戸建", "戸建", "貸家")):
        return "단독주택"
    if any(k in txt for k in ("マンション", "SRC", "RC", "鉄筋コンクリート", "タワー")):
        return "맨션"
    return "아파토"


def extract_coords_from_kankyo(session: requests.Session, detail_url: str) -> tuple[float | None, float | None]:
    kankyo_url = detail_url.split("?")[0].rstrip("/") + "/kankyo/"
    time.sleep(0.45)
    r = session.get(kankyo_url, timeout=15)
    if r.status_code in (403, 429):
        raise RuntimeError(f"SUUMO kankyo 차단 응답: HTTP {r.status_code}")
    if r.status_code != 200:
        return None, None
    body = r.text
    m1 = re.search(r'"lat"\s*:\s*(36\.\d+)\s*,\s*"lng"\s*:\s*(140\.\d+)', body)
    if m1:
        return float(m1.group(1)), float(m1.group(2))
    m2 = re.search(r"ido=(36\.\d+)&(?:amp;)?keido=(140\.\d+)", body)
    if m2:
        return float(m2.group(1)), float(m2.group(2))
    return None, None


def geocode_gsi(session: requests.Session, address: str) -> tuple[float | None, float | None]:
    if not address:
        return None, None
    try:
        time.sleep(0.25)
        u = "https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + quote(address)
        r = session.get(u, timeout=10)
        if r.status_code != 200:
            return None, None
        arr = r.json()
        if arr and isinstance(arr, list):
            lng, lat = arr[0]["geometry"]["coordinates"]
            return float(lat), float(lng)
    except Exception:
        pass
    return None, None


def fetch_suumo(
    session: requests.Session,
    fetched_at: str,
    coord_cache: dict[tuple[str, str], tuple[float, float, str]] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    raw_items: list[dict[str, Any]] = []
    skipped_categories: Counter[str] = Counter()
    coord_sources: Counter[str] = Counter()
    building_coord_errors: list[dict[str, str]] = []
    seen_room_ids: set[str] = set()
    cache = dict(coord_cache or {})
    cached_buildings_reused = 0
    pages_fetched = 0
    search_stats: list[dict[str, Any]] = []

    search_configs = [
        ("10~23만엔", SEARCH_URL, 10.0, 23.0, False),
        ("10만엔 미만 도보15분 부부용", SEARCH_URL_UNDER10, 0.1, 9.999, True),
    ]

    for label, base_url, min_rent, max_rent, couple_only in search_configs:
        cfg_pages = 0
        cfg_reported: int | None = None
        cfg_added = 0
        cfg_skipped_layout = 0
        for page in range(1, 15):
            url = base_url + (f"&page={page}" if page > 1 else "")
            if page > 1 or cfg_pages > 0 or pages_fetched > 0:
                time.sleep(REQUEST_DELAY_SEC)
            r = session.get(url, timeout=20)
            if r.status_code in (403, 429):
                raise RuntimeError(f"SUUMO 목록 차단 응답: HTTP {r.status_code} ({label})")
            r.raise_for_status()
            pages_fetched += 1
            cfg_pages += 1

            doc = lhtml.fromstring(r.text)
            if page == 1:
                hit_txt = norm_space(" ".join(doc.xpath('//div[contains(@class,"paginate_set-hit")]//text()')))
                m_hit = re.search(r"(\d[\d,]*)\s*件", hit_txt)
                if m_hit:
                    cfg_reported = int(m_hit.group(1).replace(",", ""))

            cards = doc.xpath('//div[@class="cassetteitem"]')
            if not cards:
                break

            for card in cards:
                cat_ja = norm_space("".join(card.xpath('.//span[contains(@class,"ui-pct")]/text()')))
                if cat_ja not in ALLOWED_CATEGORIES:
                    skipped_categories[cat_ja or "기타"] += 1
                    continue
                b_type = ALLOWED_CATEGORIES[cat_ja]

                b_name = norm_space("".join(card.xpath('.//div[@class="cassetteitem_content-title"]/text()')))
                address = norm_space("".join(card.xpath('.//li[@class="cassetteitem_detail-col1"]/text()')))
                access_list = [norm_space("".join(d.itertext())) for d in card.xpath('.//li[@class="cassetteitem_detail-col2"]/div') if norm_space("".join(d.itertext()))]
                access_str = " / ".join(access_list)
                walk_minutes = parse_walk_minutes_mito(access_list)

                col3_divs = [norm_space("".join(d.itertext())) for d in card.xpath('.//li[@class="cassetteitem_detail-col3"]/div')]
                built_date = col3_divs[0] if len(col3_divs) > 0 else ""
                structure = col3_divs[1] if len(col3_divs) > 1 else ""
                est_floors = parse_floors(structure, b_type)
                est_height = round(max(7.0, min(est_floors * 3.3, 65.0)), 1)

                # 건물 대표 이미지 (lazy data-src 우선)
                img_url = ""
                for img in card.xpath('.//div[contains(@class,"cassetteitem_object-item")]//img'):
                    src = (img.get("rel") or img.get("data-src") or img.get("src") or "").strip()
                    if src and not src.startswith("data:") and "spacer" not in src:
                        img_url = urljoin(BASE_URL, src)
                        break

                tbodies = card.xpath('.//table[contains(@class,"cassetteitem_other")]//tbody')
                first_detail_url = ""
                parsed_rooms: list[dict[str, Any]] = []
                for tb in tbodies:
                    link_nodes = tb.xpath('.//a[contains(@class,"js-cassette_link_href")]/@href')
                    if not link_nodes:
                        continue
                    detail_url = urljoin(BASE_URL, link_nodes[0].split("?")[0])
                    m_jnc = re.search(r"jnc_(\d+)", detail_url)
                    rid = f"suumo_{m_jnc.group(1)}" if m_jnc else f"suumo_{hash(detail_url)}"
                    if rid in seen_room_ids:
                        continue
                    seen_room_ids.add(rid)
                    if not first_detail_url:
                        first_detail_url = detail_url

                    tds = tb.xpath("./tr/td")
                    floor_str = norm_space("".join(tds[2].itertext())) if len(tds) > 2 else ""
                    rent_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_price--rent")]//text()')))
                    admin_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_price--administration")]//text()')))
                    deposit_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_price--deposit")]//text()'))) or "−"
                    gratuity_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_price--gratuity")]//text()'))) or "−"
                    layout_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_madori")]//text()')))
                    area_str = norm_space("".join(tb.xpath('.//span[contains(@class,"cassetteitem_menseki")]//text()')))

                    rent_man = parse_rent_man(rent_str)
                    if rent_man is None or not (min_rent <= rent_man <= max_rent):
                        continue
                    if couple_only and not is_couple_layout(layout_str):
                        cfg_skipped_layout += 1
                        continue
                    rent_yen = int(round(rent_man * 10000))
                    mgmt_yen = parse_yen(admin_str)
                    area_sqm = parse_area_sqm(area_str)

                    parsed_rooms.append({
                        "id": rid,
                        "source": "suumo",
                        "source_label": "SUUMO",
                        "building_type": b_type,
                        "url": detail_url,
                        "title": f"{b_name} ({b_type})",
                        "building_name": b_name,
                        "room_number": floor_str,
                        "address": address,
                        "access": access_str,
                        "walk_minutes": walk_minutes,
                        "rent_man": rent_man,
                        "rent_yen": rent_yen,
                        "management_fee_yen": mgmt_yen,
                        "total_monthly_yen": rent_yen + mgmt_yen,
                        "deposit": deposit_str,
                        "key_money": gratuity_str,
                        "parking": "−",
                        "layout": layout_str,
                        "area_sqm": area_sqm,
                        "structure": structure or b_type,
                        "estimated_floors": est_floors,
                        "estimated_height_m": est_height,
                        "built_date": built_date,
                        "direction": "",
                        "move_in": "",
                        "property_no": m_jnc.group(1) if m_jnc else "",
                        "updated_date": fetched_at[:10],
                        "amenities": [],
                        "amenity_tags": [b_type, "SUUMO"],
                        "image_url": img_url,
                        "fetched_at": fetched_at,
                    })

                if not parsed_rooms or not first_detail_url:
                    continue

                # 건물 단위 좌표 캐시 재사용 (/kankyo/ -> fallback GSI)
                cache_key = (b_name, address)
                if cache_key in cache:
                    lat, lng, c_src = cache[cache_key]
                    cached_buildings_reused += 1
                else:
                    lat, lng = None, None
                    c_src = "none"
                    try:
                        lat, lng = extract_coords_from_kankyo(session, first_detail_url)
                        if lat is not None and lng is not None:
                            c_src = "suumo_kankyo"
                    except RuntimeError:
                        raise
                    except Exception as exc:
                        building_coord_errors.append({"building_name": b_name, "error": str(exc)})

                    if lat is None or lng is None:
                        lat, lng = geocode_gsi(session, address)
                        if lat is not None and lng is not None:
                            c_src = "gsi_geocode"
                    if lat is not None and lng is not None:
                        cache[cache_key] = (lat, lng, c_src)

                coord_sources[c_src] += 1
                dist_m = (
                    round(haversine_m(MITO_STATION["lat"], MITO_STATION["lng"], lat, lng), 1)
                    if lat is not None and lng is not None
                    else None
                )
                for room in parsed_rooms:
                    room["lat"] = lat
                    room["lng"] = lng
                    room["coord_source"] = c_src
                    room["distance_to_mito_m"] = dist_m
                    raw_items.append(room)
                    cfg_added += 1

            print(f"  [SUUMO:{label}] page {page} 완료 | 조건누적={cfg_added}건 | 전체누적={len(raw_items)}건", flush=True)
            if not doc.xpath(f'//a[contains(@href,"page={page+1}")]'):
                break

        search_stats.append({
            "label": label,
            "url": base_url,
            "pages_fetched": cfg_pages,
            "total_reported_on_site": cfg_reported,
            "added_count": cfg_added,
            "skipped_non_couple_layout": cfg_skipped_layout,
        })

    stats = {
        "pages_fetched": pages_fetched,
        "total_reported_on_site": sum(s["total_reported_on_site"] or 0 for s in search_stats),
        "searches": search_stats,
        "raw_count": len(raw_items),
        "cached_buildings_reused": cached_buildings_reused,
        "skipped_categories": dict(skipped_categories),
        "coord_sources_by_building": dict(coord_sources),
        "building_coord_errors": building_coord_errors,
    }
    return raw_items, stats


def validate_items(items: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    valid: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    for it in items:
        reasons = []
        lat, lng = it.get("lat"), it.get("lng")
        if lat is None or lng is None:
            reasons.append("좌표 누락")
        elif not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]):
            reasons.append(f"미토역 반경 이탈 ({lat:.5f}, {lng:.5f})")
        if not it.get("rent_yen"):
            reasons.append("월세 정보 누락")
        if reasons:
            excluded.append({"id": it.get("id"), "source": it.get("source"), "building_name": it.get("building_name"), "reasons": reasons})
        else:
            valid.append(it)
    return valid, excluded


def group_buildings(
    properties: list[dict[str, Any]],
    existing_ids: dict[str, str] | None = None,
) -> list[dict[str, Any]]:
    groups: dict[str, list[dict[str, Any]]] = {}
    for p in properties:
        coord_key = f"{round(p['lat'], 5)}_{round(p['lng'], 5)}"
        groups.setdefault(coord_key, []).append(p)

    # 기존 찜·메모가 다른 건물로 밀리지 않도록 기존 coord_key -> building_id 보존
    id_map = dict(existing_ids or {})
    max_num = 0
    for bid in id_map.values():
        m = re.match(r"^b_(\d+)$", bid)
        if m:
            max_num = max(max_num, int(m.group(1)))

    buildings: list[dict[str, Any]] = []
    for coord_key, rooms in sorted(
        groups.items(), key=lambda kv: (kv[1][0].get("distance_to_mito_m") or 99999)
    ):
        if coord_key in id_map:
            bid = id_map[coord_key]
        else:
            max_num += 1
            bid = f"b_{max_num:03d}"
            id_map[coord_key] = bid
        rooms_sorted = sorted(rooms, key=lambda r: (r.get("total_monthly_yen") or 0, r.get("source") or "", r.get("room_number") or ""))
        lead = rooms_sorted[0]
        rents_man = [r["rent_man"] for r in rooms_sorted if r.get("rent_man") is not None]
        totals_yen = [r["total_monthly_yen"] for r in rooms_sorted if r.get("total_monthly_yen")]
        areas = [r["area_sqm"] for r in rooms_sorted if r.get("area_sqm") is not None]
        layouts = sorted(set(r["layout"] for r in rooms_sorted if r.get("layout")))
        walks = [r["walk_minutes"] for r in rooms_sorted if r.get("walk_minutes") is not None]
        sources = sorted(set(r.get("source_label") or "향릉주판" for r in rooms_sorted))
        b_types = sorted(set(r.get("building_type") or "아파토" for r in rooms_sorted))
        max_floors = max((r.get("estimated_floors") or 2) for r in rooms_sorted)
        max_height = round(max(7.0, min(max_floors * 3.3, 65.0)), 1)
        all_tags = sorted(set(t for r in rooms_sorted for t in r.get("amenity_tags", [])))
        image_url = next((r["image_url"] for r in rooms_sorted if r.get("image_url")), "")

        buildings.append({
            "building_id": bid,
            "coord_key": coord_key,
            "building_name": lead.get("building_name") or f"매물 {bid}",
            "building_type": b_types[0] if b_types else "아파토",
            "building_types": b_types,
            "sources": sources,
            "address": lead.get("address") or "",
            "access": lead.get("access") or "",
            "lat": round(sum(r["lat"] for r in rooms_sorted) / len(rooms_sorted), 6),
            "lng": round(sum(r["lng"] for r in rooms_sorted) / len(rooms_sorted), 6),
            "distance_to_mito_m": min(r.get("distance_to_mito_m") or 99999 for r in rooms_sorted),
            "walk_minutes": min(walks) if walks else None,
            "min_rent_man": min(rents_man) if rents_man else None,
            "max_rent_man": max(rents_man) if rents_man else None,
            "min_total_yen": min(totals_yen) if totals_yen else 0,
            "max_total_yen": max(totals_yen) if totals_yen else 0,
            "min_area_sqm": min(areas) if areas else None,
            "max_area_sqm": max(areas) if areas else None,
            "layouts": layouts,
            "structure": lead.get("structure") or "",
            "estimated_floors": max_floors,
            "estimated_height_m": max_height,
            "built_date": lead.get("built_date") or "",
            "image_url": image_url,
            "amenity_tags": all_tags,
            "room_count": len(rooms_sorted),
            "rooms": rooms_sorted,
        })
    buildings.sort(key=lambda b: b.get("distance_to_mito_m") or 99999)
    return buildings


def write_csv(path: Path, properties: list[dict[str, Any]]) -> None:
    fieldnames = [
        "id", "source", "source_label", "building_type", "building_name", "room_number",
        "address", "access", "walk_minutes", "rent_man", "rent_yen", "management_fee_yen",
        "total_monthly_yen", "deposit", "key_money", "parking", "layout", "area_sqm",
        "structure", "estimated_floors", "estimated_height_m", "built_date", "direction",
        "move_in", "property_no", "updated_date", "amenity_tags", "lat", "lng",
        "coord_source", "distance_to_mito_m", "image_url", "url", "fetched_at",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for p in properties:
            row = {k: p.get(k, "") for k in fieldnames}
            row["amenity_tags"] = "|".join(p.get("amenity_tags", []))
            writer.writerow(row)


def main() -> int:
    fetched_at = datetime.now(JST).isoformat(timespec="seconds")
    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "ja,ko;q=0.9,en;q=0.8",
    })

    raw_suumo_path = Path("primary_data/suumo_mito_raw.json")
    json_path = Path("secondary_data/mito_properties.json")
    coord_cache = load_suumo_coord_cache(raw_suumo_path)
    existing_building_ids = load_existing_building_ids(json_path)
    print(f"[1/3] SUUMO 미토역 맨션·단독주택(10~23만엔 + 10만엔 미만 도보15분 부부용) 수집 시작 (좌표 캐시 {len(coord_cache)}동, 기존 건물ID {len(existing_building_ids)}개)...", flush=True)
    suumo_raw, suumo_stats = fetch_suumo(session, fetched_at, coord_cache=coord_cache)

    # 원시 SUUMO 저장 (불변)
    Path("primary_data").mkdir(parents=True, exist_ok=True)
    raw_suumo_path.write_text(
        json.dumps(
            {
                "source": BASE_URL,
                "search_urls": [SEARCH_URL, SEARCH_URL_UNDER10],
                "station": MITO_STATION,
                "conditions": {
                    "types": ["맨션", "단독주택"],
                    "ranges": [
                        {"rent_man_range": [10.0, 23.0], "walk": "무제한", "layout": "전체"},
                        {"rent_man_range": [0.1, 9.999], "walk": "도보 15분 이내", "layout": "부부용(1LDK/2DK 이상)"},
                    ],
                },
                "fetched_at": fetched_at,
                "stats": suumo_stats,
                "items": suumo_raw,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print("[2/3] 기존 향릉주판 데이터와 통합 병합 중...", flush=True)
    koryo_raw = json.loads(Path("primary_data/koryo_mito_raw.json").read_text(encoding="utf-8")).get("items", [])
    for k in koryo_raw:
        k["source"] = "koryo"
        k["source_label"] = "향릉주판"
        k["building_type"] = classify_koryo_type(k)
        k["coord_source"] = "koryo_page"

    combined_raw = koryo_raw + suumo_raw
    valid_items, excluded_items = validate_items(combined_raw)
    buildings = group_buildings(valid_items, existing_ids=existing_building_ids)

    csv_path = Path("secondary_data/mito_properties.csv")
    js_path = Path("secondary_data/mito_properties_data.js")
    write_csv(csv_path, valid_items)

    source_counts = dict(Counter(p.get("source_label") for p in valid_items))
    type_counts = dict(Counter(p.get("building_type") for p in valid_items))
    layout_counts = dict(Counter(p.get("layout") or "미상" for p in valid_items).most_common())
    rents_man = [p["rent_man"] for p in valid_items if p.get("rent_man") is not None]
    walks = [p["walk_minutes"] for p in valid_items if p.get("walk_minutes") is not None]

    metadata = {
        "source": "香陵住販 (koryo-j.co.jp) & SUUMO (suumo.jp)",
        "fetched_at": fetched_at,
        "valid_count": len(valid_items),
        "building_count": len(buildings),
        "excluded_count": len(excluded_items),
        "source_counts": source_counts,
        "building_type_counts": type_counts,
        "layout_counts": layout_counts,
        "rent_man_min": min(rents_man) if rents_man else None,
        "rent_man_max": max(rents_man) if rents_man else None,
        "rent_man_avg": round(sum(rents_man) / len(rents_man), 2) if rents_man else None,
        "walk_min_avg": round(sum(walks) / len(walks), 1) if walks else None,
    }

    web_payload = {
        "metadata": metadata,
        "station": MITO_STATION,
        "buildings": buildings,
        "properties": valid_items,
    }
    json_str = json.dumps(web_payload, ensure_ascii=False, indent=2)
    json_path.write_text(json_str, encoding="utf-8")
    js_path.write_text(f"window.MITO_DATA = {json_str};\n", encoding="utf-8")

    # 자가 검증
    suumo_valid = [p for p in valid_items if p["source"] == "suumo"]
    assert len(suumo_valid) > 0, "유효 SUUMO 매물이 0건입니다."
    coord_rate = len(suumo_valid) / max(len(suumo_raw), 1)
    assert coord_rate >= 0.9, f"SUUMO 유효 좌표 비율 낮음: {coord_rate:.1%}"
    # 기존 building_id 충돌 방지 확인 (동일 좌표키 -> 다른 ID 할당 금지)
    new_id_by_ck = {b["coord_key"]: b["building_id"] for b in buildings}
    conflicted = [
        (ck, old_bid, new_id_by_ck[ck])
        for ck, old_bid in existing_building_ids.items()
        if ck in new_id_by_ck and new_id_by_ck[ck] != old_bid
    ]
    assert not conflicted, f"기존 building_id 충돌 발견: {conflicted}"
    merged_away = {
        ck: old_bid for ck, old_bid in existing_building_ids.items() if ck not in new_id_by_ck
    }
    preserved = sum(1 for ck, old_bid in existing_building_ids.items() if new_id_by_ck.get(ck) == old_bid)
    raw_csv = csv_path.read_bytes()
    assert raw_csv.startswith(b"\xef\xbb\xbf"), "CSV utf-8-sig BOM 누락"
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(valid_items), f"CSV 행 수 불일치: {len(rows)} vs {len(valid_items)}"

    summary = {
        "metadata": metadata,
        "suumo_stats": suumo_stats,
        "suumo_valid_count": len(suumo_valid),
        "suumo_coord_valid_rate": round(coord_rate, 4),
        "existing_building_ids_preserved": preserved,
        "existing_building_ids_merged_away": merged_away,
        "excluded_items": excluded_items,
    }
    Path("intermediate_results/suumo_merge_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[3/3] 통합 완료! 전체 {len(valid_items)}건 / 건물 {len(buildings)}개 | 출처={source_counts} | 유형={type_counts} | 제외={len(excluded_items)}건", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
