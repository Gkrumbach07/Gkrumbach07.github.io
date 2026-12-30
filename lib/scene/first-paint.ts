import { DEFAULT_LATITUDE } from "@/lib/theme-init"
import { conditionsFor } from "./season"
import { scenePalette } from "./sky"

/**
 * The scene's colours for a date, by day and by night. The server puts this in the page
 * so it arrives already in season; the browser then takes over with the exact time.
 */
export function firstPaintCss(date: Date): string {
  const conditions = conditionsFor(date, DEFAULT_LATITUDE, "clear")
  const css = (sunAltitude: number) =>
    Object.entries(scenePalette(sunAltitude, conditions)).map(([name, value]) => `${name}:${value}`).join(";")
  return `.scene{${css(30)}}.dark .scene{${css(-30)}}`
}
