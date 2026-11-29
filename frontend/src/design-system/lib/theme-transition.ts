import { flushSync } from 'react-dom'

let transitionInProgress = false

export function animateThemeChange(origin: HTMLElement, applyTheme: () => void): void {
  if (transitionInProgress) return

  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    applyTheme()
    return
  }

  const { left, top, width: buttonWidth, height: buttonHeight } = origin.getBoundingClientRect()
  const width = window.innerWidth
  const height = window.innerHeight
  const x = left + buttonWidth / 2
  const y = top + buttonHeight / 2
  const farthestCorner = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 2
  const root = document.documentElement

  // Use snapshot-relative coordinates so the origin stays accurate at fractional display scales.
  root.style.setProperty('--mqds-theme-reveal-origin', `${x / width * 100}% ${y / height * 100}%`)
  root.style.setProperty('--mqds-theme-reveal-radius', `${farthestCorner / (Math.hypot(width, height) / Math.SQRT2) * 100}%`)
  root.dataset.mqdsThemeReveal = ''
  transitionInProgress = true

  const cleanup = () => {
    transitionInProgress = false
    delete root.dataset.mqdsThemeReveal
    root.style.removeProperty('--mqds-theme-reveal-origin')
    root.style.removeProperty('--mqds-theme-reveal-radius')
  }

  try {
    const transition = document.startViewTransition(() => flushSync(applyTheme))
    void transition.ready.catch(() => {})
    void transition.finished.then(cleanup, cleanup)
  } catch {
    cleanup()
    applyTheme()
  }
}
