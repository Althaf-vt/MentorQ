import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';

type TextControl = HTMLInputElement | HTMLTextAreaElement;
type Snapshot = { value: string; start: number | null; end: number | null };
type Trail = { id: number; deleted: boolean; before: string; text: string; after: string };

const textTypes = new Set(['text', 'search', 'email', 'url', 'tel', 'password']);
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : undefined;

function isTextControl(node: EventTarget | null): node is TextControl {
  return node instanceof HTMLTextAreaElement ||
    (node instanceof HTMLInputElement && textTypes.has(node.type));
}

function snapshot(field: TextControl): Snapshot {
  return { value: field.value, start: field.selectionStart, end: field.selectionEnd };
}

function isBoundary(value: string, offset: number, segmenter: Intl.Segmenter) {
  return offset === value.length || segmenter.segment(value).containing(offset)?.index === offset;
}

function editTrail(previous: Snapshot, value: string, inputType: string, segmenter: Intl.Segmenter) {
  const { value: old, start, end } = previous;
  let left = start ?? 0;
  let right = end ?? 0;
  if (left === right && inputType.startsWith('delete')) {
    if (inputType.endsWith('Backward')) left -= Math.max(0, old.length - value.length);
    else right += Math.max(0, old.length - value.length);
  }
  const before = old.slice(0, left);
  const after = old.slice(right);
  const insertEnd = value.length - after.length;
  if (start !== null && end !== null && left >= 0 && insertEnd >= left &&
      value.startsWith(before) && value.endsWith(after) &&
      isBoundary(old, left, segmenter) && isBoundary(old, right, segmenter) &&
      isBoundary(value, left, segmenter) && isBoundary(value, insertEnd, segmenter)) {
    const inserted = value.slice(left, insertEnd);
    return { before, after, text: inserted || old.slice(left, right), deleted: !inserted };
  }

  const from = Array.from(segmenter.segment(old), ({ segment }) => segment);
  const to = Array.from(segmenter.segment(value), ({ segment }) => segment);
  let first = 0;
  let a = from.length;
  let b = to.length;
  while (first < a && first < b && from[first] === to[first]) first++;
  while (a > first && b > first && from[a - 1] === to[b - 1]) { a--; b--; }
  return {
    before: to.slice(0, first).join(''),
    text: (first === b ? from.slice(first, a) : to.slice(first, b)).join(''),
    after: to.slice(b).join(''),
    deleted: first === b,
  };
}

function mirrorStyle(field: TextControl): CSSProperties {
  const style = getComputedStyle(field);
  const multiline = field instanceof HTMLTextAreaElement;
  return {
    insetInlineStart: parseFloat(style.borderInlineStartWidth) || 0,
    insetBlockStart: parseFloat(style.borderBlockStartWidth) || 0,
    width: field.clientWidth,
    height: field.clientHeight,
    padding: style.padding,
    font: style.font,
    letterSpacing: style.letterSpacing,
    textAlign: style.textAlign as CSSProperties['textAlign'],
    direction: style.direction as CSSProperties['direction'],
    textTransform: style.textTransform as CSSProperties['textTransform'],
    lineHeight: multiline ? style.lineHeight : `${field.clientHeight -
      (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0)}px`,
    whiteSpace: multiline ? 'pre-wrap' : 'pre',
    overflowWrap: multiline ? 'break-word' : undefined,
  };
}

export function AnimatedTextField({
  children, sensitive = false, className,
}: { children: ReactNode; sensitive?: boolean; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const previous = useRef<Snapshot | null>(null);
  const id = useRef(0);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [mirror, setMirror] = useState<CSSProperties>({});
  const [scroll, setScroll] = useState({ left: 0, top: 0 });

  useEffect(() => {
    const wrapper = root.current;
    function beforeInput(event: Event) {
      const field = event.target;
      if (isTextControl(field) && !sensitive &&
        !(field instanceof HTMLInputElement && field.type === 'password')) {
        previous.current = snapshot(field);
      }
    }
    wrapper?.addEventListener('beforeinput', beforeInput);
    return () => wrapper?.removeEventListener('beforeinput', beforeInput);
  }, [sensitive]);

  function syncScroll(field: TextControl) {
    setScroll({ left: field.scrollLeft, top: field.scrollTop });
  }

  function handleInput(event: FormEvent<HTMLSpanElement>) {
    const field = event.target;
    if (!isTextControl(field) || field.readOnly || field.disabled) return;
    const native = event.nativeEvent as InputEvent;
    const masked = sensitive || (field instanceof HTMLInputElement && field.type === 'password');
    const before = previous.current;
    previous.current = masked ? null : snapshot(field);
    if (!segmenter || !native.isTrusted || matchMedia('(prefers-reduced-motion: reduce)').matches || native.isComposing ||
      !/^(insertText|insertFromPaste|insertLineBreak|delete)/.test(native.inputType ?? '')) return;

    const edit = masked
      ? { before: '', after: '', text: '', deleted: native.inputType.startsWith('delete') }
      : before && before.value !== field.value && editTrail(before, field.value, native.inputType, segmenter);
    if (!edit || (!masked && !edit.text.trim())) return;
    setMirror(mirrorStyle(field));
    syncScroll(field);
    const segments = Array.from(segmenter.segment(edit.text), ({ segment }) => segment);
    const trail = {
      ...edit,
      text: segments.slice(0, 32).join(''),
      after: segments.slice(32).join('') + edit.after,
      id: ++id.current,
    };
    setTrails((current) => [...current.slice(-7), trail]);
  }

  return (
    <span
      ref={root}
      className={['mqds-edit-field', className].filter(Boolean).join(' ')}
      onFocusCapture={({ target }) => {
        if (isTextControl(target) && !sensitive &&
          !(target instanceof HTMLInputElement && target.type === 'password')) previous.current = snapshot(target);
      }}
      onInputCapture={handleInput}
      onScrollCapture={({ target }) => { if (isTextControl(target)) syncScroll(target); }}
    >
      {children}
      {trails.length > 0 && (
        <span className="mqds-edit-viewport" aria-hidden="true" style={mirror}>
          {trails.map(({ id: key, before, after, text, deleted }) => (
            <span key={key} className="mqds-edit-mirror"
              style={{ translate: `${-scroll.left}px ${-scroll.top}px` }}>
              <span className="mqds-edit-hidden">{before}</span>
              <span
                className={text ? 'mqds-edit-glyph' : 'mqds-edit-cue'}
                data-deleted={deleted}
                onAnimationEnd={() => setTrails((current) => current.filter((trail) => trail.id !== key))}
              >{text}</span>
              <span className="mqds-edit-hidden">{after}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
