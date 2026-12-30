/**
 * The hero artwork, generated once from fixed seeds.
 *
 * Units: 1000 = scene height, x = 0 is the centre, and the art runs far enough to
 * each side to fill an ultra-wide window. Only + - * / and sqrt are used, so every
 * browser and the server get identical paths (sin/cos can differ in the last digit).
 */
export const HALF_WIDTH = 1800
export const WATERLINE = 505
/** Highest point the centre of the sun or moon reaches. */
export const SKY_TOP = 92
/** The sun and moon stay between the tall pines at the edges. */
export const SUN_REACH = 510

type Rng = () => number
function rng(seed: number): Rng {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const n1 = (v: number) => Math.round(v * 10) / 10
const n0 = Math.round
const ease = (t: number) => t * t * (3 - 2 * t)
const ramp = (lo: number, hi: number, v: number) => ease(Math.max(0, Math.min(1, (v - lo) / (hi - lo))))

/** Smooth 1D noise in 0..1 with features about `scale` wide. */
function noise(seed: number, scale: number) {
  const r = rng(seed)
  const pts = Array.from({ length: 200 }, r)
  return (x: number) => {
    const p = (x + HALF_WIDTH * 2) / scale
    const i = Math.floor(p)
    return pts[i % 200] + (pts[(i + 1) % 200] - pts[i % 200]) * ease(p - i)
  }
}

const envelope = new Array<number>(HALF_WIDTH / 5 + 1).fill(WATERLINE)
/** Record that something is drawn up to `y` between two x positions. */
function cover(x0: number, x1: number, y: number) {
  for (let i = Math.max(0, Math.floor((x0 + HALF_WIDTH) / 10)); i <= Math.min(envelope.length - 1, (x1 + HALF_WIDTH) / 10); i++)
    envelope[i] = Math.min(envelope[i], y)
}

// ---- Hills -------------------------------------------------------------

function ridge(height: (x: number) => number, step = 20) {
  let d = `M${-HALF_WIDTH} ${WATERLINE + 15}`
  for (let x = -HALF_WIDTH; x <= HALF_WIDTH; x += step) {
    const y = height(x)
    cover(x - step, x + step, y)
    d += `L${x} ${n0(y)}`
  }
  return d + `L${HALF_WIDTH} ${WATERLINE + 15}Z`
}
const peak = (x: number, at: number, w: number, h: number) => {
  const t = Math.max(0, 1 - Math.abs(x - at) / w)
  return h * ease(t) * (0.6 + 0.4 * t)
}

const a1 = noise(11, 230), a2 = noise(12, 70), a3 = noise(13, 26)
const farRidge = (x: number) =>
  462 - 55 * a1(x) - 16 * a2(x) - 4 * a3(x) - peak(x, -330, 520, 74) - peak(x, 420, 640, 104) - peak(x, -1250, 600, 95) - peak(x, 1450, 500, 70)
const b1 = noise(21, 300), b2 = noise(22, 80), b3 = noise(23, 24)
const midRidge = (x: number) => 476 - 40 * b1(x) - 16 * b2(x) - 5 * b3(x) - peak(x, 780, 620, 72) - peak(x, -760, 620, 78)

/** A distant hillside covered in small spruces. */
function treeline(seed: number, base: (x: number) => number, h: number) {
  const r = rng(seed)
  let d = `M${-HALF_WIDTH} ${WATERLINE + 15}`
  for (let x = -HALF_WIDTH; x < HALF_WIDTH; ) {
    const s = h * (0.55 + 0.75 * r()), w = s * 0.24, y = base(x)
    cover(x, x + w * 2, y - s)
    d += `L${n0(x)} ${n0(y)}L${n0(x + w * 0.62)} ${n0(y - s * 0.42)}L${n0(x + w * 0.5)} ${n0(y - s * 0.4)}L${n0(x + w)} ${n0(y - s)}L${n0(x + w * 1.5)} ${n0(y - s * 0.4)}L${n0(x + w * 1.38)} ${n0(y - s * 0.42)}`
    x += w * (1.5 + 0.7 * r())
  }
  return d + `L${HALF_WIDTH} ${WATERLINE + 15}Z`
}
const c1 = noise(31, 260), c2 = noise(32, 60)
const nearRidge = (x: number) => 494 - 14 * c1(x) - 7 * c2(x) - 42 * ramp(150, 1000, Math.abs(x - 20))

export const hills = {
  far: ridge(farRidge),
  mid: ridge(midRidge),
  near: treeline(33, nearRidge, 40),
}

// ---- Spruces -----------------------------------------------------------

/** Left and right halves of one spruce, as two paths so each can be lit separately. */
function spruce(r: Rng, x: number, base: number, h: number): [string, string, string] {
  const tiers = Math.max(6, Math.min(13, Math.round(h / 14)))
  const width = h * (0.2 + 0.05 * r())
  const lean = (r() - 0.5) * h * 0.03
  const top = base - h
  const spine: [number, number][] = [[x + lean, top]]
  let snow = ""
  const half = (dir: number) => {
    let d = ""
    for (let i = 1; i <= tiers; i++) {
      const t = i / tiers
      const w = width * (0.1 + 0.9 * Math.sqrt(t) * (0.6 + 0.4 * t)) * (0.8 + 0.32 * r())
      const y = top + h * 0.05 + h * 0.9 * t
      const cx = x + lean * (1 - t)
      d += `L${n0(cx + dir * w * 0.55)} ${n0(y - h * 0.028)}L${n0(cx + dir * w)} ${n0(y + h * 0.014)}L${n0(cx + dir * w * (i === tiers ? 0.5 : 0.36))} ${n0(y - h * 0.004)}`
      if ((i + (dir > 0 ? 1 : 0)) % 2)
        snow += `M${n0(cx + dir * w * 0.3)} ${n0(y - h * 0.05)}L${n0(cx + dir * w * 0.95)} ${n0(y + h * 0.008)}L${n0(cx + dir * w * 0.4)} ${n0(y - h * 0.014)}Z`
    }
    return d
  }
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers
    spine.push([x + lean * (1 - t) + (i % 2 ? 1 : -1) * width * 0.16 * t, top + h * 0.05 + h * 0.9 * t])
  }
  const back = spine.slice().reverse().map(([a, b]) => `L${n0(a)} ${n0(b)}`).join("")
  const start = `M${n0(x + lean)} ${n0(top)}`
  const foot = `L${n0(x)} ${n0(base + 4)}`
  cover(x - width * 0.6, x + width * 0.6, top + h * 0.2)
  cover(x - width * 0.15, x + width * 0.15, top)
  return [start + half(-1) + foot + back + "Z", start + half(1) + foot + back + "Z", snow]
}

/** A leafy clump: lobes along the top, nearly flat underneath. */
function clump(r: Rng, cx: number, base: number, w: number, h: number, lobes = 6) {
  let px = cx - w / 2, py = base
  let d = `M${n1(px)} ${n1(py)}`
  for (let i = 1; i <= lobes; i++) {
    const t = i / lobes
    const u = 2 * t - 1
    const x = cx - w / 2 + w * t + (i < lobes ? (r() - 0.5) * w * 0.05 : 0)
    const y = base - h * Math.sqrt(Math.max(0, 1 - u * u)) * (0.72 + 0.2 * r())
    const mx = (px + x) / 2, my = (py + y) / 2
    const k = 0.62
    d += `Q${n1(mx + (y - py) * k)} ${n1(my - (x - px) * k)} ${n1(x)} ${n1(y)}`
    px = x
    py = y
  }
  for (let i = 1; i <= 3; i++) {
    const x = cx + w / 2 - (w * i) / 3
    d += `Q${n1(x + w / 6)} ${n1(base + h * (0.08 + 0.12 * r()))} ${n1(x)} ${n1(base)}`
  }
  return d + "Z"
}

/** Unit vectors around a circle, without trigonometry. */
function around(t: number): [number, number] {
  const p = (((t % 1) + 1) % 1) * 4
  const q = Math.floor(p), f = p - q
  const [x, y] = [[1 - f, f], [-f, 1 - f], [f - 1, -f], [f, f - 1]][q]
  const len = Math.sqrt(x * x + y * y)
  return [x / len, y / len]
}

/** A rounded leafy crown. */
function blob(r: Rng, cx: number, cy: number, rx: number, ry: number, lobes: number) {
  const start = r()
  const at = (i: number, k: number) => {
    const [x, y] = around(start + i / lobes)
    return `${n1(cx + x * rx * k)} ${n1(cy + y * ry * k)}`
  }
  let d = `M${at(0, 0.93)}`
  for (let i = 0; i < lobes; i++) d += `Q${at(i + 0.5, 1.08 + 0.16 * r())} ${at(i + 1, 0.9 + 0.06 * r())}`
  return d + "Z"
}

// ---- The far shore: two wooded points with open water between ------------

const shoreY = (x: number) => 520 + 9 * ramp(250, 1500, Math.abs(x))
type Shore = { backL: string; backR: string; frontL: string; frontR: string; bush: string; bush2: string; land: string; snow: string; leaf: string; leaf2: string; leafShade: string; twigs: string; trunks: string }
function buildShore(): Shore {
  const s: Shore = { backL: "", backR: "", frontL: "", frontR: "", bush: "", bush2: "", land: "", snow: "", leaf: "", leaf2: "", leafShade: "", twigs: "", trunks: "" }
  const r = rng(77)
  for (const dir of [-1, 1]) {
    const tip = dir < 0 ? 250 : 215
    // Rises from the tip, dips a little, then builds again beyond the pines
    const height = (d: number) => 58 + 88 * ramp(0, 330, d) - 30 * ramp(380, 560, d) + 46 * ramp(620, 1100, d)
    for (let d = 24; d < HALF_WIDTH - tip + 40; d += 21 + 13 * r()) {
      const x = dir * (tip + d)
      const [L, R] = spruce(r, x, shoreY(x) - 6, height(d) * (0.62 + 0.42 * r()))
      s.backL += L
      s.backR += R
    }
    for (let d = 6; d < HALF_WIDTH - tip + 40; d += 34 + 34 * r()) {
      const x = dir * (tip + d)
      const [L, R, snow] = spruce(r, x, shoreY(x), height(d) * (0.5 + 0.66 * r()))
      s.snow += snow
      s.frontL += L
      s.frontR += R
    }
    for (let d = -26; d < HALF_WIDTH - tip + 60; d += 30 + 26 * r()) {
      const x = dir * (tip + d)
      const big = 34 + 44 * r()
      s.bush2 += clump(r, x, shoreY(x) + 5, big * 1.35, 17 + 13 * r(), 5)
      if (r() > 0.35) s.bush += clump(r, x + 14, shoreY(x) + 6, big, 9 + 9 * r(), 5)
    }
    // Birches and aspens along the water, so the shore shows the season
    for (let d = 18 + 20 * r(); d < HALF_WIDTH - tip; d += r() > 0.45 ? 19 + 12 * r() : 80 + 80 * r()) {
      const x = dir * (tip + d), y = shoreY(x) + 2, h = 38 + 42 * r()
      s.trunks += `M${n0(x)} ${n0(y)}L${n0(x + 2)} ${n0(y - h * 0.86)}`
      for (const [side, t] of [[-1, 0.38], [1, 0.48], [-1, 0.62], [1, 0.7]] as const)
        s.twigs += `M${n0(x + t * 2)} ${n0(y - h * t)}L${n0(x + side * h * 0.24)} ${n0(y - h * (t + 0.24))}`
      // An uneven stack of three clumps rather than one round ball
      const crown =
        blob(r, x - h * 0.08, y - h * 0.5, h * 0.27, h * 0.22, 9) +
        blob(r, x + h * 0.1, y - h * 0.62, h * 0.23, h * 0.23, 8) +
        blob(r, x - h * 0.02, y - h * 0.82, h * 0.18, h * 0.22, 8)
      s.leafShade += blob(r, x + h * 0.13, y - h * 0.5, h * 0.18, h * 0.17, 7)
      if (r() > 0.5) s.leaf += crown
      else s.leaf2 += crown
    }
    const e = dir * HALF_WIDTH
    s.land += `M${dir * (tip - 62)} 524Q${dir * (tip + 60)} 515 ${dir * (tip + 300)} 516L${e} 520L${e} 536Q${dir * (tip + 500)} 536 ${dir * (tip + 160)} 531Q${dir * tip} 529 ${dir * (tip - 62)} 524Z`
  }
  return s
}
export const shore = buildShore()

// The skyline the sun and moon rise from: the highest thing nearby, smoothed so
// they glide along the treetops rather than bobbing over each one.
const skyline = (() => {
  const smoothed = envelope.map((_, i) => {
    let top = WATERLINE
    for (let k = -4; k <= 4; k++) top = Math.min(top, envelope[i + k] ?? WATERLINE)
    return top
  })
  return smoothed.map((_, i) => {
    let sum = 0, weight = 0
    for (let k = -14; k <= 14; k++) {
      const v = smoothed[i + k]
      if (v === undefined) continue
      sum += v * (15 - Math.abs(k))
      weight += 15 - Math.abs(k)
    }
    return sum / weight
  })
})()

export function skylineAt(x: number): number {
  const p = Math.max(0, Math.min(skyline.length - 1.001, (x + HALF_WIDTH) / 10))
  const i = Math.floor(p)
  return skyline[i] + (skyline[i + 1] - skyline[i]) * (p - i)
}

// ---- Clouds ------------------------------------------------------------

/** A few fair-weather clouds, and the deck that rolls in with rain and snow. */
export const clouds = (() => {
  const r = rng(91)
  let fair = "", deck = "", deckLow = ""
  for (let x = -1700; x < HALF_WIDTH; x += 330 + 260 * r()) {
    const w = 130 + 130 * r(), y = 110 + 170 * r()
    fair += clump(r, x, y, w, w * 0.2, 6) + clump(r, x + w * 0.42, y + 3, w * 0.55, w * 0.11, 4)
  }
  for (let x = -1900; x < 1900; x += 120 + 70 * r()) deck += clump(r, x, 190 + 70 * r(), 380 + 170 * r(), 200, 8)
  for (let x = -1900; x < 1900; x += 210 + 130 * r()) deckLow += clump(r, x, 120 + 130 * r(), 290 + 190 * r(), 64 + 34 * r(), 8)
  return { fair, deck, deckLow }
})()

/** A lightning bolt from the clouds, centred on x = 0. */
export const bolt = "M8 170L-14 238L4 236L-22 312L-6 309L-34 398L14 292L-3 294L24 222L6 224L26 170Z"

// ---- Water -------------------------------------------------------------

/** Thin lens-shaped ripples, wider and further apart towards the viewer. */
function ripples(seed: number, count: number, y0: number, y1: number, size: number) {
  const r = rng(seed)
  let d = ""
  for (let i = 0; i < count; i++) {
    const t = r()
    const y = y0 + (y1 - y0) * t * (0.4 + 0.6 * t)
    const depth = (y - WATERLINE) / 300
    const w = size * (0.35 + r()) * (0.35 + 1.3 * depth), h = 0.8 + 3.4 * depth * (0.5 + r())
    const x = (r() * 2 - 1) * HALF_WIDTH
    d += `M${n0(x - w)} ${n1(y)}Q${n0(x - w * 0.3)} ${n1(y - h)} ${n0(x + w)} ${n1(y)}Q${n0(x + w * 0.3)} ${n1(y + h)} ${n0(x - w)} ${n1(y)}Z`
  }
  return d
}
export const water = {
  light: ripples(41, 210, 522, 800, 74),
  dark: ripples(42, 170, 534, 830, 84),
  breaks: ripples(43, 120, 536, 700, 90),
}

/** The broken path of light under the sun or moon, centred on x = 0. */
export const glitter = (() => {
  const r = rng(51)
  let d = ""
  for (let y = 512; y < 800; y += 4 + (y - 505) * 0.035) {
    const depth = (y - 505) / 300
    const w = (14 + 58 * depth) * (0.35 + 0.8 * r()), x = (r() - 0.5) * (12 + 54 * depth), h = 1.3 + 3 * depth
    d += `M${n1(x - w)} ${n1(y)}Q${n1(x)} ${n1(y - h)} ${n1(x + w)} ${n1(y)}Q${n1(x)} ${n1(y + h)} ${n1(x - w)} ${n1(y)}Z`
  }
  return d
})()

// ---- Stars -------------------------------------------------------------

export const stars = (() => {
  const r = rng(61)
  const sizes = ["", "", ""]
  for (let i = 0; i < 620; i++) {
    const k = r()
    sizes[k > 0.93 ? 2 : k > 0.66 ? 1 : 0] += `M${n0((r() * 2 - 1) * HALF_WIDTH)} ${n0(r() * 460)}h0`
  }
  return sizes
})()

// ---- The near bank -------------------------------------------------------

/** Top edge of the campsite: a wooded rise on the left, a clearing by the water, a bank on the right. */
const g1 = noise(71, 150)
export const bankY = (x: number) =>
  802 - 172 * ramp(40, 640, -x) - 92 * ramp(420, 900, x) + 9 * (g1(x) - 0.5)

function bankPath(offset: (x: number) => number) {
  let d = `M${-HALF_WIDTH} 1010`
  for (let x = -HALF_WIDTH; x <= HALF_WIDTH; x += 40) d += `L${x} ${n1(bankY(x) + offset(x))}`
  return d + `L${HALF_WIDTH} 1010Z`
}

function buildBank() {
  const r = rng(81)
  let bush = "", bush2 = "", grass = "", grass2 = "", flowers = ""
  const clear = (x: number) => x > -40 && x < 150
  for (let x = -HALF_WIDTH; x < HALF_WIDTH; x += 34 + 26 * r()) {
    if (clear(x)) continue
    const tall = 0.55 + 0.6 * ramp(160, 700, Math.abs(x))
    const w = (70 + 60 * r()) * (0.7 + 0.5 * tall)
    bush2 += clump(r, x, bankY(x) + 16, w, (40 + 34 * r()) * tall, 6)
    if (r() > 0.25) bush += clump(r, x + 16 * (r() - 0.5), bankY(x) + 20, w * 0.72, (20 + 22 * r()) * tall, 5)
  }
  const tuft = (x: number, y: number, h: number) => {
    let d = ""
    for (let k = -2; k <= 2; k++) {
      const tipX = x + k * h * 0.24 + (r() - 0.5) * 5, w = h * 0.06
      const tipY = y - h * (1 - Math.abs(k) * 0.14) * (0.75 + 0.35 * r())
      d += `M${n1(x + k * 2.6 - w)} ${n1(y)}Q${n1(x + k * 3.4)} ${n1(y - h * 0.5)} ${n1(tipX)} ${n1(tipY)}Q${n1(x + k * 3.4 + w * 2)} ${n1(y - h * 0.4)} ${n1(x + k * 2.6 + w)} ${n1(y)}Z`
    }
    return d
  }
  for (let i = 0; i < 150; i++) {
    const x = (r() * 2 - 1) * HALF_WIDTH
    const y = bankY(x) + 26 + r() * (985 - bankY(x))
    // Keep the campsite itself clear
    if (x > 20 && x < 520 && y < 968) continue
    if (r() > 0.5) grass += tuft(x, y, 16 + 22 * r())
    else grass2 += tuft(x, y, 16 + 26 * r())
  }
  // Tufts against the foot of the tent, so it sits in the grass
  let tentGrass = ""
  for (let x = 200; x < 492; x += 9 + 11 * r()) {
    const y = x < 334 ? 914 + (x - 202) * 0.091 : 926 - (x - 334) * 0.195
    tentGrass += tuft(x, y + 4 + 3 * r(), 9 + 9 * r())
  }
  let fallen = ""
  for (let i = 0; i < 150; i++) {
    const x = (r() * 2 - 1) * 1300, y = bankY(x) + 26 + r() * (990 - bankY(x))
    fallen += `M${n0(x)} ${n0(y)}h${n0(3 + 4 * r())}`
  }
  for (let i = 0; i < 46; i++) {
    const x = (r() > 0.45 ? 1 : -1) * (540 + 1200 * r()), y = 890 + 105 * r()
    grass += tuft(x, y, 26)
    for (let k = 0; k < 3; k++) flowers += `M${n0(x + (k - 1) * 9 + r() * 5)} ${n0(y - 20 - 12 * r())}h0`
  }
  const front = [-1, 1].map((dir) => {
    let d = ""
    for (let x = 700; x < HALF_WIDTH; x += 60 + 30 * r()) d += clump(r, dir * x, 1012, 150 + 60 * r(), (46 + 60 * r()) * ramp(600, 1000, x), 6)
    return d
  }).join("")
  return {
    ground: bankPath(() => 0),
    lit: bankPath((x) => 34 + 26 * g1(x * 1.7 + 300)),
    low: bankPath((x) => 120 + 70 * g1(x * 0.8 - 500)),
    bush, bush2, grass, grass2, flowers, front, tentGrass, fallen,
  }
}
export const bank = buildBank()

// ---- Tall pines framing the view ------------------------------------------

/** The birch by the tent: bare in winter, pale green in spring, gold in the fall. */
export const birch = (() => {
  const r = rng(121)
  const x = 640, base = 806, h = 300
  let marks = ""
  for (let i = 0; i < 13; i++) {
    const y = base - 14 - (h * 0.72 * i) / 13
    marks += `M${n1(x - 6 + 8 * r())} ${n1(y)}h${n1(3 + 4 * r())}`
  }
  // [height up the trunk, side, how far out, how far up]
  const limbs: [number, number, number, number][] = [
    [0.36, 1, 0.2, 0.17], [0.43, -1, 0.24, 0.24], [0.53, 1, 0.23, 0.25], [0.6, -1, 0.17, 0.23],
    [0.69, 1, 0.13, 0.2], [0.76, -1, 0.1, 0.17], [0.85, 1, 0.06, 0.12],
  ]
  let twigs = "", fine = ""
  for (const [t, side, out, up] of limbs) {
    const y = base - h * t, ex = x + side * h * out, ey = y - h * up
    twigs += `M${x} ${n1(y)}Q${n1(x + side * h * out * 0.35)} ${n1(y - h * up * 0.75)} ${n1(ex)} ${n1(ey)}`
    // Thin side shoots that fork off and droop at the tips
    for (let k = 1; k <= 4; k++) {
      const f = 0.25 + 0.18 * k, bx = x + (ex - x) * f, by = y + (ey - y) * (f + 0.12 * (1 - f))
      const turn = k % 2 ? side : -side * 0.7, len = h * (0.05 + 0.05 * r())
      fine += `M${n1(bx)} ${n1(by)}q${n1(turn * len * 0.5)} ${n1(-len * 0.9)} ${n1(turn * len * 1.15)} ${n1(-len * (0.5 + 0.6 * r()))}`
    }
  }
  // Leaves as many overlapping clumps: a darker layer, then lighter ones up towards the light
  const crowns: [string, string] = ["", ""]
  const spots: [number, number, number][] = [
    [-0.2, 0.62, 0.11], [0.2, 0.56, 0.11], [0, 0.6, 0.13], [-0.13, 0.76, 0.12], [0.15, 0.73, 0.12],
    [0.02, 0.85, 0.12], [-0.07, 0.96, 0.09], [0.07, 0.99, 0.08], [0.25, 0.68, 0.07], [-0.24, 0.72, 0.07], [0.01, 0.72, 0.12],
  ]
  for (const [dx, up, size] of spots) {
    const cx = x + dx * h, cy = base - up * h, s = size * h
    crowns[0] += blob(r, cx, cy, s * 1.12, s * 0.92, 10)
    crowns[1] += blob(r, cx - s * 0.2, cy - s * 0.3, s * 0.74, s * 0.52, 8)
    if (r() > 0.35) crowns[1] += blob(r, cx + s * (0.35 + 0.2 * r()), cy + s * 0.25, s * 0.3, s * 0.2, 6)
  }
  return {
    trunk: `M${x - 9} ${base + 8}Q${x - 6} ${base - 60} ${x - 5} ${base - h * 0.5}L${x - 1} ${base - h}L${x + 2} ${base - h}L${x + 6} ${base - h * 0.5}Q${x + 7} ${base - 60} ${x + 11} ${base + 8}Z`,
    marks, twigs, fine, crowns,
  }
})()

export type Pine = { snow: string; trunk: string; shade: string; limbs: string; back: string; front: string }
function pine(seed: number, x: number, base: number, top: number, w: number, lean: number, spread: number): Pine {
  const r = rng(seed)
  const h = base - top
  const at = (t: number) => x + lean * t * t // centre of the trunk, t from base to top
  const wide = (t: number) => w * (1 - 0.68 * t)
  const side = (dir: number, from: number, to: number) => {
    let d = ""
    for (let i = 0; i <= 8; i++) {
      const t = from + ((to - from) * i) / 8
      d += `L${n1(at(t) + (dir * wide(t)) / 2)} ${n1(base - h * t)}`
    }
    return d
  }
  const flare = w * 0.45
  const trunk = `M${n1(x - w / 2 - flare)} ${base + 10}Q${n1(x - w / 2)} ${base - 10} ${n1(x - w / 2)} ${base - 40}${side(-1, 0.06, 1)}${side(1, 1, 0.06)}Q${n1(x + w / 2)} ${base - 10} ${n1(x + w / 2 + flare)} ${base + 10}Z`
  let shade = `M${n1(x + w * 0.5 + flare)} ${base + 10}`
  for (let i = 0; i <= 8; i++) shade += `L${n1(at(i / 8) + wide(i / 8) / 2)} ${n1(base - (h * i) / 8)}`
  for (let i = 8; i >= 0; i--) shade += `L${n1(at(i / 8) + wide(i / 8) * (0.02 + 0.16 * r()))} ${n1(base - (h * i) / 8)}`
  shade += `L${n1(x + w * 0.1)} ${base + 10}Z`

  let limbs = "", back = "", front = "", snow = ""
  const pads = 7
  for (let i = 0; i < pads; i++) {
    const t = 0.56 + (0.45 * i) / (pads - 1)
    const dir = i % 2 ? 1 : -1
    // Widest a third of the way up the crown
    const reach = spread * (i === pads - 1 ? 0.1 : 1 - Math.abs(i / (pads - 1) - 0.4) * 0.85) * (0.8 + 0.3 * r())
    const cx = at(t) + dir * reach * 0.55, y = base - h * t
    const pw = spread * (0.85 + 0.45 * r()) * (i === pads - 1 ? 1 : 0.95), ph = pw * (0.24 + 0.06 * r())
    limbs += `M${n1(at(t - 0.07) - 3)} ${n1(base - h * (t - 0.07))}Q${n1((at(t) + cx) / 2)} ${n1(y + 14)} ${n1(cx + dir * pw * 0.18)} ${n1(y - 4)}L${n1(cx + dir * pw * 0.1)} ${n1(y - 3)}Q${n1((at(t) + cx) / 2)} ${n1(y + 24)} ${n1(at(t - 0.07) + 5)} ${n1(base - h * (t - 0.07) + 12)}Z`
    back += clump(r, cx, y, pw, ph, 7)
    front += clump(r, cx - pw * 0.06, y - ph * 0.3, pw * 0.74, ph * 0.62, 6)
    snow += clump(r, cx - pw * 0.04, y - ph * 0.62, pw * 0.66, ph * 0.36, 6)
    front += clump(r, cx + pw * 0.27, y - ph * 0.02, pw * 0.3, ph * 0.3, 4)
  }
  return { trunk, shade, limbs, back, front, snow }
}
export const pines: Pine[] = [
  pine(101, 812, 880, 60, 36, 26, 190),
  pine(102, 925, 930, -10, 46, -22, 230),
  pine(103, 1190, 900, 120, 34, 24, 180),
  pine(104, 1470, 930, 20, 44, -30, 220),
  pine(105, -815, 860, 70, 34, -30, 180),
  pine(106, -940, 930, -20, 46, 18, 230),
  pine(107, -1240, 900, 110, 34, -18, 190),
  pine(108, -1500, 930, 10, 46, 26, 230),
]
