# -*- coding: utf-8 -*-
"""
즐겨찾기 매물 6곳 + 사용자 요청 4개 URL(중복 통합 총 8곳)의 상세 정보
(일본어 주소, 한국어 주소, 역 도보, 배치, 축년수, 전용면적, 홈페이지 전체 사진, 방의 특징·설비)를
수집·정제해 비교 페이지용 데이터와 CKハウス B 신규 매물을 병합 저장한다.

산출 파일 (상대 경로):
  - primary_data/compare_details_raw.json
  - secondary_data/mito_compare_details.json
  - secondary_data/mito_compare_details_data.js
  - secondary_data/mito_compare_summary.csv (utf-8-sig)
  - secondary_data/mito_properties.json / .js / .csv (CKハウス B 추가 반영)
  - intermediate_results/compare_fetch_summary.json
"""

from __future__ import annotations

import csv
import json
import math
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import requests
from lxml import html as lhtml

JST = timezone(timedelta(hours=9))
MITO_STATION = {"lat": 36.3708, "lng": 140.4760}
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "ja,ko;q=0.9,en;q=0.8",
}

PINNED_URLS = [
    "https://www.koryo-j.co.jp/chintai/properties/8695",
    "https://www.koryo-j.co.jp/chintai/properties/207061",
    "https://suumo.jp/chintai/jnc_000108239128/",
    "https://suumo.jp/chintai/jnc_000110549836/",
]
FAVORITE_BUILDING_IDS = ["b_001", "b_003", "b_008", "b_012", "b_016", "b_019", "b_024"]

ADDR_DICT = [
    ("茨城県", "이바라키현 "),
    ("水戸市", "미토시 "),
    ("三の丸", "산노마루 "),
    ("桜川", "사쿠라가와 "),
    ("城南", "조난 "),
    ("中央", "주오 "),
    ("備前町", "비젠초 "),
    ("宮町", "미야마치 "),
    ("南町", "미나미마치 "),
    ("泉町", "이즈미초 "),
    ("千波町", "센바초 "),
    ("柵町", "사쿠마치 "),
    ("白梅", "시라우메 "),
    ("銀杏坂", "이초자카 "),
    ("大町", "오마치 "),
    ("五軒町", "고켄초 "),
    ("梅香", "바이코 "),
    ("紺屋町", "콘야초 "),
    ("柳町", "야나기마치 "),
    ("本町", "혼초 "),
    ("元吉田町", "모토요시다초 "),
    ("笠原町", "카사하라초 "),
    ("見川", "미가와 "),
    ("見和", "미와 "),
    ("赤塚", "아카츠카 "),
    ("根本", "네모토 "),
    ("青柳町", "아오야기초 "),
    ("常磐町", "토키와초 "),
    ("末広町", "스에히로초 "),
    ("栄町", "사카에초 "),
    ("愛宕町", "아타고초 "),
    ("天王町", "텐노초 "),
    ("大工町", "다이쿠마치 "),
    ("北見町", "키타미초 "),
    ("新荘", "신소 "),
    ("西原", "니시하라 "),
    ("東原", "히가시하라 "),
    ("袴塚", "하카마즈카 "),
    ("文京", "분쿄 "),
    ("堀町", "호리초 "),
    ("渡里町", "와타리초 "),
    ("石川", "이시카와 "),
    ("姫子", "히메코 "),
    ("吉沢町", "요시자와초 "),
    ("米沢町", "요네자와초 "),
    ("酒門町", "사카도초 "),
    ("平須町", "히라스초 "),
    ("浜田", "하마다 "),
    ("若宮", "와카미야 "),
    ("城東", "조토 "),
    ("住吉町", "스미요시초 "),
    ("萱場町", "카야바초 "),
    ("東桜川", "히가시사쿠라가와 "),
    ("駅南", "에키난 "),
    ("吉沼町", "요시누마초 "),
    ("丁目", "초메"),
]

FEATURE_RULES = [
    ("オール電化", "올전력"),
    ("オートロック", "오토록"),
    ("宅配BOX", "무인택배함"),
    ("宅配ボックス", "무인택배함"),
    ("浴室暖房乾燥機", "욕실난방건조기"),
    ("浴室乾燥機", "욕실건조기"),
    ("追焚", "자동물데우기(오이다키)"),
    ("床暖房", "바닥난방"),
    ("食器洗浄", "식기세척기"),
    ("インターネット無料", "인터넷무료"),
    ("ネット使用料不要", "인터넷무료"),
    ("温水洗浄便座", "비데"),
    ("ペット可", "반려동물가능"),
    ("ペット相談", "반려동물상담"),
    ("IHクッキングヒーター", "인덕션(IH)"),
    ("エレベーター", "엘리베이터"),
    ("防犯カメラ", "CCTV"),
    ("セキュリティシステム", "보안시스템"),
    ("ウォークインクロゼット", "워크인클로젯"),
    ("クロゼット", "옷장(클로젯)"),
    ("クローゼット", "옷장(클로젯)"),
    ("南西角住戸", "남서코너세대"),
    ("角住戸", "코너세대"),
    ("ペアガラス", "이중유리"),
    ("複層ガラス", "이중유리"),
    ("冷暖房", "에어컨(냉난방)"),
    ("エアコン", "에어컨"),
    ("洗髪洗面化粧台", "독립세면대(샴푸)"),
    ("シャワー付洗面台", "독립세면대(샤워)"),
    ("洗面化粧台", "독립세면대"),
    ("洗面所独立", "독립세면대"),
    ("洗面台", "독립세면대"),
    ("カラーTVインターホン", "컬러비디오폰"),
    ("TVインターホン", "비디오폰"),
    ("バストイレ別", "욕실·화장실분리"),
    ("室内洗濯置", "실내세탁기"),
    ("システムキッチン", "시스템주방"),
    ("対面式キッチン", "대면형주방"),
    ("カウンターキッチン", "카운터주방"),
    ("分譲賃貸", "분양임대"),
    ("24時間換気", "24시간환기"),
    ("駐輪場", "자전거주차"),
    ("バイク置場", "오토바이주차"),
    ("バルコニー", "발코니"),
    ("フローリング", "마루바닥"),
    ("シューズボックス", "신발장"),
    ("非接触型カードキー", "비접촉카드키"),
    ("カードキー", "카드키"),
    ("電子錠", "전자도어락"),
    ("ダブルロック", "이중잠금"),
    ("照明", "조명포함"),
    ("LPガス", "LP가스"),
    ("都市ガス", "도시가스"),
    ("専用庭", "전용정원"),
    ("一坪風呂", "넓은욕실(1평)"),
    ("シャッター雨戸", "방범셔터"),
    ("オートバス", "자동급수욕조"),
    ("浄水器", "정수기"),
    ("3口", "3구화구"),
    ("2口", "2구화구"),
    ("グリル", "그릴"),
    ("南向き", "남향"),
    ("南西", "남서향"),
    ("南面", "남향채광"),
    ("陽当り良好", "채광좋음"),
    ("眺望良好", "조망좋음"),
    ("駅まで平坦", "역까지평지"),
    ("BS", "BS위성방송"),
    ("CS", "CS위성방송"),
    ("脱衣所", "탈의실"),
    ("押入", "벽장(오시이레)"),
    ("煙感知器", "연기감지기"),
    ("シャワー", "샤워"),
    ("光ファイバー", "광회선(별도계약)"),
]

FULLWIDTH_DIGITS = str.maketrans("０１２３４５６７８９−ー‐－", "0123456789----")


def norm(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.replace("\u3000", " ")).strip()


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def translate_address_ko(addr_ja: str) -> str:
    if not addr_ja:
        return ""
    s = norm(addr_ja).translate(FULLWIDTH_DIGITS)
    for ja, ko in ADDR_DICT:
        s = s.replace(ja, ko)
    s = re.sub(r"\s+", " ", s).strip()
    # 마지막 단독 숫자(예: 산노마루 1 -> 산노마루 1초메)
    s = re.sub(r"(산노마루|사쿠라가와|조난|주오|시라우메|미가와|미와|아카츠카|네모토|니시하라|히가시하라|분쿄|이시카와|히메코|하마다|와카미야|조토|히가시사쿠라가와)\s*(\d+)$", r"\1 \2초메", s)
    s = re.sub(r"(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?", lambda m: "-".join(g for g in m.groups() if g), s)
    s = s.replace("초메", "초메 ").strip()
    return re.sub(r"\s+", " ", s)


def translate_features_ko(features_ja: list[str]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for raw in features_ja:
        matched = False
        for ja_key, ko_val in FEATURE_RULES:
            if ja_key in raw:
                if ko_val not in seen:
                    seen.add(ko_val)
                    out.append(ko_val)
                matched = True
                break
        if not matched and raw and raw not in seen:
            # 짧은 일본어 설비 원문 유지(누락 방지)
            if len(raw) <= 22:
                seen.add(raw)
                out.append(raw)
    return out


def parse_rent_man(text: str) -> float | None:
    if not text:
        return None
    t = norm(text).replace(",", "")
    m = re.search(r"(\d+(?:\.\d+)?)\s*万", t)
    if m:
        return float(m.group(1))
    m_yen = re.search(r"(\d+(?:\.\d+)?)\s*円", t)
    if m_yen:
        return round(float(m_yen.group(1)) / 10000.0, 4)
    return None


def parse_yen(text: str) -> int:
    if not text or norm(text) in {"-", "−", "なし", "無料"}:
        return 0
    t = norm(text).replace(",", "")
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


def parse_built_info(built_str: str) -> tuple[int | None, int | None, str]:
    """2026년 12월 기준 준공년도, 축년수, 한국어 표시 문자열 반환."""
    t = norm(built_str).translate(FULLWIDTH_DIGITS)
    now_y, now_m = 2026, 12
    m = re.search(r"(19|20)(\d{2})\s*年(?:\s*(\d{1,2})\s*月)?", t)
    if m:
        y = int(m.group(1) + m.group(2))
        mo = int(m.group(3)) if m.group(3) else None
        age = max(0, now_y - y - (1 if (mo and mo > now_m) else 0))
        label = f"{y}년 {mo}월 (축 {age}년)" if mo else f"{y}년 (축 {age}년)"
        return y, age, label
    if "新築" in t:
        return now_y, 0, "신축 (축 0년)"
    m_age = re.search(r"築\s*(\d+)\s*年", t)
    if m_age:
        age = int(m_age.group(1))
        y = now_y - age
        return y, age, f"{y}년경 (축 {age}년)"
    return None, None, t or "미상"


def parse_walk_minutes(text: str) -> int | None:
    if "水戸" in text and "バス" not in text:
        m = re.search(r"歩\s*(\d+)\s*分", text)
        if m:
            return int(m.group(1))
    m = re.search(r"徒歩\s*(\d+)\s*分", text)
    if m:
        return int(m.group(1))
    return None


def parse_koryo_page(session: requests.Session, url: str) -> dict[str, Any]:
    time.sleep(0.5)
    r = session.get(url, headers=HEADERS, timeout=20)
    r.raise_for_status()
    doc = lhtml.fromstring(r.text)

    h1 = norm("".join(doc.xpath("//h1//text()")))
    kv: dict[str, str] = {}
    for tr in doc.xpath("//table//tr"):
        cells = tr.xpath("./th | ./td")
        # th/td 쌍 처리 (향릉주판은 1행에 2쌍이 들어옴)
        idx = 0
        while idx < len(cells) - 1:
            if cells[idx].tag == "th" and cells[idx + 1].tag == "td":
                k = norm("".join(cells[idx].itertext()))
                v = norm("".join(cells[idx + 1].itertext()))
                if k and k not in kv:
                    kv[k] = v
                idx += 2
            else:
                idx += 1

    m_prop_no = re.search(r"/properties/(\d+)", url)
    prop_seg_slash = ""
    if m_prop_no:
        prop_seg = f"{int(m_prop_no.group(1)):09d}"
        prop_seg_slash = f"{prop_seg[:3]}/{prop_seg[3:6]}/{prop_seg[6:9]}/"

    # 이미지: /api/file/image?n=origin/ 경로만 중복 제거 (본 매물 폴더/former 우선, 0장일 때 폴백)
    all_origin_photos: list[dict[str, str]] = []
    filtered_photos: list[dict[str, str]] = []
    seen_src: set[str] = set()
    for img in doc.xpath("//img"):
        src = (img.get("data-src") or img.get("src") or "").strip()
        if "/api/file/image?n=origin/" not in src:
            continue
        full = urljoin(url, src)
        if full in seen_src:
            continue
        seen_src.add(full)
        alt = norm(img.get("alt"))
        entry = {"url": full, "caption": alt}
        all_origin_photos.append(entry)
        if prop_seg_slash and (f"origin/{prop_seg_slash}" in full or "origin/former/" in full):
            filtered_photos.append(entry)
    photos = filtered_photos if filtered_photos else all_origin_photos

    # 좌표 추출
    lat_m = re.findall(r"(36\.\d{5,})", r.text)
    lng_m = re.findall(r"(140\.\d{5,})", r.text)
    lat = float(lat_m[0]) if lat_m else None
    lng = float(lng_m[0]) if lng_m else None

    feat_raw = kv.get("設備", "")
    features_ja = [norm(x) for x in re.split(r"[,、]", feat_raw) if norm(x)]
    b_name = kv.get("物件名") or h1
    addr_ja = kv.get("所在地", "")
    walk_text = kv.get("交通", "")
    area_sqm = parse_area_sqm(kv.get("専有面積", ""))
    rent_man = parse_rent_man(kv.get("賃料", ""))
    mgmt_yen = parse_yen(kv.get("共益費", ""))
    built_year, age_years, built_label_ko = parse_built_info(kv.get("築年月", ""))
    structure = kv.get("構造", "")
    b_type = "단독주택" if any(k in f"{h1} {structure}" for k in ("木造2階建", "一戸建", "戸建", "貸家")) and "アパート" not in h1 else ("맨션" if any(k in structure for k in ("RC", "SRC", "鉄筋")) else "아파토")
    m_floors = re.search(r"(\d+)\s*階建", structure)
    floors = int(m_floors.group(1)) if m_floors else (2 if b_type == "단독주택" else 4)

    return {
        "source": "koryo",
        "source_label": "향릉주판",
        "url": url,
        "property_no": m_prop_no.group(1) if m_prop_no else kv.get("物件No.", ""),
        "title": h1 or b_name,
        "building_name": b_name,
        "building_type": b_type,
        "address_ja": addr_ja,
        "address_ko": translate_address_ko(addr_ja),
        "walk_text": walk_text,
        "walk_minutes": parse_walk_minutes(walk_text),
        "rent_man": rent_man,
        "rent_yen": int(round(rent_man * 10000)) if rent_man is not None else 0,
        "management_fee_yen": mgmt_yen,
        "total_monthly_yen": (int(round(rent_man * 10000)) if rent_man is not None else 0) + mgmt_yen,
        "deposit": kv.get("敷金", "−") or "−",
        "key_money": kv.get("礼金", "−") or "−",
        "parking": kv.get("駐車場", "−") or "−",
        "layout": kv.get("間取", ""),
        "direction": kv.get("方角", ""),
        "area_sqm": area_sqm,
        "structure": structure,
        "estimated_floors": floors,
        "built_date": kv.get("築年月", ""),
        "built_year": built_year,
        "age_years": age_years,
        "built_label_ko": built_label_ko,
        "move_in": kv.get("入居可能時期", ""),
        "note_ja": kv.get("備考", ""),
        "features_ja": features_ja,
        "features_ko": translate_features_ko(features_ja),
        "photos": photos,
        "lat": lat,
        "lng": lng,
    }


def parse_suumo_page(session: requests.Session, url: str) -> dict[str, Any]:
    time.sleep(0.5)
    r = session.get(url, headers=HEADERS, timeout=20)
    r.raise_for_status()
    doc = lhtml.fromstring(r.text)

    h1 = norm("".join(doc.xpath("//h1//text()")))
    kv: dict[str, str] = {}
    for tr in doc.xpath("//table//tr"):
        ths = tr.xpath("./th")
        tds = tr.xpath("./td")
        if len(ths) == 1 and len(tds) == 1:
            k = norm("".join(ths[0].itertext()))
            v = norm("".join(tds[0].itertext()))
            if k and k not in kv:
                kv[k] = v
        elif len(ths) == 2 and len(tds) == 2:
            for th, td in zip(ths, tds):
                k = norm("".join(th.itertext()))
                v = norm("".join(td.itertext()))
                if k and k not in kv:
                    kv[k] = v

    # 본 매물의 bukken ID 추출 (타 매물 썸네일 혼입 완전 차단)
    bukken_id = ""
    gallery_imgs = doc.xpath('//*[@id="js-view_gallery"]//img')
    probe_imgs = gallery_imgs if gallery_imgs else doc.xpath("//img")
    for img in probe_imgs:
        src = (img.get("data-src") or img.get("rel") or img.get("src") or "").strip()
        m_bid = re.search(r"img01\.suumo\.com/front/gazo/fr/bukken/\d+/(\d+)/", src)
        if m_bid:
            bukken_id = m_bid.group(1)
            break

    photos: list[dict[str, str]] = []
    seen_src: set[str] = set()
    if bukken_id:
        raw_suumo_photos: list[dict[str, str]] = []
        for img in doc.xpath("//img"):
            src = (img.get("data-src") or img.get("rel") or img.get("src") or "").strip()
            if f"/bukken/" not in src or f"/{bukken_id}/" not in src:
                continue
            if any(x in src.lower() for x in ("spacer", "icon", "logo", "btn", "noimage")):
                continue
            full = urljoin(url, src.split("?")[0])
            if full in seen_src:
                continue
            seen_src.add(full)
            alt = norm(img.get("alt"))
            raw_suumo_photos.append({"url": full, "caption": alt})
        existing_suumo_urls = {ph["url"] for ph in raw_suumo_photos}
        for ph in raw_suumo_photos:
            cand_o = re.sub(r"([0-9a-zA-Z]+)[st]\.jpg$", r"\1o.jpg", ph["url"])
            if ph["url"] != cand_o and cand_o in existing_suumo_urls:
                continue
            photos.append(ph)

    # 설비/특징
    opt_raw = norm(" ".join(doc.xpath('//*[@id="bkdt-option"]//li//text()')))
    if not opt_raw:
        opt_raw = norm(" ".join(doc.xpath('//*[contains(@class,"bgc-wht")]//li//text()')))
    features_ja = [norm(x) for x in re.split(r"[、,/／]", opt_raw) if norm(x) and len(norm(x)) <= 35]
    # 중복 제거
    dedup_ja: list[str] = []
    seen_f: set[str] = set()
    for f in features_ja:
        if f not in seen_f:
            seen_f.add(f)
            dedup_ja.append(f)

    # 상단 요약 텍스트에서 월세/관리비/간도리/면적/축년수 보강
    summary_rent_txt = norm(" ".join(doc.xpath('//*[contains(@class,"property_view_note-emphasis")]//text()')))
    summary_list_txt = norm(" ".join(doc.xpath('//*[contains(@class,"property_view_note-list")]//text()')))
    rent_man = parse_rent_man(summary_rent_txt)
    mgmt_yen = 0
    m_mg = re.search(r"管理費[・\s]*共益費\s*:?\s*([0-9,]+\s*円|[\d.]+\s*万)", summary_list_txt)
    if m_mg:
        mgmt_yen = parse_yen(m_mg.group(1))
    m_dep = re.search(r"敷金\s*:?\s*([^\s/]+)", summary_list_txt)
    m_key = re.search(r"礼金\s*:?\s*([^\s/]+)", summary_list_txt)
    deposit = m_dep.group(1) if m_dep else kv.get("敷金", "−")
    key_money = m_key.group(1) if m_key else kv.get("礼金", "−")

    addr_ja = kv.get("所在地", "")
    walk_text = kv.get("駅徒歩", "")
    layout = kv.get("間取り", "")
    area_sqm = parse_area_sqm(kv.get("専有面積", ""))
    built_raw = kv.get("築年数", "")
    built_year, age_years, built_label_ko = parse_built_info(built_raw)
    direction = kv.get("向き", "")
    b_type_ja = kv.get("建物種別", "")
    b_type = "단독주택" if "一戸建" in b_type_ja else ("맨션" if "マンション" in b_type_ja else "아파토")
    structure = kv.get("構造", b_type_ja)
    m_jnc = re.search(r"jnc_(\d+)", url)

    return {
        "source": "suumo",
        "source_label": "SUUMO",
        "url": url,
        "property_no": m_jnc.group(1) if m_jnc else "",
        "bukken_id": bukken_id,
        "title": h1,
        "building_name": re.sub(r"\s+[-－]\s+.*$", "", h1).strip() or h1,
        "building_type": b_type,
        "address_ja": addr_ja,
        "address_ko": translate_address_ko(addr_ja),
        "walk_text": walk_text,
        "walk_minutes": parse_walk_minutes(walk_text),
        "rent_man": rent_man,
        "rent_yen": int(round(rent_man * 10000)) if rent_man is not None else 0,
        "management_fee_yen": mgmt_yen,
        "total_monthly_yen": (int(round(rent_man * 10000)) if rent_man is not None else 0) + mgmt_yen,
        "deposit": deposit or "−",
        "key_money": key_money or "−",
        "parking": kv.get("駐車場", "−") or "−",
        "layout": layout,
        "direction": direction,
        "area_sqm": area_sqm,
        "structure": structure,
        "built_date": built_raw,
        "built_year": built_year,
        "age_years": age_years,
        "built_label_ko": built_label_ko,
        "move_in": kv.get("入居", ""),
        "note_ja": kv.get("備考", ""),
        "features_ja": dedup_ja,
        "features_ko": translate_features_ko(dedup_ja),
        "photos": photos,
    }


def merge_ck_house_into_properties(ck_detail: dict[str, Any]) -> str:
    """secondary_data/mito_properties.json에 CKハウス B(207061)가 없으면 신규 추가하고 building_id 반환."""
    json_path = Path("secondary_data/mito_properties.json")
    js_path = Path("secondary_data/mito_properties_data.js")
    csv_path = Path("secondary_data/mito_properties.csv")

    data = json.loads(json_path.read_text(encoding="utf-8"))
    buildings = data["buildings"]
    properties = data["properties"]

    # 이미 존재하는지 확인
    for b in buildings:
        for rm in b.get("rooms", []):
            if "/properties/207061" in (rm.get("url") or ""):
                return b["building_id"]

    lat = ck_detail.get("lat") or 36.372736
    lng = ck_detail.get("lng") or 140.464400
    coord_key = f"{round(lat, 5)}_{round(lng, 5)}"
    dist_m = round(haversine_m(MITO_STATION["lat"], MITO_STATION["lng"], lat, lng), 1)

    max_num = 0
    for b in buildings:
        m = re.match(r"^b_(\d+)$", b["building_id"])
        if m:
            max_num = max(max_num, int(m.group(1)))
    new_bid = f"b_{max_num + 1:03d}"

    fetched_at = datetime.now(JST).isoformat(timespec="seconds")
    room = {
        "id": "koryo_207061",
        "source": "koryo",
        "source_label": "향릉주판",
        "building_type": ck_detail["building_type"],
        "url": ck_detail["url"],
        "title": ck_detail["title"],
        "building_name": ck_detail["building_name"],
        "room_number": "B",
        "address": ck_detail["address_ja"],
        "access": ck_detail["walk_text"],
        "walk_minutes": ck_detail["walk_minutes"],
        "rent_man": ck_detail["rent_man"],
        "rent_yen": ck_detail["rent_yen"],
        "management_fee_yen": ck_detail["management_fee_yen"],
        "total_monthly_yen": ck_detail["total_monthly_yen"],
        "deposit": ck_detail["deposit"],
        "key_money": ck_detail["key_money"],
        "parking": ck_detail["parking"],
        "layout": ck_detail["layout"],
        "area_sqm": ck_detail["area_sqm"],
        "structure": ck_detail["structure"],
        "estimated_floors": ck_detail["estimated_floors"],
        "estimated_height_m": round(max(7.0, ck_detail["estimated_floors"] * 3.3), 1),
        "built_date": ck_detail["built_date"],
        "direction": ck_detail["direction"],
        "move_in": ck_detail["move_in"],
        "property_no": ck_detail["property_no"],
        "updated_date": fetched_at[:10],
        "amenities": ck_detail["features_ja"],
        "amenity_tags": [ck_detail["building_type"], "향릉주판", "추가후보"],
        "image_url": ck_detail["photos"][0]["url"] if ck_detail["photos"] else "",
        "lat": lat,
        "lng": lng,
        "coord_source": "koryo_page",
        "distance_to_mito_m": dist_m,
        "fetched_at": fetched_at,
    }
    building = {
        "building_id": new_bid,
        "coord_key": coord_key,
        "building_name": ck_detail["building_name"],
        "building_type": ck_detail["building_type"],
        "building_types": [ck_detail["building_type"]],
        "sources": ["향릉주판"],
        "address": ck_detail["address_ja"],
        "access": ck_detail["walk_text"],
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "distance_to_mito_m": dist_m,
        "walk_minutes": ck_detail["walk_minutes"],
        "min_rent_man": ck_detail["rent_man"],
        "max_rent_man": ck_detail["rent_man"],
        "min_total_yen": ck_detail["total_monthly_yen"],
        "max_total_yen": ck_detail["total_monthly_yen"],
        "min_area_sqm": ck_detail["area_sqm"],
        "max_area_sqm": ck_detail["area_sqm"],
        "layouts": [ck_detail["layout"]],
        "structure": ck_detail["structure"],
        "estimated_floors": ck_detail["estimated_floors"],
        "estimated_height_m": room["estimated_height_m"],
        "built_date": ck_detail["built_date"],
        "image_url": room["image_url"],
        "amenity_tags": room["amenity_tags"],
        "room_count": 1,
        "rooms": [room],
    }
    properties.append(room)
    buildings.append(building)
    buildings.sort(key=lambda b: b.get("distance_to_mito_m") or 99999)

    data["metadata"]["valid_count"] = len(properties)
    data["metadata"]["building_count"] = len(buildings)
    data["metadata"]["source_counts"]["향릉주판"] = sum(1 for p in properties if p.get("source") == "koryo")
    bt = ck_detail["building_type"]
    data["metadata"]["building_type_counts"][bt] = data["metadata"]["building_type_counts"].get(bt, 0) + 1

    json_str = json.dumps(data, ensure_ascii=False, indent=2)
    json_path.write_text(json_str, encoding="utf-8")
    js_path.write_text(f"window.MITO_DATA = {json_str};\n", encoding="utf-8")

    # CSV 동기화 (utf-8-sig BOM)
    fieldnames = [
        "id", "source", "source_label", "building_type", "building_name", "room_number",
        "address", "access", "walk_minutes", "rent_man", "rent_yen", "management_fee_yen",
        "total_monthly_yen", "deposit", "key_money", "parking", "layout", "area_sqm",
        "structure", "estimated_floors", "estimated_height_m", "built_date", "direction",
        "move_in", "property_no", "updated_date", "amenity_tags", "lat", "lng",
        "coord_source", "distance_to_mito_m", "image_url", "url", "fetched_at",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for p in properties:
            row = {k: p.get(k, "") for k in fieldnames}
            row["amenity_tags"] = "|".join(p.get("amenity_tags", []))
            w.writerow(row)
    return new_bid


def main() -> int:
    fetched_at = datetime.now(JST).isoformat(timespec="seconds")
    props_data = json.loads(Path("secondary_data/mito_properties.json").read_text(encoding="utf-8"))
    by_bid = {b["building_id"]: b for b in props_data["buildings"]}
    session = requests.Session()

    # 14개 비교 대상 정의 (기존 9건 순서 유지 + 같은 건물 나머지 5개 호실 추가)
    targets = [
        {"building_id": "b_001", "tag": "즐겨찾기", "urls": [by_bid["b_001"]["rooms"][0]["url"]]},
        {"building_id": "b_003", "tag": "즐겨찾기+요청", "urls": ["https://suumo.jp/chintai/jnc_000108239128/"]},
        {"building_id": "b_008", "tag": "즐겨찾기", "urls": [by_bid["b_008"]["rooms"][0]["url"]]},
        {"building_id": "b_012", "display_name": "パークレジデンス水戸 303号室", "tag": "즐겨찾기", "urls": [by_bid["b_012"]["rooms"][0]["url"]]},
        {"building_id": "b_013", "display_name": "パークレジデンス水戸 404号室", "tag": "요청", "urls": ["https://www.koryo-j.co.jp/chintai/properties/8695"]},
        {
            "building_id": "b_016",
            "tag": "즐겨찾기",
            "urls": [
                "https://www.koryo-j.co.jp/chintai/properties/25398",
                "https://suumo.jp/chintai/jnc_000111775122/",
            ],
        },
        {
            "building_id": "b_019",
            "tag": "즐겨찾기",
            "urls": [
                "https://www.koryo-j.co.jp/chintai/properties/227858",
                "https://suumo.jp/chintai/jnc_000086499167/",
            ],
        },
        {"building_id": "b_024", "tag": "즐겨찾기+요청", "urls": ["https://suumo.jp/chintai/jnc_000110549836/"]},
        {"building_id": None, "tag": "요청(신규추가)", "urls": ["https://www.koryo-j.co.jp/chintai/properties/207061"]},
        {
            "building_id": "b_013_r785",
            "map_building_id": "b_013",
            "display_name": "パークレジデンス水戸 1001号室",
            "tag": "같은건물(다른호실)",
            "urls": [
                "https://www.koryo-j.co.jp/chintai/properties/785",
                "https://suumo.jp/chintai/jnc_000111400655/",
            ],
        },
        {
            "building_id": "b_012_r933",
            "map_building_id": "b_012",
            "display_name": "パークレジデンス水戸 (10층·2LDK)",
            "tag": "같은건물(다른호실)",
            "urls": ["https://suumo.jp/chintai/jnc_000110100933/"],
        },
        {
            "building_id": "b_012_r771",
            "map_building_id": "b_012",
            "display_name": "パークレジデンス水戸 (9층·2LDK)",
            "tag": "같은건물(다른호실)",
            "urls": ["https://suumo.jp/chintai/jnc_000111513771/"],
        },
        {
            "building_id": "b_012_r123",
            "map_building_id": "b_012",
            "display_name": "パークレジデンス水戸 1004号室",
            "tag": "같은건물(다른호실)",
            "urls": ["https://suumo.jp/chintai/jnc_000110123123/"],
        },
        {
            "building_id": "b_002",
            "map_building_id": "b_002",
            "display_name": "デュオヒルズ水戸三の丸タワー 1908号室",
            "tag": "같은건물(다른호실)",
            "urls": ["https://www.koryo-j.co.jp/chintai/properties/314787"],
        },
    ]

    raw_results: list[dict[str, Any]] = []
    compare_items: list[dict[str, Any]] = []
    pinned_ids: list[str] = []

    for idx, t in enumerate(targets, start=1):
        parsed_list = []
        for u in t["urls"]:
            print(f"[{idx}/{len(targets)}] 수집 중: {u}", flush=True)
            if "koryo-j.co.jp" in u:
                parsed_list.append(parse_koryo_page(session, u))
            else:
                parsed_list.append(parse_suumo_page(session, u))

        # 단일 또는 병합 (b_016: 향릉주판 + SUUMO 통합)
        primary = max(parsed_list, key=lambda x: len(x.get("photos", [])))
        if len(parsed_list) > 1:
            # 사진·설비·비고 통합, 빈 필드 보강
            all_photos: list[dict[str, str]] = []
            seen_p: set[str] = set()
            all_f_ja: list[str] = []
            seen_f: set[str] = set()
            for pl in parsed_list:
                for ph in pl.get("photos", []):
                    if ph["url"] not in seen_p:
                        seen_p.add(ph["url"])
                        all_photos.append(ph)
                for fj in pl.get("features_ja", []):
                    if fj not in seen_f:
                        seen_f.add(fj)
                        all_f_ja.append(fj)
            merged = dict(primary)
            merged["photos"] = all_photos
            merged["features_ja"] = all_f_ja
            merged["features_ko"] = translate_features_ko(all_f_ja)
            merged["alt_url"] = next((pl["url"] for pl in parsed_list if pl["url"] != primary["url"]), "")
            merged["sources"] = sorted(set(pl["source_label"] for pl in parsed_list))
            for k in ("address_ja", "walk_text", "parking", "deposit", "key_money", "note_ja", "direction", "structure"):
                if not merged.get(k) or merged.get(k) == "−":
                    for pl in parsed_list:
                        if pl.get(k) and pl.get(k) != "−":
                            merged[k] = pl[k]
                            break
            merged["address_ko"] = translate_address_ko(merged["address_ja"])
            item = merged
        else:
            item = dict(primary)
            item["sources"] = [item["source_label"]]
            item["alt_url"] = ""

        # CKハウス B는 mito_properties.json에 신규 추가
        bid = t["building_id"]
        if bid is None:
            bid = merge_ck_house_into_properties(item)
            print(f"  -> CKハウス B 신규 building_id 부여: {bid}", flush=True)
            # 재로딩
            props_data = json.loads(Path("secondary_data/mito_properties.json").read_text(encoding="utf-8"))
            by_bid = {b["building_id"]: b for b in props_data["buildings"]}

        map_bid = t.get("map_building_id") or bid
        b_ref = by_bid.get(map_bid, {})
        item["building_id"] = bid
        item["map_building_id"] = map_bid
        item["is_sibling_room"] = t["tag"] == "같은건물(다른호실)"
        if t.get("display_name"):
            item["building_name"] = t["display_name"]
        item["tag"] = t["tag"]
        item["is_pinned"] = "요청" in t["tag"]
        item["is_default_fav"] = "즐겨찾기" in t["tag"]
        item["lat"] = b_ref.get("lat") or item.get("lat")
        item["lng"] = b_ref.get("lng") or item.get("lng")
        item["distance_to_mito_m"] = b_ref.get("distance_to_mito_m")
        if item["rent_man"] is None:
            item["rent_man"] = b_ref.get("min_rent_man")
        if not item["management_fee_yen"] and b_ref.get("rooms"):
            target_url_set = set(t["urls"])
            matched_room = next((rm for rm in b_ref["rooms"] if rm.get("url") in target_url_set), None)
            ref_room = matched_room or b_ref["rooms"][0]
            item["management_fee_yen"] = ref_room.get("management_fee_yen", 0)
        item["total_monthly_yen"] = (int(round((item["rent_man"] or 0) * 10000))) + (item["management_fee_yen"] or 0)
        if not item.get("walk_minutes"):
            item["walk_minutes"] = b_ref.get("walk_minutes")
        if not item.get("area_sqm"):
            item["area_sqm"] = b_ref.get("min_area_sqm")
        if not item.get("built_date"):
            item["built_date"] = b_ref.get("built_date", "")
            item["built_year"], item["age_years"], item["built_label_ko"] = parse_built_info(item["built_date"])
        item["area_pyeong"] = round(item["area_sqm"] / 3.3058, 1) if item.get("area_sqm") else None
        item["photo_count"] = len(item.get("photos", []))
        item["fetched_at"] = fetched_at

        if item["is_pinned"]:
            pinned_ids.append(bid)
        raw_results.append({"building_id": bid, "tag": t["tag"], "pages": parsed_list})
        compare_items.append(item)
        print(
            f"  완료: {bid} | {item['building_name']} | 사진 {item['photo_count']}장 | 설비(한) {len(item['features_ko'])}개 | {item['address_ko']} | {item['built_label_ko']}",
            flush=True,
        )

    # 저장
    for d in ("primary_data", "secondary_data", "intermediate_results"):
        Path(d).mkdir(parents=True, exist_ok=True)

    Path("primary_data/compare_details_raw.json").write_text(
        json.dumps({"fetched_at": fetched_at, "items": raw_results}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    by_compare_id = {it["building_id"]: it for it in compare_items}
    metadata = {
        "fetched_at": fetched_at,
        "item_count": len(compare_items),
        "pinned_count": len(pinned_ids),
        "favorite_count": len(FAVORITE_BUILDING_IDS),
        "total_photos": sum(it["photo_count"] for it in compare_items),
        "pinned_urls": PINNED_URLS,
    }
    payload = {
        "metadata": metadata,
        "pinned_building_ids": pinned_ids,
        "favorite_building_ids": FAVORITE_BUILDING_IDS,
        "items": compare_items,
        "by_building_id": by_compare_id,
    }
    json_str = json.dumps(payload, ensure_ascii=False, indent=2)
    Path("secondary_data/mito_compare_details.json").write_text(json_str, encoding="utf-8")
    Path("secondary_data/mito_compare_details_data.js").write_text(
        f"window.MITO_COMPARE = {json_str};\n", encoding="utf-8"
    )

    csv_path = Path("secondary_data/mito_compare_summary.csv")
    csv_fields = [
        "building_id", "tag", "building_name", "building_type", "sources",
        "rent_man", "management_fee_yen", "total_monthly_yen", "deposit", "key_money", "parking",
        "address_ja", "address_ko", "walk_text", "walk_minutes", "layout", "direction",
        "built_date", "built_label_ko", "area_sqm", "area_pyeong", "photo_count",
        "features_ko", "url",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=csv_fields)
        w.writeheader()
        for it in compare_items:
            row = {k: it.get(k, "") for k in csv_fields}
            row["sources"] = "|".join(it.get("sources", []))
            row["features_ko"] = "|".join(it.get("features_ko", []))
            w.writerow(row)

    # 자가 검증
    assert len(compare_items) == 14, f"기대 14건, 실제 {len(compare_items)}건"
    for it in compare_items:
        assert it["photo_count"] >= 1, f"사진 0장: {it['building_id']}"
        assert len(it["features_ja"]) >= 1, f"설비(일) 0개: {it['building_id']}"
        assert len(it["features_ko"]) >= 1, f"설비(한) 0개: {it['building_id']}"
        assert it["address_ja"] and it["address_ko"], f"주소 누락: {it['building_id']}"
        assert (it.get("area_sqm") or 0) > 0, f"면적 누락: {it['building_id']}"
        # SUUMO 사진 혼입 검사
        if it.get("bukken_id"):
            for ph in it["photos"]:
                if "img01.suumo.com" in ph["url"]:
                    assert f"/{it['bukken_id']}/" in ph["url"], f"SUUMO 타 매물 사진 혼입: {ph['url']}"
    assert csv_path.read_bytes().startswith(b"\xef\xbb\xbf"), "비교 CSV BOM 누락"
    assert Path("secondary_data/mito_properties.csv").read_bytes().startswith(b"\xef\xbb\xbf"), "매물 CSV BOM 누락"

    summary = {
        "metadata": metadata,
        "items_summary": [
            {
                "building_id": it["building_id"],
                "building_name": it["building_name"],
                "tag": it["tag"],
                "rent_man": it["rent_man"],
                "management_fee_yen": it["management_fee_yen"],
                "layout": it["layout"],
                "area_sqm": it["area_sqm"],
                "built_label_ko": it["built_label_ko"],
                "walk_minutes": it["walk_minutes"],
                "address_ko": it["address_ko"],
                "photo_count": it["photo_count"],
                "feature_count": len(it["features_ko"]),
            }
            for it in compare_items
        ],
    }
    Path("intermediate_results/compare_fetch_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n전체 검증 통과! 비교 매물 {len(compare_items)}곳 / 총 사진 {metadata['total_photos']}장", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
