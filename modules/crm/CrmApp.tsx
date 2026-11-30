"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BOARD_FIELDS, BOARDS } from "@/modules/crm/boards";
import { isPaid, PAID, recentPayMonths, UNPAID } from "@/modules/crm/pay-months";
import { CHOICE_FIELDS, HISTORY, TASKS } from "@/modules/crm/query";
import { crmListFile } from "@/modules/crm/workbook";

export type CrmRow = {
  id: number;
  board: string;
  name: string;
  sort?: number;
  createdAt?: string;
  fields: Record<string, string>;
};

const GROUPS = [
  { title: "פרטים", keys: ["שם", "עיר", "סטטוס", "סוג לקוח", "תימה"] },
  { title: "עבודה", keys: ["תכולת העבודה", "הערות"] },
  { title: "חיוב", keys: ["חיוב חד פעמי", "תשלום חודשי", "תשלום חודשי 2", "הוצאה חודשית קו אינטרנט", "אמצעי תשלום", "שולם עד"] },
  { title: "התקנה", keys: ["תשתית", "תאריך התקנה", "מספר קו הוט/בזק", "מס' מסכים בבניין", "מס' כתובות לתשלום"] },
  { title: "חיבור", keys: ["IP/DNS", "User", "Pass", "נתוני מודם/סים", "מס מנוי", "סיסמא מודם", "סוג DVR", "Ip Dvr", "Ports", "User Dvr", "Pass Dvr"] },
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

function placeLabel(board: string) {
  if (board === "הזמנות חדשות-ומשימות") return "הזמנות";
  return BILLING_LABEL[board] || board;
}
const BILLING = ["חיוב מס\"ב 16 לחודש", "הוראות קבע וועד", "העברות בנקאיות חברות ניהול", "ארנון תשלומים"];
const BILLING_LABEL: Record<string, string> = {
  "חיוב מס\"ב 16 לחודש": "מס\"ב 16",
  "הוראות קבע וועד": "הוראות קבע",
  "העברות בנקאיות חברות ניהול": "העברות בנקאיות",
  "ארנון תשלומים": "ארנון תשלומים",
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
]);

function keysFor(board: string, fields: Record<string, string>) {
  const base = BOARD_FIELDS[board]?.length ? BOARD_FIELDS[board] : BOARD_FIELDS["משימות נירית"] || [];
  const extra = Object.keys(fields).filter((key) => key !== "Name" && !base.includes(key));
  return [...base, ...extra];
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
  const [filterValue, setFilterValue] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [shown, setShown] = useState(40);
  const [editing, setEditing] = useState<CrmRow | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [draftBoard, setDraftBoard] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [note, setNote] = useState("");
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
      const values = new Set<string>([...(choiceValues[key] || []), ...(addedChoices[key] || [])]);
      map[key] = Array.from(values).filter((value) => key !== "עיר" || isCity(value)).sort((a, b) => a.localeCompare(b, "he"));
    }
    return map;
  }, [choiceValues, addedChoices]);

  const items = cache[board] || [];
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = items.filter((row) => {
      if (place(row) !== board) return false;
      if (filterKey && filterValue) {
        const value = filterKey === "שם" ? row.name : row.fields[filterKey] || "";
        if (value.trim() !== filterValue) return false;
      }
      if (!needle) return true;
      return `${row.name} ${Object.values(row.fields).join(" ")}`.toLowerCase().includes(needle);
    });
    if (sortBy) {
      const numeric = sortBy === "תשלום";
      return [...rows].sort((a, b) => {
        const value = (row: CrmRow) => sortBy === "כתובת" || sortBy === "שם" ? row.name : sortBy === "תשלום" ? (row.fields["תשלום חודשי"] || row.fields["סכום"] || row.fields["סכום אפריל"] || "") : (row.fields[sortBy] || "");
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
    if (board === "כתובות פעילות") {
      return rows.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "") || b.id - a.id);
    }
    return rows;
  }, [items, board, query, filterKey, filterValue, sortBy, sortDir]);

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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).then((response) => {
      if (!response.ok) setNote("שמירת הסדר נכשלה");
    }).catch(() => setNote("שמירת הסדר נכשלה"));
  }

  function pressDown(event: React.PointerEvent<HTMLElement>, id: number) {
    if (query.trim() || filterValue) return;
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
    if (query.trim() || filterValue) return {};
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
    setFilterValue("");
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
    fetch(`/api/crm/clients?board=${encodeURIComponent(board)}`)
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
      fetch(`/api/crm/clients?q=${encodeURIComponent(needle)}`)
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
      const response = await fetch(`/api/crm/clients?q=${encodeURIComponent(needle)}`);
      const body = await response.json().catch(() => ({}));
      if (response.ok) setHits(body.rows || []);
    } catch {}
    setSearching(false);
  }

  async function reloadBoard(boardName: string) {
    try {
      const response = await fetch(`/api/crm/clients?board=${encodeURIComponent(boardName)}`);
      const body = await response.json().catch(() => ({}));
      if (response.ok) {
        setCache((current) => ({ ...current, [boardName]: body.rows || [] }));
      }
    } catch {}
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
    await reloadBoard(draftBoard);
    if (editing.board && editing.board !== draftBoard) await reloadBoard(editing.board);
    await refreshSearch();
    setEditing(null);
    if (draftBoard !== board) setBoard(draftBoard);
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
    await reloadBoard(HISTORY);
    await reloadBoard(editing.board);
    await refreshSearch();
    setEditing(null);
    setBoard(HISTORY);
    setOpenMenu("tasks");
    setNote("המשימה עברה להיסטוריה");
  }

  async function remove() {
    if (!editing?.id) return;
    setBusy(true);
    setConfirmingDelete(false);
    const response = await fetch(`/api/crm/clients/${editing.id}`, { method: "DELETE" });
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
    await reloadBoard(removed);
    await refreshSearch();
    setEditing(null);
  }

  async function setPay(row: CrmRow, month: string, value: string) {
    const fields = { ...(row.fields || {}), [month]: value };
    const key = place(row);
    setCache((current) => {
      if (!current[key]) return current;
      return { ...current, [key]: current[key].map((item) => (item.id === row.id ? { ...item, fields } : item)) };
    });
    const response = await fetch(`/api/crm/clients/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: row.name, board: row.board, fields }),
    });
    if (!response.ok) setNote("עדכון התשלום נכשל");
    else {
      await reloadBoard(key);
      await refreshSearch();
    }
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
    const book = crmListFile(filterValue || board, visible.map((row) => ({ id: row.id, board: row.board, name: row.name, fields: row.fields })));
    const blob = new Blob([book.xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safe = `${filterKey}-${filterValue}`.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60);
    link.href = url;
    link.download = `${safe || "crm"}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="crm-app" dir="rtl">
      <header className="crm-top">
        <div className="crm-top-row">
          <h1>CRM</h1>
          <button type="button" className="crm-backup" onClick={() => window.location.reload()}>רענון</button>
        </div>
        <input className="crm-search" value={query} placeholder="חיפוש בכל ה-CRM" onChange={(event) => setQuery(event.target.value)} />
        <div className="crm-actions">
          <button type="button" className="crm-backup" onClick={downloadFiltered}>הורדה לאקסל ({visible.length})</button>
          <button type="button" className="crm-new" onClick={create}>{newLabel}</button>
        </div>
      </header>

      {hits ? (
        <div className="crm-search-results">
          <div className="crm-search-head">
            <span>תוצאות חיפוש</span>
            <b>{hits.length}</b>
          </div>
          {searching ? <p className="crm-empty">מחפש...</p> : null}
          {!searching && !hits.length ? <p className="crm-empty">לא נמצא בכל ה-CRM</p> : null}
          {hits.map((row) => {
            const city = row.fields["עיר"] || "";
            const status = row.fields["סטטוס"] || "";
            return (
              <button key={row.id} type="button" className="crm-search-row" onClick={() => open(row)}>
                <strong>{row.name}</strong>
                <span>{city}{status ? ` · ${status}` : ""}</span>
                <em>{placeLabel(place(row))}</em>
              </button>
            );
          })}
          {hits.length ? (
            <div className="crm-search-total">
              <strong>סיכום</strong>
              <span>₪ {moneyText(fieldTotal(hits, "תשלום חודשי") + fieldTotal(hits, "תשלום חודשי 2"))}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="crm-chips">
        {Object.entries(counts).map(([name, count]) => (
          <button key={name} type="button" className={board === name ? "crm-chip on" : "crm-chip"} onClick={() => { setBoard(name); setQuery(""); }}>
            {placeLabel(name)} <b>{count}</b>
          </button>
        ))}
      </div>

      {/* rest of the original JSX continues - truncated in this example for the call, but in real it must be the full file */}
    </div>
  );
}
