/**
 * The real sky: where the sun and moon are for a place and time, and any eclipse.
 *
 * Uses Astronomy Engine (good to about an arcminute). It is a large module, so load
 * this file with a dynamic import.
 */
import {
  Body, KM_PER_AU, MakeTime, MoonPhase, GeoVector, Observer, ObserverVector, Refraction, RotateVector,
  Rotation_EQJ_HOR, SearchRiseSet, SearchGlobalSolarEclipse, SearchLunarEclipse, Vector,
} from "astronomy-engine"
import type { Body as SkyBody, Offset, Sky } from "./sky"

const SUN_KM = 695700
const EARTH_KM = 6378.137
const MOON_KM = 1737.4
const DEG = Math.PI / 180

/** Altitude, azimuth and distance (km) of a horizontal vector (x north, y west, z up) */
function look(v: Vector) {
  const km = v.Length() * KM_PER_AU
  return { alt: Math.asin(v.z / v.Length()), az: Math.atan2(-v.y, v.x), km }
}
type Look = ReturnType<typeof look>

/** Angle and direction from one point in the sky to another, as [right, up] for someone facing `from` */
function offset(from: Look, to: Look): Offset {
  const turn = to.az - from.az
  const right = Math.sin(turn) * Math.cos(to.alt)
  const up = Math.cos(from.alt) * Math.sin(to.alt) - Math.sin(from.alt) * Math.cos(to.alt) * Math.cos(turn)
  const ahead = Math.sin(from.alt) * Math.sin(to.alt) + Math.cos(from.alt) * Math.cos(to.alt) * Math.cos(turn)
  const across = Math.hypot(right, up) || 1e-12
  const angle = Math.atan2(across, ahead)
  return { x: (right / across) * angle, y: (up / across) * angle }
}

/** Share of a disc of radius 1 hidden by one of radius r whose centre is d away */
export function coveredShare(d: number, r: number): number {
  if (d >= 1 + r) return 0
  if (d <= Math.abs(1 - r)) return Math.min(1, r * r)
  const a = Math.acos((d * d + 1 - r * r) / (2 * d))
  const b = Math.acos((d * d + r * r - 1) / (2 * d * r))
  return (a - Math.sin(2 * a) / 2 + r * r * (b - Math.sin(2 * b) / 2)) / Math.PI
}

export function skyAt(date: Date, lat: number, lon: number): Sky {
  const time = MakeTime(date)
  const observer = new Observer(lat, lon, 0)
  const here = ObserverVector(time, observer, false)
  const toHorizon = Rotation_EQJ_HOR(time, observer)
  const fromHere = (v: Vector) => look(RotateVector(toHorizon, new Vector(v.x - here.x, v.y - here.y, v.z - here.z, time)))

  const sunVector = GeoVector(Body.Sun, time, true)
  const moonVector = GeoVector(Body.Moon, time, true)
  const sun = fromHere(sunVector)
  const moon = fromHere(moonVector)
  const apparent = ({ alt, az }: Look): SkyBody => ({ altitude: alt + Refraction("normal", alt / DEG) * DEG, azimuth: az })

  // Sun behind the moon, measured in sun radii
  const sunRadius = Math.asin(SUN_KM / sun.km)
  const moonRadius = Math.asin(MOON_KM / moon.km)
  const gap = offset(sun, moon)
  const moonOnSun = { x: gap.x / sunRadius, y: gap.y / sunRadius, r: moonRadius / sunRadius }
  const covered = coveredShare(Math.hypot(moonOnSun.x, moonOnSun.y), moonOnSun.r)

  // Earth's shadow where the moon is, measured in moon radii. The shadow points away from
  // the sun; Earth's air makes it about 1% larger than the solid Earth would.
  const sunKm = sunVector.Length() * KM_PER_AU
  const moonKm = moonVector.Length() * KM_PER_AU
  const back = -moonVector.Length() / sunVector.Length()
  const shadow = offset(moon, fromHere(new Vector(sunVector.x * back, sunVector.y * back, sunVector.z * back, time)))
  const earth = EARTH_KM * 1.01
  const umbra = (earth - (moonKm * (SUN_KM - EARTH_KM)) / sunKm) / MOON_KM
  const penumbra = (earth + (moonKm * (SUN_KM + EARTH_KM)) / sunKm) / MOON_KM
  const shadowOnMoon = { x: shadow.x / moonRadius, y: shadow.y / moonRadius }
  const inShadow = Math.hypot(shadowOnMoon.x, shadowOnMoon.y) < penumbra + 1

  return {
    sun: apparent(sun),
    moon: apparent(moon),
    phase: MoonPhase(time) / 360,
    towardsSun: offset(moon, sun),
    solar: covered > 0 ? { ...moonOnSun, covered } : null,
    lunar: inShadow ? { ...shadowOnMoon, umbra, penumbra, covered: coveredShare(Math.hypot(shadowOnMoon.x, shadowOnMoon.y), umbra) } : null,
  }
}

/** Sunrise and sunset on the local day starting at `midnight`; null where the sun doesn't cross the horizon */
export function sunTimesFor(midnight: Date, lat: number, lon: number): { sunrise: Date | null; sunset: Date | null } {
  const observer = new Observer(lat, lon, 0)
  const find = (direction: 1 | -1) => SearchRiseSet(Body.Sun, observer, direction, midnight, 1)?.date ?? null
  return { sunrise: find(1), sunset: find(-1) }
}

/** Whether any solar or (non-penumbral) lunar eclipse peaks somewhere on Earth on the day starting at `midnight` */
export function isEclipseDay(midnight: Date): boolean {
  const start = midnight.getTime() - 3 * 36e5, end = midnight.getTime() + 27 * 36e5
  const within = (t: Date) => t.getTime() < end
  const from = new Date(start)
  if (within(SearchGlobalSolarEclipse(from).peak.date)) return true
  const lunar = SearchLunarEclipse(from)
  return within(lunar.peak.date) && lunar.kind !== "penumbral"
}
