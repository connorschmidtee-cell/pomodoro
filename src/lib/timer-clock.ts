export type Phase = "focus" | "short" | "long";
export type Status = "idle" | "running" | "paused";

export type Settings = {
  focusMinutes: number;
  shortMinutes: number;
  longMinutes: number;
  longEvery: number;
  sound: boolean;
  autoContinue: boolean;
  notifications: boolean;
  wakeLock: boolean;
};

export type TimerSnapshot = {
  phase: Phase;
  status: Status;
  remainingMs: number;
  endsAt: number | null;
  completedToday: number;
  dayKey: string;
  cycleCount: number;
  notice: string | null;
};

export type Projection = {
  snapshot: TimerSnapshot;
  /** How many phases ended while projecting forward to `now`. */
  completed: number;
  /** Spoken once, for the chime and the notification. Not always shown on screen. */
  alert: string | null;
};

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  longEvery: 4,
  sound: true,
  autoContinue: false,
  notifications: false,
  wakeLock: false,
};

const LIMITS = {
  focusMinutes: [1, 90],
  shortMinutes: [1, 45],
  longMinutes: [1, 60],
  longEvery: [2, 8],
} as const;

const MAX_STEPS = 20_000;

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

export function sanitizeSettings(input: Partial<Settings> | undefined): Settings {
  return {
    focusMinutes: clamp(input?.focusMinutes ?? DEFAULT_SETTINGS.focusMinutes, ...LIMITS.focusMinutes),
    shortMinutes: clamp(input?.shortMinutes ?? DEFAULT_SETTINGS.shortMinutes, ...LIMITS.shortMinutes),
    longMinutes: clamp(input?.longMinutes ?? DEFAULT_SETTINGS.longMinutes, ...LIMITS.longMinutes),
    longEvery: clamp(input?.longEvery ?? DEFAULT_SETTINGS.longEvery, ...LIMITS.longEvery),
    sound: input?.sound ?? DEFAULT_SETTINGS.sound,
    autoContinue: input?.autoContinue ?? DEFAULT_SETTINGS.autoContinue,
    notifications: input?.notifications === true,
    wakeLock: input?.wakeLock === true,
  };
}

export function nextPhase(phase: Phase, cycleCount: number, longEvery: number) {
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

function alertFor(ended: Phase, next: Phase, auto: boolean, count: number): string {
  if (count > 1) {
    return `Caught up through ${count} intervals. ${phaseLabel(next)} is in progress.`;
  }
  if (!auto) return nextPhase(ended, 0, ended === "focus" && next === "long" ? 1 : 99).notice;
  if (ended === "focus" && next === "long") return "Focus finished. Long break started.";
  if (ended === "focus") return "Focus finished. Short break started.";
  if (ended === "long") return "Long break finished. Focus started.";
  return "Short break finished. Focus started.";
}

/**
 * Move a running timer to `now` using its end timestamp.
 * Auto-continue chains stay anchored to the original `endsAt`, so time spent
 * with the screen off is not dropped and the clock does not depend on ticks.
 */
export function projectTimer(state: TimerSnapshot, settings: Settings, now: number): Projection {
  const today = todayKey(new Date(now));
  const rolled: TimerSnapshot = {
    ...state,
    dayKey: today,
    completedToday: state.dayKey === today ? Math.max(0, state.completedToday || 0) : 0,
  };

  if (state.status !== "running" || state.endsAt == null) {
    return { snapshot: rolled, completed: 0, alert: null };
  }

  if (state.endsAt > now) {
    return {
      snapshot: {
        ...rolled,
        status: "running",
        endsAt: state.endsAt,
        remainingMs: state.endsAt - now,
      },
      completed: 0,
      alert: null,
    };
  }

  let phase = state.phase;
  let cycleCount = Math.max(0, state.cycleCount || 0);
  let completedToday = rolled.completedToday;
  let endsAt = state.endsAt;
  let completed = 0;
  let lastNotice = "Timer caught up.";

  while (endsAt <= now && completed < MAX_STEPS) {
    const ended = phase;
    const endedAt = endsAt;
    if (ended === "focus" && todayKey(new Date(endedAt)) === today) completedToday += 1;
    const step = nextPhase(phase, cycleCount, settings.longEvery);
    phase = step.phase;
    cycleCount = step.cycleCount;
    lastNotice = step.notice;
    completed += 1;
    const duration = phaseDurationMs(phase, settings);
    if (!settings.autoContinue) {
      return {
        snapshot: {
          phase,
          status: "idle",
          remainingMs: duration,
          endsAt: null,
          completedToday,
          dayKey: today,
          cycleCount,
          notice: step.notice,
        },
        completed,
        alert: step.notice,
      };
    }
    endsAt = endedAt + duration;
    if (endsAt > now) {
      return {
        snapshot: {
          phase,
          status: "running",
          remainingMs: endsAt - now,
          endsAt,
          completedToday,
          dayKey: today,
          cycleCount,
          notice: null,
        },
        completed,
        alert: alertFor(ended, phase, true, completed),
      };
    }
  }

  return {
    snapshot: {
      phase,
      status: "idle",
      remainingMs: phaseDurationMs(phase, settings),
      endsAt: null,
      completedToday,
      dayKey: today,
      cycleCount,
      notice: lastNotice,
    },
    completed,
    alert: completed > 1 ? alertFor(state.phase, phase, true, completed) : lastNotice,
  };
}
