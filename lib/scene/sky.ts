/**
 * Where the sun and moon go, and what colour everything is.
 *
 * The scene is drawn in units where 1000 = the scene's height and x = 0 is the
 * point the artwork is centred on. Nothing here depends on pixels.
 */
import { SKY_TOP, SUN_REACH, skylineAt } from "./art"
import type { Conditions } from "./season"

/** Apparent position in radians; azimuth runs clockwise from north */
export type Body = { altitude: number; azimuth: number }
/** A distance on the sky as seen by someone facing it: right and up */
export type Offset = { x: number; y: number }
export type Sky = {
  sun: Body
  moon: Body
  /** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter */
  phase: number
  /** Direction from the moon to the sun, which is the side of the moon that is lit */
  towardsSun: Offset
  /** The moon in front of the sun, in sun radii. `covered` is the share of the sun hidden. */
  solar: (Offset & { r: number; covered: number }) | null
  /** Earth's shadow on the moon, in moon radii. `covered` is the share of the moon in full shadow. */
  lunar: (Offset & { umbra: number; penumbra: number; covered: number }) | null
}
export type Placement = { x: number; y: number; visible: boolean; altitudeDeg: number }

const DEG = 180 / Math.PI
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * How far through its trip across the sky a body is: 0 rising, 0.5 highest, 1 setting.
 * Worked out from its hour angle, so it holds for any date, latitude and hemisphere,
 * and for the moon as well as the sun.
 */
export function arcProgress(body: Body, latitudeDeg: number): number {
  const lat = clamp(latitudeDeg, -89, 89) / DEG
  const { altitude: alt, azimuth: az } = body
  const sinDec = Math.sin(lat) * Math.sin(alt) + Math.cos(lat) * Math.cos(alt) * Math.cos(az)
  const dec = Math.asin(clamp(sinDec, -1, 1))
  const hourAngle = Math.atan2(
    -Math.sin(az) * Math.cos(alt) * Math.cos(lat),
    Math.sin(alt) - Math.sin(lat) * sinDec,
  )
  // Hour angle at which it crosses the horizon (clamped where it never does)
  const horizon = Math.acos(clamp(-Math.tan(lat) * Math.tan(dec), -0.98, 0.98))
  return clamp((hourAngle + horizon) / (2 * horizon), 0, 1)
}

/**
 * Put a body on the artwork. At altitude 0 it sits exactly on the drawn skyline and
 * above that it climbs clear of it, so it is in view whenever it is really up.
 * `left` and `right` are the edges of the visible part of the artwork; `top` is the
 * highest its centre may go.
 */
export function placeBody(body: Body, latitudeDeg: number, left: number, right: number, radius: number, top = SKY_TOP): Placement {
  const altitudeDeg = body.altitude * DEG
  const margin = radius * 1.8
  const from = Math.max(left + margin, -SUN_REACH)
  const to = Math.min(right - margin, SUN_REACH)
  // We look towards the equator, so south of it the sun rises on the right
  const progress = arcProgress(body, latitudeDeg)
  const x = from + (to - from) * (latitudeDeg < 0 ? 1 - progress : progress)
  const skyline = skylineAt(x)
  const y =
    altitudeDeg >= 0
      ? skyline - (skyline - top) * Math.pow(Math.sin(body.altitude), 0.65)
      : skyline - altitudeDeg * 14
  return { x, y, visible: altitudeDeg > -6, altitudeDeg }
}

/**
 * How dark an eclipse makes the day, 0 to 1. Eyes adapt, so it is barely noticeable until
 * about nine tenths of the sun is hidden, then falls quickly to twilight.
 */
export function eclipseDarkness(covered: number): number {
  return Math.pow(-Math.log10(Math.max(1 - covered, 1e-4)) / 4, 1.5)
}

/** The sun altitude that would give the same light as an eclipsed sun at this altitude */
export function lightAltitude(altitudeDeg: number, darkness: number): number {
  // A cap that comes down from overhead: a sun higher than about 20 degrees all looks the same
  const cap = 20 - 26.5 * Math.pow(darkness, 0.8) + 1400 * Math.max(0, 0.05 - darkness)
  return Math.min(altitudeDeg, cap)
}

type RGB = [number, number, number]
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const mix = (a: string, b: string, t: number): string => {
  const [p, q] = [rgb(a), rgb(b)]
  return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, "0")).join("")
}
const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)
}

/** [sun altitude, top, upper middle, lower middle, horizon] */
const SKY: [number, string, string, string, string][] = [
  [-18, "#0a1124", "#111d38", "#1b2d4f", "#2a4266"],
  [-10, "#101c3a", "#1f3258", "#3d4c74", "#6d6587"],
  [-4, "#25406b", "#5a6490", "#b87f86", "#f0a274"],
  [0, "#4a6f93", "#9b98a5", "#eab08a", "#fbc27c"],
  [6, "#8fb3bd", "#c6cdc0", "#f3dcb0", "#fbdc9f"],
  [16, "#b9d0ca", "#dbe0cd", "#f2ead0", "#f8edcf"],
  [35, "#bcd6d2", "#dde5d5", "#f1ecd8", "#f6f0dc"],
]

/** name: [day, night, how much golden light tints it] */
const COLORS: Record<string, [string, string, number]> = {
  h1: ["#c3d2c8", "#2f486c", 0.5],
  h1b: ["#b2c6bd", "#294163", 0.42],
  h2: ["#a3bcb3", "#22385a", 0.38],
  h3: ["#86a8a0", "#1a2d4b", 0.3],
  lit2: ["#6c9287", "#182a45", 0.3],
  dim2: ["#5b8179", "#14233b", 0.12],
  lit: ["#55786a", "#13213a", 0.32],
  dim: ["#34565a", "#0c172b", 0.08],
  bush: ["#7b9464", "#17273a", 0.25],
  bush2: ["#55744f", "#101d2d", 0.15],
  shore: ["#dfe3c2", "#3a5678", 0.4],
  w0: ["#c9dcd3", "#2c4870", 0.5],
  w1: ["#7fa9a8", "#182d50", 0.22],
  w2: ["#5d8d91", "#0f1e3a", 0.1],
  wlit: ["#eef0dd", "#4a6b98", 0.5],
  wdim: ["#5f9193", "#13264a", 0.1],
  g0: ["#5d7442", "#141f22", 0.22],
  g1: ["#7d8c4c", "#1d2a2a", 0.3],
  g2: ["#2c473a", "#0a1217", 0.05],
  path: ["#d5b67c", "#3b3a3f", 0.25],
  path2: ["#bd9860", "#2c2d35", 0.2],
  trunk: ["#8d5a3b", "#2a2024", 0.25],
  trunk2: ["#5a3a2c", "#15131a", 0.08],
  can: ["#5f7c48", "#17252b", 0.25],
  can2: ["#35543f", "#0c161d", 0.06],
  t1: ["#f0ddb0", "#e0a552", 0.2],
  t2: ["#d9b981", "#a86f3c", 0.2],
  t3: ["#6a4a34", "#ffd58a", 0],
  stone: ["#8b8f86", "#3b3f49", 0.2],
  stone2: ["#5d625e", "#20242e", 0.1],
  flower: ["#f0cf62", "#5a5236", 0.1],
  blade: ["#8aa05c", "#22302c", 0.25],
  jacket: ["#e0a93f", "#4d4230", 0.1],
  skin: ["#c98f68", "#3f3336", 0.1],
  scrub: ["#2c473a", "#0a1217", 0.05],
  leaf: ["#8fa85c", "#1d2e35", 0.3],
  leaf2: ["#6f9152", "#172730", 0.2],
  birch: ["#a3b963", "#25373a", 0.3],
  birch2: ["#7c9a4e", "#1a2a30", 0.2],
  bark: ["#e6e2d3", "#5a6478", 0.3],
  twig: ["#6b5a4c", "#1d2230", 0.2],
  cast: ["#22392c", "#060b12", 0],
  snow: ["#ffffff", "#5f7ba6", 0.35],
  snow2: ["#cfdde8", "#3a5078", 0.25],
  cloud: ["#ffffff", "#33456a", 0.45],
  cloud2: ["#d9e2e2", "#24344f", 0.35],
  smoke: ["#ffffff", "#8593ab", 0.2],
  canoe: ["#b8472f", "#4a2530", 0.1],
  canoe2: ["#7e2c22", "#2a1620", 0],
}

/** What each season changes: name: [day, night] */
const SEASONS: Record<"snow" | "autumn" | "spring", Record<string, [string, string]>> = {
  autumn: {
    h1: ["#cdcfbf", "#33486a"],
    h1b: ["#c2bfa6", "#2d4061"],
    h2: ["#b8a887", "#2a3853"],
    h3: ["#a5906a", "#232f47"],
    bush: ["#c08a42", "#2c2b33"],
    bush2: ["#9a5f36", "#1f2029"],
    shore: ["#e4d7ad", "#3f5272"],
    g0: ["#7f7440", "#1c2022"],
    g1: ["#a08a4a", "#292a2a"],
    g2: ["#43422f", "#0c1116"],
    blade: ["#b99a55", "#2d2d2c"],
    scrub: ["#4b4a32", "#0c1116"],
    leaf: ["#e8a63c", "#4a3a30"],
    leaf2: ["#cf6530", "#3a2529"],
    birch: ["#f0b84a", "#544234"],
    birch2: ["#d98f33", "#3d302c"],
  },
  spring: {
    h2: ["#a9c4ae", "#22385a"],
    h3: ["#8fb59b", "#1a2d4b"],
    bush: ["#9cbf6c", "#1a2c3a"],
    bush2: ["#6c9a58", "#12212f"],
    g0: ["#6b9048", "#14221f"],
    g1: ["#93b058", "#1e2f2a"],
    blade: ["#a5c868", "#233530"],
    leaf: ["#b9d672", "#22353a"],
    leaf2: ["#f0b9c4", "#3a3347"],
    birch: ["#c9de85", "#2a3d3d"],
    birch2: ["#9fc063", "#1e3033"],
    flower: ["#f3dcec", "#5b5468"],
  },
  snow: {
    h1: ["#dde6ea", "#3a5379"],
    h1b: ["#ccd9e0", "#334a6e"],
    h2: ["#b9cad3", "#2b4164"],
    h3: ["#93abb6", "#203352"],
    lit2: ["#a3b9c1", "#233756"],
    dim2: ["#6d8791", "#172741"],
    lit: ["#86a1a8", "#1c2d48"],
    dim: ["#3f5c66", "#0e1a30"],
    bush: ["#f3f7f9", "#4a6189"],
    bush2: ["#cbd9e1", "#33486c"],
    shore: ["#f4f8fa", "#566f98"],
    g0: ["#e2eaf0", "#2b3d5c"],
    g1: ["#f7fafb", "#384d72"],
    g2: ["#c9d7e1", "#1d2c47"],
    path: ["#d3dee6", "#33476a"],
    path2: ["#bfced9", "#2a3c5b"],
    can: ["#54725a", "#16262e"],
    can2: ["#335046", "#0c171f"],
    blade: ["#c9b98c", "#3a4257"],
    scrub: ["#7f97a3", "#13203a"],
    cast: ["#7089a6", "#0a1220"],
  },
}
const ICE: Record<string, [string, string]> = {
  w0: ["#e9f1f4", "#4a648f"],
  w1: ["#d3e2ea", "#33497a"],
  w2: ["#bfd3df", "#263a62"],
  wlit: ["#ffffff", "#6f8bb8"],
  wdim: ["#b0c8d6", "#2a3f69"],
}

const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** CSS variables for the whole scene. `light` runs from -1 (sun at the left) to 1 (right). */
export function scenePalette(sunAltitudeDeg: number, now: Conditions, light = 0): Record<string, string> {
  const vars: Record<string, string> = {}
  const day = smooth(-10, 9, sunAltitudeDeg)
  const golden = smooth(-9, 1, sunAltitudeDeg) * (1 - smooth(5, 16, sunAltitudeDeg)) * (1 - 0.8 * now.cloud)
  // Clouds grey everything out; a storm darkens it as well
  const grey = mix("#121a29", mix("#a9b7bb", "#4c5b69", now.storm), day)

  let i = SKY.findIndex(([alt]) => alt >= sunAltitudeDeg)
  if (i === -1) i = SKY.length - 1
  const [hi, lo] = [SKY[i], SKY[Math.max(0, i - 1)]]
  const t = hi[0] === lo[0] ? 0 : (sunAltitudeDeg - lo[0]) / (hi[0] - lo[0])
  const winterSky = ["", "#a9c8dc", "#c9dde8", "#e3edf1", "#f3f2ec"]
  for (let k = 1; k <= 4; k++) {
    const clear = mix(mix(lo[k] as string, hi[k] as string, t), winterSky[k], 0.75 * now.snow * day * (1 - golden))
    vars[`--s${k}`] = mix(clear, k > 2 ? mix(grey, "#c9d2d2", 0.35 * day * (1 - now.storm)) : grey, (0.85 + 0.1 * now.storm) * now.cloud)
  }

  const seasonal = (name: string, k: 0 | 1) => {
    let c = COLORS[name][k]
    for (const season of ["spring", "autumn", "snow"] as const) {
      const change = SEASONS[season][name]
      if (change) c = mix(c, change[k], now[season])
    }
    return ICE[name] ? mix(c, ICE[name][k], now.ice) : c
  }
  for (const [name, [, , tint]] of Object.entries(COLORS)) {
    const lit = mix(mix(seasonal(name, 1), seasonal(name, 0), day), "#f0915a", golden * tint)
    const glows = name === "t3" || name === "snow"
    vars[`--${name}`] = mix(mix(lit, grey, glows ? 0 : 0.18 * now.cloud), "#15202c", glows ? 0 : 0.3 * now.storm * day)
  }

  // Trees are lit on the side facing the sun
  const side = 0.5 - light / 2
  for (const suffix of ["", "2"]) {
    const [lit, dim] = [vars[`--lit${suffix}`], vars[`--dim${suffix}`]]
    vars[`--tl${suffix}`] = mix(dim, lit, 0.15 + side * 0.85)
    vars[`--tr${suffix}`] = mix(dim, lit, 1 - side * 0.85)
  }

  const night = 1 - smooth(-12, -4, sunAltitudeDeg)
  vars["--stars"] = (night * (1 - now.cloud * 0.9)).toFixed(2)
  vars["--fire"] = Math.max(0.6 * now.storm, 0.12 + 0.88 * (1 - smooth(-8, 10, sunAltitudeDeg))).toFixed(2)
  vars["--mist"] = Math.min(1, 0.35 + 0.4 * golden - 0.15 * night + 0.4 * now.cloud).toFixed(2)

  // By day the disc has a soft gradient; low in the sky it is one flat, pale colour,
  // so it reads as the brightest thing in a warm sky
  vars["--halo"] = mix("#fff3cf", "#ffc58c", golden)
  vars["--sun1"] = mix("#fff4c4", "#ffecc6", golden)
  vars["--sun2"] = mix("#fad65a", "#ffecc6", golden)
  vars["--glint"] = mix("#fffbe6", "#ffd9a8", golden)

  const { snow, ice, autumn, leafy, flowers, cloud } = now
  for (const [name, amount] of Object.entries({ snow, ice, autumn, leafy, flowers, cloud })) vars[`--is-${name}`] = amount.toFixed(3)

  // The ground behind the intro, and whichever text colour reads better on it
  let shade = mix(vars["--g2"], vars["--g0"], now.snow)
  const dark = contrast("#16232f", shade) > contrast("#ffffff", shade)
  const soft = dark ? "#2b3b4a" : "#e7e5e4"
  // Snow at dusk is a mid grey that suits neither, so push it until the text is readable
  for (let i = 0; i < 20 && contrast(soft, shade) < 4.6; i++) shade = mix(shade, dark ? "#ffffff" : "#0a1217", 0.07)
  vars["--shade"] = shade
  vars["--ink"] = dark ? "#16232f" : "#ffffff"
  vars["--ink-soft"] = soft
  return vars
}
