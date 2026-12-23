# -*- coding: utf-8 -*-
"""
향릉주판(koryo-j.co.jp) 미토역(JR 조반선) 배우자 동반 거주 적합 매물 수집 스크립트.

출력 파일 (프로젝트 루트 기준 상대 경로):
  - primary_data/koryo_mito_raw.json
  - secondary_data/mito_properties.csv (utf-8-sig)
  - secondary_data/mito_properties.json
  - secondary_data/mito_properties_data.js
  - intermediate_results/crawl_summary.json
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import requests
from lxml import html as lhtml

BASE_URL = "https://www.koryo-j.co.jp"
SEARCH_URL = f"{BASE_URL}/chintai/properties/search_result"
DETAIL_URL_TMPL = f"{BASE_URL}/chintai/properties/{{pid}}"

MITO_STATION = {
    "name_ko": "JR 미토역",
    "name_ja": "水戸駅",
    "station_code": "1122917",
    "lat": 36.3708,
    "lng": 140.4760,
}

# 미토역 반경 유효 좌표 범위 (이상치 필터링 기준)
LAT_RANGE = (36.30, 36.44)
LNG_RANGE = (140.38, 140.56)

REQUEST_DELAY_SEC = 0.5
JST = timezone(timedelta(hours=9))

AMENITY_TAG_RULES = [
    ("인터넷 무료", ["インターネット無料", "ネット無料", "Wi-Fi無料", "wifi無料"]),
    ("주차장", ["駐車場", "P無料"]),
    ("오토록", ["オートロック"]),
    ("택배함", ["宅配BOX", "宅配ボックス"]),
    ("화장실/욕실 분리", ["バス・トイレ別", "バストイレ別"]),
    ("추분(재가열)", ["追焚", "追い焚き"]),
    ("욕실건조기", ["浴室換気乾燥機", "浴室乾燥"]),
    ("비데", ["温水洗浄便座"]),
    ("반려동물", ["ペット可", "ペット相談"]),
    ("코너룸", ["角部屋"]),
    ("도시가스", ["都市ガス"]),
    ("에어컨", ["エアコン", "冷暖房"]),
    ("TV인터폰", ["TVインターホン", "モニター付"]),
]


def norm_space(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.replace("\u3000", " ")).strip()


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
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
    m_num = re.search(r"(\d+)", t)
    if m_num:
        return int(m_num.group(1))
    return 0


def parse_area_sqm(text: str) -> float | None:
    if not text:
        return None
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:㎡|m2|m²)", text)
    return float(m.group(1)) if m else None


def parse_walk_minutes(access_text: str) -> int | None:
    if not access_text:
        return None
    m_mito = re.search(r"水戸駅?\s*徒歩\s*(\d+)\s*分", access_text)
    if m_mito:
        return int(m_mito.group(1))
    m_any = re.search(r"徒歩\s*(\d+)\s*分", access_text)
    return int(m_any.group(1)) if m_any else None


def parse_floors(structure_text: str) -> int:
    if not structure_text:
        return 2
    m = re.search(r"(\d+)\s*階建", structure_text)
    if m:
        floors = int(m.group(1))
        return max(1, min(floors, 30))
    return 2


def parse_room_number(title_text: str) -> str:
    if not title_text:
        return ""
    m = re.search(r"(\d+[A-Za-z]?)\s*号室", title_text)
    if m:
        return m.group(1)
    return ""


def extract_amenity_tags(amenities: list[str], parking_text: str) -> list[str]:
    joined = " ".join(amenities)
    tags: list[str] = []
    for label, keywords in AMENITY_TAG_RULES:
        if label == "주차장":
            if parking_text and parking_text not in {"-", "−", "なし"}:
                tags.append(label)
                continue
        if any(kw.lower() in joined.lower() for kw in keywords):
            tags.append(label)
    return tags


def fetch_search_ids(
    session: requests.Session, walk_time: int, max_items: int
) -> tuple[list[str], int | None, int]:
    """검색 결과 페이지를 순회하며 고유 매물 ID 목록을 수집한다."""
    ids: list[str] = []
    seen: set[str] = set()
    total_reported: int | None = None
    pages_fetched = 0

    for page in range(1, 20):
        params = [
            ("stations[]", MITO_STATION["station_code"]),
            ("station_walk_time", f"{walk_time:02d}" if walk_time in (5, 10, 15, 20, 30) else str(walk_time)),
            ("c1ldk", "1"),
            ("c2dk", "1"),
            ("c2ldk", "1"),
            ("c3dk", "1"),
            ("over3ldk", "1"),
            ("page", str(page)),
        ]
        if page > 1:
            time.sleep(REQUEST_DELAY_SEC)
        resp = session.get(SEARCH_URL, params=params, timeout=20)
        if resp.status_code in (403, 429):
            raise RuntimeError(f"검색 페이지 차단 응답: HTTP {resp.status_code}")
        resp.raise_for_status()
        pages_fetched += 1

        if page == 1:
            doc = lhtml.fromstring(resp.text)
            body_text = " ".join(doc.xpath("//body//text()"))
            m_cnt = re.search(r"(\d[\d,]*)\s*件", body_text)
            if m_cnt:
                total_reported = int(m_cnt.group(1).replace(",", ""))

        page_ids = re.findall(r"/chintai/properties/(\d+)", resp.text)
        new_count = 0
        for pid in page_ids:
            if pid not in seen:
                seen.add(pid)
                ids.append(pid)
                new_count += 1
                if len(ids) >= max_items:
                    return ids, total_reported, pages_fetched

        if new_count == 0:
            break

    return ids, total_reported, pages_fetched


def parse_detail_page(pid: str, url: str, html_text: str, fetched_at: str) -> dict[str, Any]:
    doc = lhtml.fromstring(html_text)
    title_nodes = doc.xpath("//title/text()")
    page_title = norm_space(title_nodes[0]) if title_nodes else ""

    kv: dict[str, str] = {}
    for tr in doc.xpath("//table//tr"):
        cells = tr.xpath("./th | ./td")
        i = 0
        while i + 1 < len(cells):
            if cells[i].tag == "th" and cells[i + 1].tag == "td":
                k = norm_space(" ".join(cells[i].itertext()))
                v = norm_space(" ".join(cells[i + 1].itertext()))
                if k and k not in kv:
                    kv[k] = v
                i += 2
            else:
                i += 1

    building_name = kv.get("物件名", "")
    if not building_name and page_title:
        building_name = norm_space(page_title.split("｜")[0])
    room_number = parse_room_number(page_title)
    address = kv.get("所在地", "")
    access = kv.get("交通", "")
    walk_minutes = parse_walk_minutes(access)

    rent_text = kv.get("賃料", "")
    rent_man = parse_rent_man(rent_text)
    rent_yen = int(round(rent_man * 10000)) if rent_man is not None else 0
    mgmt_text = kv.get("共益費", "") or kv.get("管理費", "")
    management_fee_yen = parse_yen(mgmt_text)
    total_monthly_yen = rent_yen + management_fee_yen

    deposit = kv.get("敷金", "") or "−"
    key_money = kv.get("礼金", "") or "−"
    parking = kv.get("駐車場", "") or "−"
    layout = kv.get("間取", "") or kv.get("間取り", "")
    area_sqm = parse_area_sqm(kv.get("専有面積", ""))
    structure = kv.get("構造", "")
    estimated_floors = parse_floors(structure)
    estimated_height_m = round(max(7.5, min(estimated_floors * 3.3, 60.0)), 1)
    built_date = kv.get("築年月", "")
    direction = kv.get("方角", "")
    move_in = kv.get("入居可能時期", "")
    property_no = kv.get("物件No.", "")
    updated_date = kv.get("情報更新日", "")

    amenities_raw = kv.get("設備", "")
    amenities = [norm_space(a) for a in amenities_raw.split(",") if norm_space(a)]
    amenity_tags = extract_amenity_tags(amenities, parking)

    lat_nodes = doc.xpath('//*[@id="map-lat"]/text()')
    lng_nodes = doc.xpath('//*[@id="map-lng"]/text()')
    lat: float | None = None
    lng: float | None = None
    try:
        if lat_nodes and lat_nodes[0].strip():
            lat = float(lat_nodes[0].strip())
        if lng_nodes and lng_nodes[0].strip():
            lng = float(lng_nodes[0].strip())
    except ValueError:
        lat = None
        lng = None

    distance_to_mito_m: float | None = None
    if lat is not None and lng is not None:
        distance_to_mito_m = round(
            haversine_m(MITO_STATION["lat"], MITO_STATION["lng"], lat, lng), 1
        )

    image_url = ""
    for src in doc.xpath("//img/@src"):
        if "api/file/image" in src:
            image_url = urljoin(BASE_URL, src.strip())
            break

    return {
        "id": str(pid),
        "url": url,
        "title": page_title,
        "building_name": building_name,
        "room_number": room_number,
        "address": address,
        "access": access,
        "walk_minutes": walk_minutes,
        "rent_man": rent_man,
        "rent_yen": rent_yen,
        "management_fee_yen": management_fee_yen,
        "total_monthly_yen": total_monthly_yen,
        "deposit": deposit,
        "key_money": key_money,
        "parking": parking,
        "layout": layout,
        "area_sqm": area_sqm,
        "structure": structure,
        "estimated_floors": estimated_floors,
        "estimated_height_m": estimated_height_m,
        "built_date": built_date,
        "direction": direction,
        "move_in": move_in,
        "property_no": property_no,
        "updated_date": updated_date,
        "amenities": amenities,
        "amenity_tags": amenity_tags,
        "lat": lat,
        "lng": lng,
        "distance_to_mito_m": distance_to_mito_m,
        "image_url": image_url,
        "fetched_at": fetched_at,
    }


def validate_and_filter(
    raw_items: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    valid: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []

    for item in raw_items:
        reasons: list[str] = []
        lat = item.get("lat")
        lng = item.get("lng")
        if lat is None or lng is None:
            reasons.append("좌표 누락")
        else:
            if not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]):
                reasons.append(f"미토역 반경 이탈 ({lat:.5f}, {lng:.5f})")
        if not item.get("rent_yen"):
            reasons.append("월세 정보 누락")

        if reasons:
            excluded.append({
                "id": item.get("id"),
                "building_name": item.get("building_name"),
                "url": item.get("url"),
                "reasons": reasons,
            })
        else:
            valid.append(item)

    return valid, excluded


def group_buildings(properties: list[dict[str, Any]]) -> list[dict[str, Any]]:
    groups: dict[str, list[dict[str, Any]]] = {}
    for p in properties:
        coord_key = f"{round(p['lat'], 5)}_{round(p['lng'], 5)}"
        groups.setdefault(coord_key, []).append(p)

    buildings: list[dict[str, Any]] = []
    for idx, (coord_key, rooms) in enumerate(
        sorted(groups.items(), key=lambda kv: (kv[1][0].get("distance_to_mito_m") or 99999)), start=1
    ):
        rooms_sorted = sorted(rooms, key=lambda r: (r.get("total_monthly_yen") or 0, r.get("room_number") or ""))
        lead = rooms_sorted[0]
        rents_man = [r["rent_man"] for r in rooms_sorted if r.get("rent_man") is not None]
        totals_yen = [r["total_monthly_yen"] for r in rooms_sorted if r.get("total_monthly_yen")]
        areas = [r["area_sqm"] for r in rooms_sorted if r.get("area_sqm") is not None]
        layouts = sorted(set(r["layout"] for r in rooms_sorted if r.get("layout")))
        walks = [r["walk_minutes"] for r in rooms_sorted if r.get("walk_minutes") is not None]
        max_floors = max((r.get("estimated_floors") or 2) for r in rooms_sorted)
        max_height = round(max(7.5, min(max_floors * 3.3, 60.0)), 1)
        all_tags = sorted(set(t for r in rooms_sorted for t in r.get("amenity_tags", [])))
        image_url = next((r["image_url"] for r in rooms_sorted if r.get("image_url")), "")

        buildings.append({
            "building_id": f"b_{idx:03d}",
            "coord_key": coord_key,
            "building_name": lead.get("building_name") or f"매물 {idx}",
            "address": lead.get("address") or "",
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

    return buildings


def write_csv(path: Path, properties: list[dict[str, Any]]) -> None:
    fieldnames = [
        "id",
        "building_name",
        "room_number",
        "address",
        "access",
        "walk_minutes",
        "rent_man",
        "rent_yen",
        "management_fee_yen",
        "total_monthly_yen",
        "deposit",
        "key_money",
        "parking",
        "layout",
        "area_sqm",
        "structure",
        "estimated_floors",
        "estimated_height_m",
        "built_date",
        "direction",
        "move_in",
        "property_no",
        "updated_date",
        "amenity_tags",
        "lat",
        "lng",
        "distance_to_mito_m",
        "image_url",
        "url",
        "fetched_at",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for p in properties:
            row = {k: p.get(k, "") for k in fieldnames}
            row["amenity_tags"] = "|".join(p.get("amenity_tags", []))
            writer.writerow(row)


def run_self_check(
    raw_items: list[dict[str, Any]],
    valid_items: list[dict[str, Any]],
    csv_path: Path,
    json_path: Path,
) -> None:
    assert len(raw_items) > 0, "원시 수집 결과가 비어 있습니다."
    coord_ratio = sum(1 for r in raw_items if r.get("lat") is not None and r.get("lng") is not None) / len(raw_items)
    assert coord_ratio >= 0.5, f"좌표 추출 성공률이 너무 낮습니다: {coord_ratio:.1%}"
    assert len(valid_items) >= 20, f"유효 매물 건수가 부족합니다: {len(valid_items)}건"

    # CSV utf-8-sig 검증
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(valid_items), f"CSV 행 수 불일치: {len(rows)} vs {len(valid_items)}"
    assert any(r["building_name"] for r in rows), "CSV 건물명 필드가 비어 있습니다."

    # JSON 유효성 검증
    parsed = json.loads(json_path.read_text(encoding="utf-8"))
    assert len(parsed["properties"]) == len(valid_items)
    assert len(parsed["buildings"]) > 0


def main() -> int:
    parser = argparse.ArgumentParser(description="koryo-j.co.jp 미토역 매물 수집기")
    parser.add_argument("--walk-time", type=int, default=15, help="미토역 도보 최대 시간(분), 기본 15")
    parser.add_argument("--max-items", type=int, default=60, help="최대 수집 매물 수, 기본 60")
    args = parser.parse_args()

    fetched_at = datetime.now(JST).isoformat(timespec="seconds")
    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) MitoRelocationPlanner/1.0",
        "Accept-Language": "ja,ko;q=0.9,en;q=0.8",
    })

    walk_time_used = args.walk_time
    ids, total_reported, pages_fetched = fetch_search_ids(session, walk_time_used, args.max_items)
    print(f"[검색] 도보 {walk_time_used}분 이내: 보고 건수={total_reported}, 수집 ID={len(ids)}, 페이지={pages_fetched}")

    if len(ids) < 25 and walk_time_used < 20:
        walk_time_used = 20
        ids, total_reported, pages_fetched = fetch_search_ids(session, walk_time_used, args.max_items)
        print(f"[확장 검색] 도보 {walk_time_used}분 이내: 보고 건수={total_reported}, 수집 ID={len(ids)}, 페이지={pages_fetched}")

    raw_items: list[dict[str, Any]] = []
    fetch_errors: list[dict[str, str]] = []

    for idx, pid in enumerate(ids, start=1):
        detail_url = DETAIL_URL_TMPL.format(pid=pid)
        try:
            time.sleep(REQUEST_DELAY_SEC)
            resp = session.get(detail_url, timeout=20)
            if resp.status_code in (403, 429):
                raise RuntimeError(f"상세 페이지 차단 응답: HTTP {resp.status_code}")
            resp.raise_for_status()
            item = parse_detail_page(pid, detail_url, resp.text, fetched_at)
            raw_items.append(item)
            if idx % 10 == 0 or idx == len(ids):
                print(f"  진행률: {idx}/{len(ids)} ({item['building_name']} / {item['layout']} / {item['rent_man']}만엔)")
        except RuntimeError:
            raise
        except Exception as exc:
            fetch_errors.append({"id": pid, "url": detail_url, "error": str(exc)})
            print(f"  [경고] {pid} 수집 실패: {exc}", file=sys.stderr)

    valid_items, excluded_items = validate_and_filter(raw_items)
    buildings = group_buildings(valid_items)

    # 폴더 보장 (상대 경로)
    for d in ("primary_data", "secondary_data", "intermediate_results"):
        Path(d).mkdir(parents=True, exist_ok=True)

    raw_path = Path("primary_data/koryo_mito_raw.json")
    csv_path = Path("secondary_data/mito_properties.csv")
    json_path = Path("secondary_data/mito_properties.json")
    js_path = Path("secondary_data/mito_properties_data.js")
    summary_path = Path("intermediate_results/crawl_summary.json")

    raw_payload = {
        "source": BASE_URL,
        "search_url": SEARCH_URL,
        "station": MITO_STATION,
        "walk_time_limit_min": walk_time_used,
        "layouts_filter": ["1LDK", "2DK", "2LDK", "3DK", "3LDK+"],
        "fetched_at": fetched_at,
        "total_reported_on_site": total_reported,
        "raw_count": len(raw_items),
        "fetch_errors": fetch_errors,
        "items": raw_items,
    }
    raw_path.write_text(json.dumps(raw_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    write_csv(csv_path, valid_items)

    layout_counts = dict(Counter(p.get("layout") or "미상" for p in valid_items).most_common())
    rents_man = [p["rent_man"] for p in valid_items if p.get("rent_man") is not None]
    walks = [p["walk_minutes"] for p in valid_items if p.get("walk_minutes") is not None]

    metadata = {
        "source": "香陵住販 (koryo-j.co.jp)",
        "source_url": BASE_URL,
        "station_code": MITO_STATION["station_code"],
        "walk_time_limit_min": walk_time_used,
        "layouts_filter": ["1LDK", "2DK", "2LDK", "3DK", "3LDK+"],
        "fetched_at": fetched_at,
        "total_reported_on_site": total_reported,
        "raw_count": len(raw_items),
        "valid_count": len(valid_items),
        "building_count": len(buildings),
        "excluded_count": len(excluded_items),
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

    missing_fields = {
        field: sum(1 for p in raw_items if p.get(field) in (None, "", []))
        for field in ("lat", "lng", "rent_man", "area_sqm", "walk_minutes", "built_date", "image_url", "structure")
    }
    summary = {
        "metadata": metadata,
        "pages_fetched": pages_fetched,
        "fetch_error_count": len(fetch_errors),
        "fetch_errors": fetch_errors,
        "excluded_items": excluded_items,
        "missing_fields_in_raw": missing_fields,
        "coord_extraction_rate": round(
            sum(1 for r in raw_items if r.get("lat") is not None and r.get("lng") is not None) / max(len(raw_items), 1),
            4,
        ),
    }
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    run_self_check(raw_items, valid_items, csv_path, json_path)
    print(f"[완료] 유효 매물 {len(valid_items)}건 / 건물 그룹 {len(buildings)}개 / 제외 {len(excluded_items)}건")
    print(f"[월세] 최저 {metadata['rent_man_min']}만엔 ~ 최고 {metadata['rent_man_max']}만엔 (평균 {metadata['rent_man_avg']}만엔)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
