/**
 * The 3D particle scene behind the site.
 * home → eight-pointed Samarkand star · articles/pages → open book · archive/issues → stack
 * board → globe · everything else → slow starfield. The cursor pushes particles aside.
 *
 * On every page a deep tunnel of stars streams toward the viewer while scrolling down (back while
 * scrolling up). Pages with a scroll story (the home page) mark their sections with data-story; scrolling then
 * moves the particles from one figure to the next: the star → a gilded frame around the current
 * issue → one small star on each "how to publish" step → a calm field of stars.
 */
import * as THREE from "three";
import { lowPower } from "@/lib/fx";

export type SceneMode = "star" | "split4" | "book" | "stack" | "globe" | "field" | `text:${string}` | `glyph:${string}`;
/** One chapter of a scroll story: the section, what the particles become there, and the elements they gather around. */
export type StoryKind = "star" | "frame" | "steps" | "field";
export type StoryAnchor = { el: Element; kind: StoryKind; target?: Element | null; slots?: Element[] };
/** Finds the page's story chapters (null: no story here); called again when the page changes. */
export type StoryProvider = () => StoryAnchor[] | null;
export type SceneApi = {
  setMode(m: SceneMode): void; setStory(p: StoryProvider | null): void;
  setTheme(light: boolean): void; burst(): void; dispose(): void;
};

export function createScene(canvas: HTMLCanvasElement): SceneApi {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const noop: SceneApi = { setMode() {}, setStory() {}, setTheme() {}, burst() {}, dispose() {} };
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" }); } catch { return noop; }
  const small = lowPower();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1 : 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const N = small ? 2400 : 9000;
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const PAL = {
    dark: { gold: "#e8b13a", turq: "#3cc8bb", ivory: "#f6f2e7", lapis: "#5a7ee0" },
    light: { gold: "#b07d10", turq: "#0f8f84", ivory: "#1a2a5c", lapis: "#3557b8" },
  };
  const role = new Uint8Array(N); // 0 gold, 1 turq, 2 ivory, 3 lapis
  const sizes = new Float32Array(N), seeds = new Float32Array(N);

  /* ---------- shape builders: each fills a Float32Array of N*3 */
  const R = 2.6;
  const poly = (n: number, f: (k: number) => number[]) => Array.from({ length: n }, (_, k) => f(k));
  const starPoly = poly(16, (k) => { const a = (k * Math.PI) / 8 + Math.PI / 8, r = k % 2 === 0 ? R : R * 0.7654; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const octa = poly(8, (k) => { const a = (k * Math.PI) / 4; return [Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52]; });
  const rosette = poly(16, (k) => { const a = (k * Math.PI) / 8, r = k % 2 === 0 ? R * 0.34 : R * 0.22; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const onPoly = (pl: number[][], t: number) => { const n = pl.length, f = t * n, i = Math.floor(f) % n, u = f - Math.floor(f), a = pl[i], b = pl[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };

  const star = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = Math.random(); let x: number, y: number, z: number;
    if (r < 0.42) { [x, y] = onPoly(starPoly, Math.random()); z = (Math.random() < 0.5 ? -1 : 1) * 0.18 + rand(-0.04, 0.04); role[i] = 0; sizes[i] = rand(1.2, 2.4); }
    else if (r < 0.6) {
      const sq = Math.random() < 0.5 ? 0 : Math.PI / 4, tt = Math.random() * 4, side = Math.floor(tt), u = tt - side, h = R * 0.62;
      const c = [[-h, -h], [h, -h], [h, h], [-h, h]], a = c[side], b = c[(side + 1) % 4];
      const px = a[0] + (b[0] - a[0]) * u, py = a[1] + (b[1] - a[1]) * u;
      x = px * Math.cos(sq) - py * Math.sin(sq); y = px * Math.sin(sq) + py * Math.cos(sq); z = rand(-0.06, 0.06); role[i] = 1; sizes[i] = rand(0.8, 1.6);
    }
    else if (r < 0.72) { [x, y] = onPoly(octa, Math.random()); z = rand(-0.1, 0.1); role[i] = 1; sizes[i] = rand(1, 2); }
    else if (r < 0.8) { [x, y] = onPoly(rosette, Math.random()); z = rand(-0.05, 0.05); role[i] = 0; sizes[i] = rand(1, 2.2); }
    else if (r < 0.88) { const a = Math.random() * Math.PI * 2, rr = R * 1.22; x = Math.cos(a) * rr; y = Math.sin(a) * rr; z = rand(-0.05, 0.05); role[i] = 2; sizes[i] = rand(0.6, 1.2); }
    else { const a = Math.random() * Math.PI * 2, rr = R * rand(0.2, 1.9); x = Math.cos(a) * rr; y = Math.sin(a) * rr; z = rand(-0.6, 0.6); role[i] = Math.random() < 0.5 ? 3 : 2; sizes[i] = rand(0.4, 1.1); }
    star.set([x, y, z], i * 3); seeds[i] = Math.random() * 100;
  }

  // Open book: two pages curving up from the spine, with lines of "text".
  const book = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const side = i % 2 ? 1 : -1, r = Math.random();
    let u = Math.random(), v = rand(-1, 1);
    if (r < 0.55) { v = Math.round(v * 11) / 11 + rand(-0.008, 0.008); u = rand(0.12, 0.92); } // text lines
    else if (r < 0.75) { const e = Math.floor(Math.random() * 3); if (e === 0) u = 1; else v = e === 1 ? -1 : 1; } // page edges
    const x = side * u * 2.5, y = v * 1.7, z = Math.sin(u * Math.PI * 0.9) * 0.55 - u * 0.25 + rand(-0.02, 0.02);
    book.set([x, y, z], i * 3);
  }

  // Stack of six issues, fanned slightly.
  const stack = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const k = i % 6, w = 1.7, h = 2.3, r = Math.random();
    let x = rand(-w, w), y = rand(-h, h);
    if (r < 0.6) { const e = Math.floor(Math.random() * 4); if (e < 2) x = e ? w : -w; else y = e === 2 ? h : -h; }
    const ang = (k - 2.5) * 0.07, ox = (k - 2.5) * 0.28, oz = (k - 2.5) * 0.32;
    stack.set([x * Math.cos(ang) - y * Math.sin(ang) + ox, x * Math.sin(ang) + y * Math.cos(ang) - (k - 2.5) * 0.12, oz + rand(-0.02, 0.02)], i * 3);
  }

  // Globe with latitude/longitude lines.
  const globe = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = Math.random(), G = 2.4; let lat: number, lon: number;
    if (r < 0.35) { lat = (Math.round(rand(-1, 1) * 4) / 4) * (Math.PI / 2) * 0.95; lon = rand(0, Math.PI * 2); }
    else if (r < 0.7) { lon = (Math.round(rand(0, 12)) / 12) * Math.PI * 2; lat = rand(-Math.PI / 2, Math.PI / 2); }
    else { lat = Math.asin(rand(-1, 1)); lon = rand(0, Math.PI * 2); }
    globe.set([G * Math.cos(lat) * Math.cos(lon), G * Math.sin(lat), G * Math.cos(lat) * Math.sin(lon)], i * 3);
  }

  const field = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) field.set([rand(-11, 11), rand(-7, 7), rand(-9, 2)], i * 3);
  // The star split into four small stars in a row: one per step of "how to publish".
  const split4 = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const k = i % 4, sc = 0.42, a = (k - 1.5) * 0.35 + (k % 2 ? 0.2 : -0.2), c = Math.cos(a), sn = Math.sin(a);
    const x = star[i * 3] * sc, y = star[i * 3 + 1] * sc;
    split4.set([(k - 1.5) * 2.98 + x * c - y * sn, x * sn + y * c, star[i * 3 + 2] * sc], i * 3);
  }
  const SHAPES: Record<string, Float32Array> = { star, split4, book, stack, globe, field };

  /*
   * Gilded frame, like the illuminated border around a manuscript page: two thin rules, an
   * eight-pointed star at each corner, a small diamond in the middle of each side and a little
   * gold dust outside. A quarter of the particles stay out of it as faint, far-away stars, so the
   * border reads as a fine line. Built in world units for the size of the element it surrounds.
   * gildU = where a particle sits along the border (0..1), for the glint that runs around it.
   */
  const gilded = new Float32Array(N * 3), gildU = new Float32Array(N);
  // each particle's fixed place in the frame (part, position along it, ornament point, jitter), so the
  // frame can follow an element that changes size (a book opening) without its particles jumping
  const gPart = new Uint8Array(N), gU = new Float32Array(N), gA = new Float32Array(N), gB = new Float32Array(N), gC = new Float32Array(N), gZ = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = Math.random();
    gPart[i] = r < 0.3 ? 0 : r < 0.46 ? 1 : r < 0.665 ? 2 : r < 0.69 ? 3 : r < 0.75 ? 4 : 5;
    gU[i] = Math.random(); gA[i] = Math.random(); gB[i] = Math.random(); gC[i] = Math.random(); gZ[i] = Math.random() * 2 - 1;
  }
  let gildKey = "";
  function buildGilded(hw: number, hh: number) {
    const key = `${hw.toFixed(3)},${hh.toFixed(3)}`;
    if (key === gildKey) return;
    gildKey = key;
    const P = 4 * (hw + hh);
    // point on the border of a w×h rectangle, u = 0 at the top-left corner, clockwise
    const edge = (w: number, h: number, u: number): [number, number] => {
      let d = u * 4 * (w + h);
      if (d < 2 * w) return [-w + d, h]; d -= 2 * w;
      if (d < 2 * h) return [w, h - d]; d -= 2 * h;
      if (d < 2 * w) return [w - d, -h]; d -= 2 * w;
      return [-w, -h + d];
    };
    const cornerU = [0, (2 * hw) / P, (2 * hw + 2 * hh) / P, (4 * hw + 2 * hh) / P];
    const corners = [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]];
    const mids: [number, number, number][] = [[0, hh, hw / P], [hw, 0, (2 * hw + hh) / P], [0, -hh, (3 * hw + 2 * hh) / P], [-hw, 0, (4 * hw + 3 * hh) / P]];
    const cr = Math.min(0.18, 0.12 * Math.min(hw, hh)), gap = 0.07;
    for (let i = 0; i < N; i++) {
      let x: number, y: number, z = gZ[i] * 0.03, u = gU[i];
      switch (gPart[i]) {
        case 0: [x, y] = edge(hw, hh, u); break;                // outer rule
        case 1: [x, y] = edge(hw - gap, hh - gap, u); break;    // inner rule
        case 2: {                                                // a star at each corner
          const c = Math.floor(gA[i] * 4), [px, py] = gB[i] < 0.75 ? onPoly(starPoly, gC[i]) : onPoly(rosette, gC[i]);
          x = corners[c][0] + (px * cr) / R; y = corners[c][1] + (py * cr) / R; u = cornerU[c]; z = gZ[i] * 0.05; break;
        }
        case 3: {                                                // a small diamond mid-side
          const m = mids[Math.floor(gA[i] * 4)], a = Math.floor(gB[i] * 4) * (Math.PI / 2), b = a + Math.PI / 2, f = gC[i], d = cr * 0.9;
          x = m[0] + (Math.cos(a) * (1 - f) + Math.cos(b) * f) * d; y = m[1] + (Math.sin(a) * (1 - f) + Math.sin(b) * f) * d; u = m[2]; break;
        }
        case 4: {                                                // gold dust just outside: no glint
          const o = 0.04 + gA[i] * 0.26; [x, y] = edge(hw + o, hh + o, u);
          x += (gB[i] - 0.5) * 0.1; y += (gC[i] - 0.5) * 0.1; z = gZ[i] * 0.4; u = -1; break;
        }
        default:                                                 // far away, around the whole screen
          x = field[i * 3]; y = field[i * 3 + 1]; z = field[i * 3 + 2] - 4; u = -1;
      }
      gilded[i * 3] = x; gilded[i * 3 + 1] = y; gilded[i * 3 + 2] = z; gildU[i] = u;
    }
  }

  // Each particle's own timing and flight path when a story figure changes into the next one:
  // particles near the star's centre leave first, and each lifts toward the viewer on the way.
  const delay = new Float32Array(N), driftX = new Float32Array(N), driftY = new Float32Array(N), lift = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    delay[i] = Math.min(1, 0.5 * Math.random() + 0.5 * (Math.hypot(star[i * 3], star[i * 3 + 1]) / (R * 1.9)));
    driftX[i] = Math.cos(seeds[i]); driftY[i] = Math.sin(seeds[i] * 1.7); lift[i] = 0.9 + ((seeds[i] * 7.31) % 1) * 1.2;
  }

  /** Sample the pixels of rendered text and spread the particles over them. */
  function textShape(text: string, big: boolean): Float32Array | null {
    const c = document.createElement("canvas"), W = 640, H = 320;
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    if (!g) return null;
    const fam = getComputedStyle(document.body).getPropertyValue("--font-serif") || "sans-serif";
    let size = big ? 300 : 210;
    g.font = `400 ${size}px ${fam}`;
    while (g.measureText(text).width > W * 0.92 && size > 40) { size -= 10; g.font = `400 ${size}px ${fam}`; }
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, W / 2, H / 2 + size * 0.04);
    const data = g.getImageData(0, 0, W, H).data, pts: number[] = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 128) pts.push(x, y);
    if (pts.length < 20) return null;
    const out = new Float32Array(N * 3), scale = 7 / W;
    for (let i = 0; i < N; i++) {
      const k = (Math.floor(Math.random() * (pts.length / 2))) * 2;
      out[i * 3] = (pts[k] - W / 2) * scale + rand(-0.01, 0.01);
      out[i * 3 + 1] = -(pts[k + 1] - H / 2) * scale + rand(-0.01, 0.01);
      out[i * 3 + 2] = rand(-0.25, 0.25);
    }
    return out;
  }

  /* ---------- particles */
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3); // short-lived velocity for the scatter burst
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(rand(-1, 1)), rr = rand(14, 22);
    pos.set([rr * Math.sin(b) * Math.cos(a), rr * Math.sin(b) * Math.sin(a), rr * Math.cos(b) - 6], i * 3);
  }
  const colors = new Float32Array(N * 3);
  const baseSizes = sizes.slice(); // sizes[] gets a glint on top while the gilded frame is shown
  let glinting = false;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPR: { value: renderer.getPixelRatio() }, uOpacity: { value: 1 } },
    // depth of field: far particles grow larger, softer and dimmer
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; varying float vBlur; uniform float uPR;
      void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        vBlur = clamp((-mv.z - 8.5) / 9.0, 0.0, 1.0);
        gl_PointSize = size * uPR * (26.0 / -mv.z) * (1.0 + vBlur * 1.4); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vColor; varying float vBlur; uniform float uOpacity;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a = mix(a * a, a * 0.55, vBlur); gl_FragColor = vec4(vColor, a * uOpacity * (1.0 - vBlur * 0.45)); }`,
  });
  const group = new THREE.Group();
  group.add(new THREE.Points(geo, mat));
  scene.add(group);

  /* ---------- constellation lines between neighbouring star particles */
  const pairs: number[] = [];
  {
    const cell = 0.32, grid = new Map<string, number[]>();
    for (let i = 0; i < N; i++) {
      if (role[i] > 1) continue;
      const key = Math.floor(star[i * 3] / cell) + "," + Math.floor(star[i * 3 + 1] / cell);
      if (!grid.has(key)) grid.set(key, []); grid.get(key)!.push(i);
    }
    const maxPairs = small ? 0 : 800;
    for (const list of grid.values()) {
      for (let a = 0; a < list.length && pairs.length < maxPairs; a += 6) {
        const i = list[a], j = list[(a + 3) % list.length];
        if (i !== j && Math.random() < 0.5) pairs.push(i, j);
      }
    }
  }
  const linePos = new Float32Array(pairs.length * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x3cc8bb, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  /* ---------- flight: a deep tunnel of stars that streams past as the page scrolls (every page) */
  const M = small ? 350 : 900, DEPTH = 42, NEAR = camera.position.z - 0.6;
  const fpos = new Float32Array(M * 3), fsize = new Float32Array(M);
  for (let i = 0; i < M; i++) {
    let x = 0, y = 0;
    do { x = rand(-14, 14); y = rand(-9, 9); } while (Math.abs(x) < 3.2 && Math.abs(y) < 2.2); // keep the middle clear for reading
    fpos.set([x, y, rand(NEAR - DEPTH, NEAR)], i * 3); fsize[i] = rand(0.9, 2.4);
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
  fgeo.setAttribute("size", new THREE.BufferAttribute(fsize, 1));
  const fmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPR: { value: renderer.getPixelRatio() }, uColor: { value: new THREE.Color("#f6f2e7") }, uOpacity: { value: 0.5 }, uBoost: { value: 0 } },
    // far stars fade in, near ones grow and fade out just before they pass the viewer
    vertexShader: `attribute float size; uniform float uPR; uniform float uBoost; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z;
        vA = smoothstep(0.4, 2.6, d) * (1.0 - smoothstep(18.0, ${(DEPTH - 2).toFixed(1)}, d));
        gl_PointSize = size * uPR * (34.0 / d) * (1.0 + uBoost); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(uColor, a * a * vA * uOpacity); }`,
  });
  scene.add(new THREE.Points(fgeo, fmat));
  let flySpeed = 0, lastFlyY = window.scrollY;
  /** Moves the tunnel: forward while scrolling down, back while scrolling up, always a slow drift. */
  function fly(dt: number) {
    const dy = window.scrollY - lastFlyY; lastFlyY = window.scrollY;
    flySpeed += (dy - flySpeed) * 0.18;
    const step = flySpeed * 0.0065 + dt * 0.12;
    for (let i = 0; i < M; i++) {
      const j = i * 3 + 2;
      fpos[j] += step;
      if (fpos[j] > NEAR) fpos[j] -= DEPTH; else if (fpos[j] < NEAR - DEPTH) fpos[j] += DEPTH;
    }
    fgeo.attributes.position.needsUpdate = true;
    fmat.uniforms.uBoost.value += (Math.min(Math.abs(flySpeed) / 60, 0.8) - fmat.uniforms.uBoost.value) * 0.1; // faster scrolling, bigger stars
  }

  /* ---------- theme */
  let light = false, themeMix = 1; // 0..1 progress of a colour change
  const goalColors = new Float32Array(N * 3), fromColors = new Float32Array(N * 3);
  function setTheme(isLight: boolean, instant = false) {
    light = isLight;
    const p = PAL[isLight ? "light" : "dark"];
    const cs = [p.gold, p.turq, p.ivory, p.lapis].map((h) => new THREE.Color(h));
    fromColors.set(colors);
    for (let i = 0; i < N; i++) { const c = cs[role[i]]; goalColors[i * 3] = c.r; goalColors[i * 3 + 1] = c.g; goalColors[i * 3 + 2] = c.b; }
    themeMix = instant || reduce ? 1 : 0;
    if (themeMix === 1) { colors.set(goalColors); geo.attributes.color.needsUpdate = true; }
    mat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    fmat.blending = mat.blending; fmat.uniforms.uColor.value.set(isLight ? p.lapis : p.ivory);
    fmat.uniforms.uOpacity.value = isLight ? 0.42 : 0.7; fmat.needsUpdate = true;
    lineMat.blending = mat.blending; lineMat.color.set(p.turq);
    mat.needsUpdate = true; lineMat.needsUpdate = true;
  }
  setTheme(false, true);
  /** Moves the colours a step toward the new theme's (0.9 s in all). */
  function blendTheme(dt: number) {
    if (themeMix >= 1) return;
    themeMix = Math.min(1, themeMix + dt / 0.9);
    const e = themeMix * themeMix * (3 - 2 * themeMix);
    for (let i = 0; i < N * 3; i++) colors[i] = fromColors[i] + (goalColors[i] - fromColors[i]) * e;
    geo.attributes.color.needsUpdate = true;
  }

  /* ---------- layout, input, modes */
  let mode = "star", target: Float32Array = star;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, active: false, ndc: new THREE.Vector2(), local: new THREE.Vector3() };
  const onMove = (e: PointerEvent) => {
    mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5;
    mouse.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); mouse.active = true;
  };
  const onLeave = () => (mouse.active = false);
  window.addEventListener("pointermove", onMove);
  document.addEventListener("pointerleave", onLeave);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();

  let placement: Record<string, { x: number; y: number; s: number; o: number }> = {};
  function layoutGroup() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const wide = w >= 1024;
    placement = {
      star: wide ? { x: 3.3, y: 0.1, s: 1, o: 1 } : { x: 0, y: w < 640 ? 2.6 : 1.8, s: w < 640 ? 0.62 : 0.8, o: 0.42 },
      side: wide ? { x: 3.7, y: -0.3, s: 0.85, o: 0.34 } : { x: 0, y: 2.8, s: 0.6, o: 0.18 },
      field: { x: 0, y: 0, s: 1, o: 0.38 },
      text: wide ? { x: 2.6, y: 0.2, s: 1, o: 0.9 } : { x: 0, y: 2.2, s: 0.7, o: 0.5 },
      split: wide ? { x: 0, y: 0.6, s: Math.min(1, w / 1440), o: 0.55 } : { x: 0, y: 0, s: 0.5, o: 0.3 },
    };
  }
  layoutGroup();
  window.addEventListener("resize", layoutGroup);

  /** Push every particle outward from the centre; they drift back into the new shape. */
  function scatter(strength = 1) {
    if (reduce) return;
    for (let i = 0; i < N; i++) {
      const j = i * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2];
      const len = Math.hypot(x, y, z) || 1, f = (0.08 + Math.random() * 0.16) * strength;
      vel[j] += (x / len) * f + (Math.random() - 0.5) * 0.06;
      vel[j + 1] += (y / len) * f + (Math.random() - 0.5) * 0.06;
      vel[j + 2] += (z / len) * f + Math.random() * 0.05;
    }
  }

  function setMode(m: string) {
    if (m === mode) return;
    if (!SHAPES[m] && (m.startsWith("text:") || m.startsWith("glyph:"))) {
      const shape = textShape(m.slice(m.indexOf(":") + 1), m.startsWith("glyph:"));
      if (shape) SHAPES[m] = shape;
    }
    if (!SHAPES[m]) return;
    scatter(m === "star" ? 1.2 : m === "split4" || mode === "split4" ? 0.45 : 0.9);
    mode = m; target = SHAPES[m];
    if (reduce) { pos.set(target); geo.attributes.position.needsUpdate = true; }
  }

  /* ---------- loop */
  const clock = new THREE.Clock();
  let scrollY = 0, running = true, T = 0;
  let disposed = false, raf = 0;
  const onScroll = () => (scrollY = window.scrollY);
  const onVis = () => {
    running = !document.hidden && !disposed;
    if (running && !reduce) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  const inv = new THREE.Matrix4();
  let skip = false;

  /* ---------- scroll story */
  type Slot = { cx: number; cy: number; s: number; cz: number; sz: number };
  type Figure = {
    shape: Float32Array; cx: number; cy: number; s: number; cz: number; sz: number; // place, size, spin
    cy2: number; sy2: number; cx2: number; sx2: number;                             // 3D turn (left/right, up/down)
    slots?: Slot[]; o: number; wob: number; push: number; glint: boolean;
  };
  let storyOf: StoryProvider | null = null, chapters: StoryAnchor[] | null = null, polled = 0;
  const lastRef = new Map<number, [number, number, number]>(); // where each chapter's figure was, and in which frame
  let tick = 0;
  const va = new Float32Array(3), vb = new Float32Array(3);
  const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

  function figure(a: StoryAnchor, t: number, wpp: number): Figure | null {
    const W = innerWidth, H = innerHeight, wide = W >= 1024;
    const X = (px: number) => (px - W / 2) * wpp, Y = (py: number) => -(py - H / 2) * wpp;
    const turn = (ry: number, rx: number) => ({ cy2: Math.cos(ry), sy2: Math.sin(ry), cx2: Math.cos(rx), sx2: Math.sin(rx) });
    const spin = (rz: number) => ({ cz: Math.cos(rz), sz: Math.sin(rz) });
    const r = a.el.getBoundingClientRect();
    if (!r.height) return null;
    switch (a.kind) {
      case "star": {
        // follows the hero up, then waits near the top of the screen while it turns into the next figure
        const rad = wide ? Math.min(r.height * 0.36, r.width * 0.21) : Math.min(W * 0.4, r.height * 0.3);
        const cx = wide ? r.left + r.width * 0.75 : W / 2;
        const cy = wide ? Math.max(r.top + r.height / 2, H * 0.34) : Math.max(r.top + r.height * 0.3, H * 0.22);
        return { shape: star, cx: X(cx), cy: Y(cy), s: (rad * wpp) / R, ...spin(t * 0.05),
          ...turn(mouse.sx * 0.9 + Math.sin(t * 0.3) * 0.12, -mouse.sy * 0.7 + Math.cos(t * 0.25) * 0.08),
          o: wide ? 1 : 0.42, wob: 0.025, push: 1, glint: false };
      }
      case "frame": {
        const b = a.target?.getBoundingClientRect();
        if (!b?.width) return null;
        buildGilded((b.width / 2) * wpp + 0.12, (b.height / 2) * wpp + 0.12);
        return { shape: gilded, cx: X(b.left + b.width / 2), cy: Y(b.top + b.height / 2), s: 1, ...spin(0),
          ...turn(mouse.sx * 0.14, -mouse.sy * 0.1), o: 0.95, wob: 0.012, push: 0.5, glint: true };
      }
      case "steps": {
        // a small star in the top-right corner of each step, turning gently, alternate ones the other way
        const slots = (a.slots ?? []).map((el, k): Slot => {
          const b = el.getBoundingClientRect(), rad = Math.min(44, Math.max(20, Math.min(b.width, b.height) * 0.16));
          return { cx: X(b.right - rad * 1.7), cy: Y(b.top + rad * 1.7), s: (rad * wpp) / R, ...spin(t * 0.12 * (k % 2 ? 1 : -1) + k) };
        }).filter((sl) => Number.isFinite(sl.cx));
        if (!slots.length) return null;
        return { shape: star, cx: slots[0].cx, cy: slots[0].cy, s: 1, ...spin(0), ...turn(mouse.sx * 0.3, -mouse.sy * 0.2),
          slots, o: 0.9, wob: 0.02, push: 0.6, glint: false };
      }
      case "field":
        return { shape: field, cx: 0, cy: 0, s: 1, ...spin(0), ...turn(mouse.sx * 0.15, -mouse.sy * 0.1), o: 0.3, wob: 0.35, push: 0, glint: false };
    }
  }

  /** Where particle i sits in figure f (world units). */
  function place(f: Figure, i: number, out: Float32Array) {
    const j = i * 3;
    let cx = f.cx, cy = f.cy, s = f.s, cz = f.cz, sz = f.sz;
    if (f.slots) { const sl = f.slots[i % f.slots.length]; cx = sl.cx; cy = sl.cy; s = sl.s; cz = sl.cz; sz = sl.sz; }
    let x = f.shape[j] * s, y = f.shape[j + 1] * s, z = f.shape[j + 2] * s, a: number;
    a = x * cz - y * sz; y = x * sz + y * cz; x = a;           // spin in the picture plane
    a = x * f.cy2 + z * f.sy2; z = -x * f.sy2 + z * f.cy2; x = a; // turn left/right
    a = y * f.cx2 - z * f.sx2; z = y * f.sx2 + z * f.cx2; y = a;  // tip up/down
    out[0] = x + cx; out[1] = y + cy; out[2] = z;
  }

  /** One frame of the scroll story; false when this page has none (the normal modes run instead). */
  function storyFrame(dt: number, t: number): boolean {
    if (!storyOf) return false;
    if (!chapters || ++polled > 90 || chapters.some((c) => !c.el.isConnected)) { chapters = storyOf(); polled = 0; }
    if (!chapters?.length) return false;

    // which two chapters the reader is between: each chapter "arrives" when its first screenful is centred
    const H = innerHeight, wpp = (2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360)) / H;
    const centre = chapters.map((c) => { const b = c.el.getBoundingClientRect(); return b.top + Math.min(b.height, H) / 2 - H / 2; });
    let i = 0;
    while (i < chapters.length - 1 && centre[i + 1] <= 0) i++;
    const raw = i < chapters.length - 1 && centre[i] <= 0 ? -centre[i] / (centre[i + 1] - centre[i]) : 0;
    const tt = smooth(0.22, 0.78, raw); // hold each figure while its section is read, change in between
    const A = figure(chapters[i], t, wpp);
    const B = tt > 0 ? figure(chapters[i + 1], t, wpp) : null;
    if (!A) return false;
    const from = tt >= 1 && B ? B : A, to = tt > 0 && tt < 1 ? B : null, w = to ? tt : 0;

    // figures pinned to the page move with it at once, so a frame stays on its cover while scrolling
    let shiftX = 0, shiftY = 0;
    tick++;
    const follow = (k: number, f: Figure | null, weight: number) => {
      if (!f) return;
      const prev = lastRef.get(k);
      if (prev && prev[2] === tick - 1 && f.shape !== field) { shiftX += (f.cx - prev[0]) * weight; shiftY += (f.cy - prev[1]) * weight; }
      lastRef.set(k, [f.cx, f.cy, tick]);
    };
    follow(i, A, 1 - tt); follow(i + 1, B, tt);

    // pointer position on the picture plane
    let mx = 1e9, my = 1e9;
    if (mouse.active) {
      ray.setFromCamera(mouse.ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) { inv.copy(group.matrixWorld).invert(); mouse.local.copy(hit).applyMatrix4(inv); mx = mouse.local.x; my = mouse.local.y; }
    }
    const push = to ? from.push + (to.push - from.push) * w : from.push;
    const wob = to ? from.wob + (to.wob - from.wob) * w : from.wob;
    const k = 1 - Math.exp(-dt * Math.min(0.9 + t * 0.6, 6));
    const RAD = 1.1, RAD2 = RAD * RAD, S = 0.55;
    for (let n = 0; n < N; n++) {
      const j = n * 3, sd = seeds[n];
      place(from, n, va);
      let tx = va[0], ty = va[1], tz = va[2];
      if (to) {
        place(to, n, vb);
        const ti = Math.min(1, Math.max(0, w * (1 + S) - delay[n] * S)), e = ti * ti * (3 - 2 * ti), up = Math.sin(Math.PI * ti);
        tx += (vb[0] - tx) * e + up * driftX[n] * 0.35;
        ty += (vb[1] - ty) * e + up * driftY[n] * 0.35;
        tz += (vb[2] - tz) * e + up * lift[n];
      }
      tx += Math.sin(t * 0.6 + sd) * wob; ty += Math.cos(t * 0.5 + sd * 1.3) * wob; tz += Math.sin(t * 0.4 + sd * 0.7) * wob;
      const dx = pos[j] - mx, dy = pos[j + 1] - my, d2 = dx * dx + dy * dy;
      if (push && d2 < RAD2) { const d = Math.sqrt(d2) + 1e-4, f = (RAD - d) * 1.6 * push; tx += (dx / d) * f; ty += (dy / d) * f; }
      pos[j] += shiftX; pos[j + 1] += shiftY;
      pos[j] += (tx - pos[j]) * k + vel[j]; pos[j + 1] += (ty - pos[j + 1]) * k + vel[j + 1]; pos[j + 2] += (tz - pos[j + 2]) * k + vel[j + 2];
      vel[j] *= 0.9; vel[j + 1] *= 0.9; vel[j + 2] *= 0.9;
    }
    geo.attributes.position.needsUpdate = true;

    // a glint of light running around the gilded frame
    const gw = (from.glint ? 1 - w : 0) + (to?.glint ? w : 0);
    if (gw > 0.01) {
      const head = (t * 0.11) % 1;
      for (let n = 0; n < N; n++) {
        const u = gildU[n];
        let g = 0;
        if (u >= 0) { const d = Math.abs(u - head), dd = Math.min(d, 1 - d); g = Math.exp(-dd * dd * 900) * 2.2 + Math.exp(-dd * dd * 40) * 0.35; }
        sizes[n] = baseSizes[n] * (1 + g * gw);
      }
      geo.attributes.size.needsUpdate = true; glinting = true;
    } else if (glinting) { sizes.set(baseSizes); geo.attributes.size.needsUpdate = true; glinting = false; }

    // the group stays still: the figures carry their own place and turn
    group.position.multiplyScalar(0.9); group.rotation.set(group.rotation.x * 0.9, group.rotation.y * 0.9, group.rotation.z * 0.9);
    group.scale.setScalar(group.scale.x + (1 - group.scale.x) * 0.1);
    // particles dim while travelling and brighten as they arrive
    const o = (to ? from.o + (to.o - from.o) * w : from.o) * (1 - 0.5 * Math.sin(Math.PI * w)) * (light ? 0.85 : 1);
    mat.uniforms.uOpacity.value += (o - mat.uniforms.uOpacity.value) * 0.08;
    const starW = (from.shape === star && !from.slots ? 1 - w : 0) + (to?.shape === star && !to.slots ? w : 0);
    for (let p = 0; p < pairs.length; p++) { const sp = pairs[p] * 3; linePos[p * 3] = pos[sp]; linePos[p * 3 + 1] = pos[sp + 1]; linePos[p * 3 + 2] = pos[sp + 2]; }
    lineGeo.attributes.position.needsUpdate = true;
    const lineGoal = (light ? 0.22 : 0.16) * starW * starW * Math.min(t / 3, 1);
    lineMat.opacity += (lineGoal - lineMat.opacity) * 0.08;
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    return true;
  }

  function frame() {
    if (!running) return;
    if (small && !reduce) { skip = !skip; if (skip) { raf = requestAnimationFrame(frame); return; } } // 30 fps on weaker devices
    const dt = Math.min(clock.getDelta(), 0.1);
    T += dt; const t = T;
    if (!reduce) fly(dt);
    if (!reduce && storyFrame(dt, t)) {
      blendTheme(dt);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
      return;
    }
    if (glinting) { sizes.set(baseSizes); geo.attributes.size.needsUpdate = true; glinting = false; }
    const isStar = mode === "star";
    // time-based easing: same speed at 30 fps or 144 fps
    const k = 1 - Math.exp(-dt * (isStar ? Math.min(0.9 + t * 0.6, 3.6) : 2.1));

    // pointer position in the group's local space (for the push-away effect)
    let mx = 1e9, my = 1e9;
    if (mouse.active && mode !== "field") {
      ray.setFromCamera(mouse.ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        inv.copy(group.matrixWorld).invert();
        mouse.local.copy(hit).applyMatrix4(inv); mx = mouse.local.x; my = mouse.local.y;
      }
    }
    const RAD = 1.1, RAD2 = RAD * RAD;
    const wob = isStar ? 0.025 : mode === "field" ? 0.35 : 0.04;
    for (let i = 0; i < N; i++) {
      const j = i * 3, sd = seeds[i];
      let tx = target[j] + Math.sin(t * 0.6 + sd) * wob;
      let ty = target[j + 1] + Math.cos(t * 0.5 + sd * 1.3) * wob;
      const tz = target[j + 2] + Math.sin(t * 0.4 + sd * 0.7) * wob;
      const dx = pos[j] - mx, dy = pos[j + 1] - my, d2 = dx * dx + dy * dy;
      if (d2 < RAD2) { const d = Math.sqrt(d2) + 1e-4, f = (RAD - d) * 1.6; tx += (dx / d) * f; ty += (dy / d) * f; }
      pos[j] += (tx - pos[j]) * k + vel[j]; pos[j + 1] += (ty - pos[j + 1]) * k + vel[j + 1]; pos[j + 2] += (tz - pos[j + 2]) * k + vel[j + 2];
      vel[j] *= 0.9; vel[j + 1] *= 0.9; vel[j + 2] *= 0.9;
    }
    geo.attributes.position.needsUpdate = true;
    blendTheme(dt);
    for (let p = 0; p < pairs.length; p++) { const s = pairs[p] * 3; linePos[p * 3] = pos[s]; linePos[p * 3 + 1] = pos[s + 1]; linePos[p * 3 + 2] = pos[s + 2]; }
    lineGeo.attributes.position.needsUpdate = true;

    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const isSplit = mode === "split4";
    const pl = isStar ? placement.star : isSplit ? placement.split : mode === "field" ? placement.field : mode.startsWith("text:") ? placement.text : placement.side;
    const fade = isStar ? Math.min(scrollY / innerHeight, 1) : 0;
    group.position.x += (pl.x - group.position.x) * 0.05;
    group.position.y += (pl.y + fade * 1.6 - group.position.y) * 0.05;
    group.scale.setScalar(group.scale.x + (pl.s * (1 - fade * 0.15) - group.scale.x) * 0.05);
    const spin = mode === "globe" ? t * 0.15 : 0;
    group.rotation.z = isStar ? t * 0.05 : 0;
    const scrollTurn = isStar || isSplit ? 0 : Math.min(scrollY / 2500, 1) * 0.9; // inner pages turn slowly as you scroll
    group.rotation.y = mouse.sx * (isSplit ? 0.25 : 0.9) + Math.sin(t * 0.3) * 0.12 + spin + scrollTurn + (mode === "book" ? -0.35 : mode === "stack" ? -0.5 : 0);
    group.rotation.x = -mouse.sy * 0.7 + Math.cos(t * 0.25) * 0.08 + (mode === "book" ? -0.55 : 0);
    const og = pl.o * (1 - fade * 0.55) * (light ? 0.85 : 1);
    mat.uniforms.uOpacity.value += (og - mat.uniforms.uOpacity.value) * 0.05;
    const lineGoal = isStar ? (light ? 0.22 : 0.16) * (1 - fade) * Math.min(t / 3, 1) : 0;
    lineMat.opacity += (lineGoal - lineMat.opacity) * 0.05;
    renderer.render(scene, camera);
    if (!reduce) raf = requestAnimationFrame(frame);
  }
  if (reduce) { pos.set(star); geo.attributes.position.needsUpdate = true; group.position.set(placement.star.x, placement.star.y, 0); }
  frame();
  return {
    setMode: (m) => { setMode(m); if (reduce) frame(); },
    setStory: (p) => { storyOf = p; chapters = null; lastRef.clear(); },
    setTheme: (l) => { setTheme(l); if (reduce) frame(); },
    burst: () => scatter(0.5),
    dispose: () => {
      disposed = true; running = false; cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll); document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", layoutGroup);
      geo.dispose(); lineGeo.dispose(); mat.dispose(); lineMat.dispose(); fgeo.dispose(); fmat.dispose(); renderer.dispose();
    },
  };
}
