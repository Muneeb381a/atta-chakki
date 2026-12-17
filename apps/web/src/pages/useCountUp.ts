import { D } from '@chakki/calc';
import { useEffect, useState } from 'react';

/** Animates 0 → value for display. The last frame is the exact value, with no float arithmetic on it. */
export function useCountUp(value: string, ms = 900): string {
  const [shown, setShown] = useState('0');
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = (1 - (1 - p) ** 3).toFixed(4);
      setShown(p === 1 ? value : new D(value).times(eased).toFixed(3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}
