import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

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

  const content = (
    <span className="flex justify-between items-center w-full">
      <span
        className={cn(
          'flex justify-center items-center w-6 h-6 rounded-full transition-transform duration-300 motion-reduce:transition-none',
          isDark
            ? 'translate-x-0 bg-zinc-800'
            : 'translate-x-8 bg-gray-200',
        )}
      >
        {isDark ? (
          <Moon className="w-4 h-4 text-white" strokeWidth={1.5} />
        ) : (
          <Sun className="w-4 h-4 text-gray-700" strokeWidth={1.5} />
        )}
      </span>
      <span
        className={cn(
          'flex justify-center items-center w-6 h-6 rounded-full transition-transform duration-300 motion-reduce:transition-none',
          isDark ? 'bg-transparent' : '-translate-x-8',
        )}
      >
        {isDark ? (
          <Sun className="w-4 h-4 text-gray-500" strokeWidth={1.5} />
        ) : (
          <Moon className="w-4 h-4 text-black" strokeWidth={1.5} />
        )}
      </span>
    </span>
  )

  const trackClassName = cn(
    'flex w-16 h-8 p-1 rounded-full transition-all duration-300 motion-reduce:transition-none',
    isDark
      ? 'bg-zinc-950 border border-zinc-800'
      : 'bg-white border border-zinc-200',
    !decorative && 'cursor-pointer',
    className,
  )

  if (decorative) {
    return (
      <span className={trackClassName} aria-hidden="true">
        {content}
      </span>
    )
  }

  return (
    <button
      type="button"
      className={trackClassName}
      onClick={(event) => handleClick(event.currentTarget)}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {content}
    </button>
  )
}
