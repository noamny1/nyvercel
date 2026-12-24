"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { tracksFor, type Track } from "@/modules/music/catalog";
import { musicOnNow } from "@/modules/music/hours";

function mix(list: Track[], seed: number) {
  const copy = [...list];
  let state = Math.abs(seed) % 2147483646 + 1;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (state * 48271) % 2147483647;
    const swap = state % (index + 1);
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}

function reload(node: HTMLAudioElement) {
  const keep = node.currentSrc || node.src;
  node.pause();
  node.removeAttribute("src");
  node.load();
  if (!keep) return;
  node.src = keep;
  node.load();
}

export function Music({ playlist, url, start, days = "0,1,2,3,4", from = "07:00", until = "22:30" }: { playlist: string; url: string; start: number; days?: string; from?: string; until?: string }) {
  const safeUrl = /incompetech\.com|freepd\.com/i.test(url || "") ? "" : url || "";
  const tracks = useMemo(() => {
    const listed = tracksFor(playlist);
    const base = listed.length ? listed : playlist !== "off" && !safeUrl && url ? tracksFor("lounge") : [];
    return mix(base, start || 1);
  }, [playlist, start, safeUrl, url]);
  const [index, setIndex] = useState(0);
  const [on, setOn] = useState(() => musicOnNow(days || "0,1,2,3,4", from || "07:00", until || "22:30"));
  const [hold, setHold] = useState(false);
  const [health, setHealth] = useState<"play" | "stuck">("play");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onRef = useRef(on);
  const holdRef = useRef(hold);
  const fails = useRef(0);
  const tracksRef = useRef(tracks.length);
  onRef.current = on;
  holdRef.current = hold;
  tracksRef.current = tracks.length;
  const track = tracks[index];
  const src = track?.url || (!tracks.length && safeUrl && playlist !== "off" ? safeUrl : "");

  useEffect(() => {
    const tick = () => setOn(musicOnNow(days || "0,1,2,3,4", from || "07:00", until || "22:30"));
    tick();
    const timer = window.setInterval(tick, 15000);
    return () => window.clearInterval(timer);
  }, [days, from, until]);

  useEffect(() => {
    const look = () => setHold(document.documentElement.getAttribute("data-music-hold") === "1");
    look();
    const timer = window.setInterval(look, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setIndex(0);
    fails.current = 0;
  }, [playlist, start]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const live = () => onRef.current && !holdRef.current;
    const kick = () => {
      const node = audioRef.current;
      if (!node || !live()) return;
      node.muted = false;
      node.volume = 1;
      const attempt = node.play();
      if (attempt) attempt.catch(() => undefined);
    };
    const skip = () => {
      fails.current += 1;
      if (!tracksRef.current) {
        const node = audioRef.current;
        if (node) {
          reload(node);
          kick();
        }
        return;
      }
      setIndex((value) => (value + 1) % tracksRef.current);
    };
    if (!live()) {
      audio.pause();
      audio.muted = true;
    } else {
      audio.muted = false;
      kick();
    }
    let last = audio.currentTime;
    let stuck = 0;
    const watch = window.setInterval(() => {
      const node = audioRef.current;
      if (!node) return;
      if (!live()) {
        if (!node.paused) node.pause();
        node.muted = true;
        stuck = 0;
        setHealth("play");
        return;
      }
      node.muted = false;
      if (node.paused) {
        kick();
        return;
      }
      const moved = Math.abs(node.currentTime - last) >= 0.35;
      last = node.currentTime;
      if (moved) {
        stuck = 0;
        fails.current = 0;
        setHealth("play");
        return;
      }
      stuck += 1;
      if (stuck >= 3) {
        stuck = 0;
        setHealth("stuck");
        skip();
        return;
      }
      kick();
    }, 4000);
    const onShow = () => {
      if (document.visibilityState === "visible") kick();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(watch);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [src, on, hold]);

  if (!src) return null;
  const mode = !on ? "0" : health === "stuck" ? "2" : "1";

  return (
    <>
      <audio
        ref={audioRef}
        id="lobby-music"
        src={src}
        autoPlay={on && !hold}
        preload="none"
        data-music={mode}
        onEnded={() => {
          fails.current = 0;
          setHealth("play");
          if (tracks.length) setIndex((value) => (value + 1) % tracks.length);
        }}
        onError={() => {
          if (!tracks.length) return;
          const wait = fails.current > tracks.length ? 20000 : 800;
          fails.current += 1;
          setHealth("stuck");
          window.setTimeout(() => {
            setIndex((value) => (value + 1) % tracks.length);
            if (fails.current > tracks.length) fails.current = 0;
          }, wait);
        }}
      />
      {track && on && !hold ? <p className="music-credit">{track.title}</p> : null}
    </>
  );
}
