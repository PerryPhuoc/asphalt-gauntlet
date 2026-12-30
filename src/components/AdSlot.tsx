"use client";

import { useEffect, useRef } from "react";
import ui from "./AdSlot.module.css";

const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT; // "ca-pub-..."

export function AdSlot({ slot }: { slot?: string }) {
  const pushed = useRef(false);

  useEffect(() => {
    if (!CLIENT || !slot || pushed.current) return;
    pushed.current = true;
    const w = window as unknown as { adsbygoogle?: unknown[] };
    (w.adsbygoogle ||= []).push({});
  }, [slot]);

  if (!CLIENT || !slot) return null; // nothing shows until you're approved

  return (
    <aside className={ui.ad} aria-label="Advertisement">
      <small>ADVERTISEMENT</small>
      <ins className="adsbygoogle" style={{ display: "block" }}
        data-ad-client={CLIENT} data-ad-slot={slot}
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
