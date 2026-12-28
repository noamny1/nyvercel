"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

function useClip(live: boolean) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.muted = true;
    node.defaultMuted = true;
    if (!live) {
      node.pause();
      return;
    }
    const start = () => {
      node.muted = true;
      try { node.currentTime = 0; } catch { /* the file is still opening */ }
      void node.play().catch(() => undefined);
    };
    if (node.readyState >= 2) start();
    else node.addEventListener("canplay", start, { once: true });
    return () => node.removeEventListener("canplay", start);
  }, [live]);
  return ref;
}

export function pestWhen(day?: string, from?: string) {
  return [day ? `יום ${day}` : "", from || ""].filter(Boolean).join(" · ");
}

export function CharacterVideo({
  src,
  title,
  detail,
  poster,
  onReady,
  live = true,
}: {
  src: string;
  title?: string;
  detail?: string;
  poster?: string;
  onReady?: () => void;
  live?: boolean;
}) {
  const ref = useClip(live);
  return (
    <div className="char-stage">
      <div className="char-frame">
        <video ref={ref} src={src} poster={poster} autoPlay={live} muted loop playsInline preload="auto" onCanPlay={live ? onReady : undefined} onError={live ? onReady : undefined} />
        <div className="char-note">
          <strong>{title}</strong>
          {detail ? <span>{detail}</span> : null}
        </div>
      </div>
    </div>
  );
}

export function PestVideo({
  src,
  title,
  detail,
  day,
  from,
  poster,
  onReady,
  live = true,
}: {
  src: string;
  title?: string;
  detail?: string;
  day?: string;
  from?: string;
  poster?: string;
  onReady?: () => void;
  live?: boolean;
}) {
  const when = pestWhen(day, from);
  const ref = useClip(live);
  return (
    <div className="char-stage">
      <div className="char-frame">
        <video ref={ref} src={src} poster={poster} autoPlay={live} muted loop playsInline preload="auto" onCanPlay={live ? onReady : undefined} onError={live ? onReady : undefined} />
        <div className="char-note">
          <strong>{title || "הדברה"}</strong>
          {when ? <b>{when}</b> : null}
          {detail ? <span>{detail}</span> : null}
        </div>
      </div>
    </div>
  );
}

export function QrSlide({ title, note, token }: { title?: string; note?: string; token?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!token || typeof window === "undefined") return;
    const url = `${window.location.origin}/v/${token}`;
    let stop = false;
    QRCode.toDataURL(url, {
      margin: 1,
      width: 720,
      errorCorrectionLevel: "M",
      color: { dark: "#3a1219", light: "#ffffff" },
    }).then((value) => {
      if (!stop) setSrc(value);
    }).catch(() => undefined);
    return () => { stop = true; };
  }, [token]);
  return (
    <div className="qr-slide">
      <div className="qr-copy">
        <small>לקריאה בסריקה</small>
        <strong>{title || "מסמך לדיירים"}</strong>
        {note ? <span>{note}</span> : null}
        <em>סורקים ורואים את הקובץ. אי אפשר להוריד אותו.</em>
      </div>
      <div className="qr-box">{src ? <img src={src} alt="" /> : null}</div>
    </div>
  );
}
