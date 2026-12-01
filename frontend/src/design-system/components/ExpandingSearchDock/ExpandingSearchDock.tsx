import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { AnimatedTextField } from '../AnimatedTextField/AnimatedTextField';

export type ExpandingSearchDockProps = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onSearch?: (query: string) => void;
  placeholder?: string;
};

export function ExpandingSearchDock({
  label,
  value: query,
  onValueChange,
  onSearch,
  placeholder = label,
}: ExpandingSearchDockProps) {
  const [expanded, setExpanded] = useState(() => Boolean(query));
  const reduceMotion = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const focusInput = useRef(false);

  useLayoutEffect(() => {
    if (expanded && focusInput.current) {
      input.current?.focus();
      focusInput.current = false;
    } else if (!expanded && restoreFocus.current) {
      trigger.current?.focus();
      restoreFocus.current = false;
    }
  }, [expanded]);

  function collapse() {
    restoreFocus.current = true;
    setExpanded(false);
    if (query) onValueChange('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (value) onSearch?.(value);
  }

  return (
    <form
      role="search"
      aria-label={label}
      className="mqds-search-dock"
      data-expanded={expanded}
      onSubmit={submit}
      onKeyDown={(event) => {
        if (expanded && event.key === 'Escape') {
          event.preventDefault();
          collapse();
        }
      }}
    >
      <button
        ref={trigger}
        type={expanded ? 'submit' : 'button'}
        aria-label={expanded ? 'Submit search' : 'Open search'}
        onClick={expanded ? undefined : () => {
          focusInput.current = true;
          setExpanded(true);
        }}
      >
        <Search aria-hidden="true" />
      </button>
      {expanded && (
        <>
          <AnimatedTextField className="mqds-search-field">
            <motion.input
              ref={input}
              type="search"
              aria-label={label}
              value={query}
              placeholder={placeholder}
              initial={reduceMotion ? false : { opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={reduceMotion ? { duration: 0 } : {
                duration: .28, delay: .08, ease: [.22, .75, .25, 1],
              }}
              onChange={(event) => onValueChange(event.target.value)}
            />
          </AnimatedTextField>
          <button type="button" aria-label="Close search" onClick={collapse}>
            <X aria-hidden="true" />
          </button>
        </>
      )}
    </form>
  );
}
