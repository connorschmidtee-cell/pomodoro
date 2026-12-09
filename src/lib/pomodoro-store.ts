import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { playChime } from "@/lib/chime";

export type Phase = "focus" | "short" | "long";
export type Status = "idle" | "running" | "paused";

export type Task = {
  id: string;
  title: string;
  done: boolean;
};

export type Settings = {
  focusMinutes: number;
  shortMinutes: number;
  longMinutes: number;
  longEvery: number;
  sound: boolean;
  autoContinue: boolean;
};

type PomodoroState = {
  phase: Phase;
  status: Status;
  remainingMs: number;
  endsAt: number | null;
  completedToday: number;
  dayKey: string;
  cycleCount: number;
  tasks: Task[];
  activeTaskId: string | null;
  settings: Settings;
  notice: string | null;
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
  addTask: (title: string) => void;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
  setActiveTask: (id: string) => void;
  clearDone: () => void;
  sync: () => void;
  afterHydrate: () => void;
  completePhase: (opts?: { silent?: boolean; hold?: boolean }) => void;
};

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  longEvery: 4,
  sound: true,
  autoContinue: false,
};

const LIMITS = {
  focusMinutes: [1, 90],
  shortMinutes: [1, 45],
  longMinutes: [1, 60],
  longEvery: [2, 8],
} as const;

export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

export function phaseDurationMs(phase: Phase, settings: Settings) {
  const minutes =
    phase === "focus" ? settings.focusMinutes : phase === "short" ? settings.shortMinutes : settings.longMinutes;
  return minutes * 60_000;
}

export function phaseLabel(phase: Phase) {
  if (phase === "focus") return "Focus";
  if (phase === "short") return "Short break";
  return "Long break";
}

export function formatRemaining(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function sanitizeSettings(input: Partial<Settings> | undefined): Settings {
  return {
    focusMinutes: clamp(input?.focusMinutes ?? DEFAULT_SETTINGS.focusMinutes, ...LIMITS.focusMinutes),
    shortMinutes: clamp(input?.shortMinutes ?? DEFAULT_SETTINGS.shortMinutes, ...LIMITS.shortMinutes),
    longMinutes: clamp(input?.longMinutes ?? DEFAULT_SETTINGS.longMinutes, ...LIMITS.longMinutes),
    longEvery: clamp(input?.longEvery ?? DEFAULT_SETTINGS.longEvery, ...LIMITS.longEvery),
    sound: input?.sound ?? DEFAULT_SETTINGS.sound,
    autoContinue: input?.autoContinue ?? DEFAULT_SETTINGS.autoContinue,
  };
}

function nextPhase(phase: Phase, cycleCount: number, longEvery: number) {
  if (phase === "focus") {
    const nextCount = cycleCount + 1;
    if (nextCount >= longEvery) {
      return {
        phase: "long" as Phase,
        cycleCount: nextCount,
        notice: "Focus finished. A long break is ready.",
      };
    }
    return {
      phase: "short" as Phase,
      cycleCount: nextCount,
      notice: "Focus finished. A short break is ready.",
    };
  }
  if (phase === "long") {
    return {
      phase: "focus" as Phase,
      cycleCount: 0,
      notice: "Long break finished. Ready when you are.",
    };
  }
  return {
    phase: "focus" as Phase,
    cycleCount,
    notice: "Short break finished. Ready when you are.",
  };
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const memoryStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const usePomodoro = create<PomodoroState>()(
  persist(
    (set, get) => ({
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
        if (state.status !== "running" || state.endsAt == null) return;
        set({
          status: "paused",
          remainingMs: Math.max(0, state.endsAt - Date.now()),
          endsAt: null,
        });
      },

      reset: () => {
        const state = get();
        set({
          status: "idle",
          remainingMs: phaseDurationMs(state.phase, state.settings),
          endsAt: null,
          notice: null,
        });
      },

      selectPhase: (phase) => {
        const state = get();
        if (state.status === "running" || phase === state.phase) return;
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
        set({
          settings: {
            ...state.settings,
            longEvery: clamp(value, ...LIMITS.longEvery),
          },
        });
      },

      setSound: (value) => set({ settings: { ...get().settings, sound: value } }),
      setAutoContinue: (value) => set({ settings: { ...get().settings, autoContinue: value } }),

      addTask: (title) => {
        const trimmed = title.trim().slice(0, 140);
        if (!trimmed) return;
        const state = get();
        if (state.tasks.length >= 40) return;
        const task = { id: newId(), title: trimmed, done: false };
        set({
          tasks: [...state.tasks, task],
          activeTaskId: state.activeTaskId ?? task.id,
        });
      },

      toggleTask: (id) => {
        set({
          tasks: get().tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
        });
      },

      removeTask: (id) => {
        const state = get();
        const tasks = state.tasks.filter((task) => task.id !== id);
        const activeGone = state.activeTaskId === id;
        set({
          tasks,
          activeTaskId: activeGone ? (tasks.find((task) => !task.done)?.id ?? tasks[0]?.id ?? null) : state.activeTaskId,
        });
      },

      setActiveTask: (id) => {
        if (!get().tasks.some((task) => task.id === id)) return;
        set({ activeTaskId: id });
      },

      clearDone: () => {
        const state = get();
        const tasks = state.tasks.filter((task) => !task.done);
        set({
          tasks,
          activeTaskId: tasks.some((task) => task.id === state.activeTaskId)
            ? state.activeTaskId
            : (tasks[0]?.id ?? null),
        });
      },

      sync: () => {
        const state = get();
        if (state.status !== "running" || state.endsAt == null) return;
        const left = state.endsAt - Date.now();
        if (left <= 0) {
          get().completePhase();
          return;
        }
        if (Math.abs(state.remainingMs - left) >= 80) set({ remainingMs: left });
      },

      afterHydrate: () => {
        const state = get();
        const day = todayKey();
        const settings = sanitizeSettings(state.settings);
        const phase: Phase = state.phase === "short" || state.phase === "long" ? state.phase : "focus";
        const rolled = day !== state.dayKey;
        const base = {
          hydrated: true,
          settings,
          phase,
          dayKey: day,
          completedToday: rolled ? 0 : Math.max(0, state.completedToday || 0),
          cycleCount: Math.max(0, state.cycleCount || 0),
          tasks: Array.isArray(state.tasks) ? state.tasks.filter((task) => task && task.id && task.title).slice(0, 40) : [],
        };
        if (state.status === "running" && state.endsAt != null && state.endsAt <= Date.now()) {
          set({ ...base, status: "running", remainingMs: 0, endsAt: state.endsAt });
          get().completePhase({ silent: true, hold: true });
          return;
        }
        if (state.status === "running" && state.endsAt != null) {
          set({ ...base, status: "running", endsAt: state.endsAt, remainingMs: Math.max(0, state.endsAt - Date.now()) });
          return;
        }
        const remaining = Number.isFinite(state.remainingMs)
          ? Math.min(Math.max(0, state.remainingMs), phaseDurationMs(phase, settings))
          : phaseDurationMs(phase, settings);
        set({
          ...base,
          status: state.status === "paused" ? "paused" : "idle",
          endsAt: null,
          remainingMs: remaining,
        });
      },

      completePhase: (opts) => {
        const state = get();
        if (state.status !== "running") return;
        const day = todayKey();
        const completedToday = (day === state.dayKey ? state.completedToday : 0) + (state.phase === "focus" ? 1 : 0);
        const step = nextPhase(state.phase, state.cycleCount, state.settings.longEvery);
        const duration = phaseDurationMs(step.phase, state.settings);
        const auto = state.settings.autoContinue && !opts?.hold;
        set({
          phase: step.phase,
          cycleCount: step.cycleCount,
          completedToday,
          dayKey: day,
          remainingMs: duration,
          endsAt: auto ? Date.now() + duration : null,
          status: auto ? "running" : "idle",
          notice: auto ? null : step.notice,
        });
        if (state.settings.sound && !opts?.silent) {
          try {
            playChime();
          } catch {
            /* audio is optional */
          }
        }
      },
    }),
    {
      name: "pomodoro-still",
      skipHydration: true,
      storage: createJSONStorage(() => (typeof window === "undefined" ? memoryStorage : localStorage)),
      partialize: (state) => ({
        phase: state.phase,
        status: state.status,
        remainingMs: state.remainingMs,
        endsAt: state.endsAt,
        completedToday: state.completedToday,
        dayKey: state.dayKey,
        cycleCount: state.cycleCount,
        tasks: state.tasks,
        activeTaskId: state.activeTaskId,
        settings: state.settings,
        notice: state.notice,
      }),
    },
  ),
);

function applyLength(
  set: (partial: Partial<PomodoroState>) => void,
  get: () => PomodoroState,
  key: "focusMinutes" | "shortMinutes" | "longMinutes",
  value: number,
  phase: Phase,
) {
  const state = get();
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
