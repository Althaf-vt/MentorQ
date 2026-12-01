import { create } from 'zustand'
import { animateThemeChange } from '@/design-system/lib/theme-transition'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'mentorq-theme'
const THEME_COLORS: Record<ThemeMode, string> = {
  light: '#f4efe8',
  dark: '#201d35',
}

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'light'
}

function syncThemeToDom(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-mqds', theme)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_COLORS[theme])
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
}

interface ThemeState {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  toggleTheme: (origin?: HTMLElement) => void
}

const initialTheme = readStoredTheme()
syncThemeToDom(initialTheme)

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: initialTheme,
  setTheme: (theme) => {
    syncThemeToDom(theme)
    set({ theme })
  },
  toggleTheme: (origin) => {
    const applyTheme = () => get().setTheme(get().theme === 'light' ? 'dark' : 'light')
    if (origin) animateThemeChange(origin, applyTheme)
    else applyTheme()
  },
}))
