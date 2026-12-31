"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

export function useCoveredPlay(live: boolean, onReady?: () => void) {
  const ref = useRef<HTMLVideoElement>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.muted = true;
    node.defaultMuted = true;
    if (!live) {
      const pause = () => {
        if (!node.paused) node.pause();
      };
      if (node.readyState >= 2) pause();
      else node.addEventListener("canplay", pause);
      return () => node.removeEventListener("canplay", pause);
    }
    let dropped = false;
    let signaled = false;
    const signal = () => {
      if (dropped || signaled) return;
      signaled = true;
      readyRef.current?.();
    };
    const begin = () => {
      const attempt = node.play();
      if (attempt) attempt.catch(() => signal());
    };
    const onSeeked = () => {
      node.removeEventListener("seeked", onSeeked);
      if (!dropped) begin();
    };
    const play = () => {
      if (dropped) return;
      node.muted = true;
      if (node.currentTime > 0.3) {
        node.addEventListener("seeked", onSeeked);
        try { node.currentTime = 0; } catch { begin(); }
      } else begin();
    };
    if (node.readyState >= 2) play();
    else node.addEventListener("canplay", play);
    node.addEventListener("playing", signal);
    return () => {
      dropped = true;
      node.removeEventListener("canplay", play);
      node.removeEventListener("playing", signal);
      node.removeEventListener("seeked", onSeeked);
    };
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
  const ref = useCoveredPlay(live, onReady);
  return (
    <div className="char-stage">
      <div className="char-frame">
        <video ref={ref} src={src} poster={poster} muted loop playsInline preload="auto" onError={live ? onReady : undefined} />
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
  const ref = useCoveredPlay(live, onReady);
  return (
    <div className="char-stage">
      <div className="char-frame">
        <video ref={ref} src={src} poster={poster} muted loop playsInline preload="auto" onError={live ? onReady : undefined} />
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
