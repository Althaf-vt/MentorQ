import { useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';

export type ExpandingSearchDockProps = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onSearch?: (query: string) => void;
  placeholder?: string;
};

type GlyphTrail = {
  id: number;
  before: string;
  glyphs: string;
  deleted: boolean;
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
  const [trails, setTrails] = useState<GlyphTrail[]>([]);
  const [scrollOffset, setScrollOffset] = useState(0);
  const trailId = useRef(0);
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
    setTrails([]);
    setScrollOffset(0);
    setExpanded(false);
    if (query) onValueChange('');
  }

  function changeQuery(event: ChangeEvent<HTMLInputElement>) {
    const nextQuery = event.currentTarget.value;
    onValueChange(nextQuery);
    if (reduceMotion || (event.nativeEvent as InputEvent).isComposing) return;

    const previous = Array.from(query);
    const next = Array.from(nextQuery);
    let start = 0;
    let oldEnd = previous.length;
    let newEnd = next.length;
    while (start < oldEnd && start < newEnd && previous[start] === next[start]) start++;
    while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === next[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }

    const deleted = newEnd === start;
    const changed = deleted ? previous.slice(start, oldEnd) : next.slice(start, newEnd);
    const glyphs = changed.slice(0, 32).join('');
    if (!glyphs.trim()) return;

    const trail = {
      id: ++trailId.current,
      before: next.slice(0, start).join(''),
      glyphs,
      deleted,
    };
    setScrollOffset(event.currentTarget.scrollLeft);
    setTrails((current) => [...current.slice(-7), trail]);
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
          <div className="mqds-search-field">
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
              onChange={changeQuery}
              onScroll={(event) => setScrollOffset(event.currentTarget.scrollLeft)}
            />
            {!reduceMotion && trails.length > 0 && (
              <div className="mqds-search-trails" aria-hidden="true">
                {trails.map((trail) => (
                  <span
                    key={trail.id}
                    className="mqds-search-trail"
                    style={{ insetInlineStart: `calc(var(--mqds-space-xs) - ${scrollOffset}px)` }}
                  >
                    <span className="mqds-search-trail-prefix">{trail.before}</span>
                    <motion.span
                      className="mqds-search-trail-glyphs"
                      initial={trail.deleted ? { opacity: .85, y: 0 } : { opacity: .7, y: 4 }}
                      animate={trail.deleted
                        ? { opacity: 0, y: -10, scale: .94 }
                        : { opacity: [.7, .95, 0], y: [4, 0, 0] }}
                      transition={{ duration: .32, ease: [.19, .82, .25, 1] }}
                      onAnimationComplete={() => setTrails((current) => current.filter(({ id }) => id !== trail.id))}
                    >
                      {trail.glyphs}
                    </motion.span>
                  </span>
                ))}
              </div>
            )}
          </div>
          <button type="button" aria-label="Close search" onClick={collapse}>
            <X aria-hidden="true" />
          </button>
        </>
      )}
    </form>
  );
}
