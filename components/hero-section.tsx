import { LandscapeScene } from "./landscape-scene"
import { SeasonSwitcher } from "./season-switcher"
import { Sundial } from "./sundial"
import { Github } from "lucide-react"
import Link from "next/link"

const linkClass =
  "rounded-md transition-colors hover:bg-current/10 focus-visible:bg-current/10"

export function HeroSection({ firstPaint }: { firstPaint: string }) {
  return (
    <section className="relative h-svh min-h-[640px] overflow-hidden">
      {/* Season and weather, plus the sundial where there is room for it */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 md:top-5 md:left-auto md:right-5 md:translate-x-0 z-50 flex items-center gap-3 rounded-full bg-background/60 px-2 py-1 md:pr-4 backdrop-blur-md">
        <SeasonSwitcher />
        <div className="hidden md:block">
          <Sundial />
        </div>
      </div>

      <LandscapeScene firstPaint={firstPaint}>
        {/* The intro sits on the near bank, which leaves the sky clear */}
        <div className="hero-intro absolute inset-x-0 bottom-0 z-40 px-6 md:px-12 lg:px-24 pb-20 md:pb-16">
          <div className="relative max-w-xl">
            <span className="block mb-2 text-sm text-[var(--ink-soft)]">Software Engineer</span>

            <h1 className="mb-3 text-4xl md:text-5xl font-bold tracking-tight">Gage Krumbach</h1>

            <p className="mb-5 max-w-md xl:max-w-lg text-base md:text-lg leading-relaxed text-[var(--ink-soft)]">
              I am a software engineer building open, Kubernetes native AI platforms and developer tooling, frontend-fluent.
            </p>

            <div className="flex flex-wrap items-center gap-3 -ml-2">
              <Link href="https://github.com/gkrumbach07" target="_blank" className={`p-2 ${linkClass}`} aria-label="GitHub Profile">
                <Github className="w-5 h-5" />
              </Link>

              <div className="h-5 w-px bg-current/40" aria-hidden="true" />

              <nav className="flex items-center gap-1">
                <Link href="/blog" className={`px-3 py-2 text-sm font-mono ${linkClass}`}>
                  Blog
                </Link>
                <Link href="/about" className={`px-3 py-2 text-sm font-mono ${linkClass}`}>
                  About
                </Link>
              </nav>
            </div>
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 text-[var(--ink)]" aria-hidden="true">
          <div className="w-5 h-8 rounded-full border-2 border-current/50 flex justify-center pt-1.5">
            <div className="w-1 h-2 rounded-full bg-current/70 animate-bounce" />
          </div>
        </div>
      </LandscapeScene>
    </section>
  )
}
