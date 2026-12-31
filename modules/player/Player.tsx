"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ParashaSlide } from "@/modules/player/ParashaSlide";
import { ShabbatTimesSlide } from "@/modules/player/ShabbatTimesSlide";
import { KnowledgeSlide } from "@/modules/player/KnowledgeSlide";
import { CharacterVideo, PestVideo, QrSlide, useCoveredPlay } from "@/modules/player/SpecialSlides";
import { hosted } from "@/lib/media-host";
import { isDeckId } from "@/modules/slides/decks";
import { landscapeOfDay } from "@/lib/landscapes";
import { scheduleKey, slideIsOn } from "@/lib/schedule";

export type PlaySlide = {
  imageUrl: string;
  duration: number;
  kind?: string;
  title?: string;
  detail?: string;
  templateId?: string;
  candles?: string;
  havdalah?: string;
  city?: string;
  verses?: string[];
  still?: boolean;
  full?: boolean;
  day?: string;
  from?: string;
  token?: string;
  weekdays?: string;
  startsOn?: string;
  endsOn?: string;
};

function youtubeId(url: string) {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return parsed.pathname.split("/").filter(Boolean)[0] || "";
    const watch = parsed.searchParams.get("v");
    if (watch) return watch;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex((part) => part === "embed" || part === "shorts" || part === "live" || part === "v");
    if (marker >= 0) return parts[marker + 1] || "";
  } catch {
    return "";
  }
  return "";
}

function isVideoFile(url: string) {
  return /\.(mp4|webm|mov)(\?|$)/i.test(url);
}

const youtubeTimes = new Map<string, number>();

function rememberYoutube(id: string, time: number, ended = false) {
  if (ended) {
    youtubeTimes.set(id, 0);
    return;
  }
  if (!Number.isFinite(time) || time < 1) return;
  const saved = youtubeTimes.get(id) || 0;
  if (saved > 3 && time + 1.5 < saved && time < 3) return;
  youtubeTimes.set(id, time);
}

function youtubeClock(data: { event?: string; info?: unknown }) {
  const info = data.info;
  if (data.event === "onStateChange" && info === 0) return { ended: true };
  if (typeof info === "number" && data.event === "infoDelivery") return { time: info };
  if (!info || typeof info !== "object") return {};
  const box = info as { currentTime?: number; playerState?: number; duration?: number };
  if (box.playerState === 0) return { ended: true, time: box.currentTime };
  if (typeof box.currentTime === "number") {
    if (typeof box.duration === "number" && box.duration > 1 && box.currentTime >= box.duration - 1) return { ended: true };
    return { time: box.currentTime };
  }
  return {};
}

function YoutubeSlide({ url, fallback, onReady }: { url: string; fallback?: string; onReady?: () => void }) {
  const id = youtubeId(url);
  const frame = useRef<HTMLIFrameElement>(null);
  const widget = useRef(`p${Math.random().toString(36).slice(2, 8)}`);
  const resume = useRef(id ? Math.floor(youtubeTimes.get(id) || 0) : 0);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!id) return;
    function onMessage(event: MessageEvent) {
      if (!String(event.origin).includes("youtube.com")) return;
      const raw = typeof event.data === "string" ? event.data : JSON.stringify(event.data ?? "");
      if (raw.includes("\"onError\"") && (raw.includes("101") || raw.includes("150") || raw.includes("100"))) setBlocked(true);
      let data: { event?: string; info?: unknown; id?: string } | null = null;
      try { data = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { data = null; }
      if (!data || data.id !== widget.current) return;
      const clock = youtubeClock(data);
      if (clock.ended) rememberYoutube(id, 0, true);
      else if (typeof clock.time === "number") rememberYoutube(id, clock.time);
    }
    window.addEventListener("message", onMessage);
    const poll = window.setInterval(() => {
      frame.current?.contentWindow?.postMessage(JSON.stringify({
        event: "command",
        func: "getCurrentTime",
        args: [],
        id: widget.current,
        channel: "widget",
      }), "*");
    }, 1000);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("message", onMessage);
    };
  }, [id]);

  if (!id) return <div className="empty">קישור יוטיוב לא תקין</div>;
  if (blocked && fallback && isVideoFile(fallback)) {
    return <video className="slide-video" src={fallback} autoPlay muted loop playsInline />;
  }
  if (blocked) {
    return (
      <div className="slide-frame">
        <img className="slide-image" src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" />
        <div className="slide-copy">
          <strong>יוטיוב חסם את הסרטון</strong>
          <span>בעל הסרטון אסר ניגון באתרים אחרים. בשקף מעלים קובץ וידאו, והמסך ינגן אותו.</span>
        </div>
      </div>
    );
  }
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const start = resume.current >= 2 ? `&start=${resume.current}` : "";
  return (
    <iframe
      ref={frame}
      className="slide-image"
      src={`https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&controls=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&enablejsapi=1&origin=${encodeURIComponent(origin)}${start}`}
      title="סרטון"
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="origin"
      onLoad={() => {
        onReady?.();
        const hello = { id: widget.current, channel: "widget" };
        const win = frame.current?.contentWindow;
        win?.postMessage(JSON.stringify({ event: "listening", ...hello }), "*");
        win?.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"], ...hello }), "*");
      }}
    />
  );
}

function useOnce(on: boolean) {
  const [seen, setSeen] = useState(on);
  useEffect(() => {
    if (on) setSeen(true);
  }, [on]);
  return seen || on;
}

function posterFor(src: string) {
  if (!/\/safety\/[^?#]+\.mp4(\?|$)/i.test(src)) return undefined;
  return src.replace(/\.mp4(\?|$)/i, ".jpg$1");
}

function LoadedImage({ src, media, live, onReady, className, alt = "" }: { src?: string; media?: string; live: boolean; onReady?: () => void; className: string; alt?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    if (!live || !src) return;
    const node = ref.current;
    if (node && node.complete && node.naturalWidth > 0) readyRef.current?.();
  }, [live, src]);
  const signal = live ? () => readyRef.current?.() : undefined;
  return <img ref={ref} className={className} src={src} data-media={media || src || undefined} alt={alt} onLoad={signal} onError={signal} />;
}

function PinnedVideo({ src, live, onReady, poster }: { src: string; live: boolean; onReady?: () => void; poster?: string }) {
  const ref = useCoveredPlay(live, onReady);
  return (
    <video
      ref={ref}
      className="slide-video"
      src={src}
      poster={poster}
      muted
      playsInline
      loop
      preload="auto"
      onError={live ? onReady : undefined}
    />
  );
}

function SilentClip({ src, live, onReady }: { src: string; live: boolean; onReady?: () => void }) {
  const ref = useCoveredPlay(live, onReady);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.volume = 0;
  }, [ref, live]);
  return (
    <video
      ref={ref}
      className="slide-video"
      src={src}
      data-silent="1"
      muted
      playsInline
      loop
      preload="auto"
      onError={live ? onReady : undefined}
    />
  );
}

function SlideFace({ slide, onReady, live = true, warm = false }: { slide: PlaySlide; onReady?: () => void; live?: boolean; warm?: boolean }) {
  const pdf = (slide.imageUrl || "").toLowerCase().includes(".pdf");
  const bareYoutube = slide.kind === "youtube" && !isVideoFile(slide.imageUrl) && !isVideoFile(slide.detail || "");
  const shownMedia = live || warm;
  const keep = useOnce(live || (warm && !bareYoutube && !pdf));
  useEffect(() => {
    if (!live) return;
    const picture = slide.kind === "image"
      || slide.kind === "youtube"
      || isVideoFile(slide.imageUrl)
      || pdf
      || slide.templateId === "landscapes"
      || slide.templateId === "rule-smoke-gif"
      || slide.imageUrl.includes("no-smoke")
      || (slide.kind === "template" && !isDeckId(slide.templateId) && slide.templateId !== "weekly-parasha" && slide.templateId !== "shabbat-times" && slide.templateId !== "file-qr");
    if (picture) return;
    const timer = setTimeout(() => onReady?.(), 60);
    return () => clearTimeout(timer);
  }, [live, slide, onReady, pdf]);

  if (slide.kind === "youtube") {
    const file = isVideoFile(slide.imageUrl) ? slide.imageUrl : isVideoFile(slide.detail || "") ? slide.detail : "";
    const poster = file ? file.replace(/\.mp4(\?|$)/i, ".jpg$1") : "";
    if (file && !shownMedia) return <video className="slide-video" data-media={file} poster={poster} muted playsInline preload="none" />;
    if (file && (slide.templateId === "fixed-pest" || /\/safety\/pest\./.test(file))) {
      return <PestVideo src={file} poster={poster} title={slide.title} detail={slide.detail} day={slide.day} from={slide.from} onReady={onReady} live={live} />;
    }
    if (file && (slide.templateId?.startsWith("fixed-") || file.includes("/safety/"))) {
      return <CharacterVideo src={file} poster={poster} title={slide.title} detail={slide.detail} onReady={onReady} live={live} />;
    }
    if (file) return <PinnedVideo src={file} poster={poster || posterFor(file)} live={live} onReady={onReady} />;
    if (!live) {
      const clip = youtubeId(slide.imageUrl);
      const embed = clip ? `https://www.youtube.com/embed/${clip}?autoplay=1&mute=1&playsinline=1&rel=0&controls=0` : "";
      return <iframe className="slide-image" data-media={embed} title="סרטון" />;
    }
    return <YoutubeSlide url={slide.imageUrl} fallback={slide.detail} onReady={onReady} />;
  }
  if (slide.templateId === "file-qr") return <QrSlide title={slide.title} note={slide.detail} token={slide.token} />;
  if (pdf) {
    const file = `${slide.imageUrl}#toolbar=0&navpanes=0`;
    if (!keep) return <iframe className="slide-image" data-media={file} title="שקף" />;
    return <iframe className="slide-image" src={file} title="שקף" onLoad={onReady} />;
  }
  if (slide.templateId === "rule-smoke-gif" || slide.imageUrl.includes("no-smoke")) {
    const src = hosted("/ready-slides/no-smoke.gif?v=2");
    return (
      <div className="slide-frame smoke-slide">
        <LoadedImage className="slide-image" src={keep ? src : undefined} media={src} live={live} onReady={onReady} />
        <div className="slide-copy is-smoke">
          <strong>{slide.title || "אין לעשן"}</strong>
          {slide.detail ? <span>{slide.detail}</span> : null}
        </div>
      </div>
    );
  }
  if (slide.templateId === "landscapes") {
    const url = landscapeOfDay();
    return <LoadedImage className="slide-image" src={url} live={live} onReady={onReady} alt="נוף" />;
  }
  if (slide.templateId === "shabbat-times") {
    return <ShabbatTimesSlide name={slide.title || ""} candles={slide.candles || ""} havdalah={slide.havdalah || ""} city={slide.city || ""} />;
  }
  if (slide.templateId === "weekly-parasha") {
    return <ParashaSlide name={slide.title || ""} candles={slide.candles || ""} havdalah={slide.havdalah || ""} city={slide.city || ""} verses={slide.verses || []} seconds={slide.duration} still={slide.still} />;
  }
  if (isDeckId(slide.templateId)) {
    return <KnowledgeSlide deck={slide.templateId} />;
  }
  if (slide.kind === "template") {
    const bubble = /general-clean|greet-welcome/.test(`${slide.templateId || ""} ${slide.imageUrl || ""}`);
    return (
      <div className={bubble ? "slide-frame is-overlay" : "slide-frame"}>
        <LoadedImage className="slide-image" src={keep ? slide.imageUrl : undefined} media={slide.imageUrl} live={live} onReady={onReady} />
        <div className={bubble ? "slide-copy is-bubble" : "slide-copy"}>
          <strong>{slide.title}</strong>
          {slide.detail ? <span>{slide.detail}</span> : null}
        </div>
      </div>
    );
  }
  if (isVideoFile(slide.imageUrl)) {
    if (!shownMedia) return <video className="slide-video" data-media={slide.imageUrl} poster={posterFor(slide.imageUrl)} muted playsInline preload="none" />;
    if (slide.templateId === "group-promo") return <SilentClip src={slide.imageUrl} live={live} onReady={onReady} />;
    return <PinnedVideo src={slide.imageUrl} poster={posterFor(slide.imageUrl)} live={live} onReady={onReady} />;
  }
  return (
    <div className="slide-frame is-fit">
      <LoadedImage className="slide-image" src={keep ? slide.imageUrl : undefined} media={slide.imageUrl} live={live} onReady={onReady} />
    </div>
  );
}

function fileVideo(slide: PlaySlide) {
  return isVideoFile(slide.imageUrl) || (slide.kind === "youtube" && (isVideoFile(slide.imageUrl) || isVideoFile(slide.detail || "")));
}

export function Player({ slides }: { slides: PlaySlide[] }) {
  const [index, setIndex] = useState(0);
  const [front, setFront] = useState(0);
  const [day, setDay] = useState(() => scheduleKey());
  const indexRef = useRef(0);
  indexRef.current = index;
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = scheduleKey();
      setDay((value) => (value === next ? value : next));
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);
  const deck = useMemo(() => slides.filter((slide) => slideIsOn({
    active: true,
    weekdays: slide.weekdays ?? "01234",
    startsOn: slide.startsOn || null,
    endsOn: slide.endsOn || null,
  })), [slides, day]);
  useEffect(() => {
    setIndex((value) => (deck.length > 0 && value >= deck.length ? 0 : value));
    setFront((value) => (deck.length > 0 && value >= deck.length ? 0 : value));
  }, [deck.length]);
  const current = deck[index];
  const seconds = Math.max(3, Number(current?.duration) || 8);

  useEffect(() => {
    document.documentElement.setAttribute("data-player", "live");
    const stage = document.querySelector(".stage");
    stage?.classList.toggle("slide-full", Boolean(current?.full));
    return () => stage?.classList.remove("slide-full");
  }, [current?.full]);

  useEffect(() => {
    const root = document.getElementById("slide-stack");
    if (root) {
      root.querySelectorAll("video").forEach((node) => {
        const video = node as HTMLVideoElement;
        const pane = video.closest(".slide-pane");
        if (pane && pane.classList.contains("is-off") && !pane.classList.contains("is-keep")) {
          video.muted = true;
          if (!video.paused) video.pause();
        }
      });
    }
    const music = document.getElementById("lobby-music") as HTMLAudioElement | null;
    const video = Boolean(current && (current.kind === "youtube" || isVideoFile(current.imageUrl) || isVideoFile(current.detail || "")));
    document.documentElement.setAttribute("data-music-hold", video ? "1" : "0");
    if (video) {
      if (music && !music.paused) music.pause();
      return;
    }
    const resume = () => {
      if (!music || music.getAttribute("data-music") === "0" || !music.paused) return;
      music.muted = false;
      void music.play().catch(() => undefined);
    };
    resume();
    const later = window.setTimeout(resume, 700);
    return () => window.clearTimeout(later);
  }, [index]);

  useEffect(() => {
    if (deck.length < 2) return;
    const timer = window.setTimeout(() => {
      setIndex((value) => (value + 1) % deck.length);
    }, seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [index, seconds, deck.length]);

  useEffect(() => {
    if (front === index || !deck.length) return;
    const slide = deck[index];
    const slow = Boolean(slide && (fileVideo(slide) || slide.kind === "youtube" || (slide.imageUrl || "").toLowerCase().includes(".pdf")));
    const timer = window.setTimeout(() => setFront(index), slow ? 8000 : 2500);
    return () => window.clearTimeout(timer);
  }, [index, front, deck]);

  if (!deck.length) return <div className="empty">אין שקפים</div>;
  function commit(item: number) {
    if (item === indexRef.current) setFront(item);
  }
  function step(dir: number) {
    if (deck.length < 2) return;
    setIndex((value) => (value + dir + deck.length) % deck.length);
  }
  const ahead = deck.length > 1 ? (index + 1) % deck.length : -1;
  const currentIsVideo = Boolean(current && fileVideo(current));
  return (
    <div className="slide-stack" id="slide-stack">
      {deck.map((slide, item) => {
        const covering = item === front && front !== index;
        const warming = front === index && item === ahead && item !== index && !(currentIsVideo && fileVideo(slide)) && slide.kind !== "youtube" && !(slide.imageUrl || "").toLowerCase().includes(".pdf");
        const visible = item === front || item === index;
        const className = visible
          ? `slide-pane${item === front ? " is-front" : " is-back"}`
          : `slide-pane is-off${warming ? " is-keep" : ""}`;
        return (
        <div key={`${slide.templateId || slide.kind || "slide"}-${item}`} className={className} data-sec={Math.max(3, Number(slide.duration) || 8)}>
          <SlideFace slide={slide} live={item === index || covering} warm={warming} onReady={item === index ? () => commit(item) : undefined} />
        </div>
        );
      })}
      {deck.length > 1 ? (
        <>
          <button type="button" className="slide-nav is-prev" aria-label="שקף קודם" onClick={() => step(-1)}>‹</button>
          <button type="button" className="slide-nav is-next" aria-label="שקף הבא" onClick={() => step(1)}>›</button>
        </>
      ) : null}
    </div>
  );
}
