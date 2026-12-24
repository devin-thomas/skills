import { useEffect, useRef, useState } from 'react';

// The edge of a side pane, inside the pane so it moves with it. It drags with pointer capture,
// takes the arrow keys, Home and End, and goes back to the default width on double-click. A
// pane that lists names is never a fixed width: a long name has to be readable by widening
// the pane (premium bar, rule 113). The width is the person's; the caller saves it.
const STEP = 16;

export function Splitter({ controls, side, label, min, room, onWidth }: {
  /** The id of the pane this edge resizes. */
  controls: string;
  /** Which side of the window the pane is on. */
  side: 'left' | 'right';
  label: string;
  min: number;
  /** Width the rest of the window keeps: the pane never grows into it. */
  room: number;
  /** The new width, or null for the default. */
  onWidth: (width: number | null) => void;
}) {
  const [size, setSize] = useState({ now: 0, max: 0 });
  const drag = useRef<{ x: number; width: number } | null>(null);

  useEffect(() => {
    const pane = document.getElementById(controls);
    const parent = pane?.parentElement;
    if (!pane || !parent) return;
    const read = () => setSize({ now: Math.round(pane.getBoundingClientRect().width), max: Math.max(min, Math.round(parent.clientWidth - room)) });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(pane);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [controls, min, room]);

  // Moving the edge toward the pane's own side narrows it.
  const grow = side === 'left' ? 1 : -1;
  const set = (width: number) => onWidth(Math.round(Math.min(size.max, Math.max(min, width))));

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-controls={controls}
      aria-label={label}
      aria-valuenow={size.now}
      aria-valuemin={min}
      aria-valuemax={size.max}
      tabIndex={0}
      className="splitter"
      data-side={side}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width: size.now };
      }}
      onPointerMove={(event) => {
        if (drag.current) set(drag.current.width + (event.clientX - drag.current.x) * grow);
      }}
      onPointerUp={() => (drag.current = null)}
      onLostPointerCapture={() => (drag.current = null)}
      onDoubleClick={() => onWidth(null)}
      onKeyDown={(event) => {
        const edge = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
        if (edge !== undefined) set(size.now + edge * grow);
        else if (event.key === 'Home') set(min);
        else if (event.key === 'End') set(size.max);
        else return;
        event.preventDefault();
      }}
    />
  );
}
