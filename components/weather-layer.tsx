"use client"

import { useEffect, useRef, useState } from "react"
import { bolt } from "@/lib/scene/art"
import type { Conditions } from "@/lib/scene/season"

type Kind = "snow" | "rain" | "leaf" | "petal"
type Particle = { x: number; y: number; z: number; spin: number; turn: number; tint: number }

const LEAF_COLORS = ["#e8a63c", "#cf6530", "#b8472f", "#d9bd55"]
const PETAL_COLORS = ["#fbe3e8", "#f6cdd6", "#ffffff"]
/** Most of each kind on screen at once, per million square pixels */
const DENSITY: Record<Kind, number> = { snow: 190, rain: 260, leaf: 16, petal: 14 }

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Snow, rain, and drifting leaves and petals. Stops while the hero is off screen. */
export function WeatherLayer({ conditions, night }: { conditions: Conditions; night: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ conditions, night })
  useEffect(() => {
    latest.current = { conditions, night }
  }, [conditions, night])

  const active = conditions.snowing + conditions.raining + conditions.autumn + conditions.spring > 0.02

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext("2d")
    if (!el || !ctx || !active || reducedMotion()) return

    let width = 0, height = 0, frame = 0, last = 0
    const pools: Record<Kind, Particle[]> = { snow: [], rain: [], leaf: [], petal: [] }

    const resize = () => {
      const scale = Math.min(1.5, window.devicePixelRatio || 1)
      width = el.clientWidth
      height = el.clientHeight
      el.width = Math.round(width * scale)
      el.height = Math.round(height * scale)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }

    const draw = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      const { conditions: c, night } = latest.current
      const amount: Record<Kind, number> = { snow: c.snowing, rain: c.raining, leaf: c.autumn, petal: c.spring * 0.8 }
      const gust = Math.sin(time / 3100) * 0.5 + Math.sin(time / 1270) * 0.25
      const wind = 14 + 16 * gust + 150 * c.storm
      ctx.clearRect(0, 0, width, height)

      for (const kind of Object.keys(pools) as Kind[]) {
        const pool = pools[kind]
        const wanted = Math.min(700, Math.round(DENSITY[kind] * amount[kind] * Math.max(0.35, (width * height) / 1e6)))
        while (pool.length < wanted)
          pool.push({ x: Math.random() * width, y: Math.random() * height, z: Math.random(), spin: Math.random() * 7, turn: Math.random() - 0.5, tint: Math.random() })
        pool.length = wanted
        if (!wanted) continue

        if (kind === "rain") {
          ctx.strokeStyle = night ? "#a9c0e6" : "#eef5f7"
          ctx.lineWidth = 1.1
          ctx.globalAlpha = night ? 0.3 : 0.5
          ctx.beginPath()
        }
        for (const p of pool) {
          p.spin += dt * (1 + p.z)
          if (kind === "rain") {
            const fall = 780 + 620 * p.z, drift = wind * (0.8 + p.z)
            p.x += drift * dt
            p.y += fall * dt
            const length = 0.018 + 0.012 * p.z
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - drift * length, p.y - fall * length)
          } else if (kind === "snow") {
            p.x += (wind * (0.4 + p.z) + Math.sin(p.spin) * 12) * dt
            p.y += (26 + 58 * p.z * p.z + 14 * p.z) * dt
            ctx.globalAlpha = (night ? 0.4 : 0.6) + 0.35 * p.z
            ctx.fillStyle = night ? "#dbe6fb" : "#ffffff"
            ctx.beginPath()
            ctx.arc(p.x, p.y, 0.8 + 2.3 * p.z * p.z, 0, 6.3)
            ctx.fill()
          } else {
            p.x += (wind * 0.9 + 26 * Math.sin(p.spin * 0.9)) * dt
            p.y += (24 + 26 * p.z) * dt
            const colors = kind === "leaf" ? LEAF_COLORS : PETAL_COLORS
            ctx.globalAlpha = night ? 0.4 : 0.9
            ctx.fillStyle = colors[Math.floor(p.tint * colors.length)]
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(p.spin * (0.6 + p.turn))
            const size = (kind === "leaf" ? 3.4 : 2.2) + 2.4 * p.z
            ctx.beginPath()
            ctx.ellipse(0, 0, size, size * (0.3 + 0.25 * Math.abs(Math.sin(p.spin))), 0, 0, 6.3)
            ctx.fill()
            ctx.restore()
          }
          if (p.y > height + 12) {
            p.y = -12
            p.x = Math.random() * (width + 80) - 40
          }
          if (p.x > width + 30) p.x = -28
          else if (p.x < -30) p.x = width + 28
        }
        if (kind === "rain") ctx.stroke()
      }
      ctx.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }

    const resizes = new ResizeObserver(resize)
    resizes.observe(el)
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      if (!entry.isIntersecting) return
      last = performance.now()
      frame = requestAnimationFrame(draw)
    })
    visibility.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      resizes.disconnect()
      visibility.disconnect()
      ctx.clearRect(0, 0, el.width, el.height)
    }
  }, [active])

  return <canvas ref={canvas} className="absolute inset-0 h-full w-full pointer-events-none" />
}

/** One soft flash and a bolt every several seconds. Never shown to people who ask for less motion. */
export function Lightning({ left, right }: { left: number; right: number }) {
  const [strike, setStrike] = useState<{ id: number; x: number; flip: boolean } | null>(null)

  useEffect(() => {
    if (reducedMotion()) return
    let timer: ReturnType<typeof setTimeout>
    const next = (wait: number) => {
      timer = setTimeout(() => {
        setStrike({ id: Date.now(), x: left + (right - left) * (0.12 + 0.76 * Math.random()), flip: Math.random() > 0.5 })
        next(6000 + 7000 * Math.random())
      }, wait)
    }
    next(1800)
    return () => clearTimeout(timer)
  }, [left, right])

  if (!strike) return null
  return (
    <g key={strike.id}>
      <rect x={-1800} width="3600" height="560" fill="#dfe8ff" className="scene-flash" />
      <path d={bolt} transform={`translate(${strike.x} 0) scale(${strike.flip ? -1 : 1} 1)`} fill="#fdf6d8" className="scene-bolt" />
    </g>
  )
}
