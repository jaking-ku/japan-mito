# 미토역 3D 부동산 매물 지도 및 주재원 이사 준비 포털 중간 보고서

## 1. 프로젝트 개요

본 프로젝트는 2027년 4월 배우자 동반 일본 이바라키현 미토역(水戸駅) 주재원 부임을 준비하기 위해 구축한 모바일 반응형 정적 웹사이트입니다. 회사와 계약된 부동산인 향릉주판(`www.koryo-j.co.jp`)의 미토역 주변 실제 매물을 수집해 3D 지도에 표시하고, 부임 전후 이사 준비 체크리스트를 한곳에서 관리할 수 있도록 구성했습니다.

## 2. 데이터 수집 조건 및 출처

* 출처: 향릉주판 공식 홈페이지 (`https://www.koryo-j.co.jp`)
* 수집 스크립트: [01_fetch_koryo_properties.py](../scripts/01_fetch_koryo_properties.py)
* 대상 역 코드: JR 조반선 미토역 (`stations[]=1122917`)
* 도보 조건: 미토역 도보 15분 이내 (`station_walk_time=15`)
* 간도리 필터: 배우자 동반 거주 적합 평형 (`1LDK`, `2DK`, `2LDK`, `3DK`, `3LDK` 이상)
* 윤리적 수집 조치: `robots.txt` 전면 허용 확인 후 요청 간 0.5초 지연 적용, 최대 60건 수집 제한

## 3. 수집 및 검증 결과 요약

수집 시각은 `2026년 12월 22일 21시 40분 (JST)` 기준이며, 요약 통계는 [crawl_summary.json](../intermediate_results/crawl_summary.json)에 저장되어 있습니다.

* 사이트 보고 총 건수: 74건 (검색 3페이지 순회로 60건 수집)
* 유효 매물 건수: 60건 (좌표 반경 이탈 및 제외 건수 0건)
* 동일 좌표 기준 건물 그룹 수: 39개 건물
* 좌표 및 핵심 필드 추출 성공률: 100% (`lat`, `lng`, `rent_man`, `area_sqm`, `walk_minutes`, `built_date`, `image_url`, `structure` 모두 누락 0건)
* 수집 오류 건수: 0건
* 평균 미토역 도보 시간: 10.8분
* 월세 분포: 최저 3.8만엔 ~ 최고 34.8만엔 (평균 8.15만엔)
  * 최저가 사례: メイプルヒル (1LDK, 40.68㎡, 도보 6분, 3.8만엔)
  * 최고가 사례: デュオヒルズ水戸三の丸タワー (3LDK, 75.03㎡, 도보 2분, 34.8만엔, 초역세권 타워 맨션으로 정상 매물 확인)
* 간도리 분포: `1LDK` 22건, `3LDK` 13건, `2LDK` 10건, `2DK` 8건, `3DK` 4건, `4LDK` 1건, `1SLDK` 1건, `2SLDK` 1건

### 산출 데이터 파일

* 원시 불변 데이터: [koryo_mito_raw.json](../primary_data/koryo_mito_raw.json)
* 정제 매물 CSV (`utf-8-sig` 인코딩, BOM 확인 완료): [mito_properties.csv](../secondary_data/mito_properties.csv)
* 웹사이트용 JSON: [mito_properties.json](../secondary_data/mito_properties.json)
* 로컬 파일(`file://`) 열람 fallback JS: [mito_properties_data.js](../secondary_data/mito_properties_data.js)
* 수집 통계 요약: [crawl_summary.json](../intermediate_results/crawl_summary.json)

## 4. 웹사이트 기능 및 3D 지도 구현 방식

정적 웹 파일은 외부 빌드 도구 없이 바로 실행 및 배포할 수 있도록 루트에 배치했습니다.

* HTML 구조: [index.html](../index.html)
* 스타일시트: [styles.css](../styles.css)
* 클라이언트 로직: [app.js](../app.js)

### 시도 후 제거한 기능 (경량화 결정)

* 평면도·실내 사진 기반 3D 방투어(`tour3d.js`, `mito_media.*`, `custom_3d_tours.*`, `floorplans/` 등): 실제 매물 확인 대비 실용성이 낮다는 사용자 피드백을 반영해 관련 코드와 데이터 파일을 모두 제거하고, 핵심 기능(미토역 3D 지도, 도보 경로, 필터, 주재원 이사 준비)에 집중하도록 경량화했습니다.

### 3D 지도 및 건물 강조

* 지도 엔진: MapLibre GL JS 4.7.1 CDN 및 OpenFreeMap Positron 벡터 타일 스타일 (API 키 불필요)
* 일반 주변 건물: 벡터 타일 `building` 레이어를 화이트 톤 `fill-extrusion` 3D 모형으로 렌더링
* 미토역 강조: JR 미토역 본관 및 EXCEL 북관과 남관 영역을 로얄 블루(`#1d4ed8`) 3D 건물 및 상단 마커 라벨로 강조
* 부동산 매물 강조: 기본(미찜) 매물은 주변 건물과 같은 화이트 톤(`#eef2f6`)으로 두어 시야를 방해하지 않으며, **찜한 매물만 선명한 레드(`#ef4444`, 높이 +2m)**, **찜 및 선택 중은 크림슨레드(`#be123c`, 높이 +7m)**, **미찜 선택 미리보기는 오렌지(`#f97316`, 높이 +6m)**로 강조
* 집에서 미토역 도보 경로: 매물을 선택하면 `routing.openstreetmap.de/routed-foot` 공개 도보 라우팅 API로 실제 보행자 경로선과 소요 시간/거리 말풍선을 3D 지도에 표시하며, 오프라인이나 타임아웃 시 직선거리 × 1.25 및 분속 80m 기준 대략 추정 점선 경로로 자동 전환
* 하이브리드 단일 건물 정밀 스냅: 벡터 타일에서 인근 여러 건물이 `MultiPolygon`으로 묶여 반환되는 현상을 해결하기 위해 매물 좌표를 포함하거나 6m 이내, 폭 45m 이하인 **단일 `Polygon` 1개만 분리 추출**해 스냅합니다. 찜하거나 현재 선택 중인 매물만 3D 강조 레이어에 그려 주변 건물까지 함께 칠해지거나 오클릭되는 문제를 차단했습니다. (스냅 실패 시 13m × 13m 컴팩트 단일 모형 사용)
* 시야 각도 조절: 기울기(0° ~ 70°) 및 회전(남쪽에서 북쪽 전방위) 슬라이더, 원터치 프리셋(2D 평면, 3D 기본, 북쪽 출구뷰, 남쪽 출구뷰, 미토역 중심), 도보 반경 원(400m, 800m, 1200m) 및 가격 배지 표시 토글 제공

### 매물 탐색 및 배우자 동반 이사 준비

* 매물 필터: 건물명/주소 검색, **최소 및 최대 월세 범위**, **최소 면적(㎡ 및 평수)**, 미토역 도보 시간, 간도리 칩(`1LDK` 클릭 시 `1SLDK` 포함, `2LDK` 클릭 시 `2SLDK` 포함), 찜 전용 보기, 정렬(가까운순, 월세순, 면적순)
* 간도리 직관화: 필터 상단에 토글 가능한 `간도리 뜻 보기` 안내 박스(L 거실, D 식당, K 주방, S 다용도실)를 제공하고, 칩 버튼/매물 카드/상세 패널/매물 추가 모달에 한국어 풀이(예: `2LDK (방2+거실·주방)`) 및 평수 환산(예: `50.2㎡ (15.2평)`)을 함께 표시
* 매물 상세 정보: 동일 건물 다중 호실 탭 전환, 대표 이미지, 월세 및 관리비 합계, 시키킨/레이킨, 주차장, 구조 및 층수, 공식 상세 페이지 및 구글 지도 외부 링크, 개인 메모 자동 저장
* 내 매물 직접 추가: 네이티브 모달 폼과 지도 클릭 좌표 찍기 기능 지원
* 주재원 이사 준비 탭: 부임 목표일(`2027년 4월 1일` 기본값) 기준 디데이 카운터, 전체 및 단계별 진행률, 4단계 총 26개 기본 체크 항목(비자 및 서류, 금융 및 통신, 짐 및 이사, 미토 현지정착), 담당자 필터(본인, 배우자, 공통), 항목별 메모 및 직접 추가 기능
* 백업 및 복원: PC와 모바일 간 개인 데이터 이동을 위한 JSON 파일 다운로드, 클립보드 복사, 파일 불러오기 지원

## 5. 가정, 검증 및 한계

### 명시된 가정과 한계

* 실시간 공실 변동: 데이터는 수집 시점 기준 스냅샷이므로 실제 계약 전 향릉주판 공식 상세 페이지에서 최신 공실 여부를 확인해야 합니다.
* 3D 건물 높이 추정: 벡터 타일에 높이 정보가 없는 주변 건물은 기본값(8m)으로 표시되며, 매물 건물은 표기된 구조 층수에 3.3m를 곱한 추정 높이(최소 7.5m ~ 최대 60m)를 사용했습니다.
* 미토역 매물 일부 포함: 사이트 보고 총 74건 중 기본 상한인 60건만 수집했습니다. 필요 시 `python scripts/01_fetch_koryo_properties.py --max-items 100` 명령으로 전체 수집 및 갱신이 가능합니다.
* 로컬 저장소 기반 동기화: 찜, 메모, 체크리스트 상태는 브라우저 `localStorage`에 저장되므로 기기 간 자동 동기화는 되지 않으며, 제공된 JSON 백업/복원 기능을 통해 옮겨야 합니다.
* 최소 월세 > 최대 월세 역전 입력 시 빈 목록과 안내 문구를 표시해 혼선을 방지합니다.
* 호실 단위 정밀 필터링: 동일 건물에 여러 호실이 있을 경우 모든 필터 조건(월세 범위, 최소 면적, 도보 시간, 간도리)을 충족하는 호실이 1개 이상 있는 건물만 지도에 표시합니다.

### 검증 결과

* CSV `utf-8-sig` BOM 바이트 확인 및 60행 전체 한글/일본어 정상 파싱 통과
* JSON 39개 건물 그룹 / 60건 매물 구조 및 fallback JS 정상 생성 확인
* 추가 필터 DOM ID 8개 연결 및 CSS/JS 괄호 균형 통과 (CSS 215/215, JS 438/438)
* 실제 매물 데이터 필터 조합 수치 검증 통과 (전체 39곳/60건, 월세 5~9만엔 26곳/36건, 최소 55㎡ 이상 20곳/27건, 1LDK 14곳/23건, 2DK 6곳/8건, 2LDK 6곳/11건, 3DK+ 14곳/18건)
* Python 로컬 HTTP 서버 구동 테스트에서 `/index.html`, `/styles.css`, `/app.js`, `/secondary_data/mito_properties.json` 모두 HTTP 200 응답 확인
* 찜 전용 색상 강조 및 `walk-route` 레이어 연결, `routing.openstreetmap.de/routed-foot` 도보 경로 API 실응답 및 CORS 허용(`*`) 확인
* MapLibre GL JS CDN 및 OpenFreeMap Positron 스타일 URL HTTP 200 접근 가능 확인

## 6. SUUMO 매물 통합 및 출향자 설명회 자료 정리

* **SUUMO 추가 수집 및 통합 스크립트**: [02_fetch_suumo_and_merge.py](../scripts/02_fetch_suumo_and_merge.py)
  * 조건: 미토역(JR 조반선), 맨션 및 단독주택(`ts=1&ts=3`), 월세 10만엔 이상 ~ 23만엔 이하 (테라스하우스 제외)
  * 원시 불변 데이터: [suumo_mito_raw.json](../primary_data/suumo_mito_raw.json)
  * 통합 결과: **전체 141건 / 건물 그룹 100개** (`향릉주판` 60건 + `SUUMO` 81건, 제외 0건)
  * 유형 분포: `맨션` 88건, `단독주택` 35건, `아파토` 18건
  * 요약 통계: [suumo_merge_summary.json](../intermediate_results/suumo_merge_summary.json)
  * 웹사이트 업데이트: `출처(전체/향릉주판/SUUMO)` 및 `유형(전체/맨션/단독주택/아파토)` 필터 칩, 월세 범위(최소 20만엔 / 최대 25만엔까지 확장), **준공년도 필터(향릉주판 `YYYY年MM月` 및 SUUMO `新築`/`築N年` 통합 파싱) 및 `신축순` 정렬**, 출처·유형 배지, 버스 이동 표기 및 동적 공식 링크 문구 추가
* **출향자 설명회 자료(25.08) 정리 보고서**: [02_expatriate_briefing_summary.md](02_expatriate_briefing_summary.md)

## 7. Supabase 커플 실시간 공유 및 GitHub Pages 배포

* **공개 웹사이트 주소 (HTTPS)**: `https://jaking-ku.github.io/japan-mito/`
* **GitHub 저장소**: `https://github.com/jaking-ku/japan-mito` (`.gitignore`로 사내 PDF, 설명회 요약 보고서, 원시 데이터 폴더 제외 완료)
* **Supabase 실시간 공유 백엔드**:
  * 프로젝트: `japan-mito-map` (`ap-northeast-2` 서울 리전, 무료 플랜)
  * 테이블: `public.shared_boards` (`room_hash`, `payload`, `updated_by`, `updated_at`)
  * 보안 정책(RLS): `x-room-key` 요청 헤더(6자 이상)의 `SHA-256` 해시와 `room_hash`가 일치할 때만 `SELECT`/`INSERT`/`UPDATE` 허용 (`service_role`/`sb_secret` 미사용, `sb_publishable_` 키만 프론트엔드 사용)
  * 검증 결과: 헤더 없는 조회 빈 배열 차단, 타 방 키 격리, 위조 INSERT `401` 차단, `security`/`performance` advisor 경고 0건
* **사용 방법**: 별도 비밀 공유 코드나 초대 링크 없이 웹사이트에 접속하기만 하면 고정 공유 공간에 자동 연결되어 찜, 메모, 추가 매물, 체크리스트가 10초 주기 및 수정 시 자동으로 실시간 동기화됩니다. (최초 자동 연결 시 기존 로컬 데이터는 서버 데이터와 병합 보호됩니다.)
* **한계 및 보안 주의**: 공개 URL과 클라이언트 코드에 고정 공유 키가 포함되므로 주소를 아는 사람은 누구나 공유 데이터를 열람하거나 수정할 수 있으며, 동시 편집 시 마지막 저장본이 반영됩니다.

## 8. SUUMO 10만엔 미만 확장 및 미토역 생활 인프라 레이어 추가

* **SUUMO 10만엔 미만 부부용 매물 통합**: [02_fetch_suumo_and_merge.py](../scripts/02_fetch_suumo_and_merge.py)
  * 추가 조건: 미토역 도보 15분 이내, 월세 10만엔 미만, 맨션 및 단독주택, `1LDK`/`2DK`/`2LDK`/`3DK+` 부부 거주 적합 평형(원룸 및 `1K`/`1DK` 제외)
  * 통합 결과: **전체 208건 / 건물 그룹 140개** (`향릉주판` 60건 + `SUUMO` 148건, 신규 10만엔 미만 67건, 제외 0건)
  * 유형 분포: `맨션` 154건, `단독주택` 36건, `아파토` 18건
  * 기존 건물 ID 보호: 동일 좌표 충돌 0건, 기존 97개 ID 유지, 중복 카드 3건은 대표 ID(`b_022`, `b_060`)로 병합 완료
  * 요약 통계: [suumo_merge_summary.json](../intermediate_results/suumo_merge_summary.json)
* **미토역 주변 생활 인프라 POI 수집**: [03_fetch_mito_infra.py](../scripts/03_fetch_mito_infra.py)
  * 출처: OpenStreetMap 공식 Core API (`/api/0.6/map.json`, Overpass API 타임아웃 대체)
  * 범위: 미토역 반경 2.3km 이내, 편의점 제외, `way` 중심좌표 계산 및 80m 이내 중복 제거
  * 산출물: [mito_infra.csv](../secondary_data/mito_infra.csv) (`utf-8-sig`), [mito_infra.json](../secondary_data/mito_infra.json), [mito_infra_data.js](../secondary_data/mito_infra_data.js), [infra_summary.json](../intermediate_results/infra_summary.json)
  * 수집 현황: 총 **109건** (`마트·쇼핑` 10건, `병원·약국` 46건, `공원` 29건, `관공서·우체국` 24건)
* **색상 비충돌 지도 표현**: 기존 매물·역 색상(블루, 레드, 크림슨, 오렌지, 화이트)과 겹치지 않는 4색 팔레트 적용 (`마트·쇼핑` 틸 청록 `#0f766e`, `병원·약국` 바이올렛 퍼플 `#7c3aed`, `공원` 포레스트 그린 `#15803d`, `관공서·우체국` 딥 브라운 `#78350f`). 지도 상단 카테고리 토글 바, 클릭 팝업, 매물 상세 패널의 최단 마트·병원 직선거리 요약을 함께 제공합니다.
* **한계**: OpenStreetMap 자원봉사 DB 기준이므로 일부 소규모 마트·의원 누락이나 명칭 변경, 산노마루 청사 부근 관공서 마커 밀집이 있을 수 있습니다. 실제 방문 전 구글 지도 링크로 최신 영업 여부를 확인해야 합니다.

## 9. 즐겨찾기 및 후보 4개 매물 상세 비교 페이지 추가

* **상세 수집 스크립트**: [04_fetch_compare_details.py](../scripts/04_fetch_compare_details.py)
* **비교 대상**: 현재 즐겨찾기 6곳(`b_001`, `b_003`, `b_008`, `b_012`, `b_016`, `b_024`) 및 사용자 요청 4개 링크(향릉주판 `8695`, `207061`, SUUMO `jnc_000108239128`, `jnc_000110549836`), 중복 통합 총 **8개 매물**
* **신규 매물 병합**: 기존 목록에 없던 `CKハウス B`(`207061`, 미토역 도보 16분, 3SLDK, 109.30㎡, 2017년 5월)를 기존 ID 변경 없이 `b_144`로 전체 매물 데이터에 추가했습니다 (`전체 209건 / 건물 그룹 141개`).
* **수집 항목 및 사진 정제**:
  * 일본어 주소, 한국어 주소(미토시 행정동명 사전 변환), 역 도보 및 교통, 배치(간도리 및 방향), 준공년월·축년수(2026년 12월 기준), 전용면적(㎡·평수), 방 특징·설비 한국어 번역, 비고·초기비용
  * SUUMO 사진은 본 매물 `bukken` ID 일치 원본(`_o.jpg`)만 남기고 중복 썸네일(`_t.jpg`/`_s.jpg`) 96장을 제거했으며, 향릉주판은 `/api/file/image?n=origin/` 원본 사진만 추출해 총 **205장**의 고해상도 사진을 정리했습니다.
* **산출물**: [mito_compare_details.json](../secondary_data/mito_compare_details.json), [mito_compare_details_data.js](../secondary_data/mito_compare_details_data.js), [mito_compare_summary.csv](../secondary_data/mito_compare_summary.csv) (`utf-8-sig`), [compare_fetch_summary.json](../intermediate_results/compare_fetch_summary.json)
* **웹 UI 추가**: 상단 `매물 비교` 탭 및 모바일 하단 4탭(`매물 비교`)을 추가하고, 고정 첫 열 가로 스크롤 비교표 보기, 썸네일 스트립 포함 사진·카드 보기, 전체 사진 키보드 탐색 라이트박스, `전체 비교` / `내 찜만` / `요청 4곳만` 필터, `3D 지도 보기` 이동 기능을 구현했습니다.
* **한계**: 홈페이지 사진 URL을 직접 참조하므로 추후 원 사이트에서 매물이 모집 종료되면 이미지가 깨질 수 있으며, `S-FORT水戸中央`(`b_016`)처럼 동일 건물에 향릉주판과 SUUMO가 함께 있는 경우 양쪽 사진·설비를 병합해 표시합니다.
