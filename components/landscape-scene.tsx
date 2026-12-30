"use client"

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { animated, useScroll, type SpringValue } from "@react-spring/web"
import { useTheme } from "./theme-provider"
import { Lightning, WeatherLayer } from "./weather-layer"
import { HALF_WIDTH, SKY_TOP, WATERLINE, bank, birch, clouds, glitter, hills, pines, shore, stars, water } from "@/lib/scene/art"
import { conditionsFor } from "@/lib/scene/season"
import { lightAltitude, placeBody, scenePalette } from "@/lib/scene/sky"
import { useSceneState } from "@/lib/scene/use-scene-state"
import { DEFAULT_LATITUDE } from "@/lib/theme-init"

const SUN_RADIUS = 33
const MOON_RADIUS = 27
const VIEW_BOX = `${-HALF_WIDTH} 0 ${HALF_WIDTH * 2} 1000`

/** One full-size sheet of artwork. All sheets share the same coordinates. */
function Sheet({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox={VIEW_BOX} className={`scene-sheet ${className}`} aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

/** Moves with the page more slowly than the content, so far things seem further away. */
function Depth({ scroll, amount, children }: { scroll: SpringValue<number>; amount: number; children: ReactNode }) {
  return (
    <animated.div className="absolute inset-0" style={{ y: scroll.to((v) => v * amount) }}>
      {children}
    </animated.div>
  )
}

/** A small animated piece placed by its artwork coordinates (`x`, `y` is its top left). */
function Prop({ x, y, w, h, className = "", hidden, children }: { x: number; y: number; w: number; h: number; className?: string; hidden?: boolean; children: ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      focusable="false"
      className={`absolute overflow-visible ${className}`}
      style={{
        left: `calc(50% + (${x / 10} - var(--scene-shift)) * 1cqh)`,
        top: `${y / 10}cqh`,
        width: `${w / 10}cqh`,
        height: `${h / 10}cqh`,
        display: hidden ? "none" : undefined,
      }}
    >
      {children}
    </svg>
  )
}

/** Outline of the lit part of the moon with its lit side to the right. Phase runs from 0 (new) to 0.5 (full). */
function moonPath(phase: number, r: number): string {
  const terminator = Math.cos(phase * 2 * Math.PI) * r
  const sweep = terminator < 0 ? 1 : 0
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${Math.abs(terminator).toFixed(2)} ${r} 0 0 ${sweep} 0 ${-r}Z`
}

const amount = (name: string) => ({ opacity: `var(--is-${name})` })

/**
 * `firstPaint` is CSS with today's colours, made on the server, used until the
 * visitor's clock has been read. `children` sit on the near bank and can use the
 * --ink and --shade colours.
 */
export function LandscapeScene({ firstPaint, children }: { firstPaint: string; children: ReactNode }) {
  const { timeOfDay, sky, location, selectedDate, weather } = useTheme()
  const { scrollY } = useScroll()

  // Which part of the artwork the window shows, in artwork units
  const frame = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<{ left: number; right: number; top: number } | null>(null)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      const sheet = el.querySelector(".scene-sheet")?.getBoundingClientRect()
      if (!sheet || !box.height) return
      const unit = box.height / 1000
      const left = (box.left - sheet.left) / unit - HALF_WIDTH
      // On a phone the controls span the top, so the sun peaks just below them
      const top = box.width < 768 ? 62 / unit + SUN_RADIUS : SKY_TOP
      setView({ left, right: left + box.width / unit, top: Math.max(SKY_TOP, top) })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const latitude = location?.lat ?? DEFAULT_LATITUDE
  const day = selectedDate.toDateString()
  const target = useMemo(
    () =>
      sky ? { conditions: conditionsFor(new Date(day), latitude, weather), sky } : null,
    [day, latitude, weather, sky],
  )
  const state = useSceneState(target, `${day} ${weather}`)

  const { sun, moon, light, palette } = useMemo(() => {
    if (!state || !view) return { sun: null, moon: null, light: 0, palette: undefined }
    const sun = placeBody(state.sky.sun, latitude, view.left, view.right, SUN_RADIUS, view.top)
    const moon = placeBody(state.sky.moon, latitude, view.left, view.right, MOON_RADIUS, view.top)
    const light = sun.visible ? Math.max(-1, Math.min(1, (sun.x - (view.left + view.right) / 2) / 400)) : 0
    return { sun, moon, light, palette: scenePalette(lightAltitude(sun.altitudeDeg, state.dark), state.conditions, light) }
  }, [state, latitude, view])

  const now = state?.conditions
  const cloud = now?.cloud ?? 0
  const ice = now?.ice ?? 0
  const { solar = null, lunar = null, phase = 0, towardsSun = { x: 1, y: 0 } } = state?.sky ?? {}
  const dark = state?.dark ?? 0
  const night = sun ? lightAltitude(sun.altitudeDeg, dark) < -6 : false
  const moonUp = moon?.visible && phase > 0.02 && phase < 0.98
  // The corona only shows once the last of the sun has gone
  const totality = Math.max(0, (dark - 0.6) / 0.4)
  // The sky turns a full width of the star field in a day
  const starShift = (latitude < 0 ? 1 - timeOfDay / 24 : timeOfDay / 24) * HALF_WIDTH * 2

  // Strongest when the light comes in low across the water; dull on ice and under cloud
  const dull = (1 - 0.65 * ice) * (1 - 0.85 * cloud)
  const sunGlitter = sun && sun.altitudeDeg > -1 ? (1 - dark) * dull * Math.min(1, (sun.altitudeDeg + 1) / 3) * (0.5 + 0.45 * Math.max(0, 1 - sun.altitudeDeg / 35)) : 0
  const moonGlitter = night && moonUp && moon.altitudeDeg > 0 ? (1 - 0.9 * (lunar?.covered ?? 0)) * dull * 0.5 * Math.min(1, moon.altitudeDeg / 5) : 0

  // The tent's shadow falls towards us, away from the sun, and stretches as it gets low
  const sunlight = sun ? Math.max(0, Math.min(1, sun.altitudeDeg / 6)) * (1 - 0.75 * cloud) * (1 - dark) : 0
  const reach = sun ? 1 + 0.9 * Math.max(0, 1 - sun.altitudeDeg / 35) : 1
  const sx = -light * 95 * reach, sy = 24 * reach

  return (
    <div className="scene absolute inset-0 overflow-hidden" style={palette as CSSProperties}>
      <style dangerouslySetInnerHTML={{ __html: firstPaint }} />

      <div ref={frame} className="scene-frame" aria-hidden="true">
        {/* Sky */}
        <Depth scroll={scrollY} amount={0.4}>
          <Sheet>
            <defs>
              <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--s1)" />
                <stop offset="0.38" stopColor="var(--s2)" />
                <stop offset="0.74" stopColor="var(--s3)" />
                <stop offset="1" stopColor="var(--s4)" />
              </linearGradient>
              <radialGradient id="halo">
                <stop offset="0" stopColor="var(--halo)" stopOpacity="0.7" />
                <stop offset="0.12" stopColor="var(--halo)" stopOpacity="0.42" />
                <stop offset="0.4" stopColor="var(--halo)" stopOpacity="0.14" />
                <stop offset="1" stopColor="var(--halo)" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="corona">
                <stop offset="0.23" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="0.32" stopColor="#eef3ff" stopOpacity="0.5" />
                <stop offset="0.55" stopColor="#d5e0fb" stopOpacity="0.16" />
                <stop offset="1" stopColor="#c4d3f7" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="moonlight">
                <stop offset="0" stopColor="#cfe0ff" stopOpacity="0.38" />
                <stop offset="0.35" stopColor="#a9c4f5" stopOpacity="0.12" />
                <stop offset="1" stopColor="#a9c4f5" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="milky">
                <stop offset="0" stopColor="#9fb4e6" stopOpacity="0.26" />
                <stop offset="0.6" stopColor="#7f93d0" stopOpacity="0.09" />
                <stop offset="1" stopColor="#7f93d0" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="sun" x1="0" y1="0" x2="0.4" y2="1">
                <stop offset="0" stopColor="var(--sun1)" />
                <stop offset="1" stopColor="var(--sun2)" />
              </linearGradient>
            </defs>
            <rect x={-HALF_WIDTH} width={HALF_WIDTH * 2} height={WATERLINE + 20} fill="url(#sky)" />

            {night && (
              <g style={{ opacity: "var(--stars)" }} stroke="#fff" strokeLinecap="round">
                <ellipse rx="1000" ry="110" transform="translate(120 190) rotate(-17)" fill="url(#milky)" stroke="none" />
                {[starShift, starShift - HALF_WIDTH * 2].map((dx, i) => (
                  <g key={i} transform={`translate(${dx} 0)`}>
                    <path d={stars[0]} strokeWidth="1.9" opacity="0.5" />
                    <path d={stars[1]} strokeWidth="2.8" opacity="0.75" />
                    <path d={stars[2]} strokeWidth="4.2" />
                  </g>
                ))}
              </g>
            )}

            <path d={clouds.fair} fill="var(--cloud)" opacity="0.5" className="scene-clouds" />

            {moonUp && (
              <g transform={`translate(${moon.x} ${moon.y})`} data-body="moon" opacity={(night ? 1 : 0.55) * (1 - 0.6 * cloud ** 2)}>
                {night && <circle r="230" fill="url(#moonlight)" opacity={1 - 0.8 * (lunar?.covered ?? 0)} />}
                {night && <circle r={MOON_RADIUS} fill="#1c2b4a" opacity={Math.max(0, 1 - 2 * cloud)} />}
                {/* The lit side faces the sun */}
                <path
                  d={moonPath(Math.min(phase, 1 - phase), MOON_RADIUS)}
                  transform={`rotate(${((Math.atan2(-towardsSun.y, towardsSun.x) * 180) / Math.PI).toFixed(1)})`}
                  fill={night ? "#f2efdf" : "#ffffff"}
                />
                {lunar && (
                  <g clipPath="url(#moon-disc)" data-eclipse="lunar">
                    <defs>
                      <clipPath id="moon-disc">
                        <circle r={MOON_RADIUS} />
                      </clipPath>
                      <radialGradient id="penumbra">
                        <stop offset={lunar.umbra / lunar.penumbra} stopColor="#1b1a26" stopOpacity="0.6" />
                        <stop offset="1" stopColor="#1b1a26" stopOpacity="0" />
                      </radialGradient>
                      {/* Sunlight bent through Earth's air: deep red in the middle, copper at the edge */}
                      <radialGradient id="umbra">
                        <stop offset="0" stopColor="#7d2a1b" />
                        <stop offset="0.7" stopColor="#b04a2a" />
                        <stop offset="1" stopColor="#d08a5c" />
                      </radialGradient>
                    </defs>
                    <g transform={`translate(${lunar.x * MOON_RADIUS} ${-lunar.y * MOON_RADIUS})`}>
                      <circle r={lunar.penumbra * MOON_RADIUS} fill="url(#penumbra)" />
                      <circle r={lunar.umbra * MOON_RADIUS} fill="url(#umbra)" />
                      {/* Next to the bright part the shadow just looks dark; the red shows once it is mostly covered */}
                      <circle r={lunar.umbra * MOON_RADIUS} fill="#231c2a" opacity={0.85 * (1 - lunar.covered ** 3)} />
                    </g>
                  </g>
                )}
              </g>
            )}

            {sun?.visible && (
              <g transform={`translate(${sun.x} ${sun.y})`} data-body="sun" opacity={1 - 0.6 * cloud ** 2}>
                <circle r="420" fill="url(#halo)" opacity={Math.max(0, Math.min(1, (sun.altitudeDeg + 6) / 7)) * (1 - dark)} />
                {solar && (
                  <mask id="moon-bite" maskUnits="userSpaceOnUse" x={-SUN_RADIUS} y={-SUN_RADIUS} width={SUN_RADIUS * 2} height={SUN_RADIUS * 2}>
                    <rect x={-SUN_RADIUS} y={-SUN_RADIUS} width={SUN_RADIUS * 2} height={SUN_RADIUS * 2} fill="#fff" />
                    <circle cx={solar.x * SUN_RADIUS} cy={-solar.y * SUN_RADIUS} r={solar.r * SUN_RADIUS} fill="#000" />
                  </mask>
                )}
                {/* A dusky moon, so a thin crescent or ring still reads against a pale sky */}
                {solar && (
                  <g clipPath="url(#sun-disc)" opacity={(0.55 + 0.25 * solar.covered) * (1 - totality)}>
                    <clipPath id="sun-disc">
                      <circle r={SUN_RADIUS} />
                    </clipPath>
                    <circle cx={solar.x * SUN_RADIUS} cy={-solar.y * SUN_RADIUS} r={solar.r * SUN_RADIUS} fill="#3f5666" />
                  </g>
                )}
                {solar && totality > 0 && (
                  <g opacity={totality} transform={`translate(${solar.x * SUN_RADIUS} ${-solar.y * SUN_RADIUS})`}>
                    <circle r={SUN_RADIUS * 4.2} fill="url(#corona)" />
                    <circle r={solar.r * SUN_RADIUS} fill="#0b1020" />
                  </g>
                )}
                <circle r={SUN_RADIUS} fill="url(#sun)" mask={solar ? "url(#moon-bite)" : undefined} data-eclipse={solar ? "solar" : undefined} />
                {/* What is left of the sun gets a stronger colour as it thins out */}
                {solar && <circle r={SUN_RADIUS} fill="#ffb21e" opacity={solar.covered} mask="url(#moon-bite)" />}
              </g>
            )}

            {(now?.storm ?? 0) > 0.6 && view && <Lightning left={view.left} right={view.right} />}
            <g style={amount("cloud")}>
              <path d={clouds.deck} fill="var(--cloud2)" opacity="0.9" className="scene-clouds" transform="translate(0 -95)" />
              <path d={clouds.deckLow} fill="var(--cloud)" opacity="0.7" className="scene-clouds-low" transform="translate(0 -100)" />
            </g>
          </Sheet>
        </Depth>

        {/* Hills */}
        <Depth scroll={scrollY} amount={0.3}>
          <Sheet>
            <defs>
              <linearGradient id="h-far" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--h1)" />
                <stop offset="1" stopColor="var(--h1b)" />
              </linearGradient>
              <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--s4)" stopOpacity="0" />
                <stop offset="1" stopColor="var(--s4)" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <path d={hills.far} fill="url(#h-far)" />
            <path d={hills.mid} fill="var(--h2)" />
            <rect x={-HALF_WIDTH} y="400" width={HALF_WIDTH * 2} height="120" fill="url(#haze)" style={{ opacity: "var(--mist)" }} />
            <path d={hills.near} fill="var(--h3)" />
          </Sheet>
        </Depth>

        {/* Lake and far shore */}
        <Depth scroll={scrollY} amount={0.2}>
          <Sheet>
            <defs>
              <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--w0)" />
                <stop offset="0.16" stopColor="var(--w1)" />
                <stop offset="0.6" stopColor="var(--w2)" />
              </linearGradient>
              <linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="523" x2="0" y2="700">
                <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.1" />
              </linearGradient>
              <mask id="reflect" maskUnits="userSpaceOnUse" x={-HALF_WIDTH} y="523" width={HALF_WIDTH * 2} height="200">
                <rect x={-HALF_WIDTH} y="523" width={HALF_WIDTH * 2} height="200" fill="url(#fade)" />
              </mask>
            </defs>
            <rect x={-HALF_WIDTH} y={WATERLINE} width={HALF_WIDTH * 2} height={1000 - WATERLINE} fill="url(#lake)" />
            <g mask="url(#reflect)" style={{ opacity: "calc(1 - 0.6 * var(--is-ice))" }}>
              <use href="#stand" transform="translate(0 1046) scale(1 -1)" />
            </g>
            <g style={{ opacity: "calc(1 - 0.72 * var(--is-ice))" }}>
              <path d={water.dark} fill="var(--wdim)" opacity="0.45" />
              <path d={water.breaks} fill="var(--w1)" opacity="0.8" />
              <path d={water.light} fill="var(--wlit)" opacity="0.5" />
            </g>
            {/* Wind-blown snow and a few pressure cracks on the ice */}
            <g style={amount("ice")}>
              <path d={water.breaks} fill="var(--snow)" opacity="0.75" transform="translate(140 14) scale(1.5 1)" />
              <path d="M-620 566L-410 574L-290 568L-60 588L120 582L330 600M-290 568L-240 612L-60 640M120 582L190 640L420 668L640 660M190 640L90 700M-700 640L-480 652L-330 700" fill="none" stroke="var(--wdim)" strokeWidth="1.6" opacity="0.7" />
            </g>
            {sunGlitter > 0 && <path d={glitter} transform={`translate(${sun!.x} 0)`} fill="var(--glint)" opacity={sunGlitter} />}
            {moonGlitter > 0 && <path d={glitter} transform={`translate(${moon!.x} 0)`} fill="#dfe9ff" opacity={moonGlitter} />}

            <path d={shore.land} fill="var(--shore)" />
            <g id="stand">
              <path d={shore.backL} fill="var(--tl2)" />
              <path d={shore.backR} fill="var(--tr2)" />
              <path d={shore.frontL} fill="var(--tl)" />
              <path d={shore.frontR} fill="var(--tr)" />
              <path d={shore.snow} fill="var(--snow)" style={amount("snow")} />
              <path d={shore.trunks} stroke="var(--bark)" strokeWidth="2.4" />
              <path d={shore.twigs} stroke="var(--twig)" strokeWidth="1.2" />
              <g style={amount("leafy")}>
                <path d={shore.leaf} fill="var(--leaf)" />
                <path d={shore.leaf2} fill="var(--leaf2)" />
                <path d={shore.leafShade} fill="var(--dim)" opacity="0.18" />
              </g>
              <path d={shore.bush2} fill="var(--bush2)" />
              <path d={shore.bush} fill="var(--bush)" />
            </g>
          </Sheet>
          {ice > 0.5 && (
            // Too frozen to paddle: someone is out fishing through the ice instead
            <Prop x={-14} y={618} w={110} h={64}>
              <ellipse cx="56" cy="57" rx="46" ry="5" fill="var(--wdim)" opacity="0.5" />
              <ellipse cx="86" cy="56" rx="10" ry="3" fill="var(--w2)" stroke="var(--wdim)" strokeWidth="1.5" />
              <path d="M28 42L46 42L44 57L30 57Z" fill="var(--canoe)" />
              <path d="M30 42L31 26Q33 18 39 18Q46 19 46 28L48 42Z" fill="var(--jacket)" />
              <path d="M34 40L52 39Q56 40 56 45L57 55L62 57L52 57L50 46L34 46Z" fill="var(--twig)" />
              <circle cx="40" cy="13" r="4.6" fill="var(--skin)" />
              <path d="M34.5 12Q34 5 40 5Q46 5 46 11Z" fill="var(--canoe)" />
              <circle cx="40" cy="4.5" r="2" fill="var(--snow)" />
              <path d="M42 28L56 30L74 22M74 22L85 55" fill="none" stroke="var(--twig)" strokeWidth="1.8" strokeLinecap="round" />
            </Prop>
          )}
          <Prop x={-20} y={622} w={120} h={64} className="scene-canoe" hidden={ice > 0.5}>
            <path d="M8 44Q60 58 112 44Q96 58 60 58Q24 58 8 44Z" fill="var(--canoe2)" opacity="0.45" />
            <path d="M49 36L51 22Q53 15 58 15Q64 16 64 24L66 36Z" fill="var(--jacket)" />
            <circle cx="59" cy="10.5" r="4.6" fill="var(--skin)" />
            <path d="M53.5 10.5Q53 4 59 4Q64 4 64.5 8.5L69 10L64 10.8Z" fill="var(--trunk2)" />
            <path d="M60 21L77 27M83 12L70 48" stroke="var(--trunk2)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M71 42L67 53L72 54L74 43Z" fill="var(--trunk2)" />
            <path d="M4 28Q10 35 24 36L96 36Q110 35 116 28Q114 46 96 48L24 48Q6 46 4 28Z" fill="var(--canoe)" />
            <path d="M5 34Q8 46 24 48L96 48Q112 46 115 34Q108 42 94 42L26 42Q12 42 5 34Z" fill="var(--canoe2)" />
          </Prop>
        </Depth>

        {/* Campsite */}
        <Depth scroll={scrollY} amount={0}>
          <Sheet>
            <defs>
              <linearGradient id="low" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--shade)" stopOpacity="0" />
                <stop offset="1" stopColor="var(--shade)" />
              </linearGradient>
              <radialGradient id="firelight">
                <stop offset="0" stopColor="#ffb35c" stopOpacity="0.6" />
                <stop offset="0.4" stopColor="#ff8a3c" stopOpacity="0.22" />
                <stop offset="1" stopColor="#ff8a3c" stopOpacity="0" />
              </radialGradient>
            </defs>

            {pines.map((p, i) => (
              <g key={i}>
                <path d={p.limbs} fill="var(--trunk2)" />
                <path d={p.trunk} fill="var(--trunk)" />
                <path d={p.shade} fill="var(--trunk2)" />
                <path d={p.back} fill="var(--can2)" />
                <path d={p.front} fill="var(--can)" />
                <path d={p.snow} fill="var(--snow)" style={amount("snow")} />
              </g>
            ))}

            <path d={birch.twigs} fill="none" stroke="var(--bark)" strokeWidth="3" strokeLinecap="round" />
            <path d={birch.fine} fill="none" stroke="var(--twig)" strokeWidth="1.5" strokeLinecap="round" />
            <path d={birch.trunk} fill="var(--bark)" />
            <path d={birch.marks} stroke="var(--twig)" strokeWidth="2" />
            <g style={amount("leafy")}>
              <path d={birch.crowns[0]} fill="var(--birch2)" />
              <path d={birch.crowns[1]} fill="var(--birch)" />
            </g>

            <path d={bank.bush2} fill="var(--scrub)" />
            <path d={bank.bush} fill="var(--bush2)" />
            <path d={bank.ground} fill="var(--g0)" />
            <path d={bank.lit} fill="var(--g1)" opacity="0.55" />
            <path d={bank.low} fill="var(--g0)" />
            <g strokeLinecap="round" style={amount("autumn")}>
              <path d={bank.fallen} stroke="var(--leaf2)" strokeWidth="3.4" />
              <path d={bank.fallen} stroke="var(--leaf)" strokeWidth="3.4" transform="translate(31 13)" />
            </g>

            {/* Trail from the landing to the fire ring */}
            <path d="M34 806Q92 826 64 852Q10 884 -46 912Q-96 944 -76 1010L262 1010Q250 972 206 950Q186 926 160 898Q112 862 128 832Q138 816 112 805Z" fill="var(--path)" />
            <path d="M-46 912Q-96 944 -76 1010L10 1010Q-30 960 14 930Q50 902 74 872Q20 890 -46 912Z" fill="var(--path2)" opacity="0.7" />

            {/* Tent. Its base and ridge recede to the same point on the horizon as the ground does. */}
            <path d={`M202 914L${268 + sx} ${920 + sy}L${425 + sx} ${891 + sy}L488 896L334 926Z`} fill="var(--cast)" opacity={0.42 * sunlight} />
            <path d="M192 913Q262 938 336 936Q430 922 500 895L488 890L334 920L204 908Z" fill="var(--cast)" opacity="0.5" />
            <path d="M268 768L178 921M425 750L532 892" stroke="var(--twig)" strokeWidth="1.8" opacity="0.8" />
            <path d="M174 914L181 927M528 885L536 898" stroke="var(--trunk2)" strokeWidth="4" strokeLinecap="round" />
            <path d="M268 768Q346 764 425 750Q446 826 488 896Q412 915 334 926Q292 850 268 768Z" fill="var(--t2)" />
            <path d="M268 768Q346 764 425 750L434 776Q356 792 278 797Z" fill="var(--t1)" opacity="0.5" />
            <path d="M350 923Q326 846 316 795L328 794Q348 856 384 918Z" fill="var(--trunk2)" opacity="0.14" />
            <path d="M334 926Q412 915 488 896L480 882Q404 902 327 911Z" fill="var(--cast)" opacity="0.16" />
            <path d="M268 768Q246 848 202 914Q266 921 334 926Q292 850 268 768Z" fill="var(--t1)" />
            <path d="M269 790Q260 860 242 917L300 923Q278 862 269 790Z" fill="var(--t3)" />
            <path d="M269 790Q260 860 242 917L226 915Q254 858 269 790Z" fill="var(--t2)" />
            <g style={amount("snow")}>
              <path d="M262 776Q266 760 284 762Q350 760 424 744Q434 748 434 768Q424 786 408 776Q392 794 372 782Q352 798 330 786Q308 802 294 787Q280 796 262 776Z" fill="var(--snow)" />
              <path d="M186 921Q206 906 230 913Q262 912 284 919Q312 914 336 921Q372 908 402 911Q440 894 470 899Q492 886 506 897Q500 912 440 922Q380 938 320 938Q236 938 186 921Z" fill="var(--g1)" />
            </g>
            <path d={bank.tentGrass} fill="var(--g2)" style={{ opacity: "calc(1 - var(--is-snow))" }} />

            {/* Fire ring */}
            <ellipse cx="104" cy="954" rx="74" ry="17" fill="var(--g2)" opacity="0.4" />
            <path d="M48 938Q58 924 76 930L82 946L52 950ZM128 930Q146 924 160 938L156 951L126 946Z" fill="var(--stone2)" />
            <path d="M64 946L142 926L146 934L70 955ZM144 946L66 926L62 934L138 955Z" fill="var(--trunk2)" />
            <path d="M34 950Q38 934 56 938L66 954Q50 964 34 950ZM64 956Q76 944 92 950L98 964Q78 970 64 956ZM98 960Q108 946 126 951L132 963Q112 971 98 960ZM132 954Q150 936 170 946Q176 960 148 965Z" fill="var(--stone)" />
            <path d="M34 950Q50 964 66 954L64 960Q48 966 34 950ZM64 956Q78 970 98 964L96 968Q76 972 64 956ZM98 960Q112 971 132 963L130 968Q108 974 98 960ZM132 954L148 965Q176 960 171 950Q172 968 146 969Z" fill="var(--stone2)" />

            <g style={{ opacity: "calc(1 - 0.55 * var(--is-snow))" }}>
              <path d={bank.grass2} fill="var(--scrub)" />
              <path d={bank.grass} fill="var(--blade)" />
            </g>
            <path d={bank.flowers} stroke="var(--flower)" strokeWidth="7" strokeLinecap="round" style={amount("flowers")} />
            <path d={bank.front} fill="var(--scrub)" />
            <circle cx="104" cy="920" r="430" fill="url(#firelight)" style={{ opacity: "var(--fire)" }} />
            <rect x={-HALF_WIDTH} y="860" width={HALF_WIDTH * 2} height="142" fill="url(#low)" className="scene-low" />
          </Sheet>

          <Prop x={54} y={700} w={100} h={180} className="scene-smoke">
            <path d="M46 178Q22 150 44 122Q66 98 46 70Q30 44 54 14Q50 44 66 66Q86 96 64 124Q46 150 58 178Z" fill="var(--smoke)" opacity="0.3" />
          </Prop>
          <Prop x={64} y={858} w={80} h={90} className="scene-flame">
            <path d="M40 88Q8 86 12 56Q14 40 26 30Q26 42 34 44Q32 18 48 2Q48 20 60 32Q72 46 68 62Q64 86 40 88Z" fill="#ee6c2c" />
            <path d="M41 88Q20 86 22 64Q24 54 32 48Q34 58 40 58Q40 40 48 28Q50 42 56 52Q62 62 58 72Q54 86 41 88Z" fill="#f9a23c" />
            <path d="M41 88Q30 86 32 74Q36 66 42 58Q52 70 50 78Q48 86 41 88Z" fill="#ffe39a" />
          </Prop>
        </Depth>
      </div>

      {now && <WeatherLayer conditions={now} night={night} />}
      {children}
    </div>
  )
}
