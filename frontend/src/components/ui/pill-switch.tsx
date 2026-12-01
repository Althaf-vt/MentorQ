import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PillSwitchProps {
  /** When true, the active thumb rests on the right; when false, on the left. */
  rightActive: boolean
  activeIcon: ReactNode
  inactiveIcon: ReactNode
  trackClassName?: string
  activeThumbClassName?: string
  inactiveThumbClassName?: string
}

/**
 * Shared decorative dual-icon sliding pill track used inside switch buttons.
 */
export function PillSwitch({
  rightActive,
  activeIcon,
  inactiveIcon,
  trackClassName,
  activeThumbClassName,
  inactiveThumbClassName,
}: PillSwitchProps) {
  return (
    <span
      className={cn(
        'flex w-16 h-8 p-1 rounded-full transition-all duration-300 motion-reduce:transition-none',
        trackClassName,
      )}
      aria-hidden="true"
    >
      <span className="flex justify-between items-center w-full">
        <span
          className={cn(
            'flex justify-center items-center w-6 h-6 rounded-full transition-transform duration-300 motion-reduce:transition-none',
            rightActive ? 'translate-x-8' : 'translate-x-0',
            activeThumbClassName,
          )}
        >
          {activeIcon}
        </span>
        <span
          className={cn(
            'flex justify-center items-center w-6 h-6 rounded-full transition-transform duration-300 motion-reduce:transition-none',
            rightActive ? '-translate-x-8' : 'bg-transparent',
            inactiveThumbClassName,
          )}
        >
          {inactiveIcon}
        </span>
      </span>
    </span>
  )
}
