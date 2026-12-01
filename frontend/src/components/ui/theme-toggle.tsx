import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PillSwitch } from './pill-switch'

interface ThemeToggleProps {
  className?: string
  isDark?: boolean
  onToggle?: (origin: HTMLElement) => void
  decorative?: boolean
}

/**
 * Animated dual-icon pill toggle for light/dark theme switching.
 */
export function ThemeToggle({
  className,
  isDark: controlledDark,
  onToggle,
  decorative = false,
}: ThemeToggleProps) {
  const [internalDark, setInternalDark] = useState(true)
  const isControlled = controlledDark !== undefined
  const isDark = isControlled ? controlledDark : internalDark

  const handleClick = (origin: HTMLElement) => {
    if (onToggle) {
      onToggle(origin)
      return
    }
    if (!isControlled) {
      setInternalDark((prev) => !prev)
    }
  }

  const switchTrack = (
    <PillSwitch
      rightActive={!isDark}
      trackClassName={cn(
        isDark
          ? 'bg-zinc-950 border border-zinc-800'
          : 'bg-white border border-zinc-200',
        !decorative && 'cursor-pointer',
        decorative && className,
      )}
      activeThumbClassName={isDark ? 'bg-zinc-800' : 'bg-gray-200'}
      activeIcon={
        isDark ? (
          <Moon className="w-4 h-4 text-white" strokeWidth={1.5} />
        ) : (
          <Sun className="w-4 h-4 text-gray-700" strokeWidth={1.5} />
        )
      }
      inactiveIcon={
        isDark ? (
          <Sun className="w-4 h-4 text-gray-500" strokeWidth={1.5} />
        ) : (
          <Moon className="w-4 h-4 text-black" strokeWidth={1.5} />
        )
      }
    />
  )

  if (decorative) {
    return switchTrack
  }

  return (
    <button
      type="button"
      className={cn('rounded-full cursor-pointer', className)}
      onClick={(event) => handleClick(event.currentTarget)}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {switchTrack}
    </button>
  )
}
