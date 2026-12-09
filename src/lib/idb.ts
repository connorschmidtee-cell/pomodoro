import { LEGACY_STORAGE_KEY, parseLegacy, type LegacyBundle, type LegacyTask } from "@/lib/legacy";
import {
  DEFAULT_SETTINGS,
  phaseDurationMs,
  sanitizeSettings,
  todayKey,
  type Phase,
  type Settings,
  type Status,
  type TimerSnapshot,
} from "@/lib/timer-clock";

/**
 * IndexedDB database `pomodoro` (version 1).
 *
 * Object store `settings` — keyPath `id`
 *   One record, id `"user"`:
 *   focusMinutes, shortMinutes, longMinutes, longEvery,
 *   sound, autoContinue, notifications, wakeLock
 *
 * Object store `timer` — keyPath `id`
 *   One record, id `"current"`:
 *   phase, status, remainingMs, endsAt, completedToday,
 *   dayKey, cycleCount, notice, activeTaskId
 *
 * Object store `tasks` — keyPath `id`
 *   { id, title, done, position }
 *
 * On first open, a zustand persist blob under localStorage key
 * `pomodoro-still` is copied into these stores and then removed.
 */
export const DB_NAME = "pomodoro";
export const DB_VERSION = 1;

export type SettingsRecord = Settings & { id: "user" };
export type TimerRecord = TimerSnapshot & { activeTaskId: string | null; id: "current" };
export type TaskRecord = LegacyTask & { position: number };

export type Persisted = LegacyBundle;

type StoreName = "settings" | "timer" | "tasks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "id" });
      if (!db.objectStoreNames.contains("timer")) db.createObjectStore("timer", { keyPath: "id" });
      if (!db.objectStoreNames.contains("tasks")) db.createObjectStore("tasks", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function database() {
  if (!dbPromise) {
    dbPromise = openDb().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

async function readAll(db: IDBDatabase): Promise<Persisted | null> {
  const tx = db.transaction(["settings", "timer", "tasks"], "readonly");
  const settingsReq = tx.objectStore("settings").get("user");
  const timerReq = tx.objectStore("timer").get("current");
  const tasksReq = tx.objectStore("tasks").getAll();
  const [settings, timer, tasks] = await Promise.all([
    requestToPromise(settingsReq),
    requestToPromise(timerReq),
    requestToPromise(tasksReq),
  ]);
  await transactionDone(tx);
  if (!settings && !timer && (!tasks || tasks.length === 0)) return null;
  return normalize(settings, timer, tasks);
}

function normalize(settings: unknown, timer: unknown, tasks: unknown): Persisted {
  const settingsRecord =
    settings && typeof settings === "object" ? sanitizeSettings(settings as Partial<Settings>) : DEFAULT_SETTINGS;
  const timerRecord = timer && typeof timer === "object" ? (timer as Partial<TimerRecord>) : {};
  const phase: Phase = timerRecord.phase === "short" || timerRecord.phase === "long" ? timerRecord.phase : "focus";
  const status: Status =
    timerRecord.status === "running" || timerRecord.status === "paused" ? timerRecord.status : "idle";
  const taskList = Array.isArray(tasks)
    ? (tasks as TaskRecord[])
        .filter((task) => task && task.id && task.title)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .slice(0, 40)
        .map((task) => ({ id: String(task.id), title: String(task.title).slice(0, 140), done: task.done === true }))
    : [];
  const activeTaskId =
    typeof timerRecord.activeTaskId === "string" && taskList.some((task) => task.id === timerRecord.activeTaskId)
      ? timerRecord.activeTaskId
      : (taskList.find((task) => !task.done)?.id ?? taskList[0]?.id ?? null);
  const endsAt = typeof timerRecord.endsAt === "number" ? timerRecord.endsAt : null;
  return {
    settings: settingsRecord,
    tasks: taskList,
    activeTaskId,
    timer: {
      phase,
      status: status === "running" && endsAt == null ? "paused" : status,
      remainingMs:
        typeof timerRecord.remainingMs === "number" && Number.isFinite(timerRecord.remainingMs)
          ? Math.max(0, timerRecord.remainingMs)
          : phaseDurationMs(phase, settingsRecord),
      endsAt: status === "running" ? endsAt : null,
      completedToday: typeof timerRecord.completedToday === "number" ? Math.max(0, timerRecord.completedToday) : 0,
      dayKey: typeof timerRecord.dayKey === "string" && timerRecord.dayKey ? timerRecord.dayKey : todayKey(),
      cycleCount: typeof timerRecord.cycleCount === "number" ? Math.max(0, timerRecord.cycleCount) : 0,
      notice: typeof timerRecord.notice === "string" ? timerRecord.notice : null,
    },
  };
}

export async function loadPersisted(): Promise<Persisted | null> {
  if (typeof indexedDB === "undefined") return readLegacy();
  const db = await database();
  const existing = await readAll(db);
  if (existing) {
    clearLegacy();
    return existing;
  }
  const legacy = readLegacy();
  if (!legacy) return null;
  await savePersisted(legacy);
  clearLegacy();
  return legacy;
}

function readLegacy(): Persisted | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return null;
  return parseLegacy(raw);
}

function clearLegacy() {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    /* private mode can throw */
  }
}

export async function savePersisted(data: Persisted): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await database();
  const tx = db.transaction(["settings", "timer", "tasks"] satisfies StoreName[], "readwrite");
  const settings: SettingsRecord = { id: "user", ...sanitizeSettings(data.settings) };
  const timer: TimerRecord = {
    id: "current",
    ...data.timer,
    activeTaskId: data.activeTaskId,
  };
  tx.objectStore("settings").put(settings);
  tx.objectStore("timer").put(timer);
  const taskStore = tx.objectStore("tasks");
  taskStore.clear();
  data.tasks.slice(0, 40).forEach((task, position) => {
    const record: TaskRecord = { id: task.id, title: task.title, done: task.done, position };
    taskStore.put(record);
  });
  await transactionDone(tx);
}
