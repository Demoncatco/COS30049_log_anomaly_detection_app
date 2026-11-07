import { useEffect, useState } from 'react'

export type ThemeMode = 'dark' | 'light'

/**
 * CUSTOM HOOK SUMMARY:
 * Zero-rebuild runtime theme switching engine wrapper.
 * Safely mutates token targets on the root render tree without interrupting SSE pipelines.
 */
export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    // Check if a preference has already been stored in local storage
    const savedTheme = localStorage.getItem('registry-theme-mode') as ThemeMode
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme

    // Fall back immediately to system environment presets if empty
    const systemPrefersLight = window.matchMedia('(prefers-color-scheme: light)').matches
    return systemPrefersLight ? 'light' : 'dark'
  })

  useEffect(() => {
    const root = window.document.documentElement
    
    // Smoothly toggle data attribute layer hooks rather than altering file stylesheets
    if (theme === 'light') {
      root.setAttribute('data-theme', 'light')
      root.style.colorScheme = 'light'
    } else {
      root.setAttribute('data-theme', 'dark')
      root.style.colorScheme = 'dark'
    }
    
    localStorage.setItem('registry-theme-mode', theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  return { theme, toggleTheme, setTheme }
}
