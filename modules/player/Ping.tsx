"use client";

import { useEffect } from "react";

export function Ping({ code, revision }: { code: number; revision: number }) {
  useEffect(() => {
    let current = revision;
    let stopped = false;
    let waited = 0;
    const send = async () => {
      const marked = window as Window & { __nyPageBeat?: number };
      if (marked.__nyPageBeat) return;
      try {
        const response = await fetch(`/api/ping?code=${code}&beat=1`, { method: "POST", cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { r?: number; d?: string };
        const opened = document.querySelector("main.stage")?.getAttribute("data-day") || "";
        if (data.d && opened && data.d !== opened) {
          location.reload();
          return;
        }
        if (data.r != null && String(data.r) !== String(current)) {
          current = data.r;
          const next = `${location.pathname}?v=${data.r}`;
          location.replace(next);
        }
      } catch {
        /* the picture stays up */
      }
    };
    const tick = () => {
      if (stopped) return;
      waited += 30000;
      if (waited >= 5 * 60 * 1000) {
        waited = 0;
        void send();
      }
      window.setTimeout(tick, 30000);
    };
    void send();
    window.setTimeout(tick, 30000);
    return () => {
      stopped = true;
    };
  }, [code, revision]);
  return null;
}
