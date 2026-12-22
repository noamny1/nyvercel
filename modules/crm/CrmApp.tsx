"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BOARD_FIELDS, BOARDS } from "@/modules/crm/boards";
import { isPaid, PAID, payMonthChoices, recentPayMonths, UNPAID } from "@/modules/crm/pay-months";
import { CHOICE_FIELDS, CREDIT_BOARDS, HISTORY, TASKS } from "@/modules/crm/query";
import { crmListFile } from "@/modules/crm/workbook";

export type CrmRow = {
  id: number;
  board: string;
  name: string;
  sort?: number;
  createdAt?: string;
  livePay?: string;
  fields: Record<string, string>;
};

const GROUPS = [
  { title: "פרטים", keys: ["שם", "עיר", "סטטוס", "סוג לקוח", "תימה"] },
  { title: "עבודה", keys: ["תכולת העבודה", "הערות"] },
  { title: "חיוב", keys: ["תשלום חודשי", "תשלום חודשי 2", "הוצאה חודשית קו אינטרנט", "אמצעי תשלום", "שולם עד"] },
  { title: "התקנה", keys: ["תשתית", "תאריך התקנה", "מספר קו הוט/בזק", "מס' מסכים בבניין", "נתוני מודם/סים"] },
  { title: "חיבור", keys: ["IP/DNS", "User", "Pass", "מס מנוי", "סיסמא מודם", "סוג DVR", "Ip Dvr", "Ports", "User Dvr", "Pass Dvr"] },
];

function isCity(value: string) {
  return !/\d|שח|הרשא|ביטול|סכום|מסב|לחייב|חיייב|חן /.test(value);
}

function place(row: CrmRow) {
  if (TASKS.includes(row.board) && row.fields["סטטוס משימה"] === "נסגרה") return HISTORY;
  return row.board;
}

function moneyNumber(value: string | undefined) {
  const number = Number(String(value || "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(number) ? number : 0;
}

function moneyText(value: number) {
  return value.toLocaleString("he-IL", { maximumFractionDigits: 2 });
}

function fieldTotal(rows: CrmRow[], key: string) {
  const seen = new Set<string>();
  let total = 0;
  for (const row of rows) {
    const amount = moneyNumber(row.fields[key]);
    if (!amount) continue;
    const mark = `${row.name.trim()}|${amount}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    total += amount;
  }
  return total;
}

function statusPaint(value: string) {
  const text = value.trim();
  const known: Record<string, { bg: string; fg: string }> = {
    "פעיל": { bg: "#00e676", fg: "#053d16" },
    "בתהליך מעבר דירה": { bg: "#fbbf24", fg: "#78350f" },
    "בוצע הכל ממתין לאינטרנט": { bg: "#60a5fa", fg: "#1e3a8a" },
    "נשלח לנופר ממתין לניתוק": { bg: "#ea580c", fg: "#fff7ed" },
    "נשלח לנופר ממתינין לניתוק": { bg: "#ea580c", fg: "#fff7ed" },
    "בטיפול יובל": { bg: "#c084fc", fg: "#581c87" },
    "בטיפול נועם": { bg: "#818cf8", fg: "#312e81" },
    "חיוב חד פעמי": { bg: "#f59e0b", fg: "#78350f" },
    "לשלוח לנופר לניתוק": { bg: "#fb923c", fg: "#7c2d12" },
    "נשלח לשרה לניתוק": { bg: "#db2777", fg: "#fff1f2" },
    "סירוב אשראי": { bg: "#f87171", fg: "#7f1d1d" },
    "החזר מסב": { bg: "#dc2626", fg: "#fff" },
    "החזר מס\"ב": { bg: "#dc2626", fg: "#fff" },
    "להזמין קו": { bg: "#22d3ee", fg: "#164e63" },
    "בוצע": { bg: "#4ade80", fg: "#14532d" },
    "נשלח": { bg: "#38bdf8", fg: "#0c4a6e" },
    "פירוק וניתוק בוצעו": { bg: "#a8a29e", fg: "#292524" },
  };
  if (known[text]) return known[text];
  if (/סירוב/.test(text)) return { bg: "#f87171", fg: "#7f1d1d" };
  if (/החזר/.test(text)) return { bg: "#dc2626", fg: "#fff" };
  if (/פירוק/.test(text)) return { bg: "#a8a29e", fg: "#292524" };
  if (/ניתוק/.test(text)) return { bg: "#fb923c", fg: "#7c2d12" };
  if (/מעבר/.test(text)) return { bg: "#fbbf24", fg: "#78350f" };
  if (/אינטרנט/.test(text)) return { bg: "#60a5fa", fg: "#1e3a8a" };
  if (/יובל/.test(text)) return { bg: "#c084fc", fg: "#581c87" };
  if (/נועם/.test(text)) return { bg: "#818cf8", fg: "#312e81" };
  if (/חיוב/.test(text)) return { bg: "#f59e0b", fg: "#78350f" };
  if (/קו/.test(text)) return { bg: "#22d3ee", fg: "#164e63" };
  if (/בוצע|שולם/.test(text)) return { bg: "#4ade80", fg: "#14532d" };
  if (/נשלח/.test(text)) return { bg: "#38bdf8", fg: "#0c4a6e" };
  if (/פעיל/.test(text)) return { bg: "#00e676", fg: "#053d16" };
  const palette = [
    { bg: "#f9a8d4", fg: "#831843" },
    { bg: "#a7f3d0", fg: "#065f46" },
    { bg: "#fde68a", fg: "#854d0e" },
    { bg: "#c4b5fd", fg: "#4c1d95" },
  ];
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

function placeLabel(board: string) {
  if (board === "הזמנות חדשות-ומשימות") return "הזמנות";
  return BILLING_LABEL[board] || board;
}

function placePaint(board: string) {
  const paints: Record<string, { bg: string; fg: string }> = {
    "כתובות פעילות": { bg: "#e7f6ec", fg: "#157a3a" },
    "הזמנות חדשות-ומשימות": { bg: "#f8ead8", fg: "#9a4d08" },
    "משימות נירית": { bg: "#f3e6ea", fg: "#8a2340" },
    "משימות נועם": { bg: "#e7eef8", fg: "#1d4e89" },
    "משימות יובל": { bg: "#f1e8f8", fg: "#6b3fa0" },
    "היסטורית משימות": { bg: "#eeeae6", fg: "#6b625c" },
    "חיוב חד פעמי": { bg: "#fff1d6", fg: "#8a5a00" },
    "חיוב מס\"ב 16 לחודש": { bg: "#e5f4f4", fg: "#0f6e6e" },
    "הוראות קבע וועד": { bg: "#fde8ef", fg: "#9a3b5a" },
    "העברות בנקאיות חברות ניהול": { bg: "#e8eaf6", fg: "#3949ab" },
    "ארנון תשלומים": { bg: "#f8f0d8", fg: "#7a5b12" },
    "ניתוקים": { bg: "#fdecec", fg: "#b42318" },
    "ארכיון": { bg: "#eceff3", fg: "#3d4a5c" },
    "אשראי 10 לחודש": { bg: "#e7f0ff", fg: "#1d4e89" },
    "אשראי 16 לחודש": { bg: "#efe7ff", fg: "#5b3d8f" },
  };
  return paints[board] || { bg: "#f3eee8", fg: "#5a1f2b" };
}
const BILLING = ["חיוב מס\"ב 16 לחודש", "הוראות קבע וועד", "העברות בנקאיות חברות ניהול", "ארנון תשלומים", ...CREDIT_BOARDS];
const BILLING_LABEL: Record<string, string> = {
  "חיוב מס\"ב 16 לחודש": "מס\"ב 16",
  "הוראות קבע וועד": "הוראות קבע",
  "העברות בנקאיות חברות ניהול": "העברות בנקאיות",
  "ארנון תשלומים": "ארנון תשלומים",
  "אשראי 10 לחודש": "אשראי 10",
  "אשראי 16 לחודש": "אשראי 16",
};

const ADDRESS = new Set<string>([
  "משימות נירית",
  "משימות נועם",
  "משימות יובל",
  "הזמנות חדשות-ומשימות",
  "חיוב חד פעמי",
  "חיוב מס\"ב 16 לחודש",
  "ניתוקים",
  "כתובות פעילות",
  "ארכיון",
]);

function keysFor(board: string, fields: Record<string, string>) {
  const hidden = new Set(["חיוב חד פעמי", "מס' כתובות לתשלום", "לשונית מקור"]);
  const base = BOARD_FIELDS[board]?.length ? BOARD_FIELDS[board] : BOARD_FIELDS["משימות נירית"] || [];
  const extra = Object.keys(fields).filter((key) => key !== "Name" && !base.includes(key));
  return [...base, ...extra].filter((key) => !hidden.has(key));
}

function sections(keys: string[]) {
  const used = new Set<string>();
  const out = GROUPS.map((group) => {
    const picked = group.keys.filter((key) => key === "שם" || keys.includes(key));
    picked.forEach((key) => used.add(key));
    return { title: group.title, keys: picked };
  }).filter((group) => group.keys.length);
  const rest = keys.filter((key) => !used.has(key));
  if (rest.length) out.push({ title: "תשלומים", keys: rest });
  return out;
}

export function CrmApp({ rows, counts: initialCounts, choiceValues }: { rows: CrmRow[]; counts: Record<string, number>; choiceValues: Record<string, string[]> }) {
  const [cache, setCache] = useState<Record<string, CrmRow[]>>({ "משימות יובל": rows });
  const [counts, setCounts] = useState(initialCounts);
  const [board, setBoard] = useState<string>("משימות יובל");
  const [openMenu, setOpenMenu] = useState<"" | "tasks" | "billing">("tasks");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CrmRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [filterOn, setFilterOn] = useState(false);
  const [filterKey, setFilterKey] = useState("");
  const [filterPicked, setFilterPicked] = useState<string[]>([]);
  const [pickQuery, setPickQuery] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [shown, setShown] = useState(40);
  const [editing, setEditing] = useState<CrmRow | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [draftBoard, setDraftBoard] = useState("");
  const [busy, setBusy] = useState(false);
  const [niritOpen, setNiritOpen] = useState(false);
  const [niritMonth, setNiritMonth] = useState(() => payMonthChoices()[0] || "");
  const [niritText, setNiritText] = useState("");
  const [niritBusy, setNiritBusy] = useState(false);
  const [niritResult, setNiritResult] = useState<{ updated: { name: string; account: string; amount?: string }[]; already: { name: string; account: string; amount?: string }[]; pending: { name: string; account: string; amount?: string }[]; unknown: string[] } | null>(null);
  const [niritMode, setNiritMode] = useState<"pay" | "companies" | "users">("pay");
  const [companyText, setCompanyText] = useState("");
  const [companyMethod, setCompanyMethod] = useState("הכל");
  const [companyResult, setCompanyResult] = useState<{ rows: { name: string; amount: number; count: number; found: boolean }[]; total: number; method?: string } | null>(null);
  const [userText, setUserText] = useState("");
  const [userResult, setUserResult] = useState<{ found: { user: string; places: { name: string; board: string }[] }[]; missing: string[] } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBoard, setBulkBoard] = useState("");
  const [bulkFields, setBulkFields] = useState<Record<string, string>>({});
  const [bulkNote, setBulkNote] = useState("");
  const [choiceBase, setChoiceBase] = useState(choiceValues);
  const [addedChoices, setAddedChoices] = useState<Record<string, string[]>>({});
  const [dragId, setDragId] = useState(0);
  const [dragOrder, setDragOrder] = useState<number[] | null>(null);
  const dragRef = useRef<{ id: number; moved: boolean } | null>(null);
  const orderRef = useRef<number[]>([]);
  const skipClick = useRef(false);
  const holdTimer = useRef(0);
  const holdRef = useRef<{ id: number; x: number; y: number; ready: boolean } | null>(null);
  const stopListen = useRef<(() => void) | null>(null);

  const choices = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const key of CHOICE_FIELDS) {
      const values = new Set<string>([...(choiceBase[key] || []), ...(addedChoices[key] || [])]);
      if (key === "סטטוס") values.add("נשלח לשרה לניתוק");
      map[key] = Array.from(values).filter((value) => key !== "עיר" || isCity(value)).sort((a, b) => a.localeCompare(b, "he"));
    }
    return map;
  }, [choiceBase, addedChoices]);

  const items = cache[board] || [];
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = items.filter((row) => {
      if (!CREDIT_BOARDS.includes(board) && place(row) !== board) return false;
      if (filterKey && filterPicked.length) {
        const value = (filterKey === "שם" ? row.name : row.fields[filterKey] || "").trim();
        if (!filterPicked.includes(value)) return false;
      }
      if (!needle) return true;
      return `${row.name} ${Object.values(row.fields).join(" ")}`.toLowerCase().includes(needle);
    });
    if (sortBy) {
      const numeric = sortBy === "תשלום" || sortBy === "תשלום חודשי 2";
      return [...rows].sort((a, b) => {
        const value = (row: CrmRow) => sortBy === "כתובת" || sortBy === "שם" ? row.name : sortBy === "תשלום" ? (row.livePay || row.fields["תשלום חודשי"] || row.fields["סכום"] || row.fields["סכום אפריל"] || "") : (row.fields[sortBy] || "");
        const diff = numeric ? moneyNumber(value(a)) - moneyNumber(value(b)) : value(a).localeCompare(value(b), "he");
        return sortDir === "asc" ? diff : -diff;
      });
    }
    if (rows.some((row) => (row.sort || 0) > 0)) {
      return [...rows].sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
    }
    if (board === HISTORY) {
      return rows.sort((a, b) => (b.fields["תאריך סגירה"] || "").localeCompare(a.fields["תאריך סגירה"] || ""));
    }
    if (TASKS.includes(board)) {
      return rows.sort((a, b) => (b.fields["תאריך פתיחה"] || "").localeCompare(a.fields["תאריך פתיחה"] || ""));
    }
    if (board === "כתובות פעילות" || board === "ארכיון" || CREDIT_BOARDS.includes(board)) {
      return rows.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "") || b.id - a.id);
    }
    return rows;
  }, [items, board, query, filterKey, filterPicked, sortBy, sortDir]);

  const arranged = useMemo(() => {
    if (!dragOrder) return visible;
    const byId = new Map(visible.map((row) => [row.id, row]));
    const picked = dragOrder.map((id) => byId.get(id)).filter((row): row is CrmRow => Boolean(row));
    const rest = visible.filter((row) => !dragOrder.includes(row.id));
    return [...picked, ...rest];
  }, [visible, dragOrder]);

  function placeFinger(x: number, y: number) {
    if (y > window.innerHeight - 80) window.scrollBy(0, 18);
    else if (y < 110) window.scrollBy(0, -18);
    const drag = dragRef.current;
    if (!drag) return;
    const over = Number((document.elementFromPoint(x, y)?.closest("[data-row]") as HTMLElement | null)?.dataset.row || 0);
    if (!over || over === drag.id) return;
    const base = orderRef.current;
    const from = base.indexOf(drag.id);
    const to = base.indexOf(over);
    if (from < 0 || to < 0 || from === to) return;
    const next = base.slice();
    next.splice(from, 1);
    next.splice(to, 0, drag.id);
    drag.moved = true;
    orderRef.current = next;
    setDragOrder(next);
  }

  function finishDrag() {
    window.clearTimeout(holdTimer.current);
    stopListen.current?.();
    stopListen.current = null;
    const hold = holdRef.current;
    holdRef.current = null;
    if (!hold?.ready) return;
    skipClick.current = true;
    window.setTimeout(() => {
      skipClick.current = false;
    }, 500);
    const drag = dragRef.current;
    dragRef.current = null;
    setDragId(0);
    if (!drag?.moved) return;
    const ids = orderRef.current;
    setCache((current) => {
      const rows = current[board] || [];
      return {
        ...current,
        [board]: rows.map((row) => {
          const index = ids.indexOf(row.id);
          return index < 0 ? row : { ...row, sort: index + 1 };
        }),
      };
    });
    setDragOrder(null);
    fetch("/api/crm/clients", {
      method: "PUT",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).then((response) => {
      if (!response.ok) setNote("שמירת הסדר נכשלה");
    }).catch(() => setNote("שמירת הסדר נכשלה"));
  }

  function pressDown(event: React.PointerEvent<HTMLElement>, id: number) {
    if (query.trim() || filterPicked.length) return;
    const tag = (event.target as HTMLElement).tagName;
    if (tag === "SELECT" || tag === "OPTION" || tag === "INPUT" || tag === "TEXTAREA") return;
    stopListen.current?.();
    holdRef.current = { id, x: event.clientX, y: event.clientY, ready: false };
    const touch = event.pointerType === "touch";
    const point = (ev: Event) => {
      if ("touches" in ev) {
        const finger = (ev as TouchEvent).touches[0] || (ev as TouchEvent).changedTouches[0];
        return finger ? { x: finger.clientX, y: finger.clientY } : null;
      }
      const pointer = ev as PointerEvent;
      return { x: pointer.clientX, y: pointer.clientY };
    };
    const onMove = (ev: Event) => {
      const at = point(ev);
      if (!at) return;
      const hold = holdRef.current;
      if (hold && !hold.ready) {
        if (Math.abs(at.x - hold.x) > 18 || Math.abs(at.y - hold.y) > 18) {
          window.clearTimeout(holdTimer.current);
          holdRef.current = null;
          stopListen.current?.();
          stopListen.current = null;
        }
        return;
      }
      if (!dragRef.current) return;
      if (ev.cancelable) ev.preventDefault();
      placeFinger(at.x, at.y);
    };
    const onEnd = () => finishDrag();
    if (touch) {
      window.addEventListener("touchmove", onMove, { passive: false });
      window.addEventListener("touchend", onEnd);
      window.addEventListener("touchcancel", onEnd);
      stopListen.current = () => {
        window.removeEventListener("touchmove", onMove);
        window.removeEventListener("touchend", onEnd);
        window.removeEventListener("touchcancel", onEnd);
      };
    } else {
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      stopListen.current = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
      };
    }
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const hold = holdRef.current;
      if (!hold || hold.id !== id) return;
      hold.ready = true;
      orderRef.current = (dragOrder || visible.map((row) => row.id)).slice();
      dragRef.current = { id, moved: false };
      setDragId(id);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(15);
    }, 380);
  }

  function rowDrag(id: number) {
    if (query.trim() || filterPicked.length || CREDIT_BOARDS.includes(board)) return {};
    return {
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => pressDown(event, id),
      onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    };
  }

  function openRow(row: CrmRow) {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    open(row);
  }

  useEffect(() => {
    setFilterOn(false);
    setFilterKey("");
    setFilterPicked([]);
    setPickQuery("");
    setSortBy("");
    setDragOrder(null);
  }, [board]);

  useEffect(() => () => {
    window.clearTimeout(holdTimer.current);
    stopListen.current?.();
  }, []);

  useEffect(() => {
    if (cache[board]) return;
    let cancel = false;
    fetch(`/api/crm/clients?board=${encodeURIComponent(board)}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (cancel) return;
        if (!response.ok) {
          setNote("הטעינה נכשלה");
          setCache((current) => (current[board] ? current : { ...current, [board]: [] }));
          return;
        }
        setCache((current) => (current[board] ? current : { ...current, [board]: body.rows || [] }));
      })
      .catch(() => {
        if (!cancel) setNote("הטעינה נכשלה");
      });
    return () => {
      cancel = true;
    };
  }, [board]);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) {
      setHits(null);
      setSearching(false);
      return;
    }
    let cancel = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetch(`/api/crm/clients?q=${encodeURIComponent(needle)}`, { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json().catch(() => ({}));
          if (cancel) return;
          setSearching(false);
          if (!response.ok) {
            setNote("החיפוש נכשל");
            setHits([]);
            return;
          }
          setHits(body.rows || []);
        })
        .catch(() => {
          if (!cancel) {
            setSearching(false);
            setNote("החיפוש נכשל");
          }
        });
    }, 250);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [query]);


  async function refreshSearch() {
    const needle = query.trim();
    if (needle.length < 2) return;
    setSearching(true);
    try {
      const response = await fetch(`/api/crm/clients?q=${encodeURIComponent(needle)}`, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (response.ok) setHits(body.rows || []);
    } catch {
      setNote("החיפוש נכשל");
    }
    setSearching(false);
  }

  async function reloadBoard(boardName: string) {
    if (!boardName) return;
    try {
      const response = await fetch(`/api/crm/clients?board=${encodeURIComponent(boardName)}`, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (response.ok) setCache((current) => ({ ...current, [boardName]: body.rows || [] }));
    } catch {
      setNote("הטעינה נכשלה");
    }
  }

  async function reloadCounts() {
    try {
      const response = await fetch("/api/crm/clients?counts=1", { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (response.ok && body.counts) setCounts(body.counts);
    } catch {}
  }

  function applyHits(next: CrmRow | null, id: number) {
    setHits((current) => {
      if (!current) return current;
      if (!next) return current.filter((row) => row.id !== id);
      const needle = query.trim().toLowerCase();
      const text = `${next.name} ${Object.values(next.fields).join(" ")}`.toLowerCase();
      const keep = needle.length < 2 || text.includes(needle);
      const rest = current.filter((row) => row.id !== next.id);
      return keep ? [next, ...rest] : rest;
    });
  }

  async function refreshNow() {
    setNote("");
    await Promise.all([reloadBoard(board), reloadCounts(), refreshSearch()]);
  }

  function remember(next: CrmRow, previous?: CrmRow) {
    const from = previous ? place(previous) : "";
    const to = place(next);
    setCache((current) => {
      const copy = { ...current };
      if (from && from !== to && copy[from]) copy[from] = copy[from].filter((row) => row.id !== next.id);
      if (copy[to]) copy[to] = [next, ...copy[to].filter((row) => row.id !== next.id)];
      return copy;
    });
    setCounts((current) => {
      if (!previous) return { ...current, [to]: (current[to] || 0) + 1 };
      if (from === to) return current;
      return { ...current, [from]: Math.max(0, (current[from] || 0) - 1), [to]: (current[to] || 0) + 1 };
    });
    applyHits(next, next.id);
  }

  function open(row: CrmRow) {
    setEditing(row);
    setDraft({ ...row.fields, Name: row.name });
    setDraftBoard(row.board);
    setConfirmingDelete(false);
    setNote("");
  }

  function create() {
    const task = TASKS.includes(board) || openMenu === "tasks";
    const target = task ? (TASKS.includes(board) ? board : TASKS[0]) : board;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
    setEditing({ id: 0, board: target, name: "", fields: {} });
    setDraft(task ? { Name: "", "תאריך פתיחה": today } : { Name: "" });
    setDraftBoard(target);
    setConfirmingDelete(false);
    setNote("");
  }

  async function save() {
    if (!editing) return;
    const name = (draft.Name || "").trim();
    if (!name) {
      setNote("צריך שם");
      return;
    }
    setBusy(true);
    setNote("");
    const task = TASKS.includes(draftBoard) || draftBoard === HISTORY;
    const fields = task
      ? {
          ...(editing.fields || {}),
          Name: name,
          "עיר": draft["עיר"] || "",
          "תכולת העבודה": draft["תכולת העבודה"] || "",
          "הערות": draft["הערות"] || "",
          "תאריך פתיחה": draft["תאריך פתיחה"] || "",
          "סטטוס משימה": draft["סטטוס משימה"] || "",
          "תאריך סגירה": draft["תאריך סגירה"] || "",
          "נסגר על ידי": draft["נסגר על ידי"] || "",
        }
      : { ...draft, Name: name };
    const payload = { name, board: draftBoard, fields };
    const response = await fetch(editing.id ? `/api/crm/clients/${editing.id}` : "/api/crm/clients", {
      method: editing.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(payload),
    });
    setBusy(false);
    if (!response.ok) {
      setNote("השמירה נכשלה");
      return;
    }
    const body = await response.json().catch(() => ({}));
    const next: CrmRow = { id: editing.id || body.id, board: draftBoard, name, createdAt: editing.createdAt || new Date().toISOString(), fields: payload.fields };
    remember(next, editing.id ? editing : undefined);
    const touched = Array.from(new Set([draftBoard, editing.board, CREDIT_BOARDS.includes(board) ? board : ""].filter((item): item is string => Boolean(item))));
    await Promise.all([...touched.map((name) => reloadBoard(name)), reloadCounts(), refreshSearch()]);
    setEditing(null);
    if (draftBoard !== board && !CREDIT_BOARDS.includes(board)) setBoard(draftBoard);
  }

  async function archive() {
    if (!editing?.id) return;
    const name = (draft.Name || "").trim();
    if (!name) {
      setNote("צריך שם");
      return;
    }
    const back = editing.board === "ארכיון";
    const target = back ? (editing.fields["לשונית מקור"] || "כתובות פעילות") : "ארכיון";
    const fields = { ...draft, Name: name, "לשונית מקור": back ? "" : editing.board };
    setBusy(true);
    setNote("");
    const response = await fetch(`/api/crm/clients/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ name, board: target, fields }),
    });
    setBusy(false);
    if (!response.ok) {
      setNote(back ? "ההחזרה נכשלה" : "ההעברה לארכיון נכשלה");
      return;
    }
    const next: CrmRow = { id: editing.id, board: target, name, createdAt: editing.createdAt, fields };
    remember(next, editing);
    await Promise.all([reloadBoard(target), reloadBoard(editing.board), reloadCounts(), refreshSearch()]);
    setEditing(null);
    setBoard(target);
    setOpenMenu("");
    setNote(back ? "הכתובת הוחזרה" : "הכתובת עברה לארכיון");
  }

  async function closeTask() {
    if (!editing?.id) return;
    const name = (draft.Name || "").trim();
    if (!name) {
      setNote("צריך שם");
      return;
    }
    const who = draftBoard.replace("משימות ", "");
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
    const fields = {
      ...(editing.fields || {}),
      Name: name,
      "עיר": draft["עיר"] || "",
      "תכולת העבודה": draft["תכולת העבודה"] || "",
      "הערות": draft["הערות"] || "",
      "תאריך פתיחה": draft["תאריך פתיחה"] || "",
      "סטטוס משימה": "נסגרה",
      "תאריך סגירה": today,
      "נסגר על ידי": who,
    };
    setBusy(true);
    setNote("");
    const saved = await fetch(`/api/crm/clients/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ name, board: HISTORY, fields }),
    });
    if (!saved.ok) {
      setBusy(false);
      setNote("הסגירה נכשלה");
      return;
    }
    setBusy(false);
    const next: CrmRow = { id: editing.id, board: HISTORY, name, createdAt: editing.createdAt, fields };
    remember(next, editing);
    await Promise.all([reloadBoard(HISTORY), reloadBoard(editing.board), reloadCounts(), refreshSearch()]);
    setEditing(null);
    setBoard(HISTORY);
    setOpenMenu("tasks");
    setNote("המשימה עברה להיסטוריה");
  }

  async function remove() {
    if (!editing?.id) return;
    setBusy(true);
    setConfirmingDelete(false);
    const response = await fetch(`/api/crm/clients/${editing.id}`, { method: "DELETE", cache: "no-store" });
    setBusy(false);
    if (!response.ok) {
      setNote("המחיקה נכשלה");
      return;
    }
    const removed = place(editing);
    setCache((current) => {
      if (!current[removed]) return current;
      return { ...current, [removed]: current[removed].filter((row) => row.id !== editing.id) };
    });
    setCounts((current) => ({ ...current, [removed]: Math.max(0, (current[removed] || 0) - 1) }));
    applyHits(null, editing.id);
    await Promise.all([reloadBoard(removed), reloadCounts(), refreshSearch()]);
    setEditing(null);
  }

  async function setPay(row: CrmRow, month: string, value: string) {
    const fields = { ...(row.fields || {}), [month]: value };
    const key = place(row);
    setCache((current) => {
      if (!current[key]) return current;
      return { ...current, [key]: current[key].map((item) => (item.id === row.id ? { ...item, fields } : item)) };
    });
    applyHits({ ...row, fields }, row.id);
    const response = await fetch(`/api/crm/clients/${row.id}`, {
      method: "PATCH",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: row.name, board: row.board, fields }),
    });
    if (!response.ok) setNote("עדכון התשלום נכשל");
    else await Promise.all([reloadBoard(key), refreshSearch()]);
  }

  const formKeys = editing ? keysFor(draftBoard, draft) : [];
  const taskMode = TASKS.includes(board) || openMenu === "tasks";
  const editingTask = Boolean(editing && (TASKS.includes(draftBoard) || draftBoard === HISTORY));
  const newLabel = taskMode ? "משימה חדשה" : ADDRESS.has(board) ? "כתובת חדשה" : "לקוח חדש";
  const payMonths = recentPayMonths();
  const filterKeys = useMemo(() => {
    const found = new Set<string>();
    for (const row of items) {
      if (place(row) !== board) continue;
      if (row.name.trim()) found.add("שם");
      for (const [key, value] of Object.entries(row.fields)) {
        if (key === "Name" || !String(value || "").trim() || /pass|סיסמ/i.test(key)) continue;
        found.add(key);
      }
    }
    const first = ["שם", "עיר", "סטטוס", "סוג לקוח", "אמצעי תשלום", "תימה", "תשתית", "הערות", "תשלום חודשי"];
    return [...first.filter((key) => found.has(key)), ...Array.from(found).filter((key) => !first.includes(key)).sort((a, b) => a.localeCompare(b, "he"))];
  }, [items, board]);
  const filterValues = useMemo(() => {
    if (!filterKey) return [];
    const values = new Set<string>();
    for (const row of items) {
      if (place(row) !== board) continue;
      const value = (filterKey === "שם" ? row.name : row.fields[filterKey] || "").trim();
      if (value) values.add(value);
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b, "he"));
  }, [items, board, filterKey]);

  function toggleSort(key: string) {
    if (sortBy !== key) {
      setSortBy(key);
      setSortDir("asc");
      return;
    }
    if (sortDir === "asc") setSortDir("desc");
    else setSortBy("");
  }

  function col(label: string, key = label) {
    const on = sortBy === key;
    return (
      <button type="button" className={on ? "crm-sort on" : "crm-sort"} onClick={() => toggleSort(key)}>
        {label}{on ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
      </button>
    );
  }

  function downloadFiltered() {
    const book = crmListFile(filterPicked.join(" ") || board, visible.map((row) => ({ id: row.id, board: row.board, name: row.name, fields: row.fields })));
    const blob = new Blob([book.xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safe = `${filterKey}-${filterPicked.join(" ")}`.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60);
    link.href = url;
    link.download = `${safe || "crm"}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function runNirit() {
    setNiritBusy(true);
    setNiritResult(null);
    setNote("");
    try {
      const response = await fetch("/api/crm/nirit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ month: niritMonth, accounts: niritText }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote(body.error === "empty" ? "לא נמצאו מספרי חשבון" : "הבוט נכשל");
        return;
      }
      setNiritResult(body);
      await reloadBoard("הוראות קבע וועד");
    } catch {
      setNote("הבוט נכשל");
    } finally {
      setNiritBusy(false);
    }
  }

  async function runCompanies() {
    setNiritBusy(true);
    setCompanyResult(null);
    setNote("");
    try {
      const response = await fetch("/api/crm/nirit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ mode: "companies", names: companyText, method: companyMethod }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote(body.error === "empty" ? "לא נמצאו שמות חברות" : "הבוט נכשל");
        return;
      }
      setCompanyResult(body);
    } catch {
      setNote("הבוט נכשל");
    } finally {
      setNiritBusy(false);
    }
  }

  async function runUsers() {
    setNiritBusy(true);
    setUserResult(null);
    setNote("");
    try {
      const response = await fetch("/api/crm/nirit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ mode: "users", users: userText }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote(body.error === "empty" ? "לא נמצאו משתמשים ברשימה" : "הבוט נכשל");
        return;
      }
      setUserResult(body);
    } catch {
      setNote("הבוט נכשל");
    } finally {
      setNiritBusy(false);
    }
  }

  function toggleSelected(id: number) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function tick(id: number) {
    return (
      <input
        className="crm-tick"
        type="checkbox"
        checked={selected.includes(id)}
        aria-label="בחירה"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onChange={() => toggleSelected(id)}
      />
    );
  }

  async function applyBulk() {
    const fields = Object.fromEntries(Object.entries(bulkFields).filter(([, value]) => value.trim()));
    if (!bulkBoard && !Object.keys(fields).length) {
      setBulkNote("בחר לשונית או לפחות שינוי אחד");
      return;
    }
    setBusy(true);
    setBulkNote("");
    const known = [...Object.values(cache).flat(), ...(hits || [])];
    const touched = new Set<string>();
    for (const id of selected) {
      const row = known.find((item) => item.id === id);
      if (row) touched.add(place(row));
    }
    if (bulkBoard) touched.add(bulkBoard);
    try {
      const response = await fetch("/api/crm/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ ids: selected, board: bulkBoard, fields }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setBulkNote("הפעולה נכשלה");
        return;
      }
      await Promise.all([...touched].map((name) => reloadBoard(name)).concat(reloadCounts(), refreshSearch()));
      setSelected([]);
      setBulkOpen(false);
      setBulkBoard("");
      setBulkFields({});
      setNote(`עודכנו ${body.count || selected.length} רשומות`);
    } catch {
      setBulkNote("הפעולה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (!selected.length) return;
    setBusy(true);
    const known = [...Object.values(cache).flat(), ...(hits || [])];
    const touched = new Set<string>([board]);
    for (const id of selected) {
      const row = known.find((item) => item.id === id);
      if (row) touched.add(place(row));
    }
    try {
      const response = await fetch("/api/crm/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ ids: selected, remove: true }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote("המחיקה נכשלה");
        return;
      }
      await Promise.all([...touched].map((name) => reloadBoard(name)).concat(reloadCounts(), refreshSearch()));
      setSelected([]);
      setNote(`נמחקו ${body.count || selected.length} רשומות`);
    } catch {
      setNote("המחיקה נכשלה");
    } finally {
      setConfirmingBulk(false);
      setBusy(false);
    }
  }

  async function duplicateSelected() {
    if (!selected.length) return;
    setBusy(true);
    const known = [...Object.values(cache).flat(), ...(hits || [])];
    const touched = new Set<string>();
    for (const id of selected) {
      const row = known.find((item) => item.id === id);
      if (row) touched.add(place(row));
    }
    try {
      const response = await fetch("/api/crm/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ ids: selected, clone: true }),
      });
      if (!response.ok) return;
      await Promise.all([...touched].map((name) => reloadBoard(name)).concat(reloadCounts(), refreshSearch()));
      setSelected([]);
    } finally {
      setBusy(false);
    }
  }

  function replaceClientType(from: string, to: string) {
    const patch = (row: CrmRow) => row.fields["סוג לקוח"] === from ? { ...row, fields: { ...row.fields, "סוג לקוח": to } } : row;
    setCache((current) => Object.fromEntries(Object.entries(current).map(([name, rows]) => [name, rows.map(patch)])));
    setHits((current) => current?.map(patch) || current);
    setDraft((current) => current["סוג לקוח"] === from ? { ...current, "סוג לקוח": to } : current);
  }

  async function renameClientType(from: string, to: string) {
    const next = to.trim();
    if (!next || next === from) return;
    const response = await fetch("/api/crm/choices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ from, to: next }),
    });
    if (!response.ok) throw new Error("failed");
    setChoiceBase((current) => ({
      ...current,
      "סוג לקוח": Array.from(new Set((current["סוג לקוח"] || []).map((value) => value === from ? next : value))),
    }));
    setAddedChoices((current) => ({
      ...current,
      "סוג לקוח": (current["סוג לקוח"] || []).map((value) => value === from ? next : value),
    }));
    replaceClientType(from, next);
  }

  async function removeClientType(from: string) {
    const response = await fetch("/api/crm/choices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ from, remove: true }),
    });
    if (!response.ok) throw new Error("failed");
    setChoiceBase((current) => ({
      ...current,
      "סוג לקוח": (current["סוג לקוח"] || []).filter((value) => value !== from),
    }));
    setAddedChoices((current) => ({
      ...current,
      "סוג לקוח": (current["סוג לקוח"] || []).filter((value) => value !== from),
    }));
    replaceClientType(from, "");
  }

  return (
    <div className={selected.length ? "crm-app has-bulk" : "crm-app"} dir="rtl">
      <header className="crm-top">
        <div className="crm-top-row">
          <h1>CRM</h1>
          <a className="crm-nav" href="/admin">לניהול המסכים</a>
        </div>
        <div className="crm-tools">
          <input
            className="crm-search"
            value={query}
            placeholder="חיפוש בכל ה-CRM"
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(40);
            }}
          />
          <button type="button" className={filterOn || filterPicked.length ? "crm-backup on" : "crm-backup"} onClick={() => setFilterOn((open) => !open)}>מסנן</button>
        </div>
        <div className="crm-actions">
          <button type="button" className="crm-backup" onClick={refreshNow}>רענון</button>
          <a className="crm-backup" href="/api/crm/export">גיבוי לאקסל</a>
          <button type="button" className="crm-new" onClick={create}>{newLabel}</button>
          <button type="button" className="crm-backup" onClick={() => { setNiritOpen(true); setNiritResult(null); }}>בוט נירית</button>
          {filterPicked.length ? (
            <button type="button" className="crm-backup" onClick={downloadFiltered}>הורדה לאקסל ({visible.length})</button>
          ) : null}
        </div>
        {filterOn ? (
          <div className="crm-filter-panel">
            <select
              value={filterKey}
              onChange={(event) => {
                setFilterKey(event.target.value);
                setFilterPicked([]);
                setPickQuery("");
                setShown(40);
              }}
            >
              <option value="">בחירת משתנה</option>
              {filterKeys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
            {filterKey ? (
              <>
                <input className="crm-pick-search" value={pickQuery} placeholder="חיפוש ערך, אפשר לבחור כמה" onChange={(event) => setPickQuery(event.target.value)} />
                <div className="crm-picks">
                  {filterValues
                    .filter((value) => !pickQuery.trim() || value.includes(pickQuery.trim()) || filterPicked.includes(value))
                    .filter((value, index, list) => filterPicked.includes(value) || list.filter((item) => !filterPicked.includes(item)).indexOf(value) < 48)
                    .map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={filterPicked.includes(value) ? "crm-pick on" : "crm-pick"}
                      onClick={() => {
                        setFilterPicked((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
                        setShown(40);
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </header>
      <div className="board-row">
        <button type="button" className={board === "כתובות פעילות" ? "board-chip on" : "board-chip"} onClick={() => { setBoard("כתובות פעילות"); setOpenMenu(""); setShown(40); }}>
          כתובות פעילות <b>{counts["כתובות פעילות"] || 0}</b>
        </button>
        <button type="button" className={openMenu === "tasks" || TASKS.includes(board) || board === HISTORY ? "board-chip on" : "board-chip"} onClick={() => { setShown(40); if (openMenu === "tasks") { setOpenMenu(""); return; } setOpenMenu("tasks"); if (!TASKS.includes(board) && board !== HISTORY) setBoard("משימות יובל"); }}>
          משימות <b>{TASKS.reduce((sum, name) => sum + (counts[name] || 0), 0)}</b>
        </button>
        <button type="button" className={board === "הזמנות חדשות-ומשימות" ? "board-chip on" : "board-chip"} onClick={() => { setBoard("הזמנות חדשות-ומשימות"); setOpenMenu(""); setShown(40); }}>
          הזמנות <b>{counts["הזמנות חדשות-ומשימות"] || 0}</b>
        </button>
        <button type="button" className={board === "חיוב חד פעמי" ? "board-chip on" : "board-chip"} onClick={() => { setBoard("חיוב חד פעמי"); setOpenMenu(""); setShown(40); }}>
          חיוב חד פעמי <b>{counts["חיוב חד פעמי"] || 0}</b>
        </button>
        <button type="button" className={openMenu === "billing" || BILLING.includes(board) ? "board-chip on" : "board-chip"} onClick={() => { setShown(40); if (openMenu === "billing") { setOpenMenu(""); return; } setOpenMenu("billing"); if (!BILLING.includes(board)) setBoard(BILLING[0]); }}>
          גבייה <b>{BILLING.reduce((sum, item) => sum + (counts[item] || 0), 0)}</b>
        </button>
        <button type="button" className={board === "ניתוקים" ? "board-chip on" : "board-chip"} onClick={() => { setBoard("ניתוקים"); setOpenMenu(""); setShown(40); }}>
          ניתוקים <b>{counts["ניתוקים"] || 0}</b>
        </button>
        <button type="button" className={board === "ארכיון" ? "board-chip on" : "board-chip"} onClick={() => { setBoard("ארכיון"); setOpenMenu(""); setShown(40); }}>
          ארכיון <b>{counts["ארכיון"] || 0}</b>
        </button>
      </div>
      {openMenu === "tasks" ? (
        <div className="crm-subnav">
          <strong>משימות</strong>
          {TASKS.map((name) => (
            <button key={name} type="button" className={name === board ? "board-chip on" : "board-chip"} onClick={() => { setBoard(name); setShown(40); }}>
              {name.replace("משימות ", "")} <b>{counts[name] || 0}</b>
            </button>
          ))}
          <button type="button" className={board === HISTORY ? "board-chip on" : "board-chip"} onClick={() => { setBoard(HISTORY); setShown(40); }}>
            היסטוריה <b>{counts[HISTORY] || 0}</b>
          </button>
        </div>
      ) : null}
      {openMenu === "billing" ? (
        <div className="crm-subnav">
          <strong>גבייה</strong>
          {BILLING.map((name) => (
            <button key={name} type="button" className={name === board ? "board-chip on" : "board-chip"} onClick={() => { setBoard(name); setShown(40); }}>
              {BILLING_LABEL[name]} <b>{counts[name] || 0}</b>
            </button>
          ))}
        </div>
      ) : null}
      {hits ? (
        <div className="crm-section-title">
          <h2>תוצאות חיפוש</h2>
          <b>{hits.length}</b>
        </div>
      ) : null}
      {hits ? (
        <>
          <div className="crm-list">
            <div className="crm-head active">
              <span>כתובת</span>
              <span>עיר</span>
              <span>סוג לקוח</span>
              <span>הערות</span>
              <span>אמצעי תשלום</span>
              <span>תשלום</span>
              <span>סטטוס</span>
            </div>
            {searching ? <p className="crm-empty">מחפש...</p> : null}
            {!searching && !hits.length ? <p className="crm-empty">לא נמצא בכל ה-CRM</p> : null}
            {hits.map((row) => {
              const city = row.fields["עיר"];
              const kind = row.fields["סוג לקוח"];
              const status = row.fields["סטטוס"];
              const monthly = (row.fields["תשלום חודשי"] || "").trim();
              const monthly2 = (row.fields["תשלום חודשי 2"] || "").trim();
              const extra = row.fields["הערות"] || row.fields["תכולת העבודה"];
              const method = row.fields["אמצעי תשלום"] || "";
              const pay = [monthly ? `₪ ${monthly}` : "", monthly2 ? `₪ ${monthly2}` : ""].filter(Boolean).join(" · ");
              const where = place(row);
              const paint = placePaint(where);
              return (
                <div key={row.id} role="button" tabIndex={0} className="crm-line active" onClick={() => open(row)}>
                  <strong className="crm-name">
                    {row.name}
                    {tick(row.id)}
                    <small style={{ color: paint.fg, background: paint.bg }}>{`מופיע ב${placeLabel(where)}`}</small>
                  </strong>
                  <span>{city}</span>
                  <span>{kind}</span>
                  <span className="crm-note-line">{extra}</span>
                  <span>{method}</span>
                  <span className="crm-pay">{pay}</span>
                  {status ? <i className="crm-pill" style={{ background: statusPaint(status).bg, color: statusPaint(status).fg }}>{status}</i> : <span />}
                </div>
              );
            })}
          </div>
          {hits.length ? (
            <div className="crm-hit-sum">
              <strong>סיכום</strong>
              <span>₪ {moneyText(fieldTotal(hits, "תשלום חודשי") + fieldTotal(hits, "תשלום חודשי 2"))}</span>
            </div>
          ) : null}
        </>
      ) : (
      <div className="crm-list">
        {board === HISTORY ? (
          <div className="crm-head task">
            {col("שם")}
            {col("עיר")}
            {col("תכולת עבודה", "תכולת העבודה")}
            {col("נסגר על ידי")}
            {col("תאריך סגירה")}
          </div>
        ) : taskMode && TASKS.includes(board) ? (
          <div className="crm-head task">
            {col("שם")}
            {col("עיר")}
            {col("תכולת עבודה", "תכולת העבודה")}
            {col("הערות")}
            {col("תאריך פתיחה")}
          </div>
        ) : board === "הוראות קבע וועד" ? (
          <div className="crm-head bank">
            {col("כתובת")}
            {col("הערות")}
            {col("מס חשבון", "מס חשבון בנק")}
            {payMonths.map((month) => <span key={month}>{month}</span>)}
          </div>
        ) : board === "כתובות פעילות" || board === "ארכיון" || CREDIT_BOARDS.includes(board) ? (
          <div className="crm-head active">
            {col("כתובת")}
            {col("עיר")}
            {col("סוג לקוח")}
            {col("הערות")}
            {col("אמצעי תשלום")}
            {col("תשלום")}
            {col("סטטוס")}
          </div>
        ) : (
          <div className="crm-head">
            {col("כתובת")}
            {col("עיר")}
            {col("סוג לקוח")}
            {col("הערות")}
            {col(board === "חיוב מס\"ב 16 לחודש" ? "תשלום 2" : "תשלום", board === "חיוב מס\"ב 16 לחודש" ? "תשלום חודשי 2" : "תשלום")}
            {col("סטטוס")}
          </div>
        )}
        {!cache[board] ? <p className="crm-empty">טוען...</p> : null}
        {cache[board] ? arranged.slice(0, shown).map((row) => {
          if (place(row) === HISTORY) {
            return (
              <div key={row.id} role="button" tabIndex={0} data-row={row.id} className={dragId === row.id ? "crm-line task dragging" : "crm-line task"} {...rowDrag(row.id)} onClick={() => openRow(row)}>
                <strong className="crm-name">{row.name}{tick(row.id)}</strong>
                <span>{row.fields["עיר"]}</span>
                <span className="crm-note-line">{row.fields["תכולת העבודה"]}</span>
                <span>{row.fields["נסגר על ידי"]}</span>
                <span>{row.fields["תאריך סגירה"]}</span>
              </div>
            );
          }
          if (TASKS.includes(row.board)) {
            return (
              <div key={row.id} role="button" tabIndex={0} data-row={row.id} className={dragId === row.id ? "crm-line task dragging" : "crm-line task"} {...rowDrag(row.id)} onClick={() => openRow(row)}>
                <strong className="crm-name">{row.name}{tick(row.id)}</strong>
                <span>{row.fields["עיר"]}</span>
                <span className="crm-note-line">{row.fields["תכולת העבודה"]}</span>
                <span className="crm-note-line">{row.fields["הערות"]}</span>
                <span>
                  {row.fields["תאריך פתיחה"]}
                  {row.fields["סטטוס משימה"] === "נסגרה" ? <i className="crm-pill ok">נסגרה</i> : null}
                </span>
              </div>
            );
          }
          const city = row.fields["עיר"];
          const kind = row.fields["סוג לקוח"];
          const status = row.fields["סטטוס"];
          const pay = board === "חיוב מס\"ב 16 לחודש" ? (row.fields["תשלום חודשי 2"] || "") : (row.livePay || row.fields["תשלום חודשי"] || row.fields["סכום"] || row.fields["סכום אפריל"]);
          const extra = row.fields["הערות"] || row.fields["תכולת העבודה"];
          const account = row.fields["מס חשבון בנק"] || row.fields["מספר חשבון"] || "";
          const method = row.fields["אמצעי תשלום"] || "";
          const standing = row.board === "הוראות קבע וועד";
          if (standing) {
            return (
              <div key={row.id} data-row={row.id} className={dragId === row.id ? "crm-line bank dragging" : "crm-line bank"} {...rowDrag(row.id)} onClick={() => openRow(row)}>
                <strong className="crm-name">{row.name}{tick(row.id)}</strong>
                <span className="crm-note-line">{extra}</span>
                <span>{account}</span>
                {payMonths.map((month) => {
                  const paid = isPaid(row.fields[month] || "");
                  return (
                    <select
                      key={month}
                      className={paid ? "crm-pay-choice ok" : "crm-pay-choice bad"}
                      value={paid ? PAID : UNPAID}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => {
                        event.stopPropagation();
                        setPay(row, month, event.target.value);
                      }}
                    >
                      <option value={PAID}>שולם</option>
                      <option value={UNPAID}>לא שולם</option>
                    </select>
                  );
                })}
              </div>
            );
          }
          return (
            <div key={row.id} role="button" tabIndex={0} data-row={row.id} className={`${row.board === "כתובות פעילות" || row.board === "ארכיון" || CREDIT_BOARDS.includes(board) ? "crm-line active" : "crm-line"}${dragId === row.id ? " dragging" : ""}`} {...rowDrag(row.id)} onClick={() => openRow(row)}>
              <strong className="crm-name">{row.name}{tick(row.id)}</strong>
              <span>{city}</span>
              <span>{kind}</span>
              <span className="crm-note-line">{extra}</span>
              {row.board === "כתובות פעילות" || row.board === "ארכיון" || CREDIT_BOARDS.includes(board) ? <span>{method}</span> : null}
              <span className="crm-pay">{pay ? `₪ ${pay}` : ""}</span>
              {status ? <i className="crm-pill" style={{ background: statusPaint(status).bg, color: statusPaint(status).fg }}>{status}</i> : <span />}
            </div>
          );
        }) : null}
        {cache[board] && !visible.length ? <p className="crm-empty">אין רשומות בלשונית הזו</p> : null}
      </div>
      )}
      {!hits && board === "חיוב מס\"ב 16 לחודש" && visible.length ? (
        <div className="crm-hit-sum">
          <strong>סה״כ תשלום</strong>
          <span>₪ {moneyText(visible.reduce((sum, row) => sum + moneyNumber(row.fields["תשלום חודשי 2"]), 0))}</span>
        </div>
      ) : !hits && filterPicked.length && visible.length ? (
        <div className="crm-hit-sum">
          <strong>סה״כ תשלום</strong>
          <span>₪ {moneyText(visible.reduce((sum, row) => sum + moneyNumber(row.livePay || row.fields["תשלום חודשי"] || row.fields["סכום"] || row.fields["סכום אפריל"]), 0))}</span>
        </div>
      ) : null}
      {!hits && shown < visible.length && (
        <button type="button" className="crm-more" onClick={() => setShown((count) => count + 40)}>
          עוד {Math.min(40, visible.length - shown)}
        </button>
      )}
      {selected.length && !editing ? (
        <div className="crm-bulk">
          <b>נבחרו {selected.length}</b>
          <button type="button" onClick={() => setSelected(hits ? hits.map((row) => row.id) : arranged.slice(0, shown).map((row) => row.id))}>בחר מוצגים</button>
          <button type="button" onClick={() => { setBulkOpen(true); setBulkNote(""); }}>שינוי / העברה</button>
          <button type="button" disabled={busy} onClick={() => void duplicateSelected()}>{busy ? "משכפל" : "שכפול"}</button>
          <button type="button" className="danger" disabled={busy} onClick={() => setConfirmingBulk(true)}>מחיקה</button>
          <button type="button" className="light" onClick={() => setSelected([])}>נקה</button>
        </div>
      ) : null}
      {bulkOpen ? (
        <div className="crm-bulk-panel" onClick={() => setBulkOpen(false)}>
          <div className="crm-bulk-card" onClick={(event) => event.stopPropagation()}>
            <h3>פעולה על {selected.length} רשומות</h3>
            <p>רק מה שממלאים מתעדכן. שדה ריק לא נמחק.</p>
            <label>
              העברה ללשונית
              <select value={bulkBoard} onChange={(event) => setBulkBoard(event.target.value)}>
                <option value="">בלי העברה</option>
                {BOARDS.map((name) => <option key={name} value={name}>{placeLabel(name)}</option>)}
              </select>
            </label>
            {CHOICE_FIELDS.map((key) => (
              <label key={key}>
                {key}
                <select value={bulkFields[key] || ""} onChange={(event) => setBulkFields((current) => ({ ...current, [key]: event.target.value }))}>
                  <option value="">בלי שינוי</option>
                  {(choices[key] || []).map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            ))}
            <label>
              תשלום חודשי
              <input value={bulkFields["תשלום חודשי"] || ""} onChange={(event) => setBulkFields((current) => ({ ...current, "תשלום חודשי": event.target.value }))} placeholder="בלי שינוי" />
            </label>
            <label>
              הערות
              <input value={bulkFields["הערות"] || ""} onChange={(event) => setBulkFields((current) => ({ ...current, "הערות": event.target.value }))} placeholder="בלי שינוי" />
            </label>
            {bulkNote ? <p>{bulkNote}</p> : null}
            <div className="crm-bulk-actions">
              <button type="button" className="stop" onClick={() => setBulkOpen(false)}>ביטול</button>
              <button type="button" className="go" disabled={busy} onClick={() => void applyBulk()}>{busy ? "מעדכן" : "בצע"}</button>
            </div>
          </div>
        </div>
      ) : null}
      {editing && (
        <div className="crm-editor">
          <div className="crm-editor-body">
          {editingTask ? (
            <div className="crm-group" data-tone="עבודה">
              {draftBoard === HISTORY ? (
                <>
                  <label className="crm-field">
                    נסגר על ידי
                    <input value={draft["נסגר על ידי"] || ""} readOnly />
                  </label>
                  <label className="crm-field">
                    תאריך סגירה
                    <input value={draft["תאריך סגירה"] || ""} readOnly />
                  </label>
                </>
              ) : (
                <label className="crm-field">
                  שייך ל
                  <select value={draftBoard} onChange={(event) => setDraftBoard(event.target.value)}>
                    {TASKS.map((name) => <option key={name} value={name}>{name.replace("משימות ", "")}</option>)}
                  </select>
                </label>
              )}
              <label className="crm-field">
                שם
                <input value={draft.Name || ""} onChange={(event) => setDraft({ ...draft, Name: event.target.value })} />
              </label>
              <label className="crm-field">
                עיר
                <input value={draft["עיר"] || ""} onChange={(event) => setDraft({ ...draft, "עיר": event.target.value })} />
              </label>
              <label className="crm-field">
                תכולת העבודה
                <textarea value={draft["תכולת העבודה"] || ""} onChange={(event) => setDraft({ ...draft, "תכולת העבודה": event.target.value })} />
              </label>
              <label className="crm-field">
                הערות
                <textarea value={draft["הערות"] || ""} onChange={(event) => setDraft({ ...draft, "הערות": event.target.value })} />
              </label>
              <label className="crm-field">
                תאריך פתיחה
                <input type="date" value={draft["תאריך פתיחה"] || ""} onChange={(event) => setDraft({ ...draft, "תאריך פתיחה": event.target.value })} />
              </label>
              <p className="crm-hint">אפשר למלא רק מה שצריך. המשימה לא מקושרת לכתובות ולשאר הלשוניות.</p>
              {editing.id && TASKS.includes(draftBoard) ? (
                <button type="button" className="crm-close-task" onClick={closeTask} disabled={busy}>
                  סגירת משימה
                </button>
              ) : null}
            </div>
          ) : (
          <>
          <label className="crm-field">
            לשונית
            <select className="crm-board-pick" value={draftBoard} onChange={(event) => setDraftBoard(event.target.value)}>
              {BOARDS.filter((name) => !TASKS.includes(name)).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          {sections(formKeys).map((group) => (
            <details key={group.title} open={group.title !== "חיבור"} className="crm-group" data-tone={group.title}>
              <summary>
                <b>{group.title}</b>
                <i>{group.keys.filter((key) => (key === "שם" ? draft.Name || "" : draft[key] || "").trim()).length}/{group.keys.length}</i>
              </summary>
              {group.keys.map((key) => (
                <label key={key} className="crm-field">
                  {key}
                  {key === "שם" ? (
                    <input value={draft.Name || ""} onChange={(event) => setDraft({ ...draft, Name: event.target.value })} />
                  ) : CHOICE_FIELDS.includes(key) ? (
                    <ChoiceField
                      value={draft[key] || ""}
                      options={choices[key] || []}
                      includeValue={key !== "עיר" || isCity(draft[key] || "")}
                      paint={key === "סטטוס" ? statusPaint : undefined}
                      onChange={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                      onRename={key === "סוג לקוח" ? renameClientType : undefined}
                      onRemove={key === "סוג לקוח" ? removeClientType : undefined}
                      onAdd={(value) => {
                        setAddedChoices((current) => ({
                          ...current,
                          [key]: Array.from(new Set([...(current[key] || []), value])),
                        }));
                        setDraft((current) => ({ ...current, [key]: value }));
                      }}
                    />
                  ) : (draft[key] || "").length > 40 || key.includes("הערות") || key.includes("תכול") ? (
                    <textarea value={draft[key] || ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                  ) : (
                    <input value={draft[key] || ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                  )}
                </label>
              ))}
            </details>
          ))}
          </>
          )}
          {note && <p className="crm-note">{note}</p>}
          </div>
          <div className={editing.id && !editingTask ? "crm-editor-actions four" : editing.id ? "crm-editor-actions" : "crm-editor-actions two"}>
            <button type="button" className="crm-ghost" onClick={() => setEditing(null)}>סגור</button>
            {editing.id ? <button type="button" className="crm-delete" onClick={() => setConfirmingDelete(true)}>מחיקה</button> : null}
            {editing.id && !editingTask ? (
              <button type="button" className="crm-archive" onClick={archive} disabled={busy}>
                {editing.board === "ארכיון" ? "החזרה" : "לארכיון"}
              </button>
            ) : null}
            <button type="button" className="crm-save" onClick={save} disabled={busy}>{busy ? "שומר" : "שמירה"}</button>
          </div>
        </div>
      )}
      {confirmingBulk ? (
        <div className="crm-confirm" role="dialog" aria-modal="true">
          <div className="crm-confirm-card">
            <strong>האם אתה בטוח שברצונך למחוק?</strong>
            <p>{selected.length === 1 ? "רשומה אחת תימחק" : `${selected.length} רשומות יימחקו`}</p>
            <div>
              <button type="button" className="crm-ghost" onClick={() => setConfirmingBulk(false)} disabled={busy}>ביטול</button>
              <button type="button" className="crm-delete" onClick={() => void deleteSelected()} disabled={busy}>{busy ? "מוחק" : "אישור"}</button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmingDelete ? (
        <div className="crm-confirm" role="dialog" aria-modal="true">
          <div className="crm-confirm-card">
            <strong>האם אתה בטוח שברצונך למחוק?</strong>
            <p>{draft.Name || editing?.name || "הרשומה תימחק"}</p>
            <div>
              <button type="button" className="crm-ghost" onClick={() => setConfirmingDelete(false)} disabled={busy}>ביטול</button>
              <button type="button" className="crm-delete" onClick={remove} disabled={busy}>{busy ? "מוחק" : "אישור"}</button>
            </div>
          </div>
        </div>
      ) : null}
      {niritOpen ? (
        <div className="crm-confirm" role="dialog" aria-modal="true">
          <div className="crm-nirit">
            <strong>בוט נירית</strong>
            <div className="crm-nirit-modes">
              <button type="button" className={niritMode === "pay" ? "on" : ""} onClick={() => setNiritMode("pay")}>סימון שולם</button>
              <button type="button" className={niritMode === "companies" ? "on" : ""} onClick={() => setNiritMode("companies")}>סכום חברות</button>
              <button type="button" className={niritMode === "users" ? "on" : ""} onClick={() => setNiritMode("users")}>בדיקת User</button>
            </div>
            {niritMode === "users" ? (
              <>
                <p>השוואה של רשימת User מול כל ה־CRM. מי שלא קיים אפשר לנתק.</p>
                <label>
                  רשימת User
                  <textarea value={userText} placeholder="User אחד בשורה" onChange={(event) => setUserText(event.target.value)} />
                </label>
                <button type="button" className="crm-close-task" onClick={runUsers} disabled={niritBusy}>{niritBusy ? "בודק..." : "בדוק משתמשים"}</button>
                {userResult ? (
                  <div className="crm-nirit-out">
                    <b>קיימים ב־CRM ({userResult.found.length})</b>
                    {userResult.found.length ? userResult.found.map((row) => (
                      <span key={`f-${row.user}`}>{row.user}{row.places.map((place) => ` · ${place.name} (${place.board})`).join("")}</span>
                    )) : <span>אין</span>}
                    <b>לא קיימים, אפשר לנתק ({userResult.missing.length})</b>
                    {userResult.missing.length ? userResult.missing.map((user) => <span key={`m-${user}`}>{user}</span>) : <span>אין</span>}
                  </div>
                ) : null}
              </>
            ) : niritMode === "companies" ? (
              <>
                <p>סכום לתשלום לפי כתובות פעילות ואמצעי התשלום שנבחר</p>
                <label>
                  אמצעי תשלום
                  <select value={companyMethod} onChange={(event) => setCompanyMethod(event.target.value)}>
                    <option value="הכל">הכל</option>
                    <option value="אשראי">אשראי</option>
                    <option value="מסב">מס״ב</option>
                    {(choices["אמצעי תשלום"] || []).map((method) => <option key={method} value={method}>{method}</option>)}
                  </select>
                </label>
                <label>
                  חברות ניהול
                  <textarea value={companyText} placeholder="שם חברה אחד או רשימה, שורה לכל חברה" onChange={(event) => setCompanyText(event.target.value)} />
                </label>
                <button type="button" className="crm-close-task" onClick={runCompanies} disabled={niritBusy}>{niritBusy ? "מחשב..." : "חשב סכום"}</button>
                {companyResult ? (
                  <div className="crm-nirit-out">
                    {companyResult.rows.map((row) => (
                      <span key={row.name}>{row.found ? `${row.name} · ${row.count} כתובות · ₪ ${moneyText(row.amount)}` : `${row.name} · לא נמצאו כתובות פעילות`}</span>
                    ))}
                    <b>סה״כ {companyResult.method && companyResult.method !== "הכל" ? `${companyResult.method} · ` : ""}₪ {moneyText(companyResult.total)}</b>
                  </div>
                ) : null}
              </>
            ) : (
              <>
            <p>סימון הוראות קבע לפי כניסות בבנק</p>
            <label>
              חודש
              <select value={niritMonth} onChange={(event) => setNiritMonth(event.target.value)}>
                {payMonthChoices().map((month) => <option key={month} value={month}>{month}</option>)}
              </select>
            </label>
            <label>
              מספרי חשבון
              <textarea value={niritText} placeholder="הדביקי כאן את מספרי החשבון מהבנק, שורה לכל כניסה" onChange={(event) => setNiritText(event.target.value)} />
            </label>
            <button type="button" className="crm-close-task" onClick={runNirit} disabled={niritBusy}>{niritBusy ? "בודק..." : "השוואה וסימון שולם"}</button>
            {niritResult ? (
              <div className="crm-nirit-out">
                <b>שולמו ועודכן החודש ({niritResult.updated.length})</b>
                {niritResult.updated.length ? niritResult.updated.map((row) => <span key={`u-${row.name}-${row.account}`}>{row.name}{row.amount ? ` · ${row.amount}` : ""}</span>) : <span>אין</span>}
                {niritResult.already.length ? <b>כבר היו מסומנים שולם ({niritResult.already.length})</b> : null}
                {niritResult.already.map((row) => <span key={`a-${row.name}-${row.account}`}>{row.name}{row.amount ? ` · ${row.amount}` : ""}</span>)}
                {niritResult.unknown.length ? <b>חשבונות מהבנק שלא נמצאו ({niritResult.unknown.length})</b> : null}
                {niritResult.unknown.map((account) => <span key={`x-${account}`}>{account}</span>)}
                <b>הוראות קבע לבדיקה, לא בוצע שינוי ({niritResult.pending.length})</b>
                {niritResult.pending.length ? niritResult.pending.map((row) => <span key={`p-${row.name}-${row.account}`}>{row.name}{row.amount ? ` · ${row.amount}` : ""}</span>) : <span>אין</span>}
              </div>
            ) : null}
              </>
            )}
            {note ? <p>{note}</p> : null}
            <button type="button" className="crm-ghost" onClick={() => setNiritOpen(false)}>סגור</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ChoiceField({
  value,
  options,
  includeValue = true,
  paint,
  onChange,
  onAdd,
  onRename,
  onRemove,
}: {
  value: string;
  options: string[];
  includeValue?: boolean;
  paint?: (value: string) => { bg: string; fg: string };
  onChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRename?: (from: string, to: string) => Promise<void>;
  onRemove?: (from: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState("");
  const [search, setSearch] = useState("");
  const [editingName, setEditingName] = useState("");
  const [editValue, setEditValue] = useState("");
  const [pendingDelete, setPendingDelete] = useState("");
  const [choiceNote, setChoiceNote] = useState("");
  const [choiceBusy, setChoiceBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const list = includeValue && value && !options.includes(value) ? [value, ...options] : options;
  const needle = search.trim();
  const shown = needle ? list.filter((option) => option.includes(needle)) : list;
  const tone = value && paint ? paint(value) : null;
  return (
    <span className="crm-choice">
      <button type="button" className={open ? "crm-choice-btn is-open" : "crm-choice-btn"} style={tone ? { backgroundColor: tone.bg, color: tone.fg, fontWeight: 800, borderColor: tone.fg } : undefined} onClick={() => {
        setOpen((current) => {
          const next = !current;
          if (next) window.setTimeout(() => searchRef.current?.focus(), 0);
          return next;
        });
        setAdding(false);
        setSearch("");
        setEditingName("");
        setPendingDelete("");
      }}>
        {value || "בחירה"}
      </button>
      {open ? (
        <span className="crm-choice-menu">
          <input
            ref={searchRef}
            className="crm-choice-search"
            value={search}
            placeholder="חיפוש"
            onChange={(event) => setSearch(event.target.value)}
          />
          <span className="crm-choice-options">
            {!needle ? <button type="button" onClick={() => { onChange(""); setOpen(false); setSearch(""); }}>בחירה</button> : null}
            {shown.map((option) => {
              const color = paint?.(option);
              if (onRename && editingName === option) {
                return (
                  <span key={option} className="crm-choice-edit">
                    <input value={editValue} autoFocus onChange={(event) => setEditValue(event.target.value)} />
                    <button type="button" disabled={choiceBusy} onClick={() => {
                      const next = editValue.trim();
                      if (!next || next === option) {
                        setEditingName("");
                        return;
                      }
                      setChoiceBusy(true);
                      setChoiceNote("");
                      void onRename(option, next).then(() => setEditingName("")).catch(() => setChoiceNote("השינוי נכשל")).finally(() => setChoiceBusy(false));
                    }}>שמור</button>
                  </span>
                );
              }
              return (
                <span key={option} className="crm-choice-row">
                  <button type="button" className={option === value ? "is-on has-tone" : color ? "has-tone" : undefined} style={color ? { background: color.bg, color: color.fg, fontWeight: 800 } : undefined} onClick={() => { onChange(option); setOpen(false); setSearch(""); }}>
                    {option}
                  </button>
                  {onRename ? <button type="button" className="crm-choice-tool" onClick={() => { setEditingName(option); setEditValue(option); setPendingDelete(""); }}>עריכה</button> : null}
                  {onRemove ? <button type="button" className="crm-choice-tool danger" onClick={() => { setPendingDelete(option); setEditingName(""); }}>מחיקה</button> : null}
                </span>
              );
            })}
            {needle && !shown.length ? <span className="crm-choice-empty">אין תוצאות</span> : null}
          </span>
          {pendingDelete ? (
            <span className="crm-choice-confirm">
              <span>למחוק את {pendingDelete}? הוא יוסר מכל הכתובות.</span>
              <button type="button" disabled={choiceBusy} onClick={() => {
                if (!onRemove) return;
                setChoiceBusy(true);
                setChoiceNote("");
                void onRemove(pendingDelete).then(() => setPendingDelete("")).catch(() => setChoiceNote("המחיקה נכשלה")).finally(() => setChoiceBusy(false));
              }}>אישור</button>
              <button type="button" onClick={() => setPendingDelete("")}>ביטול</button>
            </span>
          ) : null}
          {choiceNote ? <span className="crm-choice-empty">{choiceNote}</span> : null}
          <button type="button" className="crm-choice-add" onClick={() => setAdding(true)}>הוספת ערך חדש</button>
          {adding ? (
            <span className="crm-add-choice">
              <input value={custom} placeholder="ערך חדש" autoFocus onChange={(event) => setCustom(event.target.value)} />
              <button
                type="button"
                onClick={() => {
                  const next = custom.trim();
                  if (!next) return;
                  onAdd(next);
                  setCustom("");
                  setAdding(false);
                  setOpen(false);
                }}
              >
                הוסף
              </button>
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

