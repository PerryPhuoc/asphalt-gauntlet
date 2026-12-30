import { useEffect, useState, type RefObject } from "react";

export function useScrollFog(rootRef: RefObject<HTMLElement | null>) {
  const [start, setStart] = useState<HTMLDivElement | null>(null);
  const [end, setEnd] = useState<HTMLDivElement | null>(null);
  const [fog, setFog] = useState({ top: false, bottom: false });

  useEffect(() => {
    if (!start || !end) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const side = entry.target === start ? "top" : "bottom";
        setFog((f) => ({ ...f, [side]: !entry.isIntersecting }));
      }
    }, { root: rootRef.current });
    observer.observe(start);
    observer.observe(end);
    return () => observer.disconnect();
  }, [start, end, rootRef]);

  return { fog, setStart, setEnd };
}