/**
 * Seasons and weather, as amounts from 0 to 1 that can be blended.
 */
export type SeasonName = "winter" | "spring" | "summer" | "autumn"
export type Weather = "clear" | "rain" | "storm" | "snow"
export type WeatherChoice = Weather | "auto"

export type Conditions = {
  /** Snow lying on the ground and trees */
  snow: number
  /** How frozen the lake is */
  ice: number
  /** Fall color */
  autumn: number
  /** Fresh spring greens and blossom */
  spring: number
  /** Leaves on the birches and aspens */
  leafy: number
  flowers: number
  cloud: number
  storm: number
  raining: number
  snowing: number
}

const DAY = 86400000
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const ease = (t: number) => t * t * (3 - 2 * t)

/** Day of the year, shifted half a year south of the equator. 0 = January 1 in the north. */
function seasonalDay(date: Date, latitude: number): number {
  const day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / DAY
  return (day + (latitude < 0 ? 182.5 : 0)) % 365
}

/** Rises from 0 to 1 between days a and b, and falls back between c and d. May run over New Year. */
function span(day: number, a: number, b: number, c: number, d: number): number {
  const since = (from: number) => (((day - from) % 365) + 365) % 365
  const total = (((d - a) % 365) + 365) % 365
  if (since(a) >= total) return 0
  const up = ease(clamp01(since(a) / (b - a)))
  const down = ease(clamp01((total - since(a)) / (d - c)))
  return Math.min(up, down)
}

export function seasonName(date: Date, latitude: number): SeasonName {
  const day = seasonalDay(date, latitude)
  return day < 59 || day >= 334 ? "winter" : day < 151 ? "spring" : day < 243 ? "summer" : "autumn"
}

/** A date from the heart of a season, for the season switcher. */
export function dateForSeason(season: SeasonName, latitude: number, year: number): Date {
  const [month, day] = { winter: [0, 15], spring: [4, 14], summer: [6, 15], autumn: [9, 8] }[season]
  return new Date(year, latitude < 0 ? (month + 6) % 12 : month, day)
}

/** Made-up weather that suits the season. The same day always gets the same weather. */
export function autoWeather(date: Date, latitude: number): Weather {
  let h = Math.imul(date.getFullYear() * 400 + date.getMonth() * 31 + date.getDate(), 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  const roll = ((h ^ (h >>> 13)) >>> 0) / 4294967296
  const day = seasonalDay(date, latitude)
  if (span(day, 322, 348, 62, 90) > 0.6) return roll < 0.65 ? "snow" : "clear"
  if (roll < 0.14) return "rain"
  return roll < 0.18 && seasonName(date, latitude) === "summer" ? "storm" : "clear"
}

export function conditionsFor(date: Date, latitude: number, weather: Weather): Conditions {
  const day = seasonalDay(date, latitude)
  return {
    snow: span(day, 322, 348, 62, 90),
    ice: span(day, 335, 361, 75, 105),
    autumn: span(day, 250, 278, 312, 335),
    spring: span(day, 92, 118, 142, 166),
    leafy: span(day, 106, 132, 298, 322),
    flowers: span(day, 112, 134, 235, 262),
    cloud: { clear: 0, snow: 0.4, rain: 0.8, storm: 1 }[weather],
    storm: weather === "storm" ? 1 : 0,
    raining: { clear: 0, snow: 0, rain: 0.55, storm: 1 }[weather],
    snowing: weather === "snow" ? 1 : 0,
  }
}

export function blendConditions(from: Conditions, to: Conditions, t: number): Conditions {
  const out = { ...to }
  for (const key of Object.keys(out) as (keyof Conditions)[]) out[key] = from[key] + (to[key] - from[key]) * t
  return out
}
