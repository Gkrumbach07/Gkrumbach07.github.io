"use client"

import { Cloud, CloudLightning, CloudRain, CloudSnow, Leaf, Snowflake, Sprout, Sun, WandSparkles } from "lucide-react"
import { useState } from "react"
import { useTheme } from "./theme-provider"
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover"
import { dateForSeason, seasonName, type SeasonName, type WeatherChoice } from "@/lib/scene/season"
import { DEFAULT_LATITUDE } from "@/lib/theme-init"
import { cn } from "@/lib/utils"

const SEASONS: { name: SeasonName; label: string; Icon: typeof Sun }[] = [
  { name: "winter", label: "Winter", Icon: Snowflake },
  { name: "spring", label: "Spring", Icon: Sprout },
  { name: "summer", label: "Summer", Icon: Sun },
  { name: "autumn", label: "Fall", Icon: Leaf },
]

const WEATHER: { name: WeatherChoice; label: string; Icon: typeof Sun }[] = [
  { name: "auto", label: "Match the date", Icon: WandSparkles },
  { name: "clear", label: "Clear", Icon: Cloud },
  { name: "rain", label: "Rain", Icon: CloudRain },
  { name: "storm", label: "Thunderstorm", Icon: CloudLightning },
  { name: "snow", label: "Snow", Icon: CloudSnow },
]

const buttonClass =
  "p-1.5 rounded-full text-muted-foreground transition-colors hover:text-foreground hover:bg-foreground/10"
const activeClass = "text-foreground bg-foreground/15"

/** Season buttons jump to a date in that season, so the sun, moon and day length change with it. */
export function SeasonSwitcher() {
  const { selectedDate, setSelectedDate, setManualOverride, location, sunTimes, weather, weatherChoice, setWeatherChoice } = useTheme()
  const [open, setOpen] = useState(false)
  const latitude = location?.lat ?? DEFAULT_LATITUDE
  // Unknown until the browser's clock has been read
  const current = sunTimes ? seasonName(selectedDate, latitude) : null
  const WeatherIcon = WEATHER.find((w) => w.name === weather)!.Icon

  return (
    <div className="flex items-center gap-0.5">
      <div role="group" aria-label="Season" className="flex items-center gap-0.5">
        {SEASONS.map(({ name, label, Icon }) => (
          <button
            key={name}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={current === name}
            onClick={() => {
              if (current === name) return
              setManualOverride(true) // otherwise the clock puts today's date back
              setSelectedDate(dateForSeason(name, latitude, new Date().getFullYear()))
            }}
            className={cn(buttonClass, current === name && activeClass)}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>

      <div className="mx-1 h-4 w-px bg-foreground/20" aria-hidden="true" />

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" title="Weather" aria-label="Weather" className={cn(buttonClass, weatherChoice !== "auto" && activeClass)}>
            <WeatherIcon className="size-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-44 p-1" align="end">
          {WEATHER.map(({ name, label, Icon }) => (
            <button
              key={name}
              type="button"
              aria-pressed={weatherChoice === name}
              onClick={() => {
                setWeatherChoice(name)
                setOpen(false)
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-foreground/10",
                weatherChoice === name && "bg-foreground/10 font-medium",
              )}
            >
              <Icon className="size-4 text-muted-foreground" />
              {label}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}
