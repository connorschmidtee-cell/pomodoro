import {
  sanitizeSettings,
  todayKey,
  type Phase,
  type Settings,
  type Status,
  type TimerSnapshot,
} from "./timer-clock.ts";

export const LEGACY_STORAGE_KEY = "pomodoro-still";

export type LegacyTask = { id: string; title: string; done: boolean };

export type LegacyBundle = {
  settings: Settings;
  timer: TimerSnapshot;
  tasks: LegacyTask[];
  activeTaskId: string | null;
};

function asPhase(value: unknown): Phase {
  return value === "short" || value === "long" ? value : "focus";
}

function asStatus(value: unknown): Status {
  return value === "running" || value === "paused" ? value : "idle";
}

/**
 * Zustand's persist payload, or a bare state object, from the old localStorage key.
 * Returns null when the value is not a Pomodoro snapshot.
 */
export function parseLegacy(raw: string): LegacyBundle | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  const state =
    record.state && typeof record.state === "object"
      ? (record.state as Record<string, unknown>)
      : record;
  if (!("phase" in state) && !("settings" in state) && !("tasks" in state)) return null;

  const settings = sanitizeSettings(
    state.settings && typeof state.settings === "object" ? (state.settings as Partial<Settings>) : undefined,
  );
  const tasks = Array.isArray(state.tasks)
    ? state.tasks
        .filter((task): task is Record<string, unknown> => !!task && typeof task === "object")
        .map((task) => ({
          id: typeof task.id === "string" ? task.id : "",
          title: typeof task.title === "string" ? task.title.trim().slice(0, 140) : "",
          done: task.done === true,
        }))
        .filter((task) => task.id && task.title)
        .slice(0, 40)
    : [];

  const phase = asPhase(state.phase);
  const status = asStatus(state.status);
  const endsAt = typeof state.endsAt === "number" && Number.isFinite(state.endsAt) ? state.endsAt : null;
  const remainingMs =
    typeof state.remainingMs === "number" && Number.isFinite(state.remainingMs) ? Math.max(0, state.remainingMs) : 0;
  const activeTaskId = typeof state.activeTaskId === "string" ? state.activeTaskId : null;

  return {
    settings,
    tasks,
    activeTaskId: tasks.some((task) => task.id === activeTaskId) ? activeTaskId : (tasks[0]?.id ?? null),
    timer: {
      phase,
      status: status === "running" && endsAt == null ? "paused" : status,
      remainingMs,
      endsAt: status === "running" ? endsAt : null,
      completedToday:
        typeof state.completedToday === "number" && Number.isFinite(state.completedToday)
          ? Math.max(0, state.completedToday)
          : 0,
      dayKey: typeof state.dayKey === "string" && state.dayKey ? state.dayKey : todayKey(),
      cycleCount:
        typeof state.cycleCount === "number" && Number.isFinite(state.cycleCount) ? Math.max(0, state.cycleCount) : 0,
      notice: typeof state.notice === "string" ? state.notice : null,
    },
  };
}
