import { useCallback, useEffect, useState, type RefObject } from "react";

export function useInfiniteList(rootRef: RefObject<HTMLElement | null>, total: number, step = 20) {
  const [count, setCount] = useState(step);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sentinel || count >= total) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setCount((c) => c + step); },
      { root: rootRef.current, rootMargin: "600px" }, // load before the user gets there
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, count, total, step, rootRef]);

  const reset = useCallback(() => setCount(step), [step]);
  return { count, setSentinel, reset };
}
