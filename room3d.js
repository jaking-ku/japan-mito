(function () {
  "use strict";

  // 평면도 + 실제 사진 팔레트 기반 Three.js(r128) 실내 3D 공간 투어 엔진
  // WebGL CORS 차단을 피하기 위해 모든 3D 텍스처는 자체 CanvasTexture로 생성하고,
  // 실제 홈페이지 사진과 원본 평면도는 HTML 대조 패널(referrerpolicy="no-referrer")로 실시간 연동한다.

  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let animId = null;
  let resizeObserver = null;
  let currentModel = null;
  let currentCompareItem = null;
  let currentFloorFilter = 1; // 1 | 2 | "all"
  let cutawayWalls = true;
  let showFurniture = true;
  let showLabels = window.innerWidth >= 768;
  let activeRoomId = null;
  let floorGroups = [];
  let floorFloorMeshes = [];
  let wallMeshes = [];
  let furnitureGroups = [];
  let hotspotEntries = [];
  let camAnim = null;
  let disposables = [];
  let eventsBound = false;
  let lastFrameTime = 0;
  let raycaster = null;
  const moveKeys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    up: false,
    down: false,
  };

  const WALL_H_FULL = 2.55;
  const WALL_H_LOW = 1.05;
  const FLOOR_GAP = 3.2;

  function getRegistry() {
    return window.MITO_ROOM3D_MODELS || { excluded: {}, models: {} };
  }

  function resolveId(buildingId) {
    const aliases = getRegistry().aliases || {};
    return aliases[buildingId] || buildingId;
  }

  function hasModel(buildingId) {
    return Boolean(getRegistry().models[resolveId(buildingId)]);
  }

  function getExcludedReason(buildingId) {
    return getRegistry().excluded[buildingId] || "";
  }

  function trackDisposable(obj) {
    if (obj) disposables.push(obj);
    return obj;
  }

  function disposeSceneResources() {
    if (scene) {
      while (scene.children.length > 0) {
        scene.remove(scene.children[0]);
      }
    }
    for (const d of disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    disposables = [];
    floorGroups = [];
    floorFloorMeshes = [];
    wallMeshes = [];
    furnitureGroups = [];
    hotspotEntries = [];
    const layer = document.getElementById("room3d-hotspots");
    if (layer) layer.innerHTML = "";
  }

  function hexToRgb(hex) {
    const clean = (hex || "#cccccc").replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shiftRgb(rgb, delta) {
    return `rgb(${Math.max(0, Math.min(255, rgb[0] + delta))}, ${Math.max(0, Math.min(255, rgb[1] + delta))}, ${Math.max(0, Math.min(255, rgb[2] + delta))})`;
  }

  // 절차적 PBR Canvas 텍스처 생성기
  function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return trackDisposable(tex);
  }

  function makeWoodTexture(baseHex, repeatX = 2, repeatY = 2) {
    const rgb = hexToRgb(baseHex);
    return makeCanvasTex(256, (ctx, s) => {
      const planks = 8;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        const tone = ((i * 37) % 19) - 9;
        ctx.fillStyle = shiftRgb(rgb, tone);
        ctx.fillRect(0, i * ph, s, ph);
        // 목리 줄무늬
        for (let g = 0; g < 18; g++) {
          const gy = i * ph + ((g * ph) / 18);
          ctx.fillStyle = g % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
          ctx.fillRect(0, gy, s, 1.3);
        }
        // 판자 가로 이음매
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(0, i * ph, s, 1.2);
        const seamX = ((i * 97 + 40) % s);
        ctx.fillRect(seamX, i * ph, 1.4, ph);
      }
    }, repeatX, repeatY);
  }

  function makeTatamiTexture(baseHex, repeatX = 2, repeatY = 2) {
    const rgb = hexToRgb(baseHex);
    return makeCanvasTex(256, (ctx, s) => {
      ctx.fillStyle = shiftRgb(rgb, 0);
      ctx.fillRect(0, 0, s, s);
      // 미세 골풀 직조
      for (let y = 0; y < s; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? "rgba(255,255,255,0.08)" : "rgba(40,55,25,0.07)";
        ctx.fillRect(0, y, s, 1.5);
      }
      // 2x2 다다미 테두리(헤리)
      ctx.strokeStyle = "#3f5336";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, s - 6, s / 2 - 4);
      ctx.strokeRect(3, s / 2 + 1, s - 6, s / 2 - 4);
    }, repeatX, repeatY);
  }

  function makeTileTexture(baseHex, grid = 4, repeatX = 2, repeatY = 2) {
    const rgb = hexToRgb(baseHex);
    return makeCanvasTex(256, (ctx, s) => {
      const step = s / grid;
      for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
          const d = (((x * 13 + y * 29) % 11) - 5) * 1.4;
          ctx.fillStyle = shiftRgb(rgb, d);
          ctx.fillRect(x * step, y * step, step, step);
        }
      }
      ctx.strokeStyle = "rgba(0,0,0,0.16)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= grid; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
    }, repeatX, repeatY);
  }

  function makeHerringboneTexture(baseHex, repeatX = 2, repeatY = 2) {
    const rgb = hexToRgb(baseHex);
    return makeCanvasTex(256, (ctx, s) => {
      ctx.fillStyle = shiftRgb(rgb, -10);
      ctx.fillRect(0, 0, s, s);
      const w = 32, h = 12;
      for (let y = -h; y < s + h; y += h) {
        for (let x = -w; x < s + w; x += w) {
          const t = (((x + y) * 17) % 16) - 8;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(((x / w) % 2 === 0 ? 1 : -1) * 0.65);
          ctx.fillStyle = shiftRgb(rgb, t);
          ctx.fillRect(0, 0, w - 2, h - 1.5);
          ctx.restore();
        }
      }
    }, repeatX, repeatY);
  }

  function makeCarpetTexture(baseHex, repeatX = 2, repeatY = 2) {
    const rgb = hexToRgb(baseHex);
    return makeCanvasTex(128, (ctx, s) => {
      ctx.fillStyle = shiftRgb(rgb, 0);
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const px = (i * 53) % s;
        const py = (i * 97) % s;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(60,50,40,0.08)";
        ctx.fillRect(px, py, 2, 2);
      }
    }, repeatX, repeatY);
  }

  function matStd(color, opts = {}) {
    return trackDisposable(
      new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.72,
        metalness: opts.metalness ?? 0.05,
        map: opts.map || null,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity ?? 1,
        side: opts.side || THREE.FrontSide,
      })
    );
  }

  function makeBox(w, h, d, material, x, y, z, castShadow = true, receiveShadow = true) {
    const geo = trackDisposable(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }

  function getFloorMaterial(room, pal) {
    const rx = Math.max(1, Math.round(room.w / 2.2));
    const ry = Math.max(1, Math.round(room.d / 2.2));
    if (room.type === "tatami") {
      return matStd(0xffffff, { map: makeTatamiTexture(pal.tatami, rx, ry), roughness: 0.92 });
    }
    if (room.type === "bath") {
      return matStd(0xffffff, { map: makeTileTexture(pal.bathFloor, 6, rx, ry), roughness: 0.45 });
    }
    if (room.type === "wash") {
      return matStd(0xffffff, { map: makeTileTexture(pal.entryTile, 4, rx, ry), roughness: 0.55 });
    }
    if (room.type === "toilet") {
      if (currentModel.building_id === "b_013") {
        return matStd(0xffffff, { map: makeHerringboneTexture(pal.herringbone, rx, ry), roughness: 0.65 });
      }
      return matStd(0xffffff, { map: makeTileTexture(pal.entryTile, 4, rx, ry), roughness: 0.55 });
    }
    if (room.type === "entry") {
      return matStd(0xffffff, { map: makeTileTexture(pal.entryTile, 3, rx, ry), roughness: 0.55 });
    }
    if (room.type === "balcony") {
      return matStd(0xffffff, { map: makeTileTexture(pal.balcony, 5, rx, ry), roughness: 0.88 });
    }
    if (room.type === "carpet") {
      return matStd(0xffffff, { map: makeCarpetTexture(pal.carpet, rx, ry), roughness: 0.95 });
    }
    if (room.type === "closet") {
      return matStd(0xffffff, { map: makeWoodTexture(pal.woodAccent, rx, ry), roughness: 0.72 });
    }
    return matStd(0xffffff, { map: makeWoodTexture(pal.wood, rx, ry), roughness: 0.52 });
  }

  function addFurnitureItem(group, f, pal) {
    const fg = new THREE.Group();
    fg.position.set(f.x, 0, f.z);
    fg.rotation.y = f.rot || 0;
    const w = f.w || 1;
    const d = f.d || 1;
    const white = matStd("#f8fafc", { roughness: 0.5 });
    const dark = matStd("#2b3036", { roughness: 0.45, metalness: 0.2 });
    const wood = matStd(pal.woodAccent || "#6b4a33", { roughness: 0.65 });
    const sofaMat = matStd("#d8d2c7", { roughness: 0.88 });
    const kMat = matStd(pal.kitchen || "#f1f5f9", { roughness: 0.32, metalness: 0.1 });
    const kTop = matStd(pal.kitchenTop || "#f8fafc", { roughness: 0.22, metalness: 0.08 });
    const metal = matStd("#b8c0c9", { roughness: 0.25, metalness: 0.75 });

    switch (f.kind) {
      case "kitchen_counter": {
        fg.add(makeBox(w, 0.86, d, kMat, 0, 0.43, 0));
        fg.add(makeBox(w + 0.06, 0.05, d + 0.06, kTop, 0, 0.885, 0));
        // 싱크볼 & 쿡탑
        fg.add(makeBox(0.62, 0.04, 0.44, metal, -w * 0.22, 0.905, 0, false));
        fg.add(makeBox(0.56, 0.03, 0.44, dark, w * 0.24, 0.91, 0, false));
        // 수전
        fg.add(makeBox(0.05, 0.24, 0.05, metal, -w * 0.22, 1.02, -0.22));
        // 앞쪽 허리벽
        fg.add(makeBox(w, 1.05, 0.09, matStd(pal.wall, { roughness: 0.8 }), 0, 0.525, d / 2 - 0.03));
        break;
      }
      case "fridge":
        fg.add(makeBox(w, 1.72, d, matStd("#e2e6ec", { roughness: 0.3, metalness: 0.35 }), 0, 0.86, 0));
        break;
      case "sofa_l": {
        // 러그 + L자 소파 + 커피테이블
        fg.add(makeBox(w * 1.06, 0.02, d * 1.15, matStd("#e9e4dc", { roughness: 0.95 }), 0, 0.01, -0.1, false));
        fg.add(makeBox(w, 0.38, 0.78, sofaMat, 0, 0.19, d / 2 - 0.39));
        fg.add(makeBox(w, 0.76, 0.16, sofaMat, 0, 0.38, d / 2 - 0.08));
        fg.add(makeBox(0.75, 0.38, d - 0.4, sofaMat, -w / 2 + 0.38, 0.19, 0));
        fg.add(makeBox(0.95, 0.34, 0.5, wood, 0.25, 0.17, -0.28));
        break;
      }
      case "tv":
        fg.add(makeBox(w, 0.42, d, wood, 0, 0.21, 0));
        fg.add(makeBox(w * 0.82, 0.74, 0.06, dark, 0, 0.82, -0.05));
        break;
      case "dining": {
        fg.add(makeBox(w, 0.05, d, wood, 0, 0.72, 0));
        const lx = w / 2 - 0.1, lz = d / 2 - 0.1;
        for (const sx of [-lx, lx]) for (const sz of [-lz, lz]) fg.add(makeBox(0.06, 0.72, 0.06, wood, sx, 0.36, sz));
        for (const cx of [-w * 0.26, w * 0.26]) {
          fg.add(makeBox(0.38, 0.42, 0.38, matStd("#edeae4"), cx, 0.21, d / 2 + 0.22));
          fg.add(makeBox(0.38, 0.42, 0.38, matStd("#edeae4"), cx, 0.21, -d / 2 - 0.22));
        }
        break;
      }
      case "bed_queen":
      case "bed_single": {
        fg.add(makeBox(w, 0.26, d, wood, 0, 0.13, 0));
        fg.add(makeBox(w - 0.08, 0.2, d - 0.08, matStd("#f1f5f9", { roughness: 0.9 }), 0, 0.36, 0));
        fg.add(makeBox(w - 0.06, 0.1, d * 0.62, matStd("#a8b8c4", { roughness: 0.92 }), 0, 0.49, d * 0.17));
        const pw = f.kind === "bed_queen" ? 0.56 : 0.62;
        if (f.kind === "bed_queen") {
          fg.add(makeBox(pw, 0.12, 0.36, white, -w * 0.23, 0.51, -d * 0.36));
          fg.add(makeBox(pw, 0.12, 0.36, white, w * 0.23, 0.51, -d * 0.36));
        } else {
          fg.add(makeBox(pw, 0.12, 0.36, white, 0, 0.51, -d * 0.36));
        }
        break;
      }
      case "tatami_table":
        fg.add(makeBox(w, 0.05, d, wood, 0, 0.33, 0));
        fg.add(makeBox(w - 0.12, 0.3, d - 0.12, wood, 0, 0.15, 0));
        fg.add(makeBox(0.38, 0.06, 0.38, matStd("#6c8a62", { roughness: 0.9 }), 0, 0.03, d / 2 + 0.25));
        fg.add(makeBox(0.38, 0.06, 0.38, matStd("#6c8a62", { roughness: 0.9 }), 0, 0.03, -d / 2 - 0.25));
        break;
      case "tub":
        fg.add(makeBox(w, 0.54, d, white, 0, 0.27, 0));
        fg.add(makeBox(w - 0.18, 0.06, d - 0.18, matStd("#bae6fd", { roughness: 0.15, transparent: true, opacity: 0.78 }), 0, 0.525, 0, false));
        break;
      case "vanity":
        fg.add(makeBox(w, 0.8, d, white, 0, 0.4, 0));
        fg.add(makeBox(w * 0.9, 0.75, 0.04, matStd("#cfe0ec", { roughness: 0.12, metalness: 0.6 }), 0, 1.32, -d / 2 + 0.04));
        break;
      case "washer":
        fg.add(makeBox(w, 0.88, d, white, 0, 0.44, 0));
        fg.add(makeBox(w * 0.6, 0.06, d * 0.6, matStd("#94a3b8", { roughness: 0.3 }), 0, 0.9, 0));
        break;
      case "toilet":
        fg.add(makeBox(w * 0.65, 0.4, d * 0.9, white, -w * 0.1, 0.2, 0));
        fg.add(makeBox(w * 0.35, 0.78, d * 0.9, white, w * 0.3, 0.39, 0));
        break;
      case "shoebox":
        fg.add(makeBox(w, 1.65, d, wood, 0, 0.825, 0));
        break;
      case "desk":
        fg.add(makeBox(w, 0.05, d, wood, 0, 0.73, 0));
        fg.add(makeBox(0.06, 0.72, d - 0.08, dark, -w / 2 + 0.06, 0.36, 0));
        fg.add(makeBox(0.06, 0.72, d - 0.08, dark, w / 2 - 0.06, 0.36, 0));
        fg.add(makeBox(0.46, 0.45, 0.46, dark, 0, 0.225, d / 2 + 0.28));
        break;
      case "ceiling_fan": {
        fg.position.y = 2.42;
        fg.add(makeBox(0.18, 0.18, 0.18, white, 0, 0, 0, false));
        for (let i = 0; i < 4; i++) {
          const b = makeBox(w * 0.48, 0.02, 0.11, wood, 0, -0.02, 0, false);
          b.rotation.y = (i * Math.PI) / 2;
          b.position.x = Math.cos((i * Math.PI) / 2) * (w * 0.26);
          b.position.z = -Math.sin((i * Math.PI) / 2) * (w * 0.26);
          fg.add(b);
        }
        break;
      }
      case "stairs_u": {
        const steps = 10;
        const sd = d / steps;
        const sh = 2.4 / steps;
        for (let i = 0; i < steps; i++) {
          fg.add(makeBox(w, sh * (i + 1), sd * 0.96, wood, 0, (sh * (i + 1)) / 2, d / 2 - sd * (i + 0.5)));
        }
        break;
      }
      case "ac_outdoor":
        fg.add(makeBox(w, 0.58, d, matStd("#e5e7eb", { roughness: 0.55 }), 0, 0.29, 0));
        break;
      default:
        break;
    }
    group.add(fg);
  }

  function addWallSegment(parent, x, z, w, d, wallMat, h) {
    const mesh = makeBox(w, h, d, wallMat, x, h / 2, z, true, true);
    mesh.userData.baseHeight = h;
    parent.add(mesh);
    wallMeshes.push(mesh);
  }

  function buildFloorGroup(floorData, pal, baseY) {
    const g = new THREE.Group();
    g.position.y = baseY;
    g.userData.level = floorData.level;

    // 1. 각 방 바닥 슬래브
    const roomWallMat = matStd(pal.wall || "#f6f5f1", { roughness: 0.88 });
    const bathWallMat = matStd(pal.bathAccent || pal.bathWall || "#e2e8f0", { roughness: 0.45 });
    const railGlassMat = matStd("#dbeafe", { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.42 });

    // 전체 하부 베이스 슬래브
    const baseSlab = makeBox(floorData.width + 0.24, 0.14, floorData.depth + 0.24, matStd("#d8dde5", { roughness: 0.85 }), 0, -0.09, 0, false, true);
    g.add(baseSlab);

    for (const room of floorData.rooms) {
      const fMat = getFloorMaterial(room, pal);
      const slab = makeBox(room.w, 0.04, room.d, fMat, room.x, -0.02, room.z, false, true);
      slab.userData = { room, floorData, baseY };
      floorFloorMeshes.push(slab);
      g.add(slab);

      if (room.type === "balcony") {
        // 발코니 유리 난간 (낮은 높이 고정)
        const isWide = room.w >= room.d;
        if (isWide) {
          const zEdge = room.z > 0 ? room.z + room.d / 2 : room.z - room.d / 2;
          g.add(makeBox(room.w, 1.05, 0.06, railGlassMat, room.x, 0.525, zEdge, false));
          g.add(makeBox(room.w, 0.06, 0.1, matStd("#64748b"), room.x, 1.06, zEdge, false));
        } else {
          const xEdge = room.x > 0 ? room.x + room.w / 2 : room.x - room.w / 2;
          g.add(makeBox(0.06, 1.05, room.d, railGlassMat, xEdge, 0.525, room.z, false));
          g.add(makeBox(0.1, 0.06, room.d, matStd("#64748b"), xEdge, 1.06, room.z, false));
        }
        continue;
      }

      // 방 간 얇은 칸막이 벽 (오픈형 LDK·주방은 벽 생략으로 시야 확보)
      const wm = room.type === "bath" ? bathWallMat : roomWallMat;
      const t = 0.09;
      if (room.type !== "kitchen" && room.type !== "ldk" && room.type !== "hall") {
        addWallSegment(g, room.x, room.z - room.d / 2, room.w, t, wm, WALL_H_FULL);
        addWallSegment(g, room.x, room.z + room.d / 2, room.w, t, wm, WALL_H_FULL);
        addWallSegment(g, room.x - room.w / 2, room.z, t, room.d, wm, WALL_H_FULL);
        addWallSegment(g, room.x + room.w / 2, room.z, t, room.d, wm, WALL_H_FULL);
      }
    }

    // 2. 건물 외곽 벽
    const hw = floorData.width / 2;
    const hd = floorData.depth / 2;
    const extT = 0.14;
    addWallSegment(g, 0, -hd, floorData.width + extT, extT, roomWallMat, WALL_H_FULL);
    addWallSegment(g, 0, hd, floorData.width + extT, extT, roomWallMat, WALL_H_FULL);
    addWallSegment(g, -hw, 0, extT, floorData.depth + extT, roomWallMat, WALL_H_FULL);
    addWallSegment(g, hw, 0, extT, floorData.depth + extT, roomWallMat, WALL_H_FULL);

    // 3. 창문 / 발코니 샤시 / 반투명 유리 슬라이딩 도어 / 현관문
    const winGlass = matStd("#cfe9f7", { roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.55 });
    const slideGlass = matStd(pal.glassDoor || "#7ec4cf", { roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.52 });
    const frameMat = matStd("#3f4752", { roughness: 0.5, metalness: 0.4 });
    const entryDoorMat = matStd("#40312a", { roughness: 0.55 });

    for (const op of floorData.openings || []) {
      const isX = op.axis === "x";
      const ow = isX ? op.w : 0.18;
      const od = isX ? 0.18 : op.w;
      if (op.kind === "balcony_door" || op.kind === "window") {
        const h = op.kind === "balcony_door" ? 2.05 : 1.15;
        const cy = op.kind === "balcony_door" ? h / 2 : 1.35;
        g.add(makeBox(ow, h, od, winGlass, op.x, cy, op.z, false));
        g.add(makeBox(ow + 0.06, 0.08, od + 0.04, frameMat, op.x, cy + h / 2, op.z, false));
        g.add(makeBox(ow + 0.06, 0.08, od + 0.04, frameMat, op.x, cy - h / 2, op.z, false));
      } else if (op.kind === "glass_slide") {
        g.add(makeBox(ow, 2.05, od, slideGlass, op.x, 1.025, op.z, false));
        g.add(makeBox(ow + 0.04, 0.07, od + 0.04, frameMat, op.x, 2.07, op.z, false));
      } else if (op.kind === "entry_door") {
        g.add(makeBox(ow, 2.1, od, entryDoorMat, op.x, 1.05, op.z, true));
      }
    }

    // 4. 가구 그룹 (ON/OFF 토글 지원)
    const fg = new THREE.Group();
    for (const f of floorData.furniture || []) {
      addFurnitureItem(fg, f, pal);
    }
    fg.visible = showFurniture;
    g.add(fg);
    furnitureGroups.push(fg);

    // 5. 방 핫스팟 좌표 등록
    const hotspotLayer = document.getElementById("room3d-hotspots");
    for (const room of floorData.rooms) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "room3d-hotspot";
      btn.dataset.roomId = room.id;
      btn.textContent = `${room.name}`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        focusRoom(room, floorData, baseY);
      });
      if (hotspotLayer) hotspotLayer.appendChild(btn);
      hotspotEntries.push({
        el: btn,
        room,
        level: floorData.level,
        worldPos: new THREE.Vector3(room.x, baseY + 1.3, room.z),
      });
    }

    scene.add(g);
    floorGroups.push(g);
  }

  function applyWallHeight() {
    for (const m of wallMeshes) {
      const targetH = cutawayWalls ? Math.min(WALL_H_LOW, m.userData.baseHeight) : m.userData.baseHeight;
      const ratio = targetH / m.userData.baseHeight;
      m.scale.y = ratio;
      m.position.y = targetH / 2;
    }
  }

  function applyFloorVisibility() {
    for (const fg of floorGroups) {
      if (!currentModel || !currentModel.has_two_floors || currentFloorFilter === "all") {
        fg.visible = true;
      } else {
        fg.visible = fg.userData.level === currentFloorFilter;
      }
    }
  }

  function setCameraGoal(eye, target, durationMs = 650) {
    if (!camera || !controls) return;
    camAnim = {
      startEye: camera.position.clone(),
      endEye: new THREE.Vector3(eye[0], eye[1], eye[2]),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(target[0], target[1], target[2]),
      t0: performance.now(),
      duration: durationMs,
    };
  }

  function setOverviewCamera() {
    if (!currentModel) return;
    const isTwo = currentModel.has_two_floors && currentFloorFilter === "all";
    const f = currentModel.floors.find((x) => x.level === currentFloorFilter) || currentModel.floors[0];
    const span = Math.max(f.width, f.depth);
    const aspectFactor = camera && camera.aspect < 1.15 ? 1.15 : 1.0;
    const yOff = currentModel.has_two_floors && currentFloorFilter === 2 ? FLOOR_GAP : 0;
    const eye = isTwo
      ? [span * 1.15 * aspectFactor, span * 0.95 * aspectFactor + FLOOR_GAP, span * 1.15 * aspectFactor]
      : [span * 0.78 * aspectFactor, span * 0.88 * aspectFactor, span * 0.85 * aspectFactor];
    const target = isTwo ? [0, FLOOR_GAP * 0.55, 0] : [0, yOff + 0.5, 0];
    setCameraGoal(eye, target, 600);
    activeRoomId = null;
    updateRoomChipActive();
  }

  function setTop2DCamera() {
    if (!currentModel) return;
    const f = currentModel.floors.find((x) => x.level === currentFloorFilter) || currentModel.floors[0];
    const span = Math.max(f.width, f.depth);
    const yOff = currentModel.has_two_floors && currentFloorFilter === 2 ? FLOOR_GAP : 0;
    setCameraGoal([0, yOff + span * 1.48, 0.01], [0, yOff, 0], 550);
    activeRoomId = null;
    updateRoomChipActive();
  }

  function focusRoom(room, floorData, baseY) {
    activeRoomId = room.id;
    updateRoomChipActive();
    if (currentModel.has_two_floors && currentFloorFilter !== "all" && currentFloorFilter !== floorData.level) {
      currentFloorFilter = floorData.level;
      applyFloorVisibility();
      updateFloorButtons();
    }
    const eye = room.cam_eye ? [room.cam_eye[0], room.cam_eye[1] + baseY, room.cam_eye[2]] : [room.x + 1.2, baseY + 1.55, room.z + 1.4];
    const rawLook = room.cam_look ? [room.cam_look[0], room.cam_look[1] + baseY, room.cam_look[2]] : [room.x, baseY + 1.1, room.z];
    // 1인칭 시선 회전 시 벽 밖으로 튕기지 않도록 타겟 거리를 1.6m로 정규화
    const dx = rawLook[0] - eye[0];
    const dy = rawLook[1] - eye[1];
    const dz = rawLook[2] - eye[2];
    const dist = Math.hypot(dx, dy, dz) || 1;
    const look = [eye[0] + (dx / dist) * 1.6, eye[1] + (dy / dist) * 1.6, eye[2] + (dz / dist) * 1.6];
    setCameraGoal(eye, look, 650);
    renderSidePhotos(room);
  }

  function clearMoveKeys() {
    for (const k of Object.keys(moveKeys)) moveKeys[k] = false;
    document.querySelectorAll("#room3d-move-pad [data-move]").forEach((b) => b.classList.remove("is-pressed"));
  }

  function enterEyeLevelView() {
    if (!camera || !controls || !currentModel) return;
    const activeFl = currentModel.floors.find((x) => x.level === currentFloorFilter) || currentModel.floors[0];
    const baseY = currentModel.has_two_floors && activeFl.level === 2 ? FLOOR_GAP : 0;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    let ex = camera.position.x;
    let ez = camera.position.z;
    const hw = activeFl.width / 2;
    const hd = activeFl.depth / 2;
    if (Math.abs(ex) > hw || Math.abs(ez) > hd || camera.position.y > baseY + 4) {
      const ldk = activeFl.rooms.find((r) => r.type === "ldk") || activeFl.rooms[0];
      ex = ldk.x;
      ez = ldk.z;
    }
    const eye = [ex, baseY + 1.55, ez];
    const look = [ex + dir.x * 1.6, baseY + 1.38, ez + dir.z * 1.6];
    setCameraGoal(eye, look, 500);
    syncCurrentRoomByPosition(true);
  }

  function syncCurrentRoomByPosition(forceUpdate = false) {
    if (!camera || !currentModel) return;
    const x = camera.position.x;
    const z = camera.position.z;
    const y = camera.position.y;
    const floorObj = currentModel.has_two_floors && currentFloorFilter === "all"
      ? (y >= FLOOR_GAP * 0.65 ? currentModel.floors[1] : currentModel.floors[0])
      : (currentModel.floors.find((f) => f.level === currentFloorFilter) || currentModel.floors[0]);
    if (!floorObj) return;
    let matched = null;
    for (const r of floorObj.rooms) {
      if (Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2) {
        matched = r;
        break;
      }
    }
    if (matched && (forceUpdate || matched.id !== activeRoomId)) {
      activeRoomId = matched.id;
      updateRoomChipActive();
      renderSidePhotos(matched);
    }
  }

  function applyContinuousMove(dt) {
    const moving = moveKeys.forward || moveKeys.backward || moveKeys.left || moveKeys.right || moveKeys.up || moveKeys.down;
    if (!moving || !camera || !controls || !currentModel) return;
    camAnim = null;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
    const speed = 3.4 * dt;
    const delta = new THREE.Vector3();
    if (moveKeys.forward) delta.addScaledVector(forward, speed);
    if (moveKeys.backward) delta.addScaledVector(forward, -speed);
    if (moveKeys.right) delta.addScaledVector(right, speed);
    if (moveKeys.left) delta.addScaledVector(right, -speed);
    if (moveKeys.up) delta.y += 2.2 * dt;
    if (moveKeys.down) delta.y -= 2.2 * dt;

    camera.position.add(delta);
    controls.target.add(delta);

    // 공간 밖으로 잃어버리지 않도록 여유 범위 클램프
    const maxW = Math.max(...currentModel.floors.map((f) => f.width)) / 2 + 6;
    const maxD = Math.max(...currentModel.floors.map((f) => f.depth)) / 2 + 6;
    const clampAxis = (val, limit) => Math.max(-limit, Math.min(limit, val));
    const nx = clampAxis(camera.position.x, maxW);
    const nz = clampAxis(camera.position.z, maxD);
    const ny = Math.max(0.55, Math.min(16, camera.position.y));
    controls.target.x += nx - camera.position.x;
    controls.target.z += nz - camera.position.z;
    controls.target.y += ny - camera.position.y;
    camera.position.set(nx, ny, nz);

    syncCurrentRoomByPosition(false);
  }

  function updateRoomChipActive() {
    document.querySelectorAll("#room3d-room-bar .room3d-chip").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.roomId === activeRoomId);
    });
    for (const h of hotspotEntries) {
      h.el.classList.toggle("is-active", h.room.id === activeRoomId);
    }
  }

  function updateLabelButton() {
    const btn = document.getElementById("btn-room3d-labels");
    if (!btn) return;
    btn.classList.toggle("is-active", showLabels);
    btn.textContent = showLabels ? "라벨 ON" : "라벨 OFF";
  }

  function updateFloorButtons() {
    document.querySelectorAll("#room3d-floor-btns .room3d-tool-btn").forEach((b) => {
      const val = b.dataset.floor === "all" ? "all" : Number(b.dataset.floor);
      b.classList.toggle("is-active", val === currentFloorFilter);
    });
  }

  function renderSidePhotos(room) {
    const panel = document.getElementById("room3d-photo-panel");
    if (!panel || !currentModel || !currentCompareItem) return;
    const photos = currentCompareItem.photos || [];
    const fpIdx = currentModel.floorplan_photo_idx;
    const fpPhoto = fpIdx != null && photos[fpIdx] ? photos[fpIdx] : null;

    const targetIndices = room && room.photo_indices && room.photo_indices.length
      ? room.photo_indices
      : photos.slice(0, 6).map((_, i) => i).filter((i) => i !== fpIdx);

    const uniqueIndices = Array.from(new Set(targetIndices)).filter((i) => photos[i]);
    const roomJoText = room && room.jo && !String(room.name || "").includes("조") ? ` (${room.jo}조)` : "";
    const headerTitle = room ? `${room.name}${roomJoText} 실제 사진` : "대표 실내 사진";

    panel.innerHTML = `
      <div class="room3d-side-section">
        <div class="room3d-side-head">
          <strong>${escapeHtml(headerTitle)}</strong>
          <span>${uniqueIndices.length}장</span>
        </div>
        <div class="room3d-real-grid">
          ${uniqueIndices
            .map(
              (idx) => `
              <button type="button" class="room3d-real-photo" data-open-lb-idx="${idx}" title="크게 보기">
                <img src="${escapeHtml(photos[idx].url)}" alt="${escapeHtml(photos[idx].caption || headerTitle)}" loading="lazy" referrerpolicy="no-referrer" />
                ${photos[idx].caption ? `<span>${escapeHtml(photos[idx].caption)}</span>` : ""}
              </button>`
            )
            .join("")}
        </div>
      </div>
      ${
        fpPhoto
          ? `<div class="room3d-side-section">
              <div class="room3d-side-head">
                <strong>원본 평면도 대조</strong>
                <span>클릭 확대</span>
              </div>
              <button type="button" class="room3d-fp-box" data-open-lb-idx="${fpIdx}">
                <img src="${escapeHtml(fpPhoto.url)}" alt="${escapeHtml(currentModel.name)} 원본 평면도" loading="lazy" referrerpolicy="no-referrer" />
              </button>
            </div>`
          : ""
      }
      <p class="room3d-disclaimer">3D 공간은 원본 평면도 비율과 실제 사진의 마감 색감을 토대로 재구성한 시뮬레이션이며, 실제 치수·가구 배치는 위 원본 사진과 다를 수 있습니다.</p>
    `;

    panel.querySelectorAll("[data-open-lb-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.openLbIdx || 0);
        if (window.MitoOpenPhotoLightbox) {
          window.MitoOpenPhotoLightbox(currentModel.building_id, idx);
        }
      });
    });
  }

  function escapeHtml(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRoomChips() {
    const bar = document.getElementById("room3d-room-bar");
    if (!bar || !currentModel) return;
    const chips = [];
    currentModel.floors.forEach((fl, fi) => {
      const baseY = fi * FLOOR_GAP;
      for (const room of fl.rooms) {
        if (room.type === "hall") continue;
        chips.push({ room, fl, baseY });
      }
    });
    bar.innerHTML = chips
      .map(
        ({ room, fl }) =>
          `<button type="button" class="room3d-chip" data-room-id="${escapeHtml(room.id)}">${currentModel.has_two_floors ? `<small>${fl.level}F</small> ` : ""}${escapeHtml(room.name)}</button>`
      )
      .join("");
    bar.querySelectorAll(".room3d-chip").forEach((btn, i) => {
      btn.addEventListener("click", () => {
        const c = chips[i];
        focusRoom(c.room, c.fl, c.baseY);
      });
    });
  }

  function rectsOverlap(a, b) {
    return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  }

  const ROOM_LABEL_PRIORITY = {
    ldk: 0,
    kitchen: 1,
    bed: 2,
    tatami: 3,
    bath: 4,
    entry: 5,
    balcony: 6,
  };

  function updateHotspots() {
    const wrap = document.getElementById("room3d-canvas-wrap");
    if (!wrap || !camera || !currentModel) return;
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height) return;

    const wrapRect = wrap.getBoundingClientRect();
    const blocked = [];
    const padEl = document.getElementById("room3d-move-pad");
    if (padEl && padEl.offsetParent !== null) {
      const pr = padEl.getBoundingClientRect();
      if (pr.width > 0 && pr.height > 0) {
        blocked.push([
          pr.left - wrapRect.left - 6,
          pr.top - wrapRect.top - 6,
          pr.right - wrapRect.left + 6,
          pr.bottom - wrapRect.top + 6,
        ]);
      }
    }
    const hintEl = wrap.querySelector(".room3d-hint");
    if (hintEl && hintEl.offsetParent !== null) {
      const hr = hintEl.getBoundingClientRect();
      if (hr.width > 0 && hr.height > 0) {
        blocked.push([
          hr.left - wrapRect.left - 4,
          hr.top - wrapRect.top - 4,
          hr.right - wrapRect.left + 4,
          hr.bottom - wrapRect.top + 4,
        ]);
      }
    }

    const candidates = [...hotspotEntries].sort((a, b) => {
      const aAct = a.room.id === activeRoomId ? 0 : 1;
      const bAct = b.room.id === activeRoomId ? 0 : 1;
      if (aAct !== bAct) return aAct - bAct;
      const aPri = ROOM_LABEL_PRIORITY[a.room.type] ?? 10;
      const bPri = ROOM_LABEL_PRIORITY[b.room.type] ?? 10;
      if (aPri !== bPri) return aPri - bPri;
      return (b.room.w * b.room.d) - (a.room.w * a.room.d);
    });

    for (const h of candidates) {
      if (!showLabels && h.room.id !== activeRoomId) {
        h.el.style.display = "none";
        continue;
      }
      const floorOk = !currentModel.has_two_floors || currentFloorFilter === "all" || currentFloorFilter === h.level;
      if (!floorOk) {
        h.el.style.display = "none";
        continue;
      }
      const p = h.worldPos.clone().project(camera);
      if (p.z < -1 || p.z > 1) {
        h.el.style.display = "none";
        continue;
      }
      const x = (p.x * 0.5 + 0.5) * width;
      const y = (-p.y * 0.5 + 0.5) * height;
      if (x < 0 || x > width || y < 0 || y > height) {
        h.el.style.display = "none";
        continue;
      }
      h.el.style.display = "inline-flex";
      const rw = h.el.offsetWidth || 68;
      const rh = h.el.offsetHeight || 22;
      const rect = [x - rw / 2 - 4, y - rh / 2 - 4, x + rw / 2 + 4, y + rh / 2 + 4];
      const outOfBounds = rect[0] < 2 || rect[1] < 2 || rect[2] > width - 2 || rect[3] > height - 2;
      const collides = outOfBounds || blocked.some((b) => rectsOverlap(rect, b));
      if (collides) {
        h.el.style.display = "none";
        continue;
      }
      h.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      blocked.push(rect);
    }
  }

  function animate(now) {
    animId = requestAnimationFrame(animate);
    const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = now;
    if (camAnim && camera && controls) {
      const elapsed = now - camAnim.t0;
      const rawT = Math.min(1, elapsed / camAnim.duration);
      const t = 1 - Math.pow(1 - rawT, 3);
      camera.position.lerpVectors(camAnim.startEye, camAnim.endEye, t);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, t);
      if (rawT >= 1) camAnim = null;
    }
    applyContinuousMove(dt);
    if (controls) controls.update();
    if (renderer && scene && camera) renderer.render(scene, camera);
    updateHotspots();
  }

  function syncRendererSize() {
    const wrap = document.getElementById("room3d-canvas-wrap");
    if (!wrap || !renderer || !camera) return;
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function ensureRenderer() {
    const wrap = document.getElementById("room3d-canvas-wrap");
    if (!wrap) return false;
    if (typeof THREE === "undefined" || !THREE.OrbitControls) {
      wrap.innerHTML = `<div class="empty-state">3D 엔진(Three.js)을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</div>`;
      return false;
    }
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputEncoding = THREE.sRGBEncoding;
      wrap.prepend(renderer.domElement);
    }
    if (!scene) {
      scene = new THREE.Scene();
      scene.background = new THREE.Color("#e8eef5");
    }
    if (!camera) {
      camera = new THREE.PerspectiveCamera(50, Math.max(1, wrap.clientWidth) / Math.max(1, wrap.clientHeight), 0.1, 120);
    }
    if (!controls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.85;
      controls.minDistance = 0.2;
      controls.maxDistance = 32;
      controls.enablePan = true;
      controls.screenSpacePanning = false;
      controls.panSpeed = 1.1;
      controls.rotateSpeed = 0.75;
      controls.addEventListener("start", () => {
        camAnim = null;
      });
    }
    if (!raycaster) {
      raycaster = new THREE.Raycaster();
      renderer.domElement.addEventListener("dblclick", (e) => {
        if (!currentModel || !camera || !floorFloorMeshes.length) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const visibleFloors = floorFloorMeshes.filter((m) => m.parent && m.parent.visible);
        const hits = raycaster.intersectObjects(visibleFloors, false);
        if (!hits.length) return;
        const hit = hits[0];
        const pt = hit.point;
        const { room, baseY } = hit.object.userData || {};
        if (typeof baseY !== "number") return;
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        dir.y = 0;
        if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
        dir.normalize();
        const eye = [pt.x, baseY + 1.55, pt.z];
        const look = [pt.x + dir.x * 1.6, baseY + 1.35, pt.z + dir.z * 1.6];
        setCameraGoal(eye, look, 450);
        if (room) {
          activeRoomId = room.id;
          updateRoomChipActive();
          renderSidePhotos(room);
        }
      });
    }
    syncRendererSize();
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    if (!resizeObserver) {
      resizeObserver = new ResizeObserver(() => {
        syncRendererSize();
      });
      resizeObserver.observe(wrap);
      window.addEventListener("resize", syncRendererSize);
    }
    return true;
  }

  function buildSceneForModel(model) {
    disposeSceneResources();
    // 조명 구성
    const hemi = new THREE.HemisphereLight("#ffffff", "#cfd8e3", 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight("#fff7e8", 0.92);
    sun.position.set(10, 18, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    scene.add(sun);

    const fill = new THREE.DirectionalLight("#dbeafe", 0.35);
    fill.position.set(-10, 8, -10);
    scene.add(fill);

    // 층별 모델 빌드
    model.floors.forEach((fl, idx) => {
      buildFloorGroup(fl, model.palette, idx * FLOOR_GAP);
    });
    applyWallHeight();
    applyFloorVisibility();
  }

  function bindUiEventsOnce() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("room3d-select")?.addEventListener("change", (e) => {
      open(e.target.value);
    });
    document.getElementById("btn-room3d-overview")?.addEventListener("click", () => setOverviewCamera());
    document.getElementById("btn-room3d-top")?.addEventListener("click", () => setTop2DCamera());
    document.getElementById("btn-room3d-walls")?.addEventListener("click", (e) => {
      cutawayWalls = !cutawayWalls;
      e.currentTarget.classList.toggle("is-active", cutawayWalls);
      e.currentTarget.textContent = cutawayWalls ? "벽 낮춤 ON" : "벽 전체높이";
      applyWallHeight();
    });
    document.getElementById("btn-room3d-furn")?.addEventListener("click", (e) => {
      showFurniture = !showFurniture;
      e.currentTarget.classList.toggle("is-active", showFurniture);
      e.currentTarget.textContent = showFurniture ? "가구 ON" : "가구 OFF";
      for (const fg of furnitureGroups) fg.visible = showFurniture;
    });
    document.getElementById("btn-room3d-labels")?.addEventListener("click", () => {
      showLabels = !showLabels;
      updateLabelButton();
    });
    document.querySelectorAll("#room3d-floor-btns .room3d-tool-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentFloorFilter = btn.dataset.floor === "all" ? "all" : Number(btn.dataset.floor);
        updateFloorButtons();
        applyFloorVisibility();
        setOverviewCamera();
      });
    });
    document.getElementById("btn-room3d-eye")?.addEventListener("click", () => enterEyeLevelView());
    document.querySelectorAll("#room3d-move-pad [data-move]").forEach((btn) => {
      const dir = btn.dataset.move;
      const start = (e) => {
        e.preventDefault();
        moveKeys[dir] = true;
        btn.classList.add("is-pressed");
      };
      const stop = () => {
        moveKeys[dir] = false;
        btn.classList.remove("is-pressed");
      };
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointerleave", stop);
      btn.addEventListener("pointercancel", stop);
    });
    const codeToMove = {
      KeyW: "forward",
      ArrowUp: "forward",
      KeyS: "backward",
      ArrowDown: "backward",
      KeyA: "left",
      ArrowLeft: "left",
      KeyD: "right",
      ArrowRight: "right",
      KeyQ: "down",
      KeyE: "up",
    };
    const isMoveAllowed = () => {
      const dlg = document.getElementById("room3d-dialog");
      const lb = document.getElementById("photo-lightbox-dialog");
      if (!dlg || !dlg.open || (lb && lb.open)) return false;
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      return !["INPUT", "SELECT", "TEXTAREA"].includes(tag);
    };
    document.addEventListener("keydown", (e) => {
      const key = codeToMove[e.code];
      if (!key || !isMoveAllowed()) return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      moveKeys[key] = true;
    });
    document.addEventListener("keyup", (e) => {
      const key = codeToMove[e.code];
      if (!key) return;
      moveKeys[key] = false;
    });
    window.addEventListener("blur", clearMoveKeys);
    document.getElementById("room3d-dialog")?.addEventListener("close", () => {
      close();
    });
  }

  function populateSelect(activeId) {
    const sel = document.getElementById("room3d-select");
    if (!sel) return;
    const models = getRegistry().models;
    sel.innerHTML = Object.values(models)
      .map((m) => `<option value="${escapeHtml(m.building_id)}" ${m.building_id === activeId ? "selected" : ""}>${escapeHtml(m.name)} (${m.layout} · ${m.area_sqm}㎡)</option>`)
      .join("");
  }

  function open(buildingId) {
    const resolvedId = resolveId(buildingId);
    const reg = getRegistry();
    const model = reg.models[resolvedId];
    if (!model) return;
    const cmpMap = (window.MITO_COMPARE && window.MITO_COMPARE.by_building_id) || {};
    currentModel = model;
    currentCompareItem = cmpMap[resolvedId] || { photos: [] };
    currentFloorFilter = 1;
    activeRoomId = null;
    showLabels = window.innerWidth >= 768;

    const dlg = document.getElementById("room3d-dialog");
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();

    bindUiEventsOnce();
    updateLabelButton();
    populateSelect(resolvedId);

    const floorBtns = document.getElementById("room3d-floor-btns");
    if (floorBtns) {
      floorBtns.hidden = !model.has_two_floors;
      updateFloorButtons();
    }
    const metaEl = document.getElementById("room3d-meta");
    if (metaEl) {
      metaEl.textContent = `${model.layout} · ${model.area_sqm}㎡ · ${model.rent_man}만엔 · ${model.direction}`;
    }

    if (!ensureRenderer()) return;
    buildSceneForModel(model);
    renderRoomChips();

    // 기본: LDK 방 사진 노출, 카메라는 조감도
    const firstLdk = model.floors[0].rooms.find((r) => r.type === "ldk") || model.floors[0].rooms[0];
    renderSidePhotos(firstLdk);
    requestAnimationFrame(() => {
      syncRendererSize();
      setOverviewCamera();
    });
    setOverviewCamera();

    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(animate);
  }

  function close() {
    clearMoveKeys();
    lastFrameTime = 0;
    cancelAnimationFrame(animId);
    animId = null;
    camAnim = null;
    disposeSceneResources();
  }

  window.MitoRoom3D = { open, close, hasModel, getExcludedReason };
})();
