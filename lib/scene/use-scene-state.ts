"use client"

import { useEffect, useRef, useState } from "react"
import { blendConditions, type Conditions } from "./season"
import { eclipseDarkness, type Body, type Sky } from "./sky"

type Target = { conditions: Conditions; sky: Sky }
/** `dark` is how much an eclipse is dimming the day, 0 to 1 */
export type SceneState = Target & { dark: number }

const BLEND_MS = 1600

const blendBody = (a: Body, b: Body, t: number): Body => {
  const turn = Math.atan2(Math.sin(b.azimuth - a.azimuth), Math.cos(b.azimuth - a.azimuth))
  return { altitude: a.altitude + (b.altitude - a.altitude) * t, azimuth: a.azimuth + turn * t }
}

/**
 * What the scene shows right now. When `changeKey` (the date or the weather) changes it
 * glides to the new target; otherwise it follows directly, so the time slider stays snappy.
 */
export function useSceneState(target: Target | null, changeKey: string): SceneState | null {
  const [shown, setShown] = useState<SceneState | null>(null)
  const current = useRef<SceneState | null>(null)
  const lastKey = useRef(changeKey)
  const until = useRef(0)

  useEffect(() => {
    if (!target) return
    const dark = eclipseDarkness(target.sky.solar?.covered ?? 0)
    const start = performance.now()
    if (lastKey.current !== changeKey) {
      lastKey.current = changeKey
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      if (current.current && !still) until.current = start + BLEND_MS
    }
    const from = current.current
    const duration = until.current - start
    let frame = 0
    const step = (now: number) => {
      const t = from && duration > 0 ? Math.max(0, Math.min(1, (now - start) / duration)) : 1
      const e = t * t * (3 - 2 * t)
      const next = !from || t === 1 ? { ...target, dark } : {
        conditions: blendConditions(from.conditions, target.conditions, e),
        sky: { ...target.sky, sun: blendBody(from.sky.sun, target.sky.sun, e), moon: blendBody(from.sky.moon, target.sky.moon, e) },
        dark: from.dark + (dark - from.dark) * e,
      }
      current.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, changeKey])

  return shown
}
