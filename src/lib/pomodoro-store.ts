import { create } from "zustand";
import { playChime } from "@/lib/chime";
import { loadPersisted, savePersisted, type Persisted } from "@/lib/idb";
import { notifyPhaseEnd } from "@/lib/notify";
import {
  DEFAULT_SETTINGS,
  formatRemaining,
  phaseDurationMs,
  phaseLabel,
  projectTimer,
  sanitizeSettings,
  todayKey,
  type Phase,
  type Settings,
  type Status,
  type TimerSnapshot,
} from "@/lib/timer-clock";

export type Task = { id: string; title: string; done: boolean };

export type { Phase, Settings, Status };
export { DEFAULT_SETTINGS, formatRemaining, phaseDurationMs, phaseLabel, todayKey };

type PomodoroState = TimerSnapshot & {
  tasks: Task[];
  activeTaskId: string | null;
  settings: Settings;
  hydrated: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
  selectPhase: (phase: Phase) => void;
  setFocusMinutes: (value: number) => void;
  setShortMinutes: (value: number) => void;
  setLongMinutes: (value: number) => void;
  setLongEvery: (value: number) => void;
  setSound: (value: boolean) => void;
  setAutoContinue: (value: boolean) => void;
  setNotifications: (value: boolean) => void;
  setWakeLock: (value: boolean) => void;
  addTask: (title: string) => void;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
  setActiveTask: (id: string) => void;
  clearDone: () => void;
  sync: () => void;
  hydrate: () => Promise<void>;
};

const LIMITS = {
  focusMinutes: [1, 90],
  shortMinutes: [1, 45],
  longMinutes: [1, 60],
  longEvery: [2, 8],
} as const;

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function snapshotOf(state: PomodoroState): TimerSnapshot {
  return {
    phase: state.phase,
    status: state.status,
    remainingMs: state.remainingMs,
    endsAt: state.endsAt,
    completedToday: state.completedToday,
    dayKey: state.dayKey,
    cycleCount: state.cycleCount,
    notice: state.notice,
  };
}

function toPersisted(state: PomodoroState): Persisted {
  return {
    settings: state.settings,
    timer: snapshotOf(state),
    tasks: state.tasks,
    activeTaskId: state.activeTaskId,
  };
}

function persistKey(state: PomodoroState) {
  const timer = snapshotOf(state);
  if (timer.status === "running") timer.remainingMs = 0;
  return JSON.stringify({
    timer,
    tasks: state.tasks,
    activeTaskId: state.activeTaskId,
    settings: state.settings,
  });
}

let hydratePromise: Promise<void> | null = null;
let saveQueued = false;
let lastSaved = "";

function queueSave(state: PomodoroState) {
  if (!state.hydrated) return;
  if (saveQueued) return;
  saveQueued = true;
  queueMicrotask(() => {
    saveQueued = false;
    const current = usePomodoro.getState();
    if (!current.hydrated) return;
    const key = persistKey(current);
    if (key === lastSaved) return;
    lastSaved = key;
    void savePersisted(toPersisted(current));
  });
}

export const usePomodoro = create<PomodoroState>()((set, get) => ({
  phase: "focus",
  status: "idle",
  remainingMs: phaseDurationMs("focus", DEFAULT_SETTINGS),
  endsAt: null,
  completedToday: 0,
  dayKey: todayKey(),
  cycleCount: 0,
  tasks: [],
  activeTaskId: null,
  settings: DEFAULT_SETTINGS,
  notice: null,
  hydrated: false,

  start: () => {
    const state = get();
    if (!state.hydrated) return;
    const remaining = state.remainingMs > 0 ? state.remainingMs : phaseDurationMs(state.phase, state.settings);
    set({
      status: "running",
      remainingMs: remaining,
      endsAt: Date.now() + remaining,
      notice: null,
    });
  },

  pause: () => {
    const state = get();
    if (!state.hydrated || state.status !== "running" || state.endsAt == null) return;
    set({
      status: "paused",
      remainingMs: Math.max(0, state.endsAt - Date.now()),
      endsAt: null,
    });
  },

  reset: () => {
    const state = get();
    if (!state.hydrated) return;
    set({
      status: "idle",
      remainingMs: phaseDurationMs(state.phase, state.settings),
      endsAt: null,
      notice: null,
    });
  },

  selectPhase: (phase) => {
    const state = get();
    if (!state.hydrated || state.status === "running" || phase === state.phase) return;
    set({
      phase,
      status: "idle",
      remainingMs: phaseDurationMs(phase, state.settings),
      endsAt: null,
      notice: null,
    });
  },

  setFocusMinutes: (value) => applyLength(set, get, "focusMinutes", value, "focus"),
  setShortMinutes: (value) => applyLength(set, get, "shortMinutes", value, "short"),
  setLongMinutes: (value) => applyLength(set, get, "longMinutes", value, "long"),

  setLongEvery: (value) => {
    const state = get();
    if (!state.hydrated) return;
    set({
      settings: {
        ...state.settings,
        longEvery: clamp(value, ...LIMITS.longEvery),
      },
    });
  },

  setSound: (value) => {
    if (!get().hydrated) return;
    set({ settings: { ...get().settings, sound: value } });
  },
  setAutoContinue: (value) => {
    if (!get().hydrated) return;
    set({ settings: { ...get().settings, autoContinue: value } });
  },
  setNotifications: (value) => {
    if (!get().hydrated) return;
    set({ settings: { ...get().settings, notifications: value } });
  },
  setWakeLock: (value) => {
    if (!get().hydrated) return;
    set({ settings: { ...get().settings, wakeLock: value } });
  },

  addTask: (title) => {
    const state = get();
    if (!state.hydrated) return;
    const trimmed = title.trim().slice(0, 140);
    if (!trimmed || state.tasks.length >= 40) return;
    const task = { id: newId(), title: trimmed, done: false };
    set({
      tasks: [...state.tasks, task],
      activeTaskId: state.activeTaskId ?? task.id,
    });
  },

  toggleTask: (id) => {
    if (!get().hydrated) return;
    set({
      tasks: get().tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    });
  },

  removeTask: (id) => {
    const state = get();
    if (!state.hydrated) return;
    const tasks = state.tasks.filter((task) => task.id !== id);
    const activeGone = state.activeTaskId === id;
    set({
      tasks,
      activeTaskId: activeGone ? (tasks.find((task) => !task.done)?.id ?? tasks[0]?.id ?? null) : state.activeTaskId,
    });
  },

  setActiveTask: (id) => {
    const state = get();
    if (!state.hydrated || !state.tasks.some((task) => task.id === id)) return;
    set({ activeTaskId: id });
  },

  clearDone: () => {
    const state = get();
    if (!state.hydrated) return;
    const tasks = state.tasks.filter((task) => !task.done);
    set({
      tasks,
      activeTaskId: tasks.some((task) => task.id === state.activeTaskId) ? state.activeTaskId : (tasks[0]?.id ?? null),
    });
  },

  sync: () => {
    const state = get();
    if (!state.hydrated) return;
    const result = projectTimer(snapshotOf(state), state.settings, Date.now());
    const next = result.snapshot;
    if (result.completed === 0) {
      const dayChanged = next.dayKey !== state.dayKey || next.completedToday !== state.completedToday;
      const remainingChanged = Math.abs(next.remainingMs - state.remainingMs) >= 80;
      if (!dayChanged && !remainingChanged) return;
      set({
        remainingMs: next.remainingMs,
        dayKey: next.dayKey,
        completedToday: next.completedToday,
      });
      return;
    }
    set(next);
    if (state.settings.sound) {
      try {
        playChime();
      } catch {
        /* audio is optional */
      }
    }
    if (state.settings.notifications && result.alert) void notifyPhaseEnd(result.alert);
  },

  hydrate: () => {
    if (!hydratePromise) hydratePromise = applyHydration(set, get);
    return hydratePromise;
  },
}));

async function applyHydration(
  set: (partial: Partial<PomodoroState>) => void,
  get: () => PomodoroState,
) {
  let loaded: Persisted | null = null;
  try {
    loaded = await loadPersisted();
  } catch {
    loaded = null;
  }
  if (get().hydrated) return;
  const settings = sanitizeSettings(loaded?.settings);
  const tasks = loaded?.tasks ?? [];
  const base = loaded?.timer ?? {
    phase: "focus" as Phase,
    status: "idle" as Status,
    remainingMs: phaseDurationMs("focus", settings),
    endsAt: null,
    completedToday: 0,
    dayKey: todayKey(),
    cycleCount: 0,
    notice: null,
  };
  const projected = projectTimer(
    {
      ...base,
      phase: base.phase === "short" || base.phase === "long" ? base.phase : "focus",
      remainingMs: Number.isFinite(base.remainingMs)
        ? base.remainingMs
        : phaseDurationMs(base.phase, settings),
    },
    settings,
    Date.now(),
  );
  const activeTaskId = tasks.some((task) => task.id === loaded?.activeTaskId)
    ? (loaded?.activeTaskId ?? null)
    : (tasks.find((task) => !task.done)?.id ?? null);
  set({
    ...projected.snapshot,
    settings,
    tasks,
    activeTaskId,
    hydrated: true,
  });
  lastSaved = persistKey(usePomodoro.getState());
  if (loaded) void savePersisted(toPersisted(usePomodoro.getState()));
}

if (typeof window !== "undefined") {
  usePomodoro.subscribe((state, prev) => {
    if (!state.hydrated) return;
    if (prev.hydrated && persistKey(state) === persistKey(prev)) return;
    queueSave(state);
  });
  window.addEventListener("pagehide", () => {
    const state = usePomodoro.getState();
    if (!state.hydrated) return;
    const key = persistKey(state);
    if (key === lastSaved) return;
    lastSaved = key;
    void savePersisted(toPersisted(state));
  });
}

function applyLength(
  set: (partial: Partial<PomodoroState>) => void,
  get: () => PomodoroState,
  key: "focusMinutes" | "shortMinutes" | "longMinutes",
  value: number,
  phase: Phase,
) {
  const state = get();
  if (!state.hydrated) return;
  const limits = LIMITS[key];
  const settings = { ...state.settings, [key]: clamp(value, limits[0], limits[1]) };
  let remainingMs = state.remainingMs;
  if (state.phase === phase && state.status !== "running") {
    const previous = phaseDurationMs(phase, state.settings);
    const next = phaseDurationMs(phase, settings);
    remainingMs = state.status === "idle" || state.remainingMs === previous ? next : Math.min(state.remainingMs, next);
  }
  set({ settings, remainingMs });
}
