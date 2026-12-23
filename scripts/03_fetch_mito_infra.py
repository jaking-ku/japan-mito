# -*- coding: utf-8 -*-
"""
미토역 주변 생활 인프라(마트·쇼핑, 병원·약국, 공원, 관공서·우체국) POI를
OpenStreetMap 공식 Core API(/api/0.6/map.json)에서 수집·정제한다.

Overpass API는 타임아웃/502 이슈가 있어 사용하지 않는다.

출력 파일 (상대 경로):
  - primary_data/mito_infra_osm_raw.json (매칭된 OSM 원시 요소 스냅샷)
  - secondary_data/mito_infra.csv (utf-8-sig)
  - secondary_data/mito_infra.json
  - secondary_data/mito_infra_data.js (file:// fallback JS)
  - intermediate_results/infra_summary.json
"""

from __future__ import annotations

import csv
import json
import math
import re
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

OSM_MAP_API = "https://api.openstreetmap.org/api/0.6/map.json"
HEADERS = {
    "User-Agent": "JapanMitoRelocationPortal/1.0 (https://jaking-ku.github.io/japan-mito/)",
    "Accept": "application/json",
}

MITO_STATION = {"name_ko": "JR 미토역", "lat": 36.3708, "lng": 140.4760}
BBOX = (140.454, 36.355, 140.498, 36.385)  # (min_lon, min_lat, max_lon, max_lat)
MAX_DISTANCE_M = 2300.0
DEDUP_RADIUS_M = 80.0
JST = timezone(timedelta(hours=9))

CATEGORY_LABELS = {
    "mart": "마트·쇼핑",
    "medical": "병원·약국",
    "park": "공원",
    "public": "관공서·우체국",
}


def norm_name(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.replace("\u3000", " ")).strip()


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def classify_poi(tags: dict[str, Any]) -> tuple[str, str] | None:
    shop = (tags.get("shop") or "").strip()
    amenity = (tags.get("amenity") or "").strip()
    leisure = (tags.get("leisure") or "").strip()
    office = (tags.get("office") or "").strip()

    if shop in {"supermarket", "mall", "department_store"}:
        return "mart", shop
    if amenity in {"hospital", "clinic", "pharmacy"}:
        return "medical", amenity
    if shop == "chemist":
        return "medical", "drugstore"
    if leisure == "park":
        return "park", "park"
    if amenity in {"townhall", "post_office"}:
        return "public", amenity
    if office == "government":
        return "public", "government"
    return None


def fetch_osm_bbox(session: requests.Session, bbox: tuple[float, float, float, float]) -> tuple[list[dict[str, Any]], int]:
    bbox_str = f"{bbox[0]:.5f},{bbox[1]:.5f},{bbox[2]:.5f},{bbox[3]:.5f}"
    r = session.get(OSM_MAP_API, params={"bbox": bbox_str}, headers=HEADERS, timeout=45)
    if r.status_code == 400:
        # 노드 수 한도 초과 시 2x2 소타일로 분할 조회
        min_x, min_y, max_x, max_y = bbox
        mid_x, mid_y = (min_x + max_x) / 2.0, (min_y + max_y) / 2.0
        sub_boxes = [
            (min_x, min_y, mid_x, mid_y),
            (mid_x, min_y, max_x, mid_y),
            (min_x, mid_y, mid_x, max_y),
            (mid_x, mid_y, max_x, max_y),
        ]
        merged: dict[tuple[str, int], dict[str, Any]] = {}
        calls = 0
        for i, sb in enumerate(sub_boxes):
            if i > 0:
                time.sleep(0.5)
            els, c = fetch_osm_bbox(session, sb)
            calls += c
            for el in els:
                merged[(el["type"], int(el["id"]))] = el
        return list(merged.values()), calls
    r.raise_for_status()
    return r.json().get("elements", []), 1


def extract_pois(elements: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    node_coords: dict[int, tuple[float, float]] = {}
    for el in elements:
        if el.get("type") == "node" and "lat" in el and "lon" in el:
            node_coords[int(el["id"])] = (float(el["lat"]), float(el["lon"]))

    matched_raw: list[dict[str, Any]] = []
    candidates: list[dict[str, Any]] = []
    for el in elements:
        tags = el.get("tags") or {}
        if not tags:
            continue
        cls = classify_poi(tags)
        if not cls:
            continue
        name = norm_name(tags.get("name:ko") or tags.get("name") or tags.get("name:ja") or tags.get("brand"))
        if not name:
            continue
        category, sub_type = cls
        # 관공서 중 무관한 소규모 분실 노이즈를 줄이기 위해 office=government는 대표 명칭 위주 유지
        if sub_type == "government" and not any(k in name for k in ("市役所", "県庁", "税務署", "法務局", "警察", "郵便", "パスポート", "ハローワーク", "年金事務所", "消防")):
            continue

        et = el.get("type")
        if et == "node" and "lat" in el and "lon" in el:
            lat, lng = float(el["lat"]), float(el["lon"])
        elif et == "way":
            pts = [node_coords[int(nid)] for nid in el.get("nodes", []) if int(nid) in node_coords]
            if not pts:
                continue
            lat = sum(p[0] for p in pts) / len(pts)
            lng = sum(p[1] for p in pts) / len(pts)
        else:
            continue

        dist = round(haversine_m(MITO_STATION["lat"], MITO_STATION["lng"], lat, lng), 1)
        if dist > MAX_DISTANCE_M:
            continue

        matched_raw.append({
            "type": et,
            "id": int(el["id"]),
            "lat": round(lat, 6),
            "lon": round(lng, 6),
            "tags": tags,
        })
        candidates.append({
            "category": category,
            "category_label": CATEGORY_LABELS[category],
            "sub_type": sub_type,
            "name": name,
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "distance_to_mito_m": dist,
            "osm_type": et,
            "osm_id": int(el["id"]),
        })

    # way 우선 정렬 후 동일 (category, 정규화 name) 80m 이내 중복 제거
    candidates.sort(key=lambda x: (0 if x["osm_type"] == "way" else 1, x["distance_to_mito_m"]))
    deduped: list[dict[str, Any]] = []
    for cand in candidates:
        c_key = (cand["category"], cand["name"].lower().replace(" ", ""))
        is_dup = False
        for prev in deduped:
            p_key = (prev["category"], prev["name"].lower().replace(" ", ""))
            if c_key == p_key and haversine_m(cand["lat"], cand["lng"], prev["lat"], prev["lng"]) <= DEDUP_RADIUS_M:
                is_dup = True
                break
        if not is_dup:
            deduped.append(cand)

    deduped.sort(key=lambda x: (x["category"], x["distance_to_mito_m"], x["name"]))
    for i, item in enumerate(deduped, start=1):
        item["id"] = f"poi_{i:03d}"
    return deduped, matched_raw


def write_csv(path: Path, pois: list[dict[str, Any]]) -> None:
    fieldnames = [
        "id", "category", "category_label", "sub_type", "name",
        "lat", "lng", "distance_to_mito_m", "osm_type", "osm_id",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for p in pois:
            writer.writerow({k: p.get(k, "") for k in fieldnames})


def main() -> int:
    fetched_at = datetime.now(JST).isoformat(timespec="seconds")
    session = requests.Session()
    print(f"[1/2] OpenStreetMap Core API 조회 중... bbox={BBOX}", flush=True)
    elements, calls = fetch_osm_bbox(session, BBOX)
    print(f"  응답 완료: API 호출 {calls}회, 전체 OSM 요소 {len(elements)}개", flush=True)

    pois, matched_raw = extract_pois(elements)
    counts = dict(Counter(p["category"] for p in pois))
    sub_counts = dict(Counter(f"{p['category']}:{p['sub_type']}" for p in pois))

    # 출력 폴더 보장
    for d in ("primary_data", "secondary_data", "intermediate_results"):
        Path(d).mkdir(parents=True, exist_ok=True)

    Path("primary_data/mito_infra_osm_raw.json").write_text(
        json.dumps(
            {
                "source": OSM_MAP_API,
                "bbox": BBOX,
                "max_distance_m": MAX_DISTANCE_M,
                "api_calls": calls,
                "fetched_at": fetched_at,
                "matched_count": len(matched_raw),
                "elements": matched_raw,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    csv_path = Path("secondary_data/mito_infra.csv")
    json_path = Path("secondary_data/mito_infra.json")
    js_path = Path("secondary_data/mito_infra_data.js")
    write_csv(csv_path, pois)

    metadata = {
        "source": "OpenStreetMap Core API (/api/0.6/map.json)",
        "fetched_at": fetched_at,
        "bbox": list(BBOX),
        "max_distance_m": MAX_DISTANCE_M,
        "poi_count": len(pois),
        "category_counts": counts,
        "sub_type_counts": sub_counts,
    }
    payload = {"metadata": metadata, "pois": pois}
    json_str = json.dumps(payload, ensure_ascii=False, indent=2)
    json_path.write_text(json_str, encoding="utf-8")
    js_path.write_text(f"window.MITO_INFRA = {json_str};\n", encoding="utf-8")

    # 자가 검증
    assert len(pois) > 0, "추출된 인프라 POI가 0건입니다."
    for cat in CATEGORY_LABELS:
        assert counts.get(cat, 0) >= 1, f"카테고리 누락: {cat}"
    assert all(p.get("lat") is not None and p.get("lng") is not None for p in pois), "좌표 누락 POI 발견"
    assert csv_path.read_bytes().startswith(b"\xef\xbb\xbf"), "CSV utf-8-sig BOM 누락"
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(pois), f"CSV 행 수 불일치: {len(rows)} vs {len(pois)}"

    Path("intermediate_results/infra_summary.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[2/2] 완료! 총 POI {len(pois)}건 | 카테고리={counts}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
