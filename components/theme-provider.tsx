"use client"

import type * as React from "react"
import { createContext, useContext, useEffect, useState, useCallback } from "react"
import { DEFAULT_LATITUDE, longitudeFromTimezone } from "@/lib/theme-init"
import { eclipseDarkness, lightAltitude, type Sky } from "@/lib/scene/sky"
import { autoWeather, type Weather, type WeatherChoice } from "@/lib/scene/season"

type ThemeMode = "auto" | "day" | "night"

type SunTimes = { sunrise: Date | null; sunset: Date | null }

// Large, and not needed until the page is running
const loadAstronomy = () => import("@/lib/scene/astronomy")

const defaultLocation = () => ({ lat: DEFAULT_LATITUDE, lon: longitudeFromTimezone() })

interface ThemeContextType {
  timeOfDay: number
  setTimeOfDay: (time: number) => void
  isDark: boolean
  isManualOverride: boolean
  setManualOverride: (override: boolean) => void
  /** Where the sun and moon are, and any eclipse; null until worked out */
  sky: Sky | null
  /** For the selected day; each is null where the sun never crosses the horizon */
  sunTimes: SunTimes | null
  selectedDate: Date
  setSelectedDate: (date: Date) => void
  themeMode: ThemeMode
  setThemeMode: (mode: ThemeMode) => void
  requestLocation: () => void
  hasLocationPermission: boolean
  location: { lat: number; lon: number } | null
  /** The weather being shown */
  weather: Weather
  /** What the visitor picked; "auto" follows the date */
  weatherChoice: WeatherChoice
  setWeatherChoice: (choice: WeatherChoice) => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [timeOfDay, setTimeOfDayState] = useState(12)
  const [isManualOverride, setManualOverride] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lon: number } | null>(null)
  const [hasLocationPermission, setHasLocationPermission] = useState(false)
  const [sky, setSky] = useState<Sky | null>(null)
  const [sunTimes, setSunTimes] = useState<SunTimes | null>(null)
  const [eclipseDay, setEclipseDay] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [weatherChoice, setWeatherChoice] = useState<WeatherChoice>("auto")
  const [themeMode, setThemeModeState] = useState<ThemeMode>("auto")

  // Load theme mode from localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedMode = localStorage.getItem("themeMode") as ThemeMode | null
      if (savedMode && ["auto", "day", "night"].includes(savedMode)) {
        setThemeModeState(savedMode)
      }
    }
  }, [])

  // Save theme mode to localStorage
  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode)
    if (typeof window !== "undefined") {
      localStorage.setItem("themeMode", mode)
    }
    
    // Apply the mode
    if (mode === "day") {
      setTimeOfDayState(12) // Noon
      setManualOverride(true)
    } else if (mode === "night") {
      setTimeOfDayState(0) // Midnight
      setManualOverride(true)
    } else {
      // Auto mode - sync to current time
      setManualOverride(false)
      setWeatherChoice("auto")
      const now = new Date()
      const hour = now.getHours() + now.getMinutes() / 60
      setTimeOfDayState(hour)
      setSelectedDate(now)
    }
  }, [])

  // Toggle location permission
  const requestLocation = useCallback(() => {
    // If already using location, turn it off
    if (hasLocationPermission) {
      setLocation(defaultLocation())
      setHasLocationPermission(false)
      return
    }

    // Otherwise, request location permission
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          })
          setHasLocationPermission(true)
        },
        () => {
          // Fall back to the timezone-based estimate if geolocation fails
          setLocation(defaultLocation())
          setHasLocationPermission(false)
        },
      )
    }
  }, [hasLocationPermission])

  // Initialize with fallback location
  useEffect(() => {
    // Start with fallback location
    setLocation(defaultLocation())
  }, [])

  // Where the sun and moon are
  useEffect(() => {
    if (!location) return
    let stale = false
    loadAstronomy().then(({ skyAt }) => {
      if (stale) return
      const [year, month, day] = [selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()]
      const hour = Math.floor(timeOfDay)
      setSky(skyAt(new Date(year, month, day, hour, 0, (timeOfDay - hour) * 3600), location.lat, location.lon))
    })
    return () => {
      stale = true
    }
  }, [location, timeOfDay, selectedDate])

  // Things that only change with the day
  const midnight = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()).getTime()
  useEffect(() => {
    if (!location) return
    let stale = false
    loadAstronomy().then(({ sunTimesFor, isEclipseDay }) => {
      if (stale) return
      setSunTimes(sunTimesFor(new Date(midnight), location.lat, location.lon))
      setEclipseDay(isEclipseDay(new Date(midnight)))
    })
    return () => {
      stale = true
    }
  }, [location, midnight])

  const isDark = sky
    ? lightAltitude((sky.sun.altitude * 180) / Math.PI, eclipseDarkness(sky.solar?.covered ?? 0)) < 0
    : timeOfDay < 6 || timeOfDay >= 18

  // Sync to local time on mount
  useEffect(() => {
    setMounted(true)
    
    // Check localStorage for saved theme mode
    const savedMode = localStorage.getItem("themeMode") as ThemeMode | null
    if (savedMode === "day") {
      setTimeOfDayState(12)
      setManualOverride(true)
    } else if (savedMode === "night") {
      setTimeOfDayState(0)
      setManualOverride(true)
    } else {
      // Auto mode or no saved mode - use current time
      const now = new Date()
      const hour = now.getHours() + now.getMinutes() / 60
      setTimeOfDayState(hour)
      setSelectedDate(now)
      setManualOverride(false)
    }
  }, [])

  // Update time every minute if not manually overridden
  useEffect(() => {
    if (isManualOverride) return

    const interval = setInterval(() => {
      const now = new Date()
      const hour = now.getHours() + now.getMinutes() / 60
      setTimeOfDayState(hour)
      setSelectedDate(now)
    }, 60000)

    return () => clearInterval(interval)
  }, [isManualOverride])

  // Apply dark class to document
  useEffect(() => {
    // Until the sun position is known, keep the class set by themeInitScript
    if (!mounted || !sky) return

    if (isDark) {
      document.documentElement.classList.add("dark")
    } else {
      document.documentElement.classList.remove("dark")
    }
  }, [isDark, mounted, sky])

  const setTimeOfDay = useCallback((time: number) => {
    setTimeOfDayState(time)
    setManualOverride(true)
  }, [])

  // Prevent hydration mismatch
  if (!mounted) {
    return (
      <ThemeContext.Provider
        value={{
          timeOfDay: 12,
          setTimeOfDay,
          isDark: false,
          isManualOverride: false,
          setManualOverride,
          sky: null,
          sunTimes: null,
          selectedDate: new Date(),
          setSelectedDate,
          themeMode: "auto",
          setThemeMode,
          requestLocation,
          hasLocationPermission: false,
          location: null,
          weather: "clear",
          weatherChoice: "auto",
          setWeatherChoice,
        }}
      >
        {children}
      </ThemeContext.Provider>
    )
  }

  return (
    <ThemeContext.Provider
      value={{
        timeOfDay,
        setTimeOfDay,
        isDark,
        isManualOverride,
        setManualOverride,
        sky,
        sunTimes,
        selectedDate,
        setSelectedDate,
        themeMode,
        setThemeMode,
        requestLocation,
        hasLocationPermission,
        location,
        // Made-up clouds shouldn't hide a real eclipse
        weather: weatherChoice !== "auto" ? weatherChoice : eclipseDay ? "clear" : autoWeather(selectedDate, location?.lat ?? DEFAULT_LATITUDE),
        weatherChoice,
        setWeatherChoice,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }
  return context
}
