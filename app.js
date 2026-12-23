(function () {
  "use strict";

  const STORAGE_KEY = "mito_portal_v1";
  const SYNC_STORAGE_KEY = "mito_portal_sync_v1";
  const SUPABASE_URL = "https://fnljnuoxwambcwrhapjz.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5IJRkrBFMClJwghPGPTguw_GH6jO_2R";
  const DEFAULT_ROOM_CODE = "mito-couple-shared-2027";
  const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

  const DEFAULT_STATION = {
    name_ko: "JR 미토역",
    name_ja: "水戸駅",
    lat: 36.3708,
    lng: 140.4760,
  };

  const DEFAULT_CAMERA = {
    center: [140.4760, 36.3708],
    zoom: 15.2,
    pitch: 52,
    bearing: -18,
  };

  const CURRENT_CHECKLIST_VERSION = 2;
  const HOUSING_LIMIT_YEN = 191000;

  const TRACKS = [
    {
      id: "A",
      title: "트랙 A: 본인 출국",
      subtitle: "목표일 기준 · 동시 동반 불가, 본인 부임 후 약 1개월 이후 가족동반 가능",
    },
    {
      id: "B",
      title: "트랙 B: 배우자 합류",
      subtitle: "합류 목표일 미정 가능 · 본인 부임 후 약 1개월 이후 합류 전제",
    },
    {
      id: "common",
      title: "부임 후 공통 (참고 항목)",
      subtitle: "부임·급여·휴가 관련 회사 자료 기준 참고",
    },
  ];

  const PHASES = [
    { id: "a_3m", track: "A", title: "출국 3개월 전", desc: "가족동반 확인, 비자·여권, NX한국 이사 상담, 주거 한도 비교" },
    { id: "a_1m", track: "A", title: "출국 1개월 전", desc: "사내 정산·휴가, 건강보험·국민연금, 초기자금, 주택 계약(A-1), 항공권" },
    { id: "a_1w", track: "A", title: "출국 1주 전", desc: "본인 이사짐 발송, 기내 필수 서류·도장, 상비약, 100V 어댑터" },
    { id: "a_arr", track: "A", title: "미토 입국 직후", desc: "재류카드, 전입신고, 통신·계좌, 표준가구 11종 확인, 생활 상권" },
    { id: "b_pre", track: "B", title: "합류 전", desc: "사전 방문(A-7), 가족동반(B-2), 배우자 비자, 본인 일시귀국, 이사짐 발송" },
    { id: "b_arr", track: "B", title: "합류 직후", desc: "재류카드·전입신고, 일본 통신·계좌, 건강검진 일정" },
    { id: "c_ref", track: "common", title: "부임 후 공통 참고", desc: "부임수당, 급여 구조, 귀국휴가 기준" },
  ];

  const DEFAULT_TASKS = [
    // 트랙 A: 본인 출국 — 출국 3개월 전 (7개)
    {
      id: "a101",
      track: "A",
      phase: "a_3m",
      category: "회사·서류",
      owner: "본인",
      source: "확인 필요",
      title: "배우자 합류 시점과 가족동반 신청 시기 회사 확인",
      tip: "동시 동반 불가, 부임 후 약 1개월 이후 동반 가능. 최소 2개월 전 신청 안내와 부임 후 신청 안내가 함께 있어 실제 합류 가능 시점을 회사에 확인",
    },
    {
      id: "a102",
      track: "A",
      phase: "a_3m",
      category: "비자·서류",
      owner: "본인",
      source: "확인 필요",
      title: "본인 COE·비자 진행 확인",
      tip: "회사 담당 부서 통해 일정 점검. 여권·비자 수수료, 사진, 증명서, 교통비는 여행수속비로 청구 가능하니 영수증 보관",
    },
    {
      id: "a103",
      track: "A",
      phase: "a_3m",
      category: "비자·서류",
      owner: "공통",
      source: "생활 팁",
      title: "부부 여권 유효기간 확인",
      tip: "갱신 필요 시 비자 신청 전에 재발급",
    },
    {
      id: "a104",
      track: "A",
      phase: "a_3m",
      category: "짐·이사",
      owner: "공통",
      source: "회사자료 25.08",
      title: "NX한국 이사 상담 및 짐 한도 확인",
      tip: "사설 업체 이용 불가. 배편·항공편 각 1회, 본인 배편 240CFT·항공 60kg, 배우자 항공 60kg, 배우자/가족 포함 배편 500CFT, 초과분 본인 부담. 본인 부임 시와 가족동반 시 발송 기회가 각각 있음",
    },
    {
      id: "a105",
      track: "A",
      phase: "a_3m",
      category: "짐·이사",
      owner: "공통",
      source: "확인 필요",
      title: "국내 잔류짐 처리 계획",
      tip: "본가/배우자 본가/창고 이송 실비, 창고 보관 20m³ 이내 회사 부담. 배우자 분리 합류 케이스 적용 여부 확인",
    },
    {
      id: "a106",
      track: "A",
      phase: "a_3m",
      category: "주거",
      owner: "공통",
      source: "회사자료 25.08",
      title: "미토 주택 후보를 한도 191,000엔 기준으로 비교",
      tip: "회사 부담은 부동산 수수료·보증금·한도 내 월세, 초과 월세·퇴실 수선비·가구 폐기는 본인 부담. 개인 사정으로 사택 변경 지원 없음. 부임 후 6개월 이내 가족동반 예정이면 처음부터 가족 기준 계약 가능. 관리비가 한도에 포함되는지는 확인 필요",
    },
    {
      id: "a107",
      track: "A",
      phase: "a_3m",
      category: "건강",
      owner: "공통",
      source: "회사자료 25.08",
      title: "치과·건강검진·예방접종",
      tip: "여행수속비 청구 가능, 영수증 보관. 장기 상비약 처방 계획 포함",
    },

    // 트랙 A: 본인 출국 — 출국 1개월 전 (9개)
    {
      id: "a201",
      track: "A",
      phase: "a_1m",
      category: "회사·서류",
      owner: "본인",
      source: "회사자료 25.08",
      title: "출국 전 필수 정산·반환",
      tip: "최종 출근일/출국일 사전 공유, 근무계·카페테리아 정산, 교제비 정산, 여비·법인카드 정산, 회사물품 반환",
    },
    {
      id: "a202",
      track: "A",
      phase: "a_1m",
      category: "회사·서류",
      owner: "본인",
      source: "확인 필요",
      title: "전근휴가 신청",
      tip: "단신 3일/가족동반 6일 한도. 배우자 분리 합류 시 적용 기준 확인",
    },
    {
      id: "a203",
      track: "A",
      phase: "a_1m",
      category: "비자·서류",
      owner: "본인",
      source: "회사자료 25.08",
      title: "국제운전면허증 준비",
      tip: "출국 전 준비, 취득 비용 본인 부담. 일본은 대중교통 통근수당 지역이라 자동차 필요 여부 먼저 확인",
    },
    {
      id: "a204",
      track: "A",
      phase: "a_1m",
      category: "금융·통신",
      owner: "본인",
      source: "회사자료 25.08",
      title: "건강보험·국민연금 처리 회사 확인",
      tip: "입국일 즉시 급여정지 해제, 재출국 후 1개월 이상 체류 시 보험료 면제, 매월 1일 한국 체류 시 보험료 부과. 한국 입국 예정이면 급여 담당자에게 공유",
    },
    {
      id: "a205",
      track: "A",
      phase: "a_1m",
      category: "금융·통신",
      owner: "공통",
      source: "생활 팁",
      title: "한국 휴대폰 번호 유지 요금제 전환",
      tip: "은행·카드 본인인증 문자 수신용",
    },
    {
      id: "a206",
      track: "A",
      phase: "a_1m",
      category: "금융·통신",
      owner: "공통",
      source: "회사자료 25.08",
      title: "초기 정착 자금 준비",
      tip: "통장 개설 지연으로 급여 입금이 늦을 수 있어 여유자금 권장. 해외겸용 카드와 초기 엔화 준비",
    },
    {
      id: "a207",
      track: "A",
      phase: "a_1m",
      category: "주거",
      owner: "본인",
      source: "회사자료 25.08",
      title: "주택 계약 확정 및 주거수당 신청서(A-1) 제출",
      tip: "월세 변경 시 재제출 필요. 전기·가스·수도·인터넷 개통 예약 포함",
    },
    {
      id: "a208",
      track: "A",
      phase: "a_1m",
      category: "주거",
      owner: "본인",
      source: "회사자료 25.08",
      title: "임시주거 필요 여부 확인",
      tip: "출발 전 5일, 도착 후 10일 한도, 승인 시 최대 30일 연장, 1박 약 10만원 기준, 영수증·인보이스로 현지 정산",
    },
    {
      id: "a209",
      track: "A",
      phase: "a_1m",
      category: "회사·서류",
      owner: "본인",
      source: "회사자료 25.08",
      title: "항공권 확정",
      tip: "편도 이코노미, 거주지-공항 이동은 대중교통비만 정산, 초과 수하물 배송비 본인 부담",
    },

    // 트랙 A: 본인 출국 — 출국 1주 전 (5개)
    {
      id: "a301",
      track: "A",
      phase: "a_1w",
      category: "짐·이사",
      owner: "본인",
      source: "회사자료 25.08",
      title: "본인 이사짐 발송 (NX한국)",
      tip: "배편/항공편 각 1회 한도 확인, 바로 쓸 물품은 위탁 수하물로 분리",
    },
    {
      id: "a302",
      track: "A",
      phase: "a_1w",
      category: "비자·서류",
      owner: "본인",
      source: "생활 팁",
      title: "도장, 여권, COE·가족관계 서류 원본과 스캔본 기내 가방에 챙기기",
      tip: "",
    },
    {
      id: "a303",
      track: "A",
      phase: "a_1w",
      category: "건강",
      owner: "본인",
      source: "생활 팁",
      title: "처방약·상비약 준비",
      tip: "일본 반입 제한 성분 사전 확인",
    },
    {
      id: "a304",
      track: "A",
      phase: "a_1w",
      category: "짐·이사",
      owner: "본인",
      source: "생활 팁",
      title: "100V A타입 어댑터와 초기 생활용품",
      tip: "어댑터·변압기·소형 가전 비용은 본인 부담",
    },
    {
      id: "a305",
      track: "A",
      phase: "a_1w",
      category: "짐·이사",
      owner: "공통",
      source: "생활 팁",
      title: "초기 식재료 소분 포장",
      tip: "육가공품 등 검역 반입 금지 품목 제외",
    },

    // 트랙 A: 본인 출국 — 미토 입국 직후 (8개)
    {
      id: "a401",
      track: "A",
      phase: "a_arr",
      category: "비자·서류",
      owner: "본인",
      source: "생활 팁",
      title: "재류카드 수령 및 상시 지참",
      tip: "",
    },
    {
      id: "a402",
      track: "A",
      phase: "a_arr",
      category: "현지정착",
      owner: "본인",
      source: "생활 팁",
      title: "미토시청 전입신고와 마이넘버 안내 확인",
      tip: "",
    },
    {
      id: "a403",
      track: "A",
      phase: "a_arr",
      category: "금융·통신",
      owner: "본인",
      source: "생활 팁",
      title: "일본 휴대폰 번호 개통",
      tip: "",
    },
    {
      id: "a404",
      track: "A",
      phase: "a_arr",
      category: "금융·통신",
      owner: "본인",
      source: "회사자료 25.08",
      title: "일본 은행 계좌 개설",
      tip: "현지 급여 지급 계좌. 귀임 후에도 급여 수령 완료까지 계좌 유지",
    },
    {
      id: "a405",
      track: "A",
      phase: "a_arr",
      category: "비자·서류",
      owner: "본인",
      source: "확인 필요",
      title: "운전면허 교환(외면절체) 필요 여부와 예약 확인",
      tip: "",
    },
    {
      id: "a406",
      track: "A",
      phase: "a_arr",
      category: "현지정착",
      owner: "본인",
      source: "생활 팁",
      title: "쓰레기 분리배출 요일과 지정 봉투 확인",
      tip: "",
    },
    {
      id: "a407",
      track: "A",
      phase: "a_arr",
      category: "주거",
      owner: "공통",
      source: "회사자료 25.08",
      title: "표준가구 11종 설치 상태 확인 후 가전·가구 구매",
      tip: "침대·리빙세트·다이닝세트·수납장·식기선반·커튼·매트리스·냉장고·세탁기·TV·에어컨/히터 설치 여부에 따라 가구수당 결정, 11종 모두 있으면 미지급. 대형 가전은 현지 구입 추천",
    },
    {
      id: "a408",
      track: "A",
      phase: "a_arr",
      category: "현지정착",
      owner: "본인",
      source: "생활 팁",
      title: "슈퍼·드럭스토어·병원·버스 노선 파악",
      tip: "",
    },

    // 트랙 B: 배우자 합류 — 합류 전 (5개)
    {
      id: "b101",
      track: "B",
      phase: "b_pre",
      category: "회사·서류",
      owner: "배우자",
      source: "회사자료 25.08",
      title: "배우자 부임 전 방문 신청 (A-7)",
      tip: "생활 환경·사택 견학 목적, 항공권·교통비·숙박비 7일 한도 지원",
    },
    {
      id: "b102",
      track: "B",
      phase: "b_pre",
      category: "회사·서류",
      owner: "공통",
      source: "확인 필요",
      title: "가족동반 신청 (B-2)",
      tip: "1회 한정, 6개월 이상 체재 전제, 급여 변경 때문에 최소 2개월 전 신청 안내 있음. 실제 신청·합류 시점 회사 확인",
    },
    {
      id: "b103",
      track: "B",
      phase: "b_pre",
      category: "비자·서류",
      owner: "배우자",
      source: "확인 필요",
      title: "배우자 비자와 혼인관계 서류 준비",
      tip: "필요 서류와 아포스티유 여부는 회사·행정 안내로 확인",
    },
    {
      id: "b104",
      track: "B",
      phase: "b_pre",
      category: "회사·서류",
      owner: "본인",
      source: "회사자료 25.08",
      title: "본인 일시귀국 검토",
      tip: "가족동반 시 함께 입국하기 위한 귀국, 항공권·교통비 7일 한도 지원",
    },
    {
      id: "b105",
      track: "B",
      phase: "b_pre",
      category: "짐·이사",
      owner: "배우자",
      source: "회사자료 25.08",
      title: "배우자 이사짐 발송 (NX한국)",
      tip: "가족동반 시 배편·항공편 각 1회, 한도 초과 본인 부담",
    },

    // 트랙 B: 배우자 합류 — 합류 직후 (3개)
    {
      id: "b201",
      track: "B",
      phase: "b_arr",
      category: "비자·서류",
      owner: "배우자",
      source: "생활 팁",
      title: "재류카드 수령, 미토시청 전입신고, 마이넘버 안내 확인",
      tip: "",
    },
    {
      id: "b202",
      track: "B",
      phase: "b_arr",
      category: "금융·통신",
      owner: "배우자",
      source: "생활 팁",
      title: "일본 휴대폰 번호와 은행 계좌 개설",
      tip: "",
    },
    {
      id: "b203",
      track: "B",
      phase: "b_arr",
      category: "건강",
      owner: "배우자",
      source: "회사자료 25.08",
      title: "건강검진 일정 확인",
      tip: "동반 배우자 포함 지원",
    },

    // 부임 후 공통 (참고 항목 3개)
    {
      id: "c101",
      track: "common",
      phase: "c_ref",
      category: "회사·서류",
      owner: "본인",
      source: "회사자료 25.08",
      title: "부임수당 확인",
      tip: "본인 이론연수 4%, 배우자 이론연수 3% + 150만원 (이론연수 상한 1억5천만원, 하한 8천만원)",
    },
    {
      id: "c102",
      track: "common",
      phase: "c_ref",
      category: "금융·통신",
      owner: "본인",
      source: "회사자료 25.08",
      title: "급여 구조 확인",
      tip: "모국급여(원화)+현지급여(외화), 시간외·카페테리아·명절상여·엔지니어수당 중단, 현지급여 최대 30% 국내 수령 전환 가능(연 1회)",
    },
    {
      id: "c103",
      track: "common",
      phase: "c_ref",
      category: "회사·서류",
      owner: "공통",
      source: "회사자료 25.08",
      title: "귀국휴가 계획",
      tip: "연 1회 12일 한도, 기간 중 본사 상장 대면 업무보고 필수, 건강검진 권장",
    },
  ];

  const LEGACY_TASK_MIGRATION_MAP = {
    t101: "a102",
    t102: "b103",
    t103: "a103",
    t104: "a104",
    t105: "a107",
    t106: "a106",
    t201: "a203",
    t202: "a204",
    t203: "a205",
    t204: "a206",
    t205: "a207",
    t206: "a209",
    t301: "a301",
    t302: "a302",
    t303: "a302",
    t304: "a303",
    t305: "a304",
    t306: "a305",
    t401: "a401",
    t402: "a402",
    t403: "a403",
    t404: "a404",
    t405: "a405",
    t406: "a406",
    t407: "a407",
    t408: "a408",
  };

  const LEGACY_PHASE_MAP = {
    p1: "a_3m",
    p2: "a_1m",
    p3: "a_1w",
    p4: "a_arr",
  };

  const LEGACY_CATEGORY_MAP = {
    "미토 현지정착": "현지정착",
  };

  function inferTrackFromPhase(phase) {
    if (typeof phase !== "string") return "A";
    if (phase.startsWith("b_")) return "B";
    if (phase.startsWith("c_")) return "common";
    return "A";
  }

  function migrateChecklistState(rawChecked, rawNotes, rawCustom, rawVersion) {
    const version = Number(rawVersion || 0);
    const checkedTasks = {};
    const taskNotes = {};

    const srcChecked = rawChecked && typeof rawChecked === "object" && !Array.isArray(rawChecked) ? rawChecked : {};
    for (const [k, v] of Object.entries(srcChecked)) {
      if (version < CURRENT_CHECKLIST_VERSION && Object.prototype.hasOwnProperty.call(LEGACY_TASK_MIGRATION_MAP, k)) {
        const mapped = LEGACY_TASK_MIGRATION_MAP[k];
        if (v) checkedTasks[mapped] = true;
        else if (!(mapped in checkedTasks)) checkedTasks[mapped] = false;
      } else if (Object.prototype.hasOwnProperty.call(LEGACY_TASK_MIGRATION_MAP, k)) {
        const mapped = LEGACY_TASK_MIGRATION_MAP[k];
        if (v) checkedTasks[mapped] = true;
      } else {
        checkedTasks[k] = Boolean(v);
      }
    }

    const srcNotes = rawNotes && typeof rawNotes === "object" && !Array.isArray(rawNotes) ? rawNotes : {};
    for (const [k, v] of Object.entries(srcNotes)) {
      const note = String(v ?? "").trim();
      if (!note) continue;
      const targetKey = Object.prototype.hasOwnProperty.call(LEGACY_TASK_MIGRATION_MAP, k)
        ? LEGACY_TASK_MIGRATION_MAP[k]
        : k;
      if (taskNotes[targetKey]) {
        if (!taskNotes[targetKey].includes(note)) {
          taskNotes[targetKey] = `${taskNotes[targetKey]} / ${note}`;
        }
      } else {
        taskNotes[targetKey] = note;
      }
    }

    const srcCustom = Array.isArray(rawCustom) ? rawCustom : [];
    const customTasks = srcCustom
      .filter((t) => t && typeof t === "object" && t.id)
      .map((t) => {
        const phase = LEGACY_PHASE_MAP[t.phase] || t.phase || "a_3m";
        const category = LEGACY_CATEGORY_MAP[t.category] || t.category || "현지정착";
        const track = t.track || inferTrackFromPhase(phase);
        const source = typeof t.source === "string" ? t.source : "";
        return { ...t, phase, category, track, source, is_custom: true };
      });

    return {
      checklistVersion: CURRENT_CHECKLIST_VERSION,
      checkedTasks,
      taskNotes,
      customTasks,
    };
  }

  const INFRA_META = {
    mart: { label: "마트·쇼핑", emoji: "🛒", color: "#0f766e" },
    medical: { label: "병원·약국", emoji: "🏥", color: "#7c3aed" },
    park: { label: "공원", emoji: "🌳", color: "#15803d" },
    public: { label: "관공서·우체국", emoji: "🏛", color: "#78350f" },
  };

  // State
  const state = {
    station: DEFAULT_STATION,
    metadata: null,
    baseBuildings: [],
    filteredBuildings: [],
    compareData: null,
    compareFilter: "all",
    compareMode: "table",
    lightbox: {
      title: "",
      photos: [],
      index: 0,
    },
    infraPois: [],
    infraVisible: {
      mart: true,
      medical: false,
      park: false,
      public: false,
    },
    selectedBuildingId: null,
    selectedRoomId: null,
    pickMode: false,
    showRings: true,
    showBadges: true,
    activeView: "map",
    mobileTab: "map",
    filters: {
      query: "",
      minRent: "",
      maxRent: "",
      minArea: "",
      walk: "",
      minYear: "",
      sort: "distance",
      source: "ALL",
      buildingType: "ALL",
      layout: "ALL",
      favOnly: false,
    },
    rentRangeInvalid: false,
    filtersCollapsed: false,
    activeRoute: null,
    prepFilters: {
      track: "ALL",
      source: "ALL",
      category: "ALL",
      owner: "ALL",
      onlyUndone: false,
    },
    collapsedPhases: {},
    user: {
      favorites: [],
      propertyNotes: {},
      customBuildings: [],
      targetDate: "2027-04-01",
      spouseTargetDate: "",
      checklistVersion: CURRENT_CHECKLIST_VERSION,
      checkedTasks: {},
      taskNotes: {},
      customTasks: [],
      compareSelectedIds: null, // null = 전체 선택, string[] = 체크된 매물 ID 배열
      compareNumbers: {}, // { [building_id]: 영구 고유 번호 }
    },
  };

  let map = null;
  let infraPopup = null;
  let routeRequestSeq = 0;
  const routeCache = new Map();
  let snappedGeomCache = new Map();
  let cameraSyncLock = false;
  let toastTimer = null;
  let syncPushTimer = null;
  let syncPollTimer = null;
  let syncState = {
    memberName: "남자친구",
    lastUpdatedAt: "",
    lastUpdatedBy: "",
    connected: false,
  };

  // Helpers
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2400);
  }

  function loadUserState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.user = normalizeUserPayload(parsed);
      }
    } catch (e) {
      console.warn("로컬 저장소 불러오기 실패:", e);
    }
  }

  function saveUserState(skipRemotePush = false) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.user));
    } catch (e) {
      console.warn("로컬 저장소 저장 실패:", e);
    }
    if (!skipRemotePush) {
      scheduleSyncPush();
    }
  }

  // Supabase 커플 자동 실시간 공유 (고정 공유 키 SHA-256 해시 + x-room-key RLS)
  function loadSyncMeta() {
    try {
      const raw = localStorage.getItem(SYNC_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          syncState.memberName = p.memberName === "여자친구" ? "여자친구" : "남자친구";
          syncState.lastUpdatedAt = typeof p.lastUpdatedAt === "string" ? p.lastUpdatedAt : "";
          syncState.lastUpdatedBy = typeof p.lastUpdatedBy === "string" ? p.lastUpdatedBy : "";
        }
      }
    } catch {
      // ignore
    }
  }

  function saveSyncMeta() {
    try {
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          memberName: syncState.memberName,
          lastUpdatedAt: syncState.lastUpdatedAt,
          lastUpdatedBy: syncState.lastUpdatedBy,
        })
      );
    } catch {
      // ignore
    }
  }

  function sha256Fallback(ascii) {
    const rrot = (v, amt) => (v >>> amt) | (v << (32 - amt));
    const maxWord = Math.pow(2, 32);
    let result = "";
    const words = [];
    const bitLen = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComp = {};
    for (let c = 2; primeCounter < 64; c++) {
      if (!isComp[c]) {
        for (let i = 0; i < 313; i += c) isComp[i] = c;
        hash[primeCounter] = (Math.pow(c, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const t1 =
          hash[7] +
          (rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rrot(w15, 7) ^ rrot(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rrot(w2, 17) ^ rrot(w2, 19) ^ (w2 >>> 10))) |
                0);
        const t2 =
          (rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((t1 + t2) | 0);
        hash[4] = (hash[4] + t1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle) {
      const buf = new TextEncoder().encode(str);
      const digest = await window.crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    const utf8 = unescape(encodeURIComponent(str));
    return sha256Fallback(utf8);
  }

  function formatSyncTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  }

  function normalizeUserPayload(raw) {
    const p = raw && typeof raw === "object" ? raw : {};
    const rawSel = p.compareSelectedIds;
    const compareSelectedIds = Array.isArray(rawSel)
      ? Array.from(new Set(rawSel.filter((id) => typeof id === "string")))
      : null;
    const compareNumbers = {};
    if (p.compareNumbers && typeof p.compareNumbers === "object" && !Array.isArray(p.compareNumbers)) {
      for (const [k, v] of Object.entries(p.compareNumbers)) {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 1) compareNumbers[k] = n;
      }
    }
    const migrated = migrateChecklistState(
      p.checkedTasks,
      p.taskNotes,
      p.customTasks,
      p.checklistVersion
    );
    return {
      favorites: Array.isArray(p.favorites) ? p.favorites : [],
      propertyNotes: p.propertyNotes && typeof p.propertyNotes === "object" ? p.propertyNotes : {},
      customBuildings: Array.isArray(p.customBuildings) ? p.customBuildings : [],
      targetDate: p.targetDate || "2027-04-01",
      spouseTargetDate: typeof p.spouseTargetDate === "string" ? p.spouseTargetDate : "",
      checklistVersion: migrated.checklistVersion,
      checkedTasks: migrated.checkedTasks,
      taskNotes: migrated.taskNotes,
      customTasks: migrated.customTasks,
      compareSelectedIds,
      compareNumbers,
    };
  }

  function hasLocalUserData(u) {
    return (
      u.favorites.length > 0 ||
      Object.keys(u.propertyNotes).length > 0 ||
      u.customBuildings.length > 0 ||
      Boolean(u.spouseTargetDate) ||
      Object.keys(u.checkedTasks).length > 0 ||
      Object.keys(u.taskNotes).length > 0 ||
      u.customTasks.length > 0 ||
      u.compareSelectedIds !== null ||
      Object.keys(u.compareNumbers).length > 0
    );
  }

  function mergeById(serverArr, localArr, key) {
    const seen = new Set(serverArr.map((item) => item && item[key]));
    const merged = [...serverArr];
    for (const item of localArr) {
      const id = item && item[key];
      if (!seen.has(id)) {
        merged.push(item);
        seen.add(id);
      }
    }
    return merged;
  }

  function mergeUserStates(serverUser, localUser) {
    const favorites = Array.from(new Set([...serverUser.favorites, ...localUser.favorites]));
    const propertyNotes = { ...localUser.propertyNotes, ...serverUser.propertyNotes };
    const checkedTasks = { ...localUser.checkedTasks, ...serverUser.checkedTasks };
    const taskNotes = { ...localUser.taskNotes, ...serverUser.taskNotes };
    const customBuildings = mergeById(serverUser.customBuildings, localUser.customBuildings, "building_id");
    const customTasks = mergeById(serverUser.customTasks, localUser.customTasks, "id");
    const targetDate = serverUser.targetDate !== "2027-04-01" ? serverUser.targetDate : localUser.targetDate;
    const spouseTargetDate = serverUser.spouseTargetDate || localUser.spouseTargetDate || "";
    const compareNumbers = { ...localUser.compareNumbers, ...serverUser.compareNumbers };
    const compareSelectedIds = serverUser.compareSelectedIds !== null ? serverUser.compareSelectedIds : localUser.compareSelectedIds;
    return {
      favorites,
      propertyNotes,
      customBuildings,
      targetDate,
      spouseTargetDate,
      checklistVersion: CURRENT_CHECKLIST_VERSION,
      checkedTasks,
      taskNotes,
      customTasks,
      compareSelectedIds,
      compareNumbers,
    };
  }

  function updateSyncUI(msgText) {
    const btn = document.getElementById("btn-open-sync");
    const label = document.getElementById("sync-btn-label");
    const statusBox = document.getElementById("sync-status-box");
    const msgEl = document.getElementById("sync-msg");
    const memberSel = document.getElementById("sync-member-select");

    const active = Boolean(syncState.connected);
    if (btn) btn.classList.toggle("is-connected", active);
    if (label) label.textContent = active ? "자동 공유 중" : "자동 공유";
    if (memberSel) memberSel.value = syncState.memberName;

    if (statusBox) {
      statusBox.classList.toggle("is-connected", active);
      if (active) {
        const t = formatSyncTime(syncState.lastUpdatedAt);
        const by = syncState.lastUpdatedBy ? ` · 최근 수정: ${syncState.lastUpdatedBy}` : "";
        statusBox.textContent = `자동 공유 중${by}${t ? ` (${t})` : ""}`;
      } else {
        statusBox.textContent = "연결 대기 중 (네트워크 확인 필요)";
      }
    }
    if (msgEl && typeof msgText === "string") msgEl.textContent = msgText;
  }

  function scheduleSyncPush() {
    clearTimeout(syncPushTimer);
    syncPushTimer = setTimeout(() => {
      pushSharedBoard(true);
    }, 600);
  }

  async function pushSharedBoard(silent = false) {
    const code = DEFAULT_ROOM_CODE;
    try {
      const hash = await sha256Hex(code);
      const nowIso = new Date().toISOString();
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/shared_boards?on_conflict=room_hash`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          "Content-Type": "application/json",
          "x-room-key": code,
          Prefer: "resolution=merge-duplicates,return=representation",
        },
        body: JSON.stringify({
          room_hash: hash,
          payload: state.user,
          updated_by: syncState.memberName || "남자친구",
          updated_at: nowIso,
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rows = await resp.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      syncState.connected = true;
      syncState.lastUpdatedAt = (row && row.updated_at) || nowIso;
      syncState.lastUpdatedBy = (row && row.updated_by) || syncState.memberName;
      saveSyncMeta();
      updateSyncUI(silent ? undefined : "현재 찜·메모·체크리스트를 클라우드에 저장했습니다.");
      return true;
    } catch (e) {
      console.warn("공유 저장 실패:", e);
      syncState.connected = false;
      updateSyncUI(silent ? undefined : "클라우드 저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
      return false;
    }
  }

  async function pullSharedBoard(silent = false, uploadIfMissing = false) {
    const code = DEFAULT_ROOM_CODE;
    try {
      const hash = await sha256Hex(code);
      const url = `${SUPABASE_URL}/rest/v1/shared_boards?room_hash=eq.${hash}&select=payload,updated_by,updated_at`;
      const resp = await fetch(url, {
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          "x-room-key": code,
        },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rows = await resp.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        if (uploadIfMissing) {
          return await pushSharedBoard(silent);
        }
        syncState.connected = true;
        updateSyncUI(silent ? undefined : "아직 저장된 공유 데이터가 없습니다.");
        return true;
      }
      const row = rows[0];
      syncState.connected = true;
      const serverTs = row.updated_at || "";
      const isFirstSync = !syncState.lastUpdatedAt;
      const isNewer = isFirstSync || new Date(serverTs).getTime() > new Date(syncState.lastUpdatedAt).getTime();
      if (isNewer && row.payload && typeof row.payload === "object") {
        const serverVersion = Number(row.payload.checklistVersion || 0);
        const serverUser = normalizeUserPayload(row.payload);
        // 최초 자동 연결 시 기존 로컬 데이터가 사라지지 않도록 합집합 병합 보호
        // 또한 서버가 구버전 체크리스트(< v2)이면 로컬 v2 상태가 덮어써지지 않도록 병합
        let nextUser = serverUser;
        let shouldPushMerged = false;
        if ((isFirstSync || serverVersion < CURRENT_CHECKLIST_VERSION) && hasLocalUserData(state.user)) {
          nextUser = mergeUserStates(serverUser, state.user);
          shouldPushMerged = JSON.stringify(nextUser) !== JSON.stringify(serverUser);
        }
        state.user = nextUser;
        saveUserState(true);
        syncState.lastUpdatedAt = serverTs;
        syncState.lastUpdatedBy = row.updated_by || "";
        saveSyncMeta();
        applyFilters();
        renderPrepChecklist();
        updateCompareBadge();
        if (state.activeView === "compare") {
          renderCompareView();
        }
        if (state.selectedBuildingId) {
          renderDetailPanel(state.selectedBuildingId, state.selectedRoomId);
        }
        if (shouldPushMerged) {
          await pushSharedBoard(true);
        }
        if (!silent) showToast("최신 공유 데이터를 불러왔습니다.");
        updateSyncUI(silent ? undefined : shouldPushMerged ? "기존 내 기록과 서버 데이터를 병합해 반영했습니다." : "최신 공유 데이터를 반영했습니다.");
      } else {
        syncState.lastUpdatedAt = serverTs;
        syncState.lastUpdatedBy = row.updated_by || syncState.lastUpdatedBy;
        saveSyncMeta();
        updateSyncUI(silent ? undefined : "이미 최신 상태입니다.");
      }
      return true;
    } catch (e) {
      console.warn("공유 불러오기 실패:", e);
      syncState.connected = false;
      updateSyncUI(silent ? undefined : "공유 데이터를 불러오지 못했습니다. 연결 상태를 확인해 주세요.");
      return false;
    }
  }

  function startSyncPolling() {
    clearInterval(syncPollTimer);
    syncPollTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        pullSharedBoard(true, false);
      }
    }, 10000);
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dp = toRad(lat2 - lat1);
    const dl = toRad(lng2 - lng1);
    const a =
      Math.sin(dp / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function meterOffsetToLngLat(lng, lat, dxMeters, dyMeters) {
    const dLat = dyMeters / 111320;
    const dLng = dxMeters / (111320 * Math.cos((lat * Math.PI) / 180));
    return [lng + dLng, lat + dLat];
  }

  function createRectPolygon(lng, lat, halfW = 10, halfH = 8) {
    const c1 = meterOffsetToLngLat(lng, lat, -halfW, -halfH);
    const c2 = meterOffsetToLngLat(lng, lat, halfW, -halfH);
    const c3 = meterOffsetToLngLat(lng, lat, halfW, halfH);
    const c4 = meterOffsetToLngLat(lng, lat, -halfW, halfH);
    return {
      type: "Polygon",
      coordinates: [[c1, c2, c3, c4, c1]],
    };
  }

  function createCirclePolygon(lng, lat, radiusM, steps = 64) {
    const coords = [];
    for (let i = 0; i <= steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      coords.push(
        meterOffsetToLngLat(lng, lat, Math.cos(ang) * radiusM, Math.sin(ang) * radiusM)
      );
    }
    return { type: "LineString", coordinates: coords };
  }

  // Geometry snap helpers (point in polygon & distance in meters)
  function pointInRing(pt, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect =
        yi > pt[1] !== yj > pt[1] &&
        pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distToSegmentMeters(lng, lat, a, b) {
    const scaleX = 111320 * Math.cos((lat * Math.PI) / 180);
    const scaleY = 111320;
    const px = 0, py = 0;
    const ax = (a[0] - lng) * scaleX, ay = (a[1] - lat) * scaleY;
    const bx = (b[0] - lng) * scaleX, by = (b[1] - lat) * scaleY;
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cy = ay + t * dy;
    return Math.hypot(cx, cy);
  }

  function polygonSpanMeters(outerRing, refLat) {
    let minLng = Infinity, maxLng = -Infinity;
    let minLat = Infinity, maxLat = -Infinity;
    for (const pt of outerRing) {
      if (pt[0] < minLng) minLng = pt[0];
      if (pt[0] > maxLng) maxLng = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
    const widthM = (maxLng - minLng) * 111320 * Math.cos((refLat * Math.PI) / 180);
    const heightM = (maxLat - minLat) * 111320;
    return Math.max(widthM, heightM);
  }

  function distanceToRingMeters(lng, lat, outerRing) {
    if (!outerRing || outerRing.length < 3) return Infinity;
    if (pointInRing([lng, lat], outerRing)) return 0;
    let best = Infinity;
    for (let i = 0; i < outerRing.length - 1; i++) {
      const d = distToSegmentMeters(lng, lat, outerRing[i], outerRing[i + 1]);
      if (d < best) best = d;
    }
    return best;
  }

  // MultiPolygon으로 묶인 벡터 타일에서 매물 좌표와 일치하는 단일 건물 Polygon 1개만 추출
  function extractSingleBuildingPolygon(lng, lat, geom, maxDistM = 6, maxSpanM = 45) {
    if (!geom) return null;
    const polys =
      geom.type === "Polygon"
        ? [geom.coordinates]
        : geom.type === "MultiPolygon"
        ? geom.coordinates
        : [];
    let best = null;
    for (const poly of polys) {
      const outer = poly && poly[0];
      if (!outer || outer.length < 3) continue;
      if (polygonSpanMeters(outer, lat) > maxSpanM) continue;
      const d = distanceToRingMeters(lng, lat, outer);
      if (d <= maxDistM && (!best || d < best.dist)) {
        best = {
          geometry: { type: "Polygon", coordinates: poly },
          dist: d,
        };
        if (d === 0) break;
      }
    }
    return best;
  }

  function getAllBuildings() {
    return [...state.baseBuildings, ...state.user.customBuildings];
  }

  function describeLayout(code) {
    if (!code) return "";
    const norm = String(code).trim().toUpperCase();
    const mapDesc = {
      "1R": "원룸",
      "1K": "방1+주방",
      "1DK": "방1+식당·주방",
      "1LDK": "방1+거실·주방",
      "1SLDK": "방1+다용도실+거실·주방",
      "2K": "방2+주방",
      "2DK": "방2+식당·주방",
      "2LDK": "방2+거실·주방",
      "2SLDK": "방2+다용도실+거실·주방",
      "3K": "방3+주방",
      "3DK": "방3+식당·주방",
      "3LDK": "방3+거실·주방",
      "3SLDK": "방3+다용도실+거실·주방",
      "4LDK": "방4+거실·주방",
    };
    if (mapDesc[norm]) return mapDesc[norm];
    const m = norm.match(/^(\d+)(S?)(L?)(D?)(K?)$/);
    if (!m) return "";
    const [, num, s, l, d, k] = m;
    const parts = [`방${num}`];
    if (s) parts.push("다용도실");
    if (l) parts.push("거실·주방");
    else if (d && k) parts.push("식당·주방");
    else if (k) parts.push("주방");
    return parts.join("+");
  }

  function formatLayoutLabel(code) {
    if (!code) return "간도리 미상";
    const desc = describeLayout(code);
    return desc ? `${code} (${desc})` : String(code);
  }

  function matchesLayoutCode(code, layoutFilter) {
    if (layoutFilter === "ALL") return true;
    const norm = String(code || "").trim().toUpperCase();
    if (!norm) return false;
    if (layoutFilter === "1LDK") return norm === "1LDK" || norm === "1SLDK";
    if (layoutFilter === "2DK") return norm === "2DK" || norm === "2K";
    if (layoutFilter === "2LDK") return norm === "2LDK" || norm === "2SLDK";
    if (layoutFilter === "3DK+") return /^[3-9]|^\d{2}/.test(norm);
    return norm === layoutFilter;
  }

  const REF_YEAR = 2026;

  function parseBuiltYear(builtDate) {
    if (!builtDate) return null;
    const s = String(builtDate).trim();
    const mYear = s.match(/(\d{4})\s*年/);
    if (mYear) return parseInt(mYear[1], 10);
    if (s.includes("新築")) return REF_YEAR;
    const mAge = s.match(/築\s*(\d+)\s*年/);
    if (mAge) return REF_YEAR - parseInt(mAge[1], 10);
    return null;
  }

  function formatBuiltYearLabel(builtDate, shortMode = false) {
    if (!builtDate) return "";
    const s = String(builtDate).trim();
    const y = parseBuiltYear(s);
    if (y === null) return s;
    if (s.includes("新築")) return shortMode ? "신축" : `${REF_YEAR}년 (신축)`;
    if (/築\s*\d+\s*年/.test(s)) return shortMode ? `약 ${y}년` : `약 ${y}년 (${s})`;
    return `${y}년`;
  }

  function roomMatchesFilters(room, building, filters, minRent, maxRent, minArea, maxWalk, minYear) {
    const srcLabel = room.source_label || "향릉주판";
    if (filters.source !== "ALL" && srcLabel !== filters.source) return false;
    const bType = room.building_type || building.building_type || "아파토";
    if (filters.buildingType !== "ALL" && bType !== filters.buildingType) return false;
    const rent = room.rent_man ?? building.min_rent_man;
    if (minRent !== null && (rent === null || rent === undefined || rent < minRent)) return false;
    if (maxRent !== null && (rent === null || rent === undefined || rent > maxRent)) return false;
    const area = room.area_sqm ?? building.max_area_sqm;
    if (minArea !== null && (area === null || area === undefined || area < minArea)) return false;
    const walk = room.walk_minutes ?? building.walk_minutes;
    if (maxWalk !== null && (walk === null || walk === undefined || walk > maxWalk)) return false;
    if (minYear !== null) {
      const builtYear = parseBuiltYear(room.built_date || building.built_date);
      if (builtYear === null || builtYear < minYear) return false;
    }
    if (filters.layout !== "ALL") {
      const code = room.layout || "";
      if (!matchesLayoutCode(code, filters.layout)) return false;
    }
    return true;
  }

  function applyFilters() {
    const q = state.filters.query.trim().toLowerCase();
    const minRent = state.filters.minRent ? parseFloat(state.filters.minRent) : null;
    const maxRent = state.filters.maxRent ? parseFloat(state.filters.maxRent) : null;
    const minArea = state.filters.minArea ? parseFloat(state.filters.minArea) : null;
    const maxWalk = state.filters.walk ? parseInt(state.filters.walk, 10) : null;
    const minYear = state.filters.minYear ? parseInt(state.filters.minYear, 10) : null;
    const favSet = new Set(state.user.favorites);

    if (minRent !== null && maxRent !== null && minRent > maxRent) {
      state.rentRangeInvalid = true;
      state.filteredBuildings = [];
      renderPropertyList();
      updateMapBuildings();
      updateActiveFilterSummary();
      return;
    }
    state.rentRangeInvalid = false;

    let list = getAllBuildings()
      .map((b) => {
        if (state.filters.favOnly && !favSet.has(b.building_id)) return null;
        if (q) {
          const hay = `${b.building_name} ${b.address} ${(b.layouts || []).join(" ")} ${(b.layouts || []).map(describeLayout).join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return null;
        }
        const rooms = b.rooms && b.rooms.length ? b.rooms : [b];
        const matchedRooms = rooms.filter((r) =>
          roomMatchesFilters(r, b, state.filters, minRent, maxRent, minArea, maxWalk, minYear)
        );
        if (matchedRooms.length === 0) return null;
        return {
          ...b,
          matched_rooms: matchedRooms,
          matched_room_count: matchedRooms.length,
        };
      })
      .filter(Boolean);

    switch (state.filters.sort) {
      case "built_desc":
        list.sort((a, b) => (parseBuiltYear(b.built_date) ?? 0) - (parseBuiltYear(a.built_date) ?? 0));
        break;
      case "rent_asc":
        list.sort((a, b) => (a.min_rent_man ?? 999) - (b.min_rent_man ?? 999));
        break;
      case "rent_desc":
        list.sort((a, b) => (b.min_rent_man ?? 0) - (a.min_rent_man ?? 0));
        break;
      case "area_desc":
        list.sort((a, b) => (b.max_area_sqm ?? 0) - (a.max_area_sqm ?? 0));
        break;
      default:
        list.sort((a, b) => (a.distance_to_mito_m ?? 99999) - (b.distance_to_mito_m ?? 99999));
        break;
    }

    state.filteredBuildings = list;
    renderPropertyList();
    updateMapBuildings();
    updateActiveFilterSummary();
  }

  function getActiveFilterBadges() {
    const f = state.filters;
    const badges = [];
    if (f.minRent && f.maxRent) badges.push(`월세 ${f.minRent}~${f.maxRent}만엔`);
    else if (f.minRent) badges.push(`월세 ${f.minRent}만엔+`);
    else if (f.maxRent) badges.push(`월세 ~${f.maxRent}만엔`);
    if (f.minArea) badges.push(`${f.minArea}㎡+`);
    if (f.walk) badges.push(`도보 ${f.walk}분 이내`);
    if (f.minYear) badges.push(`${f.minYear}년+`);
    if (f.source && f.source !== "ALL") badges.push(f.source);
    if (f.buildingType && f.buildingType !== "ALL") badges.push(f.buildingType);
    if (f.layout && f.layout !== "ALL") badges.push(f.layout);
    if (f.sort === "built_desc") badges.push("신축순");
    else if (f.sort === "rent_asc") badges.push("월세 낮은순");
    else if (f.sort === "rent_desc") badges.push("월세 높은순");
    else if (f.sort === "area_desc") badges.push("면적 넓은순");
    return badges;
  }

  function updateActiveFilterSummary() {
    const badges = getActiveFilterBadges();
    const count = badges.length;
    const toggleBtn = document.getElementById("btn-toggle-filters");
    const summaryEl = document.getElementById("active-filter-summary");
    const applyBtn = document.getElementById("btn-apply-collapse-filters");

    if (toggleBtn) {
      toggleBtn.classList.toggle("has-active", count > 0);
      toggleBtn.setAttribute("aria-expanded", String(!state.filtersCollapsed));
      if (state.filtersCollapsed) {
        toggleBtn.textContent = count > 0 ? `필터(${count}) ▾` : "필터 ▾";
      } else {
        toggleBtn.textContent = count > 0 ? `접기(${count}) ▴` : "접기 ▴";
      }
    }

    if (summaryEl) {
      if (state.filtersCollapsed && count > 0) {
        summaryEl.hidden = false;
        summaryEl.innerHTML = badges
          .map((b) => `<span class="summary-chip">${escapeHtml(b)}</span>`)
          .join("");
      } else {
        summaryEl.hidden = true;
        summaryEl.innerHTML = "";
      }
    }

    if (applyBtn) {
      applyBtn.textContent = state.rentRangeInvalid
        ? "월세 범위를 다시 확인해 주세요"
        : `✓ 매물 ${state.filteredBuildings.length}곳 보기 (필터 접기)`;
    }
  }

  function setFiltersCollapsed(collapsed) {
    state.filtersCollapsed = !!collapsed;
    const box = document.getElementById("filter-collapsible");
    if (box) box.classList.toggle("is-collapsed", state.filtersCollapsed);
    updateActiveFilterSummary();
  }

  function formatMan(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return "문의";
    const num = Number(val);
    return `${Number.isInteger(num) ? num : num.toFixed(1)}만엔`;
  }

  function formatRentRange(b) {
    if (b.min_rent_man === b.max_rent_man) return formatMan(b.min_rent_man);
    return `${formatMan(b.min_rent_man)} ~ ${formatMan(b.max_rent_man)}`;
  }

  function formatYen(yen) {
    if (!yen) return "없음";
    return `${Number(yen).toLocaleString("ko-KR")}엔`;
  }

  function formatLimitDiff(diffYen) {
    const absText = Math.abs(Math.round(diffYen)).toLocaleString("ko-KR");
    if (diffYen > 0) {
      return { cls: "limit-over", text: `+${absText}엔 초과` };
    }
    return { cls: "limit-ok", text: `한도 내 (여유 ${absText}엔)` };
  }

  function buildHousingLimitHtml(rentYen, totalYen, opts = {}) {
    const rYen = Number(rentYen);
    if (!Number.isFinite(rYen) || rYen <= 0) return "";
    const tYenRaw = Number(totalYen);
    const tYen = Number.isFinite(tYenRaw) && tYenRaw > 0 ? tYenRaw : rYen;
    const rentRes = formatLimitDiff(rYen - HOUSING_LIMIT_YEN);
    const totalRes = formatLimitDiff(tYen - HOUSING_LIMIT_YEN);
    const boxCls = opts.variant === "compare" ? "compare-limit-box" : "card-limit-box";
    const subTag = opts.subLabel ? ` <span class="limit-sub-tag">${escapeHtml(opts.subLabel)}</span>` : "";
    return `
      <div class="${boxCls}">
        <div class="limit-head">한도 ${HOUSING_LIMIT_YEN.toLocaleString("ko-KR")}엔 기준${subTag}</div>
        <div class="limit-line">
          <span class="limit-label">월세만</span>
          <strong class="${rentRes.cls}">${escapeHtml(rentRes.text)}</strong>
        </div>
        <div class="limit-line">
          <span class="limit-label">월세+관리비</span>
          <strong class="${totalRes.cls}">${escapeHtml(totalRes.text)}</strong>
        </div>
        <div class="limit-caveat">관리비 포함 여부 확인 필요</div>
      </div>
    `;
  }

  function renderPropertyList() {
    const listEl = document.getElementById("property-list");
    const summaryEl = document.getElementById("property-summary");
    if (!listEl || !summaryEl) return;

    const totalRooms = state.filteredBuildings.reduce(
      (acc, b) => acc + (b.matched_room_count ?? b.room_count ?? 1),
      0
    );
    summaryEl.textContent = `건물 ${state.filteredBuildings.length}곳 (조건 일치 ${totalRooms}건)`;

    if (state.rentRangeInvalid) {
      listEl.innerHTML = `<div class="empty-state"><strong>최소 월세가 최대 월세보다 크게 설정되었습니다.</strong><br/>월세 범위를 다시 조정하거나 초기화를 눌러주세요.</div>`;
      return;
    }

    if (state.filteredBuildings.length === 0) {
      listEl.innerHTML = `<div class="empty-state">조건에 맞는 매물이 없습니다.<br/>필터를 조정하거나 상단의 <strong>+ 매물 추가</strong>로 등록해 보세요.</div>`;
      return;
    }

    const favSet = new Set(state.user.favorites);
    listEl.innerHTML = state.filteredBuildings
      .map((b) => {
        const isFav = favSet.has(b.building_id);
        const isSelected = state.selectedBuildingId === b.building_id;
        const mRooms = b.matched_rooms && b.matched_rooms.length ? b.matched_rooms : null;
        const leadLayouts = mRooms
          ? [...new Set(mRooms.map((r) => r.layout).filter(Boolean))]
          : b.layouts || [];
        const layoutStr = leadLayouts.length
          ? leadLayouts.length === 1
            ? formatLayoutLabel(leadLayouts[0])
            : `${leadLayouts.slice(0, 2).join("·")} (${leadLayouts.slice(0, 2).map(describeLayout).filter(Boolean).join(", ")})`
          : "간도리 미상";
        const areas = mRooms
          ? mRooms.map((r) => r.area_sqm).filter((v) => v !== null && v !== undefined)
          : [b.min_area_sqm, b.max_area_sqm].filter((v) => v !== null && v !== undefined);
        const minA = areas.length ? Math.min(...areas) : null;
        const maxA = areas.length ? Math.max(...areas) : null;
        const toPyeong = (sqm) => (Number(sqm) / 3.3058).toFixed(1);
        const areaStr = minA !== null
          ? minA === maxA
            ? `${minA}㎡ (${toPyeong(minA)}평)`
            : `${minA}~${maxA}㎡ (약 ${toPyeong(minA)}~${toPyeong(maxA)}평)`
          : "";
        const walkStr = b.walk_minutes
          ? `도보 ${b.walk_minutes}분`
          : (b.access && b.access.includes("バス"))
          ? `버스/직선 ${Math.round(b.distance_to_mito_m || 0)}m`
          : `직선 ${Math.round(b.distance_to_mito_m || 0)}m`;
        const tags = (b.amenity_tags || []).filter((t) => t !== "SUUMO" && t !== "맨션" && t !== "단독주택").slice(0, 2);
        const displayRoomCount = b.matched_room_count ?? b.room_count ?? 1;
        const srcList = b.is_custom
          ? []
          : (b.sources && b.sources.length ? b.sources : ["향릉주판"]);
        const bTypes = b.is_custom
          ? []
          : (b.building_types && b.building_types.length ? b.building_types : (b.building_type ? [b.building_type] : []));
        const repRoom = mRooms
          ? [...mRooms].sort((x, y) => (Number(x.rent_man ?? 999) - Number(y.rent_man ?? 999)))[0]
          : (b.rooms && b.rooms[0]) || b;
        const repRentYen = repRoom.rent_yen || Math.round(Number(repRoom.rent_man ?? b.min_rent_man ?? 0) * 10000);
        const repMgmtYen = Number(repRoom.management_fee_yen || 0);
        const repTotalYen = repRoom.total_monthly_yen || (repRentYen + repMgmtYen);
        const limitHtml = buildHousingLimitHtml(repRentYen, repTotalYen, {
          variant: "card",
          subLabel: b.min_rent_man !== b.max_rent_man ? "최저가 기준" : "",
        });

        return `
          <article class="property-card ${isSelected ? "is-selected" : ""}" role="listitem" data-building-id="${escapeHtml(b.building_id)}">
            <div class="card-top">
              <h3 class="card-title">${escapeHtml(b.building_name)}</h3>
              <button type="button" class="fav-btn ${isFav ? "is-fav" : ""}" data-fav-id="${escapeHtml(b.building_id)}" aria-label="${isFav ? "찜 해제" : "찜하기"}">
                ${isFav ? "★" : "☆"}
              </button>
            </div>
            <div class="card-price">
              <span class="price-main">${escapeHtml(formatRentRange(b))}</span>
              <span class="price-sub">${b.structure ? escapeHtml(b.structure) : `${b.estimated_floors || 2}층 추정`}</span>
            </div>
            ${limitHtml}
            <div class="card-info">
              <span>${escapeHtml(layoutStr)}</span>
            </div>
            <div class="card-info" style="margin-top:2px;">
              ${areaStr ? `<span>${escapeHtml(areaStr)}</span>` : ""}
              <span>${areaStr ? "· " : ""}${escapeHtml(walkStr)}</span>
              ${b.built_date ? `<span>· ${escapeHtml(formatBuiltYearLabel(b.built_date, true))}</span>` : ""}
            </div>
            <div class="card-tags">
              ${b.is_custom ? `<span class="mini-badge mini-badge-custom">직접 추가</span>` : ""}
              ${srcList.map((s) => `<span class="mini-badge ${s === "SUUMO" ? "mini-badge-suumo" : "mini-badge-koryo"}">${escapeHtml(s)}</span>`).join("")}
              ${bTypes.map((bt) => `<span class="mini-badge mini-badge-type">${escapeHtml(bt)}</span>`).join("")}
              ${displayRoomCount > 1 ? `<span class="mini-badge mini-badge-room">호실 ${displayRoomCount}개</span>` : ""}
              ${tags.map((t) => `<span class="mini-badge">${escapeHtml(t)}</span>`).join("")}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function toggleFavorite(buildingId) {
    const idx = state.user.favorites.indexOf(buildingId);
    if (idx === -1) {
      state.user.favorites.push(buildingId);
      ensureCompareNumbers([buildingId], false);
      if (Array.isArray(state.user.compareSelectedIds) && !state.user.compareSelectedIds.includes(buildingId)) {
        state.user.compareSelectedIds.push(buildingId);
      }
      showToast("찜 목록에 추가했습니다.");
    } else {
      state.user.favorites.splice(idx, 1);
      showToast("찜 목록에서 해제했습니다.");
    }
    saveUserState();
    applyFilters();
    updateCompareBadge();
    if (state.activeView === "compare") {
      renderCompareView();
    }
    if (state.selectedBuildingId === buildingId) {
      renderDetailPanel(buildingId, state.selectedRoomId);
    }
  }

  function selectBuilding(buildingId, flyToBuilding = true) {
    const b = getAllBuildings().find((x) => x.building_id === buildingId);
    if (!b) return;
    state.selectedBuildingId = buildingId;
    state.selectedRoomId = b.rooms && b.rooms.length ? b.rooms[0].id : null;
    state.activeRoute = { status: "loading", buildingId };

    if (window.innerWidth < 960 && state.mobileTab === "list") {
      setMobileTab("map");
    }

    renderPropertyList();
    updateMapBuildings();
    renderDetailPanel(buildingId, state.selectedRoomId);

    if (flyToBuilding && map) {
      map.flyTo({
        center: [b.lng, b.lat],
        zoom: Math.max(map.getZoom(), 16.0),
        pitch: Math.max(map.getPitch(), 50),
        duration: 750,
      });
    }

    const seq = ++routeRequestSeq;
    fetchWalkRoute(b).then((route) => {
      if (seq !== routeRequestSeq || state.selectedBuildingId !== b.building_id) return;
      state.activeRoute = { ...route, status: "ready", buildingId: b.building_id };
      renderWalkRouteOnMap(state.activeRoute);
      updateDetailWalkRouteCard(b);
    });
  }

  function closeDetailPanel() {
    routeRequestSeq++;
    state.selectedBuildingId = null;
    state.selectedRoomId = null;
    clearWalkRoute();
    const panel = document.getElementById("detail-panel");
    if (panel) panel.hidden = true;
    renderPropertyList();
    updateMapBuildings();
  }

  function formatRouteDistance(meters) {
    if (!meters && meters !== 0) return "";
    if (meters >= 1000) return `${(meters / 1000).toFixed(2)}km`;
    return `${Math.round(meters)}m`;
  }

  function buildWalkRouteCardHtml(b) {
    const r = state.activeRoute;
    const walkDirUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${b.lat},${b.lng}`)}&destination=${encodeURIComponent(`${state.station.lat},${state.station.lng}`)}&travelmode=walking`;
    const siteWalk = b.walk_minutes ? ` · 사이트 표기 도보 ${b.walk_minutes}분` : "";

    if (!r || r.buildingId !== b.building_id || r.status === "loading") {
      return `
        <div class="walk-route-top">
          <span class="walk-route-title">🚶 집 → 미토역 도보 경로 계산 중...</span>
          <span class="walk-route-sub">${escapeHtml(siteWalk.replace(/^ · /, ""))}</span>
        </div>
      `;
    }

    const distText = formatRouteDistance(r.distance_m);
    const basisText = r.isFallback ? "대략 추정 경로 (직선거리 × 1.25)" : "실제 도보 경로 기준";
    return `
      <div class="walk-route-top">
        <span class="walk-route-title">🚶 집 → 미토역 도보 약 ${r.duration_min}분 (${escapeHtml(distText)})</span>
        <span class="walk-route-sub">${escapeHtml(basisText)}${escapeHtml(siteWalk)}</span>
      </div>
      <div class="walk-route-actions">
        <button type="button" class="btn btn-outline btn-sm" id="btn-fit-walk-route">경로 전체 보기</button>
        <a href="${escapeHtml(walkDirUrl)}" target="_blank" rel="noopener" class="btn btn-station btn-sm">구글 도보 길찾기 ↗</a>
      </div>
    `;
  }

  function updateDetailWalkRouteCard(b) {
    const card = document.getElementById("detail-walk-route");
    if (!card || !b) return;
    card.innerHTML = buildWalkRouteCardHtml(b);
    document.getElementById("btn-fit-walk-route")?.addEventListener("click", () => {
      fitMapToActiveRoute();
    });
  }

  async function fetchWalkRoute(building) {
    const cacheKey = `${building.building_id}:${building.lat.toFixed(5)},${building.lng.toFixed(5)}`;
    if (routeCache.has(cacheKey)) {
      return routeCache.get(cacheKey);
    }

    const fallbackRoute = () => {
      const direct = haversineMeters(building.lat, building.lng, state.station.lat, state.station.lng);
      const estDist = Math.round(direct * 1.25);
      const estMin = Math.max(1, Math.ceil(estDist / 80));
      return {
        distance_m: estDist,
        duration_min: estMin,
        geometry: {
          type: "LineString",
          coordinates: [
            [building.lng, building.lat],
            [state.station.lng, state.station.lat],
          ],
        },
        isFallback: true,
      };
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${building.lng},${building.lat};${state.station.lng},${state.station.lat}?overview=full&geometries=geojson`;
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const route = data && data.routes && data.routes[0];
      if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) {
        throw new Error("Invalid route response");
      }
      const result = {
        distance_m: Math.round(route.distance),
        duration_min: Math.max(1, Math.round(route.duration / 60)),
        geometry: route.geometry,
        isFallback: false,
      };
      routeCache.set(cacheKey, result);
      return result;
    } catch {
      const fb = fallbackRoute();
      routeCache.set(cacheKey, fb);
      return fb;
    } finally {
      clearTimeout(timer);
    }
  }

  function renderWalkRouteOnMap(route) {
    if (!map || !map.getSource("walk-route") || !route || !route.geometry) return;
    map.getSource("walk-route").setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { isFallback: !!route.isFallback },
          geometry: route.geometry,
        },
      ],
    });

    if (map.getSource("walk-route-badge")) {
      const coords = route.geometry.coordinates || [];
      if (coords.length >= 2) {
        const mid =
          coords.length === 2
            ? [(coords[0][0] + coords[1][0]) / 2, (coords[0][1] + coords[1][1]) / 2]
            : coords[Math.floor(coords.length / 2)];
        const distText = formatRouteDistance(route.distance_m);
        const label = route.isFallback
          ? `도보 약 ${route.duration_min}분 (추정)`
          : `도보 약 ${route.duration_min}분 · ${distText}`;
        map.getSource("walk-route-badge").setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { label },
              geometry: { type: "Point", coordinates: mid },
            },
          ],
        });
      } else {
        map.getSource("walk-route-badge").setData({ type: "FeatureCollection", features: [] });
      }
    }
  }

  function clearWalkRoute() {
    state.activeRoute = null;
    if (map && map.getSource("walk-route")) {
      map.getSource("walk-route").setData({
        type: "FeatureCollection",
        features: [],
      });
    }
    if (map && map.getSource("walk-route-badge")) {
      map.getSource("walk-route-badge").setData({
        type: "FeatureCollection",
        features: [],
      });
    }
  }

  function fitMapToActiveRoute() {
    if (!map || !state.activeRoute || !state.activeRoute.geometry) return;
    const coords = state.activeRoute.geometry.coordinates || [];
    if (!coords.length) return;
    const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
    for (const c of coords) bounds.extend(c);
    map.fitBounds(bounds, {
      padding:
        window.innerWidth < 960
          ? { top: 80, left: 40, right: 40, bottom: 320 }
          : { top: 80, left: 400, right: 270, bottom: 90 },
      pitch: 46,
      duration: 750,
    });
  }

  function findNearestInfra(lat, lng, category) {
    let best = null;
    let bestDist = Infinity;
    for (const p of state.infraPois) {
      if (p.category !== category) continue;
      const d = haversineMeters(lat, lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best ? { ...best, dist_m: Math.round(bestDist) } : null;
  }

  function buildDetailInfraHtml(b) {
    if (!state.infraPois.length) return "";
    const mart = findNearestInfra(b.lat, b.lng, "mart");
    const med = findNearestInfra(b.lat, b.lng, "medical");
    if (!mart && !med) return "";
    const parts = [];
    if (mart) {
      parts.push(`<span class="detail-infra-item">🛒 마트: <strong>${escapeHtml(mart.name)}</strong> (${escapeHtml(formatRouteDistance(mart.dist_m))})</span>`);
    }
    if (med) {
      parts.push(`<span class="detail-infra-item">🏥 병원·약국: <strong>${escapeHtml(med.name)}</strong> (${escapeHtml(formatRouteDistance(med.dist_m))})</span>`);
    }
    return `<div class="detail-infra-strip">${parts.join("")}</div>`;
  }

  function buildInfraGeoJSON() {
    const features = [];
    for (const p of state.infraPois) {
      if (!state.infraVisible[p.category]) continue;
      const meta = INFRA_META[p.category] || { label: p.category_label || "인프라", emoji: "📍", color: "#0f766e" };
      features.push({
        type: "Feature",
        properties: {
          id: p.id,
          name: p.name,
          label: `${meta.emoji} ${p.name}`,
          category: p.category,
          category_label: p.category_label || meta.label,
          sub_type: p.sub_type || "",
          color: meta.color,
          distance_to_mito_m: p.distance_to_mito_m || 0,
        },
        geometry: {
          type: "Point",
          coordinates: [p.lng, p.lat],
        },
      });
    }
    return { type: "FeatureCollection", features };
  }

  function updateInfraLayer() {
    if (!map || !map.getSource("mito-infra")) return;
    map.getSource("mito-infra").setData(buildInfraGeoJSON());
  }

  function openInfraPopup(lngLat, props) {
    if (!map || typeof maplibregl === "undefined") return;
    if (infraPopup) {
      infraPopup.remove();
      infraPopup = null;
    }
    const meta = INFRA_META[props.category] || { label: "인프라", emoji: "📍", color: "#0f766e" };
    const distM = Number(props.distance_to_mito_m) || 0;
    const gUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${props.name} ${lngLat[1]},${lngLat[0]}`)}`;
    const html = `
      <div class="infra-popup">
        <span class="infra-popup-badge" style="background:${escapeHtml(meta.color)};">${escapeHtml(meta.emoji)} ${escapeHtml(props.category_label || meta.label)}</span>
        <h4 class="infra-popup-name">${escapeHtml(props.name)}</h4>
        <span class="infra-popup-meta">미토역 직선 ${escapeHtml(formatRouteDistance(distM))}</span>
        <a href="${escapeHtml(gUrl)}" target="_blank" rel="noopener" class="infra-popup-link">구글 지도 보기 ↗</a>
      </div>
    `;
    infraPopup = new maplibregl.Popup({ closeButton: true, offset: 12, maxWidth: "240px" })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(map);
  }

  function renderDetailPanel(buildingId, roomId) {
    const panel = document.getElementById("detail-panel");
    const content = document.getElementById("detail-content");
    if (!panel || !content) return;

    const b = getAllBuildings().find((x) => x.building_id === buildingId);
    if (!b) {
      panel.hidden = true;
      return;
    }
    const rooms = b.rooms && b.rooms.length ? b.rooms : [b];
    const room = rooms.find((r) => r.id === roomId) || rooms[0];
    const isFav = state.user.favorites.includes(b.building_id);
    const note = state.user.propertyNotes[b.building_id] || "";
    const areaSqm = room.area_sqm ?? b.min_area_sqm;
    const pyeong = areaSqm ? (Number(areaSqm) / 3.3058).toFixed(1) : "";
    const googleMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.lat},${b.lng}`)}`;
    const imgUrl = room.image_url || b.image_url || "";

    content.innerHTML = `
      <div class="detail-hero">
        ${
          imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(b.building_name)} 외관" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
               <div class="hero-placeholder" style="display:none;"><span style="font-size:28px;">🏢</span><span>대표 이미지를 불러올 수 없습니다</span></div>`
            : `<div class="hero-placeholder"><span style="font-size:28px;">🏢</span><span>${b.is_custom ? "직접 추가한 매물" : "등록된 이미지 없음"}</span></div>`
        }
        <button type="button" class="hero-fav ${isFav ? "is-fav" : ""}" id="detail-fav-btn" aria-label="찜 토글">${isFav ? "★" : "☆"}</button>
        <button type="button" class="hero-close" id="detail-close-btn" aria-label="상세 닫기">✕</button>
      </div>
      <div class="detail-body">
        <div>
          <h3 class="detail-title">${escapeHtml(b.building_name)}${room.room_number ? ` ${escapeHtml(room.room_number)}호` : ""}</h3>
          <p class="detail-addr">${escapeHtml(b.address || `${b.lat.toFixed(5)}, ${b.lng.toFixed(5)}`)}</p>
        </div>

        ${
          rooms.length > 1
            ? `<div class="room-tabs" role="tablist" aria-label="호실 선택">
                ${rooms
                  .map((r) => {
                    const srcPrefix = rooms.some((x) => x.source !== rooms[0].source)
                      ? `[${r.source === "suumo" ? "SUUMO" : "향릉"}] `
                      : "";
                    return `<button type="button" class="room-tab ${r.id === room.id ? "is-active" : ""}" data-room-id="${escapeHtml(r.id)}">${escapeHtml(srcPrefix)}${escapeHtml(r.room_number ? `${r.room_number}` : r.layout)} · ${escapeHtml(r.layout || "")} (${escapeHtml(formatMan(r.rent_man))})</button>`;
                  })
                  .join("")}
               </div>`
            : ""
        }

        <div class="price-highlight">
          <strong>${escapeHtml(formatMan(room.rent_man ?? b.min_rent_man))}</strong>
          <span>관리비 ${escapeHtml(formatYen(room.management_fee_yen))} · 총 ${escapeHtml(formatYen(room.total_monthly_yen || Math.round((b.min_rent_man || 0) * 10000)))}</span>
        </div>

        <div class="walk-route-card" id="detail-walk-route">
          ${buildWalkRouteCardHtml(b)}
        </div>

        ${buildDetailInfraHtml(b)}

        <div class="spec-grid">
          <div class="spec-item">
            <span class="spec-label">방 구조(간도리) / 면적</span>
            <span class="spec-value">${escapeHtml(room.layout ? formatLayoutLabel(room.layout) : (b.layouts || []).map(formatLayoutLabel).join(", ") || "미상")}${areaSqm ? `<br/>${escapeHtml(areaSqm)}㎡ (${pyeong}평)` : ""}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">교통 / 거리</span>
            <span class="spec-value">${room.walk_minutes ? `도보 ${room.walk_minutes}분` : `직선 ${Math.round(b.distance_to_mito_m || 0)}m`}${room.access ? `<br/><span style="font-size:10.5px;font-weight:400;color:#475569;">${escapeHtml(room.access.split(" / ")[0])}</span>` : ""}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">시키킨 / 레이킨</span>
            <span class="spec-value">${escapeHtml(room.deposit || "−")} / ${escapeHtml(room.key_money || "−")}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">주차장</span>
            <span class="spec-value">${escapeHtml(room.parking || "−")}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">구조 / 추정 높이</span>
            <span class="spec-value">${escapeHtml(room.structure || b.structure || `${b.estimated_floors || 2}층`)} (${b.estimated_height_m || 9}m)</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">준공 / 향 / 입주</span>
            <span class="spec-value">${escapeHtml(formatBuiltYearLabel(room.built_date || b.built_date) || "−")} · ${escapeHtml(room.direction || "−")}</span>
          </div>
        </div>

        ${
          room.move_in
            ? `<div class="muted" style="font-size:12px;">입주 가능 시기: <strong>${escapeHtml(room.move_in)}</strong></div>`
            : ""
        }

        ${
          (room.amenity_tags || b.amenity_tags || []).length
            ? `<div class="card-tags">${(room.amenity_tags || b.amenity_tags).map((t) => `<span class="mini-badge">${escapeHtml(t)}</span>`).join("")}</div>`
            : ""
        }

        <div class="detail-actions">
          ${
            window.MitoRoom3D && window.MitoRoom3D.hasModel(b.building_id)
              ? `<button type="button" class="btn btn-room3d btn-sm" id="detail-open-room3d">🏠 3D 공간</button>`
              : ""
          }
          ${
            room.url || b.url
              ? `<a href="${escapeHtml(room.url || b.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">${escapeHtml(room.source_label || "공식")} 상세보기 ↗</a>`
              : `<span class="btn btn-outline btn-sm" style="opacity:.6;cursor:default;">공식 링크 없음</span>`
          }
          <a href="${escapeHtml(googleMapUrl)}" target="_blank" rel="noopener" class="btn btn-station btn-sm">구글 지도 보기 ↗</a>
        </div>

        <div class="note-box">
          <label for="detail-note-input">내 메모 (자동 저장)</label>
          <textarea id="detail-note-input" class="textarea" rows="2" placeholder="예: 배우자랑 내견 후보, 남쪽 출구라 조용함">${escapeHtml(note)}</textarea>
        </div>

        ${
          b.is_custom
            ? `<button type="button" class="btn btn-danger-outline btn-sm" id="detail-delete-custom">직접 추가한 매물 삭제</button>`
            : ""
        }
      </div>
    `;

    panel.hidden = false;

    document.getElementById("detail-close-btn")?.addEventListener("click", closeDetailPanel);
    document.getElementById("detail-open-room3d")?.addEventListener("click", () => {
      window.MitoRoom3D?.open(b.building_id);
    });
    document.getElementById("detail-fav-btn")?.addEventListener("click", () => toggleFavorite(b.building_id));
    document.getElementById("btn-fit-walk-route")?.addEventListener("click", () => fitMapToActiveRoute());
    document.getElementById("detail-note-input")?.addEventListener("input", (e) => {
      state.user.propertyNotes[b.building_id] = e.target.value;
      saveUserState();
    });
    document.getElementById("detail-delete-custom")?.addEventListener("click", () => {
      state.user.customBuildings = state.user.customBuildings.filter((x) => x.building_id !== b.building_id);
      state.user.favorites = state.user.favorites.filter((id) => id !== b.building_id);
      delete state.user.propertyNotes[b.building_id];
      saveUserState();
      closeDetailPanel();
      applyFilters();
      showToast("추가한 매물을 삭제했습니다.");
    });

    content.querySelectorAll(".room-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedRoomId = btn.dataset.roomId;
        renderDetailPanel(b.building_id, state.selectedRoomId);
      });
    });
  }

  // 3D Map Setup
  function buildStationGeoJSON() {
    const s = state.station;
    return {
      type: "FeatureCollection",
      features: [
        // JR 미토역 중앙 플랫폼/본체
        {
          type: "Feature",
          properties: { name: "JR 미토역 본관", height: 18, color: "#1d4ed8" },
          geometry: createRectPolygon(s.lng, s.lat, 115, 24),
        },
        // 북쪽 EXCEL 본관 영역
        {
          type: "Feature",
          properties: { name: "EXCEL 북관", height: 28, color: "#1e40af" },
          geometry: createRectPolygon(s.lng - 0.0005, s.lat + 0.00045, 72, 18),
        },
        // 남쪽 EXCEL 남관 영역
        {
          type: "Feature",
          properties: { name: "EXCEL 남관", height: 26, color: "#2563eb" },
          geometry: createRectPolygon(s.lng + 0.0002, s.lat - 0.00042, 56, 17),
        },
      ],
    };
  }

  function buildWalkRingsGeoJSON() {
    const s = state.station;
    const rings = [
      { dist: 400, label: "도보 5분 (400m)" },
      { dist: 800, label: "도보 10분 (800m)" },
      { dist: 1200, label: "도보 15분 (1.2km)" },
    ];
    const features = [];
    for (const r of rings) {
      features.push({
        type: "Feature",
        properties: { dist: r.dist, label: r.label },
        geometry: createCirclePolygon(s.lng, s.lat, r.dist, 72),
      });
      const labelPos = meterOffsetToLngLat(s.lng, s.lat, 0, -r.dist);
      features.push({
        type: "Feature",
        properties: { label: r.label, isLabel: true },
        geometry: { type: "Point", coordinates: labelPos },
      });
    }
    return { type: "FeatureCollection", features };
  }

  function buildPropertyFeatures() {
    const favSet = new Set(state.user.favorites);
    const features = [];
    for (const b of state.filteredBuildings) {
      const isFav = favSet.has(b.building_id);
      const isSelected = state.selectedBuildingId === b.building_id;
      // 찜하거나 현재 선택 중인 매물만 단일 3D 강조 레이어에 표시
      if (!isFav && !isSelected) continue;

      const cached = snappedGeomCache.get(b.building_id);
      const baseTileH = cached && cached.tileHeight ? Number(cached.tileHeight) : 0;
      const estH = b.estimated_height_m || Math.max(7.5, (b.estimated_floors || 2) * 3.3);
      const baseH = Math.max(baseTileH, estH);

      let status = "fav";
      let height = baseH + 1.5;
      if (isFav && isSelected) {
        status = "fav_selected";
        height = baseH + 3.0;
      } else if (isSelected) {
        status = "selected";
        height = baseH + 3.0;
      }

      const geom = cached && cached.geometry
        ? cached.geometry
        : createRectPolygon(b.lng, b.lat, 6.5, 6.5);

      features.push({
        type: "Feature",
        id: b.building_id,
        properties: {
          building_id: b.building_id,
          building_name: b.building_name,
          height,
          base: 0,
          status,
        },
        geometry: geom,
      });
    }
    return features;
  }

  function updateMapBuildings() {
    if (!map || !map.getSource("property-buildings")) return;
    map.getSource("property-buildings").setData({
      type: "FeatureCollection",
      features: buildPropertyFeatures(),
    });
    renderPriceMarkers();
  }

  // WebGL 캔버스와 0프레임 오차로 일체화되는 9-slice 둥근 알약 배지 이미지 생성
  function createPillBadgeImage(fill, stroke, strokeWidth = 3) {
    const w = 64;
    const h = 40;
    const r = 16;
    const pad = strokeWidth;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const x0 = pad, y0 = pad, x1 = w - pad, y1 = h - pad;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x1 - r, y0);
    ctx.quadraticCurveTo(x1, y0, x1, y0 + r);
    ctx.lineTo(x1, y1 - r);
    ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
    ctx.lineTo(x0 + r, y1);
    ctx.quadraticCurveTo(x0, y1, x0, y1 - r);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    return ctx.getImageData(0, 0, w, h);
  }

  function registerMapBadgeImages(mapInstance) {
    const specs = [
      ["pill-default", "#ffffff", "#94a3b8", 3],
      ["pill-fav", "#ef4444", "#ffffff", 4],
      ["pill-selected", "#f97316", "#ffffff", 4],
      ["pill-fav-selected", "#be123c", "#ffffff", 4],
      ["pill-station", "#1d4ed8", "#ffffff", 4],
      ["pill-route", "#1e3a8a", "#ffffff", 4],
    ];
    for (const [name, fill, stroke, sw] of specs) {
      if (mapInstance.hasImage(name)) continue;
      mapInstance.addImage(name, createPillBadgeImage(fill, stroke, sw), {
        pixelRatio: 2,
        stretchX: [[18, 46]],
        stretchY: [[14, 26]],
        content: [14, 8, 50, 32],
      });
    }
  }

  function buildPricePointsGeoJSON() {
    const favSet = new Set(state.user.favorites);
    const features = [];
    for (const b of state.filteredBuildings) {
      const isFav = favSet.has(b.building_id);
      const isSelected = state.selectedBuildingId === b.building_id;
      let status = "default";
      let icon = "pill-default";
      let sortKey = 2;
      if (isFav && isSelected) {
        status = "fav_selected";
        icon = "pill-fav-selected";
        sortKey = 0;
      } else if (isSelected) {
        status = "selected";
        icon = "pill-selected";
        sortKey = 0;
      } else if (isFav) {
        status = "fav";
        icon = "pill-fav";
        sortKey = 1;
      }
      features.push({
        type: "Feature",
        properties: {
          building_id: b.building_id,
          building_name: b.building_name,
          status,
          icon,
          label: `${isFav ? "★ " : ""}${formatMan(b.min_rent_man)}`,
          sortKey,
        },
        geometry: {
          type: "Point",
          coordinates: [b.lng, b.lat],
        },
      });
    }
    return { type: "FeatureCollection", features };
  }

  function renderPriceMarkers() {
    if (!map || !map.getSource("property-price-points")) return;
    map.getSource("property-price-points").setData(buildPricePointsGeoJSON());
  }

  function snapPropertiesToRealFootprints() {
    if (!map || !map.isStyleLoaded()) return;
    let footprints = [];
    try {
      footprints = map.queryRenderedFeatures({
        layers: map.getLayer("base-buildings-3d") ? ["base-buildings-3d"] : undefined,
      });
    } catch {
      return;
    }
    if (!footprints.length) return;

    let changed = false;
    for (const b of getAllBuildings()) {
      const prev = snappedGeomCache.get(b.building_id);
      if (prev && prev.dist === 0) continue;

      let best = prev || null;
      for (const f of footprints) {
        if (!f.geometry || (f.geometry.type !== "Polygon" && f.geometry.type !== "MultiPolygon")) continue;
        const single = extractSingleBuildingPolygon(b.lng, b.lat, f.geometry, 6, 45);
        if (single && (!best || single.dist < best.dist)) {
          const props = f.properties || {};
          const tileHeight = Number(props.render_height ?? props.height) || 0;
          best = { ...single, tileHeight };
          if (single.dist === 0) break;
        }
      }

      if (best && (!prev || best.dist < prev.dist)) {
        snappedGeomCache.set(b.building_id, best);
        changed = true;
      }
    }
    if (changed) {
      updateMapBuildings();
    }
  }

  function initMap() {
    if (typeof maplibregl === "undefined") {
      document.getElementById("map").innerHTML =
        `<div class="empty-state">지도를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</div>`;
      return;
    }

    map = new maplibregl.Map({
      container: "map",
      style: STYLE_URL,
      center: DEFAULT_CAMERA.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      maxPitch: 75,
      antialias: true,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    map.on("load", () => {
      try {
        map.setLight({
          anchor: "viewport",
          color: "#ffffff",
          intensity: 0.55,
          position: [1.5, 200, 35],
        });
      } catch {
        // ignore if light unsupported
      }

      const layers = map.getStyle().layers || [];
      let labelLayerId;
      for (const l of layers) {
        if (l.type === "symbol" && l.layout && l.layout["text-field"]) {
          labelLayerId = l.id;
          break;
        }
      }

      // 1. 일반 주변 건물 3D (깔끔한 화이트)
      if (map.getSource("openmaptiles")) {
        map.addLayer(
          {
            id: "base-buildings-3d",
            source: "openmaptiles",
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 13.5,
            paint: {
              "fill-extrusion-color": [
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "render_height"], ["get", "height"], 8],
                0,
                "#eef2f6",
                15,
                "#f8fafc",
                40,
                "#ffffff",
              ],
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 8],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
              "fill-extrusion-opacity": 0.92,
            },
          },
          labelLayerId
        );
      }

      // 2. 도보 반경 링
      map.addSource("walk-rings", {
        type: "geojson",
        data: buildWalkRingsGeoJSON(),
      });
      map.addLayer({
        id: "walk-rings-line",
        type: "line",
        source: "walk-rings",
        filter: ["!=", ["get", "isLabel"], true],
        paint: {
          "line-color": "#1d4ed8",
          "line-width": 1.6,
          "line-dasharray": [4, 3],
          "line-opacity": 0.45,
        },
      });
      map.addLayer({
        id: "walk-rings-label",
        type: "symbol",
        source: "walk-rings",
        filter: ["==", ["get", "isLabel"], true],
        layout: {
          "text-field": ["get", "label"],
          "text-size": 11,
          "text-offset": [0, 0.3],
        },
        paint: {
          "text-color": "#1e40af",
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.5,
        },
      });

      // 3. 미토역 3D 강조 (로얄 블루)
      map.addSource("mito-station-geo", {
        type: "geojson",
        data: buildStationGeoJSON(),
      });
      map.addLayer({
        id: "mito-station-3d",
        type: "fill-extrusion",
        source: "mito-station-geo",
        paint: {
          "fill-extrusion-color": ["get", "color"],
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.94,
        },
      });

      // 3-2. 집 → 미토역 도보 경로 레이어
      map.addSource("walk-route", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [],
        },
      });
      map.addLayer({
        id: "walk-route-casing",
        type: "line",
        source: "walk-route",
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#ffffff",
          "line-width": 7.5,
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "walk-route-line",
        type: "line",
        source: "walk-route",
        filter: ["!=", ["get", "isFallback"], true],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#2563eb",
          "line-width": 4.2,
          "line-opacity": 0.96,
        },
      });
      map.addLayer({
        id: "walk-route-line-fallback",
        type: "line",
        source: "walk-route",
        filter: ["==", ["get", "isFallback"], true],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#6366f1",
          "line-width": 4.0,
          "line-dasharray": [2.2, 2],
          "line-opacity": 0.92,
        },
      });

      // 3-3. 미토역 주변 생활 인프라 POI 레이어 (비충돌 4색: 틸·퍼플·그린·브라운)
      map.addSource("mito-infra", {
        type: "geojson",
        data: buildInfraGeoJSON(),
      });
      map.addLayer({
        id: "mito-infra-circle",
        type: "circle",
        source: "mito-infra",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 5.5, 16, 8.5],
          "circle-color": [
            "match",
            ["get", "category"],
            "mart",
            "#0f766e",
            "medical",
            "#7c3aed",
            "park",
            "#15803d",
            "public",
            "#78350f",
            "#0f766e",
          ],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
          "circle-opacity": 0.94,
        },
      });
      map.addLayer({
        id: "mito-infra-label",
        type: "symbol",
        source: "mito-infra",
        minzoom: 14.0,
        layout: {
          "text-field": ["get", "label"],
          "text-size": 10.5,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-allow-overlap": false,
          "text-max-width": 9,
        },
        paint: {
          "text-color": [
            "match",
            ["get", "category"],
            "mart",
            "#0f766e",
            "medical",
            "#6d28d9",
            "park",
            "#15803d",
            "public",
            "#78350f",
            "#0f766e",
          ],
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.6,
        },
      });

      // 4. 부동산 매물 3D 강조 (찜하거나 선택 중인 단일 매물 1채만 표시)
      map.addSource("property-buildings", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: buildPropertyFeatures(),
        },
      });
      map.addLayer({
        id: "property-buildings-3d",
        type: "fill-extrusion",
        source: "property-buildings",
        paint: {
          "fill-extrusion-color": [
            "match",
            ["get", "status"],
            "fav_selected",
            "#be123c",
            "fav",
            "#ef4444",
            "selected",
            "#f97316",
            "#f97316",
          ],
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.96,
        },
      });

      // 4-2. WebGL 네이티브 알약 배지 이미지 등록 및 0프레임 일체형 symbol 레이어
      registerMapBadgeImages(map);

      // 도보 경로 소요 시간 말풍선 (WebGL 네이티브)
      map.addSource("walk-route-badge", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "walk-route-badge-label",
        type: "symbol",
        source: "walk-route-badge",
        layout: {
          "icon-image": "pill-route",
          "icon-text-fit": "both",
          "icon-text-fit-padding": [4, 8, 4, 8],
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
          "icon-allow-overlap": true,
          "text-allow-overlap": true,
          "symbol-z-order": "source",
        },
        paint: {
          "text-color": "#ffffff",
        },
      });

      // 미토역 라벨 (WebGL 네이티브)
      map.addSource("mito-station-point", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { label: "JR 미토역 水戸駅" },
              geometry: { type: "Point", coordinates: [state.station.lng, state.station.lat] },
            },
          ],
        },
      });
      map.addLayer({
        id: "mito-station-label",
        type: "symbol",
        source: "mito-station-point",
        layout: {
          "icon-image": "pill-station",
          "icon-text-fit": "both",
          "icon-text-fit-padding": [5, 9, 5, 9],
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11.5,
          "icon-allow-overlap": true,
          "text-allow-overlap": true,
          "text-offset": [0, -0.4],
          "icon-offset": [0, -0.4],
        },
        paint: {
          "text-color": "#ffffff",
        },
      });
      map.on("click", "mito-station-label", (e) => {
        if (state.pickMode) return;
        e.originalEvent?.stopPropagation?.();
        map.flyTo({ center: [state.station.lng, state.station.lat], zoom: 16, pitch: 55, bearing: -18 });
      });
      map.on("mouseenter", "mito-station-label", () => {
        if (!state.pickMode) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "mito-station-label", () => {
        if (!state.pickMode) map.getCanvas().style.cursor = "";
      });

      // 가격표 푯말 (WebGL 네이티브 - 지도 캔버스와 한 몸처럼 이동, 일반 매물 자동 겹침 방지)
      map.addSource("property-price-points", {
        type: "geojson",
        data: buildPricePointsGeoJSON(),
      });
      map.addLayer({
        id: "property-price-labels",
        type: "symbol",
        source: "property-price-points",
        filter: ["==", ["get", "status"], "default"],
        layout: {
          visibility: state.showBadges ? "visible" : "none",
          "icon-image": "pill-default",
          "icon-text-fit": "both",
          "icon-text-fit-padding": [3, 6, 3, 6],
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 10.5,
          "icon-allow-overlap": false,
          "text-allow-overlap": false,
          "icon-padding": 3,
          "text-padding": 3,
          "symbol-sort-key": ["get", "sortKey"],
        },
        paint: {
          "text-color": "#1e293b",
        },
      });
      map.addLayer({
        id: "property-price-labels-priority",
        type: "symbol",
        source: "property-price-points",
        filter: ["!=", ["get", "status"], "default"],
        layout: {
          visibility: state.showBadges ? "visible" : "none",
          "icon-image": ["get", "icon"],
          "icon-text-fit": "both",
          "icon-text-fit-padding": [4, 7, 4, 7],
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11.5,
          "icon-allow-overlap": true,
          "text-allow-overlap": true,
          "symbol-sort-key": ["get", "sortKey"],
        },
        paint: {
          "text-color": "#ffffff",
        },
      });
      ["property-price-labels", "property-price-labels-priority"].forEach((layerId) => {
        map.on("click", layerId, (e) => {
          if (state.pickMode) return;
          const feat = e.features && e.features[0];
          if (!feat || !feat.properties || !feat.properties.building_id) return;
          e.originalEvent?.stopPropagation?.();
          selectBuilding(feat.properties.building_id, true);
        });
        map.on("mouseenter", layerId, () => {
          if (!state.pickMode) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layerId, () => {
          if (!state.pickMode) map.getCanvas().style.cursor = "";
        });
      });

      // 인프라 POI 클릭 팝업
      ["mito-infra-circle", "mito-infra-label"].forEach((layerId) => {
        map.on("click", layerId, (e) => {
          if (state.pickMode) return;
          const feat = e.features && e.features[0];
          if (!feat || !feat.properties) return;
          e.originalEvent?.stopPropagation?.();
          const coords = feat.geometry && feat.geometry.coordinates ? feat.geometry.coordinates : [e.lngLat.lng, e.lngLat.lat];
          openInfraPopup(coords, feat.properties);
        });
        map.on("mouseenter", layerId, () => {
          if (!state.pickMode) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layerId, () => {
          if (!state.pickMode) map.getCanvas().style.cursor = "";
        });
      });

      // 건물 클릭 인터랙션
      map.on("click", "property-buildings-3d", (e) => {
        if (state.pickMode) return;
        const feat = e.features && e.features[0];
        if (feat && feat.properties && feat.properties.building_id) {
          selectBuilding(feat.properties.building_id, true);
        }
      });
      map.on("mouseenter", "property-buildings-3d", () => {
        if (!state.pickMode) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "property-buildings-3d", () => {
        if (!state.pickMode) map.getCanvas().style.cursor = "";
      });

      // 좌표 찍기 모드
      map.on("click", (e) => {
        if (!state.pickMode) return;
        const latInput = document.getElementById("custom-lat");
        const lngInput = document.getElementById("custom-lng");
        if (latInput) latInput.value = e.lngLat.lat.toFixed(6);
        if (lngInput) lngInput.value = e.lngLat.lng.toFixed(6);
        setPickMode(false);
        const dlg = document.getElementById("add-property-dialog");
        if (dlg && !dlg.open) dlg.showModal();
        showToast("지도에서 위치를 선택했습니다.");
      });

      renderPriceMarkers();
      setTimeout(snapPropertiesToRealFootprints, 900);
    });

    map.on("idle", snapPropertiesToRealFootprints);

    // 시야 슬라이더 동기화
    map.on("move", () => {
      if (cameraSyncLock) return;
      syncCameraSlidersFromMap();
    });
  }

  function syncCameraSlidersFromMap() {
    if (!map) return;
    const p = Math.round(map.getPitch());
    const b = Math.round(map.getBearing());
    const sp = document.getElementById("slider-pitch");
    const sb = document.getElementById("slider-bearing");
    const op = document.getElementById("output-pitch");
    const ob = document.getElementById("output-bearing");
    if (sp) sp.value = String(p);
    if (op) op.textContent = `${p}°`;
    if (sb) sb.value = String(b);
    if (ob) ob.textContent = `${b}°`;
  }

  function setPickMode(active) {
    state.pickMode = active;
    const banner = document.getElementById("pick-banner");
    if (banner) banner.hidden = !active;
    if (map) {
      map.getCanvas().style.cursor = active ? "crosshair" : "";
    }
  }

  function applyCameraPreset(preset) {
    if (!map) return;
    const st = [state.station.lng, state.station.lat];
    const presets = {
      "2d": { pitch: 0, bearing: 0, zoom: 14.8, center: st },
      "3d": { pitch: 52, bearing: -18, zoom: 15.2, center: st },
      north: { pitch: 58, bearing: 180, zoom: 15.4, center: [st[0], st[1] + 0.0022] },
      south: { pitch: 58, bearing: 0, zoom: 15.4, center: [st[0], st[1] - 0.0022] },
      station: { pitch: 54, bearing: -18, zoom: 16.0, center: st },
    };
    const cfg = presets[preset];
    if (cfg) {
      map.easeTo({ ...cfg, duration: 700 });
    }
  }

  function setRingsVisibility(visible) {
    state.showRings = visible;
    const btn = document.getElementById("btn-toggle-rings");
    if (btn) {
      btn.classList.toggle("is-on", visible);
      btn.setAttribute("aria-pressed", String(visible));
    }
    if (map) {
      const v = visible ? "visible" : "none";
      if (map.getLayer("walk-rings-line")) map.setLayoutProperty("walk-rings-line", "visibility", v);
      if (map.getLayer("walk-rings-label")) map.setLayoutProperty("walk-rings-label", "visibility", v);
    }
  }

  function setBadgesVisibility(visible) {
    state.showBadges = visible;
    const btn = document.getElementById("btn-toggle-badges");
    if (btn) {
      btn.classList.toggle("is-on", visible);
      btn.setAttribute("aria-pressed", String(visible));
    }
    if (map) {
      const v = visible ? "visible" : "none";
      if (map.getLayer("property-price-labels")) map.setLayoutProperty("property-price-labels", "visibility", v);
      if (map.getLayer("property-price-labels-priority")) map.setLayoutProperty("property-price-labels-priority", "visibility", v);
    }
  }

  // Relocation Prep Checklist
  function getAllTasks() {
    return [...DEFAULT_TASKS, ...state.user.customTasks];
  }

  function calcDdayText(dateStr) {
    if (!dateStr) return "미정";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${dateStr}T00:00:00`);
    const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
    if (Number.isNaN(diffDays)) return "미정";
    if (diffDays > 0) return `D-${diffDays}`;
    if (diffDays === 0) return "D-DAY";
    return `D+${Math.abs(diffDays)}`;
  }

  function updateDday() {
    const badge = document.getElementById("dday-badge");
    const input = document.getElementById("target-date-input");
    if (badge && input) {
      input.value = state.user.targetDate || "2027-04-01";
      badge.textContent = calcDdayText(input.value);
    }

    const sBadge = document.getElementById("spouse-dday-badge");
    const sInput = document.getElementById("spouse-date-input");
    const clearBtn = document.getElementById("btn-clear-spouse-date");
    const sDate = state.user.spouseTargetDate || "";
    if (sInput) sInput.value = sDate;
    if (sBadge) {
      const txt = calcDdayText(sDate);
      sBadge.textContent = txt === "미정" ? "배우자 합류 미정" : `배우자 합류 ${txt}`;
      sBadge.classList.toggle("dday-badge-tbd", txt === "미정");
    }
    if (clearBtn) clearBtn.hidden = !sDate;
  }

  function getSourceBadgeClass(source) {
    if (source === "회사자료 25.08") return "badge-source-company";
    if (source === "확인 필요") return "badge-source-check";
    if (source === "생활 팁") return "badge-source-tip";
    return "";
  }

  function renderPrepChecklist() {
    updateDday();
    const allTasks = getAllTasks();
    const doneCount = allTasks.filter((t) => state.user.checkedTasks[t.id]).length;
    const pct = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;

    const progText = document.getElementById("prep-progress-text");
    const progFill = document.getElementById("prep-progress-fill");
    const progBar = document.getElementById("prep-progress-bar");
    if (progText) progText.textContent = `${doneCount} / ${allTasks.length} (${pct}%)`;
    if (progFill) progFill.style.width = `${pct}%`;
    if (progBar) progBar.setAttribute("aria-valuenow", String(pct));

    const miniGrid = document.getElementById("phase-mini-grid");
    if (miniGrid) {
      miniGrid.innerHTML = TRACKS.map((tr) => {
        const tTasks = allTasks.filter((t) => (t.track || inferTrackFromPhase(t.phase)) === tr.id);
        const tDone = tTasks.filter((t) => state.user.checkedTasks[t.id]).length;
        return `
          <div class="phase-mini-card phase-mini-track-${escapeHtml(tr.id)}">
            <strong>${escapeHtml(tr.title)}</strong>
            <span>${tDone} / ${tTasks.length}</span>
          </div>
        `;
      }).join("");
    }

    const container = document.getElementById("prep-phases");
    if (!container) return;

    const visibleTasks = allTasks.filter((t) => {
      const tr = t.track || inferTrackFromPhase(t.phase);
      if (state.prepFilters.track !== "ALL" && tr !== state.prepFilters.track) return false;
      if (state.prepFilters.source !== "ALL" && t.source !== state.prepFilters.source) return false;
      if (state.prepFilters.category !== "ALL" && t.category !== state.prepFilters.category) return false;
      if (state.prepFilters.owner !== "ALL" && t.owner !== state.prepFilters.owner) return false;
      if (state.prepFilters.onlyUndone && state.user.checkedTasks[t.id]) return false;
      return true;
    });

    const spouseDateLabel = state.user.spouseTargetDate ? state.user.spouseTargetDate : "미정";
    const tracksHtml = TRACKS.map((tr) => {
      const trackPhases = PHASES.filter((ph) => ph.track === tr.id);
      const trackTasks = visibleTasks.filter((t) => (t.track || inferTrackFromPhase(t.phase)) === tr.id);
      if (trackTasks.length === 0) return "";
      const trackDone = trackTasks.filter((t) => state.user.checkedTasks[t.id]).length;
      const datePill =
        tr.id === "A"
          ? `<span class="track-date-pill">목표일 ${escapeHtml(state.user.targetDate || "2027-04-01")}</span>`
          : tr.id === "B"
          ? `<span class="track-date-pill ${state.user.spouseTargetDate ? "" : "is-tbd"}">합류일 ${escapeHtml(spouseDateLabel)}</span>`
          : `<span class="track-date-pill is-ref">참고</span>`;

      const phasesHtml = trackPhases.map((ph) => {
        const pTasks = trackTasks.filter((t) => t.phase === ph.id);
        if (pTasks.length === 0) return "";
        const pDone = pTasks.filter((t) => state.user.checkedTasks[t.id]).length;
        const collapsed = !!state.collapsedPhases[ph.id];

        return `
          <section class="phase-section">
            <button type="button" class="phase-header" data-phase-toggle="${ph.id}" aria-expanded="${!collapsed}">
              <div class="phase-title-wrap">
                <h4>${escapeHtml(ph.title)}</h4>
                <p>${escapeHtml(ph.desc)}</p>
              </div>
              <span class="phase-count">${pDone} / ${pTasks.length} ${collapsed ? "▸" : "▾"}</span>
            </button>
            ${
              collapsed
                ? ""
                : `<div class="phase-list">
                    ${pTasks
                      .map((t) => {
                        const checked = !!state.user.checkedTasks[t.id];
                        const note = state.user.taskNotes[t.id] || "";
                        const srcCls = getSourceBadgeClass(t.source);
                        return `
                          <div class="task-row ${checked ? "is-done" : ""}">
                            <div class="task-main">
                              <input type="checkbox" class="task-checkbox" data-task-id="${escapeHtml(t.id)}" ${checked ? "checked" : ""} aria-label="${escapeHtml(t.title)}" />
                              <div class="task-content">
                                <div class="task-title">${escapeHtml(t.title)}</div>
                                ${t.tip ? `<div class="task-tip">${escapeHtml(t.tip)}</div>` : ""}
                                <div class="task-badges">
                                  ${t.source ? `<span class="mini-badge ${srcCls}">${escapeHtml(t.source)}</span>` : ""}
                                  <span class="mini-badge badge-cat">${escapeHtml(t.category)}</span>
                                  <span class="mini-badge badge-owner-${escapeHtml(t.owner)}">${escapeHtml(t.owner)}</span>
                                  ${t.is_custom ? `<span class="mini-badge mini-badge-custom">직접 추가</span>` : ""}
                                </div>
                              </div>
                              ${
                                t.is_custom
                                  ? `<button type="button" class="task-delete-btn" data-delete-task="${escapeHtml(t.id)}" aria-label="항목 삭제">🗑</button>`
                                  : ""
                              }
                            </div>
                            <div class="task-note-row">
                              <input type="text" class="task-note-input" data-task-note="${escapeHtml(t.id)}" value="${escapeHtml(note)}" placeholder="메모 남기기 (발급처, 일정, 담당자 등)" />
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
            }
          </section>
        `;
      }).join("");

      return `
        <div class="prep-track-group ${tr.id === "common" ? "prep-track-ref" : ""}">
          <div class="prep-track-header">
            <div class="prep-track-title-wrap">
              <h3>${escapeHtml(tr.title)}</h3>
              <p>${escapeHtml(tr.subtitle)}</p>
            </div>
            <div class="prep-track-meta">
              ${datePill}
              <span class="phase-count">${trackDone} / ${trackTasks.length}</span>
            </div>
          </div>
          <div class="prep-track-phases">${phasesHtml}</div>
        </div>
      `;
    }).join("");

    container.innerHTML = tracksHtml || `<div class="empty-state">조건에 해당하는 준비 항목이 없습니다.</div>`;

    container.querySelectorAll("[data-phase-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.phaseToggle;
        state.collapsedPhases[pid] = !state.collapsedPhases[pid];
        renderPrepChecklist();
      });
    });

    container.querySelectorAll("[data-task-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const tid = cb.dataset.taskId;
        state.user.checkedTasks[tid] = cb.checked;
        saveUserState();
        renderPrepChecklist();
      });
    });

    container.querySelectorAll("[data-task-note]").forEach((inp) => {
      inp.addEventListener("input", () => {
        state.user.taskNotes[inp.dataset.taskNote] = inp.value;
        saveUserState();
      });
    });

    container.querySelectorAll("[data-delete-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.deleteTask;
        state.user.customTasks = state.user.customTasks.filter((x) => x.id !== tid);
        delete state.user.checkedTasks[tid];
        delete state.user.taskNotes[tid];
        saveUserState();
        renderPrepChecklist();
        showToast("항목을 삭제했습니다.");
      });
    });
  }

  // Compare View & Photo Lightbox
  const KO_ADDR_DICT = [
    ["茨城県", "이바라키현 "],
    ["水戸市", "미토시 "],
    ["三の丸", "산노마루 "],
    ["桜川", "사쿠라가와 "],
    ["城南", "조난 "],
    ["中央", "주오 "],
    ["備前町", "비젠초 "],
    ["宮町", "미야마치 "],
    ["南町", "미나미마치 "],
    ["泉町", "이즈미초 "],
    ["千波町", "센바초 "],
    ["柵町", "사쿠마치 "],
    ["白梅", "시라우메 "],
    ["銀杏坂", "이초자카 "],
    ["大町", "오마치 "],
    ["五軒町", "고켄초 "],
    ["梅香", "바이코 "],
    ["紺屋町", "콘야초 "],
    ["柳町", "야나기마치 "],
    ["本町", "혼초 "],
    ["元吉田町", "모토요시다초 "],
    ["笠原町", "카사하라초 "],
    ["見川", "미가와 "],
    ["見和", "미와 "],
    ["赤塚", "아카츠카 "],
    ["根本", "네모토 "],
    ["青柳町", "아오야기초 "],
    ["常磐町", "토키와초 "],
    ["末広町", "스에히로초 "],
    ["栄町", "사카에초 "],
    ["西原", "니시하라 "],
    ["東原", "히가시하라 "],
    ["文京", "분쿄 "],
    ["石川", "이시카와 "],
    ["姫子", "히메코 "],
    ["浜田", "하마다 "],
    ["若宮", "와카미야 "],
    ["城東", "조토 "],
    ["東桜川", "히가시사쿠라가와 "],
    ["吉沼町", "요시누마초 "],
    ["丁目", "초메 "],
  ];

  const HIGHLIGHT_FEATURES = new Set([
    "올전력",
    "오토록",
    "무인택배함",
    "욕실건조기",
    "욕실난방건조기",
    "바닥난방",
    "식기세척기",
    "인터넷무료",
    "반려동물가능",
    "반려동물상담",
    "전용정원",
    "넓은욕실(1평)",
    "분양임대",
    "이중유리",
    "역까지평지",
    "인덕션(IH)",
  ]);

  function translateAddressToKo(addrJa) {
    if (!addrJa) return "미상";
    let s = String(addrJa)
      .replace(/\u3000/g, " ")
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .trim();
    for (const [ja, ko] of KO_ADDR_DICT) {
      s = s.replaceAll(ja, ko);
    }
    s = s.replace(/\s+/g, " ").trim();
    s = s.replace(/(산노마루|사쿠라가와|조난|주오|시라우메|미가와|미와|아카츠카|네모토|니시하라|히가시하라|분쿄|이시카와|히메코|하마다|와카미야|조토|히가시사쿠라가와)\s*(\d+)$/, "$1 $2초메");
    return s;
  }

  async function loadCompareData() {
    let data = null;
    try {
      const resp = await fetch("./secondary_data/mito_compare_details.json", { cache: "no-store" });
      if (resp.ok) data = await resp.json();
    } catch {
      // file:// CORS fallback
    }
    if (!data && window.MITO_COMPARE) data = window.MITO_COMPARE;
    state.compareData = data;
  }

  function buildFallbackCompareItem(b, pinnedSet) {
    const rooms = b.rooms && b.rooms.length ? b.rooms : [b];
    const r = rooms[0];
    const areaSqm = r.area_sqm ?? b.min_area_sqm ?? null;
    const builtYear = parseBuiltYear(r.built_date || b.built_date);
    const age = builtYear ? Math.max(0, 2026 - builtYear) : null;
    const builtKo = builtYear ? `${formatBuiltYearLabel(r.built_date || b.built_date)} (축 ${age}년)` : "미상";
    const imgUrl = r.image_url || b.image_url || "";
    const photos = imgUrl ? [{ url: imgUrl, caption: `${b.building_name} 대표 사진` }] : [];
    const feats = Array.from(new Set([...(r.amenity_tags || []), ...(b.amenity_tags || [])]));
    return {
      building_id: b.building_id,
      building_name: b.building_name,
      building_type: b.building_type || (b.building_types && b.building_types[0]) || "아파토",
      sources: b.sources || [r.source_label || "향릉주판"],
      url: r.url || b.url || "",
      alt_url: "",
      is_pinned: pinnedSet.has(b.building_id),
      rent_man: r.rent_man ?? b.min_rent_man ?? null,
      management_fee_yen: r.management_fee_yen || 0,
      total_monthly_yen: r.total_monthly_yen || Math.round(((r.rent_man ?? b.min_rent_man) || 0) * 10000),
      deposit: r.deposit || "−",
      key_money: r.key_money || "−",
      parking: r.parking || "−",
      address_ja: b.address || "",
      address_ko: translateAddressToKo(b.address || ""),
      walk_text: r.access || b.access || "",
      walk_minutes: r.walk_minutes ?? b.walk_minutes ?? null,
      layout: r.layout || (b.layouts && b.layouts[0]) || "",
      direction: r.direction || "",
      built_date: r.built_date || b.built_date || "",
      built_label_ko: builtKo,
      area_sqm: areaSqm,
      area_pyeong: areaSqm ? Math.round((Number(areaSqm) / 3.3058) * 10) / 10 : null,
      structure: r.structure || b.structure || "",
      note_ja: "",
      features_ko: feats,
      features_ja: [],
      photos,
      photo_count: photos.length,
    };
  }

  function getCompareUnionIds() {
    const pinned = (state.compareData && state.compareData.pinned_building_ids) || [];
    const favs = state.user.favorites || [];
    return Array.from(new Set([...pinned, ...favs]));
  }

  function updateCompareBadge() {
    const el = document.getElementById("nav-compare-count");
    if (el) el.textContent = String(getOrderedCompareIds().length);
  }

  let syncScrollLock = false;

  function getOrderedCompareIds() {
    const pinnedList = (state.compareData && state.compareData.pinned_building_ids) || [];
    const baseItems = (state.compareData && state.compareData.items) || [];
    const baseIds = baseItems.map((x) => x.building_id);
    return Array.from(new Set([...baseIds, ...pinnedList, ...(state.user.favorites || [])]));
  }

  function ensureCompareNumbers(orderedIds, persist = false) {
    if (!state.user.compareNumbers || typeof state.user.compareNumbers !== "object") {
      state.user.compareNumbers = {};
    }
    let maxNo = 0;
    for (const v of Object.values(state.user.compareNumbers)) {
      const n = Number(v);
      if (Number.isInteger(n) && n > maxNo) maxNo = n;
    }
    let changed = false;
    for (const id of orderedIds) {
      if (!state.user.compareNumbers[id]) {
        maxNo += 1;
        state.user.compareNumbers[id] = maxNo;
        changed = true;
      }
    }
    if (changed && persist) saveUserState();
    return changed;
  }

  function getCompareAllCandidates() {
    const pinnedList = (state.compareData && state.compareData.pinned_building_ids) || [];
    const pinnedSet = new Set(pinnedList);
    const favSet = new Set(state.user.favorites || []);
    const orderedIds = getOrderedCompareIds();
    ensureCompareNumbers(orderedIds, false);
    const detailMap = (state.compareData && state.compareData.by_building_id) || {};
    const bMap = new Map(getAllBuildings().map((b) => [b.building_id, b]));
    const list = [];
    for (const id of orderedIds) {
      let item = null;
      if (detailMap[id]) {
        const mapBid = detailMap[id].map_building_id || id;
        item = { ...detailMap[id], map_building_id: mapBid, is_pinned: pinnedSet.has(id), is_fav: favSet.has(mapBid) };
      } else if (bMap.has(id)) {
        item = { ...buildFallbackCompareItem(bMap.get(id), pinnedSet), map_building_id: id, is_fav: favSet.has(id) };
      }
      if (item) {
        item.compareNo = state.user.compareNumbers[id];
        list.push(item);
      }
    }
    list.sort((a, b) => a.compareNo - b.compareNo);
    return list;
  }

  function getComparePoolItems() {
    const all = getCompareAllCandidates();
    if (state.compareFilter === "fav") return all.filter((it) => it.is_fav);
    if (state.compareFilter === "pinned") return all.filter((it) => it.is_pinned);
    return all;
  }

  function getCompareItems() {
    const pool = getComparePoolItems();
    if (state.user.compareSelectedIds === null) return pool;
    const selSet = new Set(state.user.compareSelectedIds);
    return pool.filter((it) => selSet.has(it.building_id));
  }

  function renderComparePicker(pool, selectedItems) {
    const titleEl = document.getElementById("compare-picker-title");
    const listEl = document.getElementById("compare-picker-list");
    if (titleEl) {
      titleEl.textContent = `비교할 매물 선택 (${selectedItems.length} / ${pool.length}곳 선택됨)`;
    }
    if (!listEl) return;
    if (!pool.length) {
      listEl.innerHTML = `<span class="muted" style="font-size:12px;">현재 필터에 해당하는 매물이 없습니다.</span>`;
      return;
    }
    const selSet = new Set(selectedItems.map((it) => it.building_id));
    listEl.innerHTML = pool
      .map((it) => {
        const checked = selSet.has(it.building_id);
        return `
          <label class="compare-pick-item ${checked ? "is-checked" : ""}" title="${escapeHtml(it.building_name)}">
            <input type="checkbox" data-compare-pick="${escapeHtml(it.building_id)}" ${checked ? "checked" : ""} />
            <span class="compare-no-badge">#${it.compareNo}</span>
            <span class="compare-pick-name">${escapeHtml(it.building_name)}</span>
            <span class="compare-pick-rent">${escapeHtml(formatMan(it.rent_man))}</span>
          </label>`;
      })
      .join("");
  }

  function syncCompareTopScrollbar(showBar) {
    const stickyBar = document.getElementById("compare-sticky-scroll");
    const topScroll = document.getElementById("compare-top-scroll");
    const topInner = document.getElementById("compare-top-scroll-inner");
    const tableWrap = document.getElementById("compare-table-wrap");
    if (!stickyBar || !topScroll || !topInner || !tableWrap) return;
    stickyBar.hidden = !showBar;
    if (!showBar) return;
    const table = tableWrap.querySelector(".compare-table");
    const scrollW = table ? table.scrollWidth : tableWrap.scrollWidth;
    topInner.style.width = `${scrollW}px`;
    topScroll.scrollLeft = tableWrap.scrollLeft;
  }

  function renderFeatureTagsHtml(features) {
    if (!features || !features.length) return `<span class="muted">정보 없음</span>`;
    return `<div class="feature-tag-list">${features
      .map((f) => `<span class="feature-tag ${HIGHLIGHT_FEATURES.has(f) ? "feature-tag-highlight" : ""}">${escapeHtml(f)}</span>`)
      .join("")}</div>`;
  }

  function renderCompareView() {
    updateCompareBadge();
    const pool = getComparePoolItems();
    const items = getCompareItems();
    renderComparePicker(pool, items);
    const statsEl = document.getElementById("compare-stats");
    const tableWrap = document.getElementById("compare-table-wrap");
    const cardsWrap = document.getElementById("compare-cards-wrap");
    if (!tableWrap || !cardsWrap) return;

    const totalPhotos = items.reduce((acc, it) => acc + (it.photos ? it.photos.length : 0), 0);
    if (statsEl) {
      statsEl.innerHTML = `
        <span class="compare-stat-pill">선택 ${items.length} / ${pool.length}곳</span>
        <span class="compare-stat-pill">사진 총 ${totalPhotos}장</span>
      `;
    }

    tableWrap.hidden = state.compareMode !== "table";
    cardsWrap.hidden = state.compareMode !== "cards";

    if (items.length === 0) {
      const msg = pool.length === 0
        ? `표시할 비교 매물이 없습니다. 지도에서 매물을 찜(★)하거나 필터를 "전체 비교"로 바꿔 주세요.`
        : `비교할 매물을 위 체크박스에서 1곳 이상 선택해 주세요.`;
      const emptyHtml = `<div class="empty-state">${msg}</div>`;
      tableWrap.innerHTML = emptyHtml;
      cardsWrap.innerHTML = emptyHtml;
      syncCompareTopScrollbar(false);
      return;
    }

    if (state.compareMode === "table") {
      const headCols = items
        .map((it) => {
          const thumb = it.photos && it.photos[0] ? it.photos[0].url : "";
          const mapBid = it.map_building_id || it.building_id;
          const note = state.user.propertyNotes[it.building_id] || state.user.propertyNotes[mapBid] || "";
          return `
            <th class="compare-col-head" scope="col">
              <div class="compare-head-top-row">
                <span class="compare-no-badge">#${it.compareNo}</span>
                <label class="compare-inline-check">
                  <input type="checkbox" data-compare-pick="${escapeHtml(it.building_id)}" checked />
                  <span>비교</span>
                </label>
              </div>
              <button type="button" class="compare-photo-btn" data-open-lightbox="${escapeHtml(it.building_id)}" data-photo-idx="0" aria-label="${escapeHtml(it.building_name)} 사진 모두 보기">
                ${
                  thumb
                    ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(it.building_name)}" loading="lazy" referrerpolicy="no-referrer" />`
                    : `<div class="hero-placeholder"><span>사진 없음</span></div>`
                }
                <span class="compare-photo-count">📷 ${it.photos ? it.photos.length : 0}장 모두 보기</span>
              </button>
              <div class="compare-head-title">${escapeHtml(it.building_name)}</div>
              <div class="compare-head-badges">
                ${it.is_sibling_room ? `<span class="mini-badge mini-badge-room">같은 건물</span>` : ""}
                ${it.is_pinned ? `<span class="mini-badge mini-badge-pinned">요청 후보</span>` : ""}
                ${(it.sources || []).map((s) => `<span class="mini-badge ${s === "SUUMO" ? "mini-badge-suumo" : "mini-badge-koryo"}">${escapeHtml(s)}</span>`).join("")}
                <span class="mini-badge mini-badge-type">${escapeHtml(it.building_type || "")}</span>
              </div>
              <div class="compare-head-actions">
                <button type="button" class="btn btn-sm ${it.is_fav ? "btn-primary" : "btn-outline"}" data-compare-fav="${escapeHtml(mapBid)}">${it.is_fav ? "★ 찜됨" : "☆ 찜"}</button>
                <button type="button" class="btn btn-sm btn-outline" data-compare-map="${escapeHtml(mapBid)}">📍 지도</button>
                ${
                  window.MitoRoom3D && window.MitoRoom3D.hasModel(it.building_id)
                    ? `<button type="button" class="btn btn-sm btn-room3d" data-open-room3d="${escapeHtml(it.building_id)}">🏠 3D 공간</button>`
                    : window.MitoRoom3D && window.MitoRoom3D.getExcludedReason(it.building_id)
                    ? `<span class="mini-badge mini-badge-no3d" title="${escapeHtml(window.MitoRoom3D.getExcludedReason(it.building_id))}">실내사진 없음</span>`
                    : ""
                }
                ${it.url ? `<a href="${escapeHtml(it.url)}" target="_blank" rel="noopener" class="btn btn-sm btn-station">공식 ↗</a>` : ""}
              </div>
              ${note ? `<div class="compare-price-sub" style="color:#be123c;margin-top:6px;">메모: ${escapeHtml(note)}</div>` : ""}
            </th>`;
        })
        .join("");

      const makeRow = (label, fn) => `
        <tr>
          <th class="compare-row-label" scope="row">${escapeHtml(label)}</th>
          ${items.map((it) => `<td>${fn(it)}</td>`).join("")}
        </tr>`;

      tableWrap.innerHTML = `
        <table class="compare-table">
          <thead>
            <tr>
              <th class="compare-row-label" scope="col">항목 / 매물</th>
              ${headCols}
            </tr>
          </thead>
          <tbody>
            ${makeRow("월세 · 비용", (it) => `
              <span class="compare-price-main">${escapeHtml(formatMan(it.rent_man))}</span>
              <span class="compare-price-sub">관리비 ${escapeHtml(formatYen(it.management_fee_yen))} · 월합계 ${escapeHtml(formatYen(it.total_monthly_yen))}</span>
              ${buildHousingLimitHtml(Math.round(Number(it.rent_man || 0) * 10000), it.total_monthly_yen, { variant: "compare" })}
              <span class="compare-price-sub">시키킨 ${escapeHtml(it.deposit || "−")} / 레이킨 ${escapeHtml(it.key_money || "−")}</span>
              <span class="compare-price-sub">주차: ${escapeHtml(it.parking || "−")}</span>
            `)}
            ${makeRow("일본어 주소", (it) => `<span class="compare-addr-ja">${escapeHtml(it.address_ja || "미상")}</span>`)}
            ${makeRow("한국어 주소", (it) => `<span class="compare-addr-ko">${escapeHtml(it.address_ko || "미상")}</span>`)}
            ${makeRow("역 도보", (it) => `
              <strong>${it.walk_minutes ? `미토역 도보 ${it.walk_minutes}분` : "도보 정보 확인 필요"}</strong>
              ${it.walk_text ? `<span class="compare-price-sub">${escapeHtml(it.walk_text)}</span>` : ""}
            `)}
            ${makeRow("배치 (간도리)", (it) => `
              <strong>${escapeHtml(formatLayoutLabel(it.layout) || "미상")}</strong>
              ${it.direction ? `<span class="compare-price-sub">방향: ${escapeHtml(it.direction)}</span>` : ""}
              ${it.structure ? `<span class="compare-price-sub">구조: ${escapeHtml(it.structure)}</span>` : ""}
            `)}
            ${makeRow("축년수", (it) => `
              <strong>${escapeHtml(it.built_label_ko || "미상")}</strong>
              ${it.built_date ? `<span class="compare-price-sub">원문: ${escapeHtml(it.built_date)}</span>` : ""}
            `)}
            ${makeRow("전용면적", (it) => `
              <strong>${it.area_sqm ? `${escapeHtml(it.area_sqm)}㎡` : "미상"}</strong>
              ${it.area_pyeong ? `<span class="compare-price-sub">약 ${escapeHtml(it.area_pyeong)}평</span>` : ""}
            `)}
            ${makeRow("방 특징 · 설비", (it) => renderFeatureTagsHtml(it.features_ko))}
            ${makeRow("비고 · 링크", (it) => `
              ${it.note_ja ? `<div class="compare-note-text">${escapeHtml(it.note_ja)}</div>` : `<span class="muted">별도 비고 없음</span>`}
              ${it.alt_url ? `<div style="margin-top:6px;"><a href="${escapeHtml(it.alt_url)}" target="_blank" rel="noopener" class="infra-popup-link">다른 출처 링크 보기 ↗</a></div>` : ""}
            `)}
          </tbody>
        </table>
      `;
      requestAnimationFrame(() => syncCompareTopScrollbar(true));
    } else {
      syncCompareTopScrollbar(false);
      cardsWrap.innerHTML = items
        .map((it) => {
          const photos = it.photos || [];
          const mainPhoto = photos[0] ? photos[0].url : "";
          const mapBid = it.map_building_id || it.building_id;
          const note = state.user.propertyNotes[it.building_id] || state.user.propertyNotes[mapBid] || "";
          return `
            <article class="compare-card">
              <button type="button" class="compare-photo-btn" style="border-radius:0;border:0;border-bottom:1px solid var(--border);" data-open-lightbox="${escapeHtml(it.building_id)}" data-photo-idx="0">
                ${mainPhoto ? `<img src="${escapeHtml(mainPhoto)}" alt="${escapeHtml(it.building_name)}" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="hero-placeholder"><span>사진 없음</span></div>`}
                <span class="compare-photo-count">📷 ${photos.length}장 전체 보기</span>
              </button>
              ${
                photos.length > 1
                  ? `<div class="compare-thumb-strip" aria-label="${escapeHtml(it.building_name)} 사진 미리보기">
                      ${photos
                        .map(
                          (ph, idx) => `<button type="button" class="compare-thumb-btn" data-open-lightbox="${escapeHtml(it.building_id)}" data-photo-idx="${idx}" title="${escapeHtml(ph.caption || `사진 ${idx + 1}`)}"><img src="${escapeHtml(ph.url)}" alt="${escapeHtml(ph.caption || `사진 ${idx + 1}`)}" loading="lazy" referrerpolicy="no-referrer" /></button>`
                        )
                        .join("")}
                    </div>`
                  : ""
              }
              <div class="compare-card-body">
                <div>
                  <div class="compare-head-top-row" style="margin-bottom:4px;">
                    <span class="compare-no-badge">#${it.compareNo}</span>
                    <label class="compare-inline-check">
                      <input type="checkbox" data-compare-pick="${escapeHtml(it.building_id)}" checked />
                      <span>비교 포함</span>
                    </label>
                  </div>
                  <h3 class="compare-head-title" style="margin-top:0;font-size:15.5px;">${escapeHtml(it.building_name)}</h3>
                  <div class="compare-head-badges">
                    ${it.is_sibling_room ? `<span class="mini-badge mini-badge-room">같은 건물</span>` : ""}
                    ${it.is_pinned ? `<span class="mini-badge mini-badge-pinned">요청 후보</span>` : ""}
                    ${(it.sources || []).map((s) => `<span class="mini-badge ${s === "SUUMO" ? "mini-badge-suumo" : "mini-badge-koryo"}">${escapeHtml(s)}</span>`).join("")}
                    <span class="mini-badge mini-badge-type">${escapeHtml(it.building_type || "")}</span>
                  </div>
                  <span class="compare-price-main">${escapeHtml(formatMan(it.rent_man))} <small style="font-size:12px;font-weight:500;color:#64748b;">(관리비 ${escapeHtml(formatYen(it.management_fee_yen))} · 월합계 ${escapeHtml(formatYen(it.total_monthly_yen))})</small></span>
                  ${buildHousingLimitHtml(Math.round(Number(it.rent_man || 0) * 10000), it.total_monthly_yen, { variant: "compare" })}
                </div>
                <div class="compare-card-specs">
                  <div class="compare-card-spec"><span>일본어 주소</span><strong>${escapeHtml(it.address_ja || "미상")}</strong></div>
                  <div class="compare-card-spec"><span>한국어 주소</span><strong style="color:#0f766e;">${escapeHtml(it.address_ko || "미상")}</strong></div>
                  <div class="compare-card-spec"><span>역 도보</span><strong>${it.walk_minutes ? `미토역 도보 ${it.walk_minutes}분` : "확인 필요"}</strong></div>
                  <div class="compare-card-spec"><span>배치 / 방향</span><strong>${escapeHtml(formatLayoutLabel(it.layout) || "미상")}${it.direction ? ` · ${escapeHtml(it.direction)}` : ""}</strong></div>
                  <div class="compare-card-spec"><span>축년수</span><strong>${escapeHtml(it.built_label_ko || "미상")}</strong></div>
                  <div class="compare-card-spec"><span>전용면적</span><strong>${it.area_sqm ? `${escapeHtml(it.area_sqm)}㎡ (${escapeHtml(it.area_pyeong)}평)` : "미상"}</strong></div>
                  <div class="compare-card-spec"><span>시키킨 / 레이킨</span><strong>${escapeHtml(it.deposit || "−")} / ${escapeHtml(it.key_money || "−")}</strong></div>
                  <div class="compare-card-spec"><span>주차장</span><strong>${escapeHtml(it.parking || "−")}</strong></div>
                </div>
                <div>
                  <span class="filter-section-label" style="display:block;margin-bottom:5px;">방 특징 · 설비 (${(it.features_ko || []).length}개)</span>
                  ${renderFeatureTagsHtml(it.features_ko)}
                </div>
                ${it.note_ja ? `<div class="compare-note-text" style="padding:8px;background:#f8fafc;border-radius:8px;border:1px solid var(--border);">${escapeHtml(it.note_ja)}</div>` : ""}
                ${note ? `<div class="compare-price-sub" style="color:#be123c;">내 메모: ${escapeHtml(note)}</div>` : ""}
                <div class="compare-head-actions">
                  <button type="button" class="btn btn-sm ${it.is_fav ? "btn-primary" : "btn-outline"}" data-compare-fav="${escapeHtml(mapBid)}">${it.is_fav ? "★ 찜됨" : "☆ 찜"}</button>
                  <button type="button" class="btn btn-sm btn-outline" data-compare-map="${escapeHtml(mapBid)}">📍 3D 지도 보기</button>
                  ${
                    window.MitoRoom3D && window.MitoRoom3D.hasModel(it.building_id)
                      ? `<button type="button" class="btn btn-sm btn-room3d" data-open-room3d="${escapeHtml(it.building_id)}">🏠 3D 공간 투어</button>`
                      : ""
                  }
                  ${it.url ? `<a href="${escapeHtml(it.url)}" target="_blank" rel="noopener" class="btn btn-sm btn-station">공식 보기 ↗</a>` : ""}
                  ${it.alt_url ? `<a href="${escapeHtml(it.alt_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline">다른 출처 ↗</a>` : ""}
                </div>
              </div>
            </article>`;
        })
        .join("");
    }
  }

  function openPhotoLightbox(buildingId, startIndex = 0) {
    const it = getCompareAllCandidates().find((x) => x.building_id === buildingId);
    if (!it || !it.photos || !it.photos.length) {
      showToast("표시할 사진이 없습니다.");
      return;
    }
    state.lightbox = {
      title: it.building_name,
      photos: it.photos,
      index: Math.max(0, Math.min(startIndex, it.photos.length - 1)),
    };
    renderLightbox();
    const dlg = document.getElementById("photo-lightbox-dialog");
    if (dlg && !dlg.open) dlg.showModal();
  }
  window.MitoOpenPhotoLightbox = openPhotoLightbox;

  function renderLightbox() {
    const { title, photos, index } = state.lightbox;
    if (!photos.length) return;
    const cur = photos[index];
    const tEl = document.getElementById("lightbox-title");
    const cEl = document.getElementById("lightbox-counter");
    const imgEl = document.getElementById("lightbox-img");
    const capEl = document.getElementById("lightbox-caption");
    const thumbsEl = document.getElementById("lightbox-thumbs");
    if (tEl) tEl.textContent = title;
    if (cEl) cEl.textContent = `${index + 1} / ${photos.length}`;
    if (imgEl) {
      imgEl.src = cur.url;
      imgEl.alt = cur.caption || `${title} 사진 ${index + 1}`;
    }
    if (capEl) capEl.textContent = cur.caption || `${title} 사진 ${index + 1}`;
    if (thumbsEl) {
      thumbsEl.innerHTML = photos
        .map(
          (ph, i) => `<button type="button" class="lightbox-thumb ${i === index ? "is-active" : ""}" data-lb-idx="${i}"><img src="${escapeHtml(ph.url)}" alt="${escapeHtml(ph.caption || `사진 ${i + 1}`)}" loading="lazy" referrerpolicy="no-referrer" /></button>`
        )
        .join("");
      thumbsEl.querySelector(".lightbox-thumb.is-active")?.scrollIntoView({ inline: "center", block: "nearest" });
    }
  }

  function stepLightbox(delta) {
    const n = state.lightbox.photos.length;
    if (!n) return;
    state.lightbox.index = (state.lightbox.index + delta + n) % n;
    renderLightbox();
  }

  // Navigation
  function setActiveView(view) {
    state.activeView = view;
    document.body.dataset.activeView = view;
    document.querySelectorAll(".nav-tab").forEach((t) => {
      t.classList.toggle("is-active", t.dataset.viewTarget === view);
    });
    document.getElementById("map-workspace")?.classList.toggle("is-active", view === "map");
    document.getElementById("compare-workspace")?.classList.toggle("is-active", view === "compare");
    document.getElementById("prep-workspace")?.classList.toggle("is-active", view === "prep");
    if (view === "map" && map) {
      setTimeout(() => map.resize(), 80);
    }
    if (view === "compare") {
      renderCompareView();
    }
    if (view === "prep") {
      renderPrepChecklist();
    }
  }

  function setMobileTab(tab) {
    state.mobileTab = tab;
    document.body.dataset.mobileTab = tab;
    document.querySelectorAll(".mobile-nav-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.mobileTab === tab);
    });
    if (tab === "prep") {
      setActiveView("prep");
    } else if (tab === "compare") {
      setActiveView("compare");
    } else {
      setActiveView("map");
      if (tab === "map" && map) {
        setTimeout(() => map.resize(), 80);
      }
    }
  }

  // Data Loading
  async function loadPropertyData() {
    let data = null;
    try {
      const resp = await fetch("./secondary_data/mito_properties.json", { cache: "no-store" });
      if (resp.ok) {
        data = await resp.json();
      }
    } catch {
      // file:// CORS fallback
    }
    if (!data && window.MITO_DATA) {
      data = window.MITO_DATA;
    }

    if (data) {
      state.metadata = data.metadata || null;
      if (data.station && data.station.lat && data.station.lng) {
        state.station = data.station;
      }
      state.baseBuildings = Array.isArray(data.buildings) ? data.buildings : [];
    } else {
      state.baseBuildings = [];
      showToast("매물 데이터를 찾지 못했습니다. 직접 추가해 사용할 수 있습니다.");
    }


  }

  async function loadInfraData() {
    let data = null;
    try {
      const resp = await fetch("./secondary_data/mito_infra.json", { cache: "no-store" });
      if (resp.ok) {
        data = await resp.json();
      }
    } catch {
      // file:// CORS fallback
    }
    if (!data && window.MITO_INFRA) {
      data = window.MITO_INFRA;
    }
    state.infraPois = data && Array.isArray(data.pois) ? data.pois : [];
  }

  // Bind UI Events
  function bindEvents() {
    // Infrastructure layer toggles
    document.querySelectorAll("#infra-bar .infra-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cat = chip.dataset.infra;
        if (!cat || !(cat in state.infraVisible)) return;
        const next = !state.infraVisible[cat];
        state.infraVisible[cat] = next;
        chip.classList.toggle("is-active", next);
        chip.setAttribute("aria-pressed", String(next));
        if (!next && infraPopup) {
          infraPopup.remove();
          infraPopup = null;
        }
        updateInfraLayer();
      });
    });
    // Header nav
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.viewTarget;
        if (target === "prep") setMobileTab("prep");
        else if (target === "compare") setMobileTab("compare");
        else setMobileTab("map");
      });
    });

    // Mobile bottom nav
    document.querySelectorAll(".mobile-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => setMobileTab(btn.dataset.mobileTab));
    });

    // Sidebar filters
    document.getElementById("filter-query")?.addEventListener("input", (e) => {
      state.filters.query = e.target.value;
      applyFilters();
    });
    document.getElementById("filter-min-rent")?.addEventListener("change", (e) => {
      state.filters.minRent = e.target.value;
      applyFilters();
    });
    document.getElementById("filter-max-rent")?.addEventListener("change", (e) => {
      state.filters.maxRent = e.target.value;
      applyFilters();
    });
    document.getElementById("filter-min-area")?.addEventListener("change", (e) => {
      state.filters.minArea = e.target.value;
      applyFilters();
    });
    document.getElementById("btn-toggle-filters")?.addEventListener("click", () => {
      setFiltersCollapsed(!state.filtersCollapsed);
    });
    document.getElementById("btn-apply-collapse-filters")?.addEventListener("click", () => {
      setFiltersCollapsed(true);
      document.getElementById("property-list")?.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.getElementById("btn-toggle-layout-guide")?.addEventListener("click", (e) => {
      const box = document.getElementById("layout-guide-box");
      if (!box) return;
      const willOpen = box.hidden;
      box.hidden = !willOpen;
      e.currentTarget.setAttribute("aria-expanded", String(willOpen));
      e.currentTarget.textContent = willOpen ? "간도리 뜻 닫기 ▴" : "간도리 뜻 보기 ▾";
    });
    document.getElementById("filter-walk")?.addEventListener("change", (e) => {
      state.filters.walk = e.target.value;
      applyFilters();
    });
    document.getElementById("filter-min-year")?.addEventListener("change", (e) => {
      state.filters.minYear = e.target.value;
      applyFilters();
    });
    document.getElementById("filter-sort")?.addEventListener("change", (e) => {
      state.filters.sort = e.target.value;
      applyFilters();
    });
    document.getElementById("btn-filter-fav")?.addEventListener("click", (e) => {
      state.filters.favOnly = !state.filters.favOnly;
      e.currentTarget.classList.toggle("is-active", state.filters.favOnly);
      e.currentTarget.setAttribute("aria-pressed", String(state.filters.favOnly));
      applyFilters();
    });
    document.querySelectorAll("#source-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.filters.source = chip.dataset.source;
        document.querySelectorAll("#source-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        applyFilters();
      });
    });
    document.querySelectorAll("#type-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.filters.buildingType = chip.dataset.btype;
        document.querySelectorAll("#type-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        applyFilters();
      });
    });
    document.querySelectorAll("#layout-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.filters.layout = chip.dataset.layout;
        document.querySelectorAll("#layout-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        applyFilters();
      });
    });
    document.getElementById("btn-reset-filters")?.addEventListener("click", () => {
      state.filters = {
        query: "",
        minRent: "",
        maxRent: "",
        minArea: "",
        walk: "",
        minYear: "",
        sort: "distance",
        source: "ALL",
        buildingType: "ALL",
        layout: "ALL",
        favOnly: false,
      };
      document.getElementById("filter-query").value = "";
      document.getElementById("filter-min-rent").value = "";
      document.getElementById("filter-max-rent").value = "";
      document.getElementById("filter-min-area").value = "";
      document.getElementById("filter-walk").value = "";
      document.getElementById("filter-min-year").value = "";
      document.getElementById("filter-sort").value = "distance";
      const favBtn = document.getElementById("btn-filter-fav");
      favBtn.classList.remove("is-active");
      favBtn.setAttribute("aria-pressed", "false");
      document.querySelectorAll("#source-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.source === "ALL"));
      document.querySelectorAll("#type-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.btype === "ALL"));
      document.querySelectorAll("#layout-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.layout === "ALL"));
      applyFilters();
    });

    // Property list click delegation
    document.getElementById("property-list")?.addEventListener("click", (e) => {
      const favBtn = e.target.closest("[data-fav-id]");
      if (favBtn) {
        e.stopPropagation();
        toggleFavorite(favBtn.dataset.favId);
        return;
      }
      const card = e.target.closest("[data-building-id]");
      if (card) {
        selectBuilding(card.dataset.buildingId, true);
      }
    });

    // Camera controls
    const camPanel = document.getElementById("camera-panel");
    const camToggle = document.getElementById("btn-toggle-camera");
    if (window.innerWidth < 960) {
      camPanel?.classList.add("is-collapsed");
      camToggle?.setAttribute("aria-expanded", "false");
    } else {
      camToggle?.setAttribute("aria-expanded", "true");
    }
    camToggle?.addEventListener("click", () => {
      const collapsed = camPanel.classList.toggle("is-collapsed");
      camToggle.setAttribute("aria-expanded", String(!collapsed));
    });

    document.getElementById("slider-pitch")?.addEventListener("input", (e) => {
      const v = Number(e.target.value);
      document.getElementById("output-pitch").textContent = `${v}°`;
      if (map) {
        cameraSyncLock = true;
        map.setPitch(v);
        cameraSyncLock = false;
      }
    });
    document.getElementById("slider-bearing")?.addEventListener("input", (e) => {
      const v = Number(e.target.value);
      document.getElementById("output-bearing").textContent = `${v}°`;
      if (map) {
        cameraSyncLock = true;
        map.setBearing(v);
        cameraSyncLock = false;
      }
    });
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyCameraPreset(btn.dataset.preset));
    });
    document.getElementById("btn-toggle-rings")?.addEventListener("click", () => setRingsVisibility(!state.showRings));
    document.getElementById("btn-toggle-badges")?.addEventListener("click", () => setBadgesVisibility(!state.showBadges));

    // Add property modal & pick mode
    const addPropDlg = document.getElementById("add-property-dialog");
    document.getElementById("btn-open-add-property")?.addEventListener("click", () => {
      addPropDlg?.showModal();
    });
    document.getElementById("btn-pick-on-map")?.addEventListener("click", () => {
      addPropDlg?.close();
      setActiveView("map");
      setMobileTab("map");
      setPickMode(true);
    });
    document.getElementById("btn-cancel-pick")?.addEventListener("click", () => {
      setPickMode(false);
    });
    document.getElementById("add-property-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const lat = parseFloat(fd.get("lat"));
      const lng = parseFloat(fd.get("lng"));
      const rentMan = parseFloat(fd.get("rent_man"));
      const mgmtYen = parseInt(fd.get("management_fee_yen") || "0", 10);
      const floors = Math.max(1, parseInt(fd.get("estimated_floors") || "3", 10));
      const areaSqm = fd.get("area_sqm") ? parseFloat(fd.get("area_sqm")) : null;
      const walkMin = fd.get("walk_minutes") ? parseInt(fd.get("walk_minutes"), 10) : null;
      const bid = `custom_${Date.now()}`;
      const dist = Math.round(haversineMeters(state.station.lat, state.station.lng, lat, lng));
      const layout = String(fd.get("layout") || "2LDK");
      const url = String(fd.get("url") || "").trim();
      const note = String(fd.get("note") || "").trim();
      const room = {
        id: `${bid}_r1`,
        building_name: String(fd.get("building_name") || "내 매물").trim(),
        room_number: "",
        rent_man: rentMan,
        rent_yen: Math.round(rentMan * 10000),
        management_fee_yen: mgmtYen,
        total_monthly_yen: Math.round(rentMan * 10000) + mgmtYen,
        layout,
        area_sqm: areaSqm,
        walk_minutes: walkMin,
        structure: `${floors}층 (직접 입력)`,
        estimated_floors: floors,
        estimated_height_m: Math.round(Math.max(7.5, floors * 3.3) * 10) / 10,
        url,
        amenity_tags: ["직접 추가"],
      };
      const building = {
        building_id: bid,
        building_name: room.building_name,
        address: `사용자 지정 좌표 (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        lat,
        lng,
        distance_to_mito_m: dist,
        walk_minutes: walkMin,
        min_rent_man: rentMan,
        max_rent_man: rentMan,
        min_area_sqm: areaSqm,
        max_area_sqm: areaSqm,
        layouts: [layout],
        structure: room.structure,
        estimated_floors: floors,
        estimated_height_m: room.estimated_height_m,
        amenity_tags: [],
        room_count: 1,
        rooms: [room],
        url,
        is_custom: true,
      };
      state.user.customBuildings.push(building);
      if (note) state.user.propertyNotes[bid] = note;
      saveUserState();
      addPropDlg?.close();
      e.target.reset();
      applyFilters();
      selectBuilding(bid, true);
      showToast("새 매물을 3D 지도에 추가했습니다.");
    });

    // Prep events
    document.getElementById("target-date-input")?.addEventListener("change", (e) => {
      state.user.targetDate = e.target.value;
      saveUserState();
      renderPrepChecklist();
    });
    document.getElementById("spouse-date-input")?.addEventListener("change", (e) => {
      state.user.spouseTargetDate = e.target.value;
      saveUserState();
      renderPrepChecklist();
    });
    document.getElementById("btn-clear-spouse-date")?.addEventListener("click", () => {
      state.user.spouseTargetDate = "";
      saveUserState();
      renderPrepChecklist();
    });
    document.querySelectorAll("#prep-track-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.prepFilters.track = chip.dataset.track;
        document.querySelectorAll("#prep-track-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderPrepChecklist();
      });
    });
    document.querySelectorAll("#prep-source-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.prepFilters.source = chip.dataset.source;
        document.querySelectorAll("#prep-source-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderPrepChecklist();
      });
    });
    document.querySelectorAll("#prep-category-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.prepFilters.category = chip.dataset.cat;
        document.querySelectorAll("#prep-category-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderPrepChecklist();
      });
    });
    document.querySelectorAll("#prep-owner-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.prepFilters.owner = chip.dataset.owner;
        document.querySelectorAll("#prep-owner-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderPrepChecklist();
      });
    });
    document.getElementById("prep-only-undone")?.addEventListener("change", (e) => {
      state.prepFilters.onlyUndone = e.target.checked;
      renderPrepChecklist();
    });

    const addTaskDlg = document.getElementById("add-task-dialog");
    document.getElementById("btn-open-add-task")?.addEventListener("click", () => addTaskDlg?.showModal());
    document.getElementById("add-task-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const phase = String(fd.get("phase") || "a_3m");
      state.user.customTasks.push({
        id: `ct_${Date.now()}`,
        track: inferTrackFromPhase(phase),
        source: "",
        title: String(fd.get("title") || "").trim(),
        phase,
        category: String(fd.get("category") || "현지정착"),
        owner: String(fd.get("owner") || "공통"),
        tip: String(fd.get("tip") || "").trim(),
        is_custom: true,
      });
      saveUserState();
      addTaskDlg?.close();
      e.target.reset();
      renderPrepChecklist();
      showToast("준비 항목을 추가했습니다.");
    });

    // Couple Sync modal
    const syncDlg = document.getElementById("sync-dialog");
    document.getElementById("btn-open-sync")?.addEventListener("click", () => {
      updateSyncUI("");
      syncDlg?.showModal();
    });
    document.getElementById("sync-member-select")?.addEventListener("change", (e) => {
      syncState.memberName = e.target.value;
      saveSyncMeta();
    });
    document.getElementById("btn-sync-pull")?.addEventListener("click", async () => {
      await pullSharedBoard(false, true);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        pullSharedBoard(true, false);
      }
    });

    // Backup modal
    const backupDlg = document.getElementById("backup-dialog");
    const backupArea = document.getElementById("backup-textarea");
    const backupStatus = document.getElementById("backup-status");

    document.getElementById("btn-open-backup")?.addEventListener("click", () => {
      backupArea.value = JSON.stringify(state.user, null, 2);
      backupStatus.textContent = "";
      backupDlg?.showModal();
    });
    document.getElementById("btn-export-download")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.user, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mito_portal_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      backupStatus.textContent = "JSON 백업 파일을 다운로드했습니다.";
    });
    document.getElementById("btn-export-copy")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(state.user, null, 2));
        backupStatus.textContent = "클립보드에 복사했습니다.";
      } catch {
        backupArea.select();
        backupStatus.textContent = "텍스트를 직접 선택해 복사해 주세요.";
      }
    });
    document.getElementById("input-import-file")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        backupArea.value = String(reader.result || "");
        applyImportJson(backupArea.value, backupStatus);
      };
      reader.readAsText(file, "utf-8");
    });
    document.getElementById("btn-import-apply")?.addEventListener("click", () => {
      applyImportJson(backupArea.value, backupStatus);
    });
    document.getElementById("btn-reset-local")?.addEventListener("click", () => {
      if (!confirm("저장된 찜, 메모, 추가 매물, 체크리스트 상태를 초기화할까요?")) return;
      localStorage.removeItem(STORAGE_KEY);
      state.user = {
        favorites: [],
        propertyNotes: {},
        customBuildings: [],
        targetDate: "2027-04-01",
        spouseTargetDate: "",
        checklistVersion: CURRENT_CHECKLIST_VERSION,
        checkedTasks: {},
        taskNotes: {},
        customTasks: [],
        compareSelectedIds: null,
        compareNumbers: {},
      };
      closeDetailPanel();
      applyFilters();
      renderPrepChecklist();
      backupArea.value = JSON.stringify(state.user, null, 2);
      backupStatus.textContent = "초기화되었습니다.";
    });

    // Compare workspace events
    document.querySelectorAll("#compare-filter-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.compareFilter = chip.dataset.compareFilter;
        document.querySelectorAll("#compare-filter-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderCompareView();
      });
    });
    document.querySelectorAll("#compare-mode-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.compareMode = chip.dataset.compareMode;
        document.querySelectorAll("#compare-mode-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderCompareView();
      });
    });
    document.getElementById("btn-compare-select-all")?.addEventListener("click", () => {
      const poolIds = getComparePoolItems().map((it) => it.building_id);
      if (state.compareFilter === "all") {
        state.user.compareSelectedIds = null;
      } else {
        const cur = Array.isArray(state.user.compareSelectedIds) ? state.user.compareSelectedIds : [];
        state.user.compareSelectedIds = Array.from(new Set([...cur, ...poolIds]));
      }
      saveUserState();
      renderCompareView();
    });
    document.getElementById("btn-compare-clear-all")?.addEventListener("click", () => {
      const poolSet = new Set(getComparePoolItems().map((it) => it.building_id));
      if (state.compareFilter === "all") {
        state.user.compareSelectedIds = [];
      } else {
        const base = state.user.compareSelectedIds === null ? getOrderedCompareIds() : state.user.compareSelectedIds;
        state.user.compareSelectedIds = base.filter((id) => !poolSet.has(id));
      }
      saveUserState();
      renderCompareView();
    });
    document.getElementById("compare-workspace")?.addEventListener("change", (e) => {
      const cb = e.target.closest("[data-compare-pick]");
      if (!cb) return;
      const bid = cb.dataset.comparePick;
      const orderedIds = getOrderedCompareIds();
      ensureCompareNumbers(orderedIds, false);
      const nextSet = new Set(
        state.user.compareSelectedIds === null ? orderedIds : state.user.compareSelectedIds
      );
      if (cb.checked) nextSet.add(bid);
      else nextSet.delete(bid);
      state.user.compareSelectedIds = Array.from(nextSet);
      saveUserState();
      renderCompareView();
    });
    const topScrollEl = document.getElementById("compare-top-scroll");
    const tableWrapEl = document.getElementById("compare-table-wrap");
    topScrollEl?.addEventListener("scroll", () => {
      if (syncScrollLock || !tableWrapEl) return;
      syncScrollLock = true;
      tableWrapEl.scrollLeft = topScrollEl.scrollLeft;
      requestAnimationFrame(() => {
        syncScrollLock = false;
      });
    });
    tableWrapEl?.addEventListener("scroll", () => {
      if (syncScrollLock || !topScrollEl) return;
      syncScrollLock = true;
      topScrollEl.scrollLeft = tableWrapEl.scrollLeft;
      requestAnimationFrame(() => {
        syncScrollLock = false;
      });
    });
    document.getElementById("btn-compare-scroll-left")?.addEventListener("click", () => {
      tableWrapEl?.scrollBy({ left: -260, behavior: "smooth" });
    });
    document.getElementById("btn-compare-scroll-right")?.addEventListener("click", () => {
      tableWrapEl?.scrollBy({ left: 260, behavior: "smooth" });
    });
    window.addEventListener("resize", () => {
      if (state.activeView === "compare" && state.compareMode === "table") {
        syncCompareTopScrollbar(getCompareItems().length > 0);
      }
    });
    document.getElementById("compare-workspace")?.addEventListener("click", (e) => {
      const r3dBtn = e.target.closest("[data-open-room3d]");
      if (r3dBtn) {
        window.MitoRoom3D?.open(r3dBtn.dataset.openRoom3d);
        return;
      }
      const lbBtn = e.target.closest("[data-open-lightbox]");
      if (lbBtn) {
        openPhotoLightbox(lbBtn.dataset.openLightbox, Number(lbBtn.dataset.photoIdx || 0));
        return;
      }
      const favBtn = e.target.closest("[data-compare-fav]");
      if (favBtn) {
        toggleFavorite(favBtn.dataset.compareFav);
        return;
      }
      const mapBtn = e.target.closest("[data-compare-map]");
      if (mapBtn) {
        const bid = mapBtn.dataset.compareMap;
        setMobileTab("map");
        setTimeout(() => selectBuilding(bid, true), 120);
      }
    });
    document.getElementById("btn-lightbox-prev")?.addEventListener("click", () => stepLightbox(-1));
    document.getElementById("btn-lightbox-next")?.addEventListener("click", () => stepLightbox(1));
    document.getElementById("lightbox-thumbs")?.addEventListener("click", (e) => {
      const tb = e.target.closest("[data-lb-idx]");
      if (!tb) return;
      state.lightbox.index = Number(tb.dataset.lbIdx || 0);
      renderLightbox();
    });
    document.addEventListener("keydown", (e) => {
      const dlg = document.getElementById("photo-lightbox-dialog");
      if (!dlg || !dlg.open) return;
      if (e.key === "ArrowLeft") stepLightbox(-1);
      else if (e.key === "ArrowRight") stepLightbox(1);
    });

    // Dialog close buttons
    document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.closeDialog)?.close();
      });
    });
  }

  function applyImportJson(raw, statusEl) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") throw new Error("형식 오류");
      state.user = normalizeUserPayload(parsed);
      saveUserState();
      applyFilters();
      renderPrepChecklist();
      updateCompareBadge();
      if (state.activeView === "compare") renderCompareView();
      statusEl.textContent = "백업 데이터를 성공적으로 복원했습니다.";
      showToast("데이터 복원 완료");
    } catch {
      statusEl.textContent = "유효한 JSON 형식이 아닙니다. 다시 확인해 주세요.";
    }
  }

  async function bootstrap() {
    loadUserState();
    loadSyncMeta();
    bindEvents();
    setMobileTab("map");
    await Promise.all([loadPropertyData(), loadInfraData(), loadCompareData()]);
    ensureCompareNumbers(getOrderedCompareIds(), false);
    setFiltersCollapsed(window.innerWidth < 960);
    applyFilters();
    renderPrepChecklist();
    updateCompareBadge();
    initMap();
    updateSyncUI();
    await pullSharedBoard(true, true);
    startSyncPolling();
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
