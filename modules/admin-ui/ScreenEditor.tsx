"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { upload as blobUpload } from "@vercel/blob/client";
import { KindMark, ReadyLibrary, SavedSlideEditor, type SlideDraft } from "@/modules/admin-ui/ReadyLibrary";
import { NEWS_SOURCES } from "@/modules/broadcast/news-sources";
import { isFloorsTheme, THEMES } from "@/modules/slides/themes";
import { PLAYLISTS } from "@/modules/music/catalog";
import { DEFAULT_MUSIC_DAYS, DEFAULT_MUSIC_FROM, DEFAULT_MUSIC_UNTIL, MUSIC_DAYS } from "@/modules/music/hours";
import { scheduleLabel, slideStatus } from "@/modules/broadcast/schedule";
import { CityField } from "@/modules/admin-ui/CityField";
import { FloorsEditor } from "@/modules/admin-ui/FloorsEditor";
import { addGroupNotice, addNotice, deleteGroupNotice, deleteNotice, toggleGroupNotice, toggleNotice, updateGroup, updateGroupNotice, updateNotice, updateScreen } from "@/app/admin/actions";

type Slide = { id: number; imageUrl: string; duration: number; sort: number; weekdays?: string; startsOn?: string; endsOn?: string; active?: boolean; kind?: string; templateId?: string; title?: string; detail?: string; meta?: string };
type Notice = { id: number; text: string; active: boolean };

export function ScreenEditor({
  screen,
  slides,
  notices,
  scope = "screen",
  buildings = [],
  feeds,
  lockAddress = false,
  musicPeers = 1,
  panel,
  returnTo,
  newsTuning = false,
  canTheme = false,
  themes = [
    { id: "modern", name: "מודרני" },
    { id: "luxury", name: "יוקרתי" },
  ],
  floors = [],
}: {
  screen: {
    id: number;
    code?: number | null;
    name: string;
    street: string;
    number: string;
    city: string;
    floor?: string;
    theme: string;
    logoUrl: string;
    buildingLogo?: string;
    faultPhone?: string;
    faultLink?: string;
    faultQrUrl?: string;
    newsSource: string;
    newsCount?: number;
    tickerSeconds?: number;
    newsTicker?: string;
    feedMode?: string;
    floorPace?: number;
    floorCaption?: string;
    musicPlaylist?: string;
    musicDays?: string;
    musicFrom?: string;
    musicUntil?: string;
    musicUrl?: string;
    buildingId?: number | null;
    videoSlides?: boolean;
  };
  slides: Slide[];
  notices: Notice[];
  scope?: "screen" | "group";
  buildings?: { id: number; name: string }[];
  feeds?: { id: string; name: string }[];
  lockAddress?: boolean;
  musicPeers?: number;
  panel?: "details" | "slides" | "notices" | "floors";
  returnTo?: string;
  newsTuning?: boolean;
  canTheme?: boolean;
  themes?: { id: string; name: string }[];
  floors?: { id: number; name: string; rooms: { id: number; name: string; detail: string; logoUrl: string }[] }[];
}) {
  const router = useRouter();
  const save = scope === "group" ? updateGroup : updateScreen;
  const createNotice = scope === "group" ? addGroupNotice : addNotice;
  const flipNotice = scope === "group" ? toggleGroupNotice : toggleNotice;
  const dropNotice = scope === "group" ? deleteGroupNotice : deleteNotice;
  const editNotice = scope === "group" ? updateGroupNotice : updateNotice;
  const ownerField = scope === "group" ? "groupId" : "screenId";
  const [logoUrl, setLogoUrl] = useState(screen.logoUrl);
  const [logoPreview, setLogoPreview] = useState(screen.logoUrl);
  const [faultQrUrl, setFaultQrUrl] = useState(screen.faultQrUrl || "");
  const [faultQrPreview, setFaultQrPreview] = useState(screen.faultQrUrl || "");
  const [uploading, setUploading] = useState(false);
  const [clearLogo, setClearLogo] = useState(false);
  const [clearFaultQr, setClearFaultQr] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [openSlide, setOpenSlide] = useState<number | null>(null);
  const [ordered, setOrdered] = useState(slides);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  const dragged = useRef(false);
  const [tab, setTab] = useState<"details" | "slides" | "notices" | "floors">(panel || (isFloorsTheme(screen.theme) ? "floors" : "slides"));
  const clientFacing = themes.filter((theme) => theme.id !== "luxury720");
  const offered = newsTuning ? [...clientFacing, { id: "luxury720", name: "יוקרתי720" }] : clientFacing;
  const stored = screen.theme === "fault-card" || screen.theme === "fault-night" ? "luxury" : screen.theme;
  const shown = !newsTuning && stored === "luxury720" ? "luxury" : stored;
  const themeChoices = offered.some((theme) => theme.id === shown)
    ? offered
    : [...offered, THEMES.find((theme) => theme.id === shown)].filter((theme): theme is { id: string; name: string } => Boolean(theme));
  const [themePick, setThemePick] = useState(themeChoices.some((theme) => theme.id === shown) ? shown : "modern");
  const directory = isFloorsTheme(themePick);
  const view = directory && (tab === "slides" || tab === "notices") ? "floors" : tab;
  const newsCatalog = feeds && feeds.length > 0 ? feeds : NEWS_SOURCES;
  const newsOffStored = screen.newsSource === "off";
  const [newsOff, setNewsOff] = useState(newsOffStored);
  const [newsPick, setNewsPick] = useState(() => {
    if (newsOffStored) return ["ynet"];
    const picked = (screen.newsSource || "ynet").split(",").map((item) => item.trim()).filter((item) => item && item !== "off");
    return picked.slice(0, 4);
  });
  const [musicAlways, setMusicAlways] = useState((screen.musicDays || "") === "24/7");
  useEffect(() => {
    if (panel) setTab(panel);
  }, [panel]);
  useEffect(() => {
    setOrdered(slides);
  }, [slides]);

  function moveSlides(targetId: number) {
    if (dragId == null || dragId === targetId) return;
    const next = [...ordered];
    const from = next.findIndex((item) => item.id === dragId);
    const to = next.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrdered(next);
    setDragId(null);
    setOverId(null);
    void fetch("/api/slides", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: next.map((slide) => slide.id) }),
    }).then(() => router.refresh());
  }

  async function upload(file: File, kind: "image" | "slide" | "video") {
    if (kind === "video") {
      const blob = await blobUpload(`uploads/${Date.now()}-${file.name}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload/video",
      });
      return blob.url;
    }
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    const response = await fetch("/api/upload", { method: "POST", body });
    const data = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !data.url) throw new Error(data.error || "ההעלאה נכשלה");
    return data.url;
  }

  async function onLogo(file: File) {
    setMessage("");
    setClearLogo(false);
    setUploading(true);
    setLogoPreview(URL.createObjectURL(file));
    try {
      const url = await upload(file, "image");
      setLogoUrl(url);
      setLogoPreview(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ההעלאה נכשלה");
    } finally {
      setUploading(false);
    }
  }

  async function onFaultQr(file: File) {
    setMessage("");
    setClearFaultQr(false);
    setUploading(true);
    setFaultQrPreview(URL.createObjectURL(file));
    try {
      const url = await upload(file, "image");
      setFaultQrUrl(url);
      setFaultQrPreview(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ההעלאה נכשלה");
    } finally {
      setUploading(false);
    }
  }

  async function onSlide(draft: SlideDraft) {
    setMessage("");
    const imageUrl = draft.file ? await upload(draft.file, draft.kind === "video" ? "video" : "slide") : draft.imageUrl || "";
    if (!imageUrl) throw new Error("חסר קובץ או קישור");
    const response = await fetch("/api/slides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        [ownerField]: screen.id,
        imageUrl,
        duration: draft.duration || 8,
        kind: draft.kind,
        templateId: draft.templateId || "",
        title: draft.title || "",
        detail: draft.detail || "",
        meta: draft.meta || "",
        weekdays: draft.weekdays,
        startsOn: draft.startsOn,
        endsOn: draft.endsOn,
      }),
    });
    if (!response.ok) throw new Error("שמירת השקף נכשלה");
    router.refresh();
  }

  async function changeSlide(id: number, payload: { duration?: number; direction?: "up" | "down"; weekdays?: string; startsOn?: string; endsOn?: string; imageUrl?: string; title?: string; detail?: string; meta?: string }) {
    await fetch("/api/slides", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...payload }),
    });
    router.refresh();
  }

  async function removeSlide(id: number) {
    await fetch("/api/slides", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    router.refresh();
  }

  return (
    <div>
      {panel ? null : (
      <div className="editor-tabs" role="tablist">
        {directory ? (
          <button type="button" className={view === "floors" ? "is-on" : "light"} onClick={() => setTab("floors")}>קומות</button>
        ) : (
          <button type="button" className={tab === "slides" ? "is-on" : "light"} onClick={() => setTab("slides")}>שקפים</button>
        )}
        <button type="button" className={tab === "details" ? "is-on" : "light"} onClick={() => setTab("details")}>פרטים</button>
        {directory ? null : <button type="button" className={tab === "notices" ? "is-on" : "light"} onClick={() => setTab("notices")}>הודעות</button>}
      </div>
      )}

      {view === "details" ? (
      <form className="card" action={save}>
        <input type="hidden" name="id" value={screen.id} />
        {scope === "group" ? <input type="hidden" name="name" value={screen.name} /> : null}
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <input type="hidden" name="logoUrl" value={logoUrl.startsWith("http") ? logoUrl : screen.logoUrl} />
        <input type="hidden" name="clearLogo" value={clearLogo ? "1" : ""} />
        <input type="hidden" name="faultQrUrl" value={faultQrUrl.startsWith("http") ? faultQrUrl : ""} />
        <input type="hidden" name="clearFaultQr" value={clearFaultQr ? "1" : ""} />
        <div className="row">
          <label>רחוב<input name="street" defaultValue={screen.street} readOnly={lockAddress} /></label>
          <label>מספר<input name="number" defaultValue={screen.number} readOnly={lockAddress} /></label>
          <label>עיר<CityField defaultValue={screen.city} disabled={lockAddress} /></label>
          {scope === "screen" ? <label>קומה<input name="floor" defaultValue={screen.floor || "לובי"} readOnly={lockAddress} /></label> : null}
          {canTheme ? (
          <label>תמה
            <select name="theme" defaultValue={themePick} onChange={(event) => {
              const value = event.target.value;
              setThemePick(value);
            }}>
              {themeChoices.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.name}</option>
              ))}
            </select>
          </label>
          ) : null}
          {canTheme ? (
            <label className="choice-apply">
              <input type="hidden" name="videoForm" value="1" />
              <input type="checkbox" name="videoSlides" value="1" defaultChecked={Boolean(screen.videoSlides)} />
              לאפשר ללקוח להוסיף סרטון
            </label>
          ) : null}
          {newsTuning ? (
            <>
              <label>כמות כתבות<input name="newsCount" type="number" min={1} max={20} defaultValue={screen.newsCount ?? 8} /></label>
              <label>שניות לכתבה<input name="tickerSeconds" type="number" min={6} max={40} defaultValue={screen.tickerSeconds ?? 12} /></label>
            </>
          ) : null}
          {scope === "screen" ? (
            <label>חדשות
              <select name="newsTicker" defaultValue={screen.newsTicker || "on"}>
                <option value="on">פעיל</option>
                <option value="weekend">כבוי בשישי ושבת</option>
                <option value="off">כבוי</option>
              </select>
            </label>
          ) : null}
          {scope === "screen" && (themePick === "luxury" || themePick === "luxury720" || themePick === "luxury-light" || themePick === "luxury-light720") ? (
            <label>תוכן העמודה
              <select name="feedMode" defaultValue={screen.feedMode || "both"}>
                <option value="news">חדשות</option>
                <option value="notices">הודעות הבניין</option>
                <option value="both">חדשות והודעות</option>
              </select>
            </label>
          ) : null}
          {canTheme && directory ? (
            <>
              <label>כותרת
                <select name="floorCaption" defaultValue={screen.floorCaption === "address" ? "address" : "name"}>
                  <option value="name">שם הבניין</option>
                  <option value="address">כתובת</option>
                </select>
              </label>
              <label>מהירות גלילת קומות
                <select name="floorPace" defaultValue={String(screen.floorPace === 16 || screen.floorPace === 46 ? screen.floorPace : 28)}>
                  <option value="28">סטנדרטית</option>
                  <option value="16">איטית</option>
                  <option value="46">מהירה</option>
                </select>
              </label>
            </>
          ) : null}
          {scope === "group" ? (
            <>
              <label>מוזיקה<input name="musicUrl" defaultValue={screen.musicUrl || ""} placeholder="קישור לקובץ שמע" /></label>
              <label>בניין
                <select name="buildingId" defaultValue={screen.buildingId ?? ""}>
                  <option value="">ללא</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>{building.name}</option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
        </div>
        <fieldset className="choice-card">
          <legend>חדשות</legend>
          <p>{newsOff ? "החדשות כבויות. על המסך יופיעו רק הודעות." : `נבחרו ${newsPick.length} מתוך 4. מה שמסומן יופיע לסירוגין על המסך.`}</p>
          {newsOff ? <input type="hidden" name="newsOff" value="1" /> : null}
          <div className={`choices${newsOff ? " is-locked" : ""}`}>
            <label className="is-always">
              <input
                type="checkbox"
                checked={newsOff}
                onChange={() => setNewsOff((value) => !value)}
              />
              רק הודעות
            </label>
            {newsCatalog.map((source) => {
              const on = !newsOff && newsPick.includes(source.id);
              return (
                <label key={source.id}>
                  <input
                    type="checkbox"
                    name="newsSource"
                    value={source.id}
                    checked={on}
                    disabled={newsOff || (!on && newsPick.length >= 4)}
                    onChange={() => {
                      setNewsPick((current) => {
                        if (current.includes(source.id)) {
                          const next = current.filter((item) => item !== source.id);
                          if (!next.length) {
                            setNewsOff(true);
                            return ["ynet"];
                          }
                          return next;
                        }
                        if (current.length >= 4) return current;
                        return [...current, source.id];
                      });
                    }}
                  />
                  {source.name}
                </label>
              );
            })}
          </div>
        </fieldset>
        {scope === "screen" ? (
          <fieldset className="choice-card">
            <legend>מוזיקה</legend>
            <p>כל רשימה מסומנת תתנגן בלובי. בלי בחירה, המוזיקה כבויה.</p>
            <input type="hidden" name="musicForm" value="1" />
            <div className="choices">
              {PLAYLISTS.map((playlist) => (
                <label key={playlist.id}>
                  <input type="checkbox" name="music" value={playlist.id} defaultChecked={(screen.musicPlaylist || "").split(",").includes(playlist.id)} />
                  {playlist.name}
                </label>
              ))}
            </div>
            <p>מתי לנגן. ברירת מחדל: ראשון עד חמישי, 7:00 עד 22:30. בלי סימון, שישי מתנגן עד 14:00 ושבת חוזרת ב־20:00. סימון של שישי או שבת מנגן אותם לפי השעות.</p>
            <div className={`choices${musicAlways ? " is-locked" : ""}`}>
              {MUSIC_DAYS.map(([id, name]) => (
                <label key={id}>
                  <input type="checkbox" name="musicDay" value={id} defaultChecked={(screen.musicDays ?? DEFAULT_MUSIC_DAYS).split(",").includes(id)} disabled={musicAlways} />
                  {name}
                </label>
              ))}
              <label className="is-always">
                <input type="checkbox" name="musicAlways" value="1" checked={musicAlways} onChange={(event) => setMusicAlways(event.target.checked)} />
                24/7
              </label>
            </div>
            <div className={`music-hours${musicAlways ? " is-locked" : ""}`}>
              <label>משעה<input type="time" name="musicFrom" defaultValue={screen.musicFrom || DEFAULT_MUSIC_FROM} disabled={musicAlways} /></label>
              <label>עד שעה<input type="time" name="musicUntil" defaultValue={screen.musicUntil || DEFAULT_MUSIC_UNTIL} disabled={musicAlways} /></label>
            </div>
            {musicPeers > 1 ? <label className="choice-apply"><input type="checkbox" name="applyMusic" value="1" /> החל על כל המסכים שלי</label> : null}
          </fieldset>
        ) : null}
        <div className="logo-panel">
          <div className="logo-well">
            {logoPreview ? <img src={logoPreview} alt="" /> : <span>אין לוגו</span>}
          </div>
          <div className="logo-copy">
            <strong>לוגו הבניין</strong>
            <p>{uploading ? "מעלה את הלוגו..." : "מוצג במסך. PNG, JPG או GIF."}</p>
            <div className="logo-actions">
              <label className="file-pill">
                <input
                  type="file"
                  accept="image/*,.gif"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void onLogo(file);
                  }}
                />
                {uploading ? "מעלה..." : logoPreview ? "החלפת לוגו" : "העלאת לוגו"}
              </label>
              {logoPreview ? (
                <button className="light" type="button" onClick={() => { setLogoUrl(""); setLogoPreview(""); setClearLogo(true); }}>מחיקה</button>
              ) : null}
            </div>
          </div>
        </div>
        <div className="logo-panel">
          <div className="fault-qr-side">
            <div className="logo-well">
              {faultQrPreview ? <img src={faultQrPreview} alt="" /> : <span>ברקוד אוטומטי</span>}
            </div>
            <div className="logo-actions">
              <label className="file-pill">
                <input
                  type="file"
                  accept="image/*,.gif"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void onFaultQr(file);
                  }}
                />
                {uploading ? "מעלה..." : faultQrPreview ? "החלפת ברקוד" : "העלאת ברקוד"}
              </label>
              {faultQrPreview ? (
                <button className="light" type="button" onClick={() => { setFaultQrUrl(""); setFaultQrPreview(""); setClearFaultQr(true); }}>מחיקת ברקוד</button>
              ) : null}
            </div>
          </div>
          <div className="logo-copy">
            <strong>פתיחת תקלה</strong>
            <p>{scope === "group" ? "חל על כל המסכים בקבוצה. מסך עם ערך משלו גובר." : "אפשר להחליף את מלל הטלפון ואת הברקוד. אם ריק, נשאר מהקבוצה."}</p>
            <div className="row">
              <label>מלל הטלפון<input name="faultPhone" defaultValue={screen.faultPhone || ""} maxLength={40} /></label>
              <label>קישור לברקוד<input name="faultLink" defaultValue={screen.faultLink || ""} placeholder="טלפון או כתובת אתר" maxLength={300} /></label>
            </div>
          </div>
        </div>
        {message ? <p className="error">{message}</p> : null}
        <button className="save-bar" type="submit" disabled={uploading}>{uploading ? "מעלה את הלוגו..." : "שמירה"}</button>
      </form>
      ) : null}

      {view === "floors" ? (
        <FloorsEditor floors={floors} screenId={scope === "screen" ? screen.id : 0} groupId={scope === "group" ? screen.id : 0} returnTo={returnTo || (scope === "group" ? `/admin/groups/${screen.id}` : `/admin/screens/${screen.id}`)} buildingLogo={screen.buildingLogo || ""} />
      ) : null}

      {view === "slides" ? (
      <>
      <section className="card screen-slides">
        <h2>השקפים שמוצגים במסך</h2>
        <p>גררו שקף למקום אחר כדי לקבוע את סדר ההצגה. הראשון ברשימה מוצג ראשון. מסגרת ירוקה: השקף על המסך עכשיו. מסגרת אדומה: הימים או התאריכים לא מתאימים, והשקף לא מופיע.</p>
        <div className="slide-grid">
          {ordered.map((slide) => {
            const status = slideStatus(slide);
            return (
              <button
                className={`ready-card mine-slide ${status.on ? "on" : "off"}${dragId === slide.id ? " dragging" : ""}${overId === slide.id ? " drop-target" : ""}`}
                type="button"
                key={slide.id}
                draggable
                onDragStart={(event) => {
                  dragged.current = true;
                  setDragId(slide.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(slide.id));
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                  setTimeout(() => { dragged.current = false; }, 0);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setOverId(slide.id);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  moveSlides(slide.id);
                }}
                onClick={() => {
                  if (dragged.current) return;
                  setOpenSlide(slide.id);
                }}
              >
                <span className="slide-label">{slide.templateId === "group-promo" ? "סרטון תדמית" : slide.title || (slide.kind === "youtube" ? "סרטון" : "שקף")}</span>
                {slide.detail ? <small className="slide-line">{slide.detail}</small> : null}
                <span className="thumb">
                  {slide.kind === "youtube" ? <img src={/\.mp4(\?|$)/i.test(slide.imageUrl) ? slide.imageUrl.replace(/\.mp4(\?|$)/i, ".jpg$1") : `https://i.ytimg.com/vi/${slide.imageUrl.slice(-11)}/hqdefault.jpg`} alt="" /> : slide.imageUrl.toLowerCase().includes(".pdf") ? <span className="pdf-mark">PDF</span> : <img src={slide.imageUrl} alt="" />}
                  <KindMark video={slide.kind === "youtube"} />
                  <em className={`kind-mark status-mark ${status.on ? "on" : "off"}`}>{status.label}</em>
                </span>
                <small className="slide-when">{scheduleLabel(slide.weekdays ?? "01234", slide.startsOn || "", slide.endsOn || "")}</small>
              </button>
            );
          })}
        </div>
        {slides.length === 0 ? <p>עדיין אין שקפים במסך.</p> : null}
        {openSlide ? (() => {
          const slide = slides.find((item) => item.id === openSlide);
          if (!slide) return null;
          return (
            <SavedSlideEditor
              slide={slide}
              city={screen.city}
              screen={String(screen.code || screen.id)}
              onChange={(payload) => changeSlide(slide.id, payload)}
              onRemove={() => { void removeSlide(slide.id); setOpenSlide(null); }}
              onClose={() => setOpenSlide(null)}
            />
          );
        })() : null}
      </section>
      <section className="card slide-catalog">
        <h2>שקפים להוספה</h2>
        <p>השקפים כאן עדיין לא במסך. לחיצה עליהם מוסיפה אותם.</p>
        <ReadyLibrary city={screen.city} screen={String(screen.code || screen.id)} allowVideo={canTheme || Boolean(screen.videoSlides)} onAdd={onSlide} />
      </section>
      </>
      ) : null}

      {view === "notices" ? (
      <section className="card">
        <h2>הודעות בניין</h2>
        <form className="notice-add" action={createNotice}>
          <input type="hidden" name={ownerField} value={screen.id} />
          {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
          <textarea name="text" placeholder="הודעה חדשה" maxLength={120} rows={3} required />
          <button type="submit">הוספה</button>
        </form>
        <div className="notices">
          {notices.map((notice) => (
            <article className="notice-item" key={notice.id}>
              {editing === notice.id ? (
                <form className="notice-add" action={editNotice}>
                  <input type="hidden" name="id" value={notice.id} />
                  <input type="hidden" name={ownerField} value={screen.id} />
                  {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
                  <textarea name="text" defaultValue={notice.text} maxLength={120} rows={3} required />
                  <button type="submit">שמירה</button>
                  <button className="light" type="button" onClick={() => setEditing(null)}>ביטול</button>
                </form>
              ) : (
                <>
                  <p>{notice.text}</p>
                  <div className="notice-actions">
                    <form action={flipNotice}>
                      <input type="hidden" name="id" value={notice.id} />
                      <input type="hidden" name={ownerField} value={screen.id} />
                      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
                      <button className={`light state-dot ${notice.active ? "on" : "off"}`} type="submit">{notice.active ? "פעיל" : "כבוי"}</button>
                    </form>
                    <button className="light" type="button" onClick={() => setEditing(notice.id)}>עריכה</button>
                    <form action={dropNotice}>
                      <input type="hidden" name="id" value={notice.id} />
                      <input type="hidden" name={ownerField} value={screen.id} />
                      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
                      <button className="light" type="submit">מחיקה</button>
                    </form>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      </section>
      ) : null}
      {message ? <p className="error">{message}</p> : null}
    </div>
  );
}
