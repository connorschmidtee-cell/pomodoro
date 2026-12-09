import { useEffect, useState } from "react";
import { Check, Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { ProgressRing } from "@/components/progress-ring";
import { unlockAudio } from "@/lib/chime";
import {
  formatRemaining,
  phaseDurationMs,
  phaseLabel,
  usePomodoro,
  type Phase,
} from "@/lib/pomodoro-store";
import { syncWakeLock } from "@/lib/wake-lock";
import { cn } from "@/lib/utils";

const PHASES: { id: Phase; label: string }[] = [
  { id: "focus", label: "Focus" },
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
];

export function PomodoroApp() {
  useTimerEngine();
  useWakeLock();
  const hydrated = usePomodoro((state) => state.hydrated);

  return (
    <main
      data-hydrated={hydrated ? "true" : "false"}
      className="mx-auto w-full max-w-4xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10"
    >
      <Header />
      <div className="layout mt-8 sm:mt-10">
        <section className="area-timer" aria-label="Timer">
          <TimerFace />
          <Controls />
        </section>
        <section className="area-tasks" aria-label="Session tasks">
          <TaskCard />
        </section>
        <section className="area-settings" aria-label="Interval settings">
          <Settings />
        </section>
      </div>
    </main>
  );
}

function useWakeLock() {
  const hydrated = usePomodoro((state) => state.hydrated);
  useEffect(() => {
    if (!hydrated) return;
    const apply = () => {
      const state = usePomodoro.getState();
      void syncWakeLock(state.settings.wakeLock, state.status === "running");
    };
    apply();
    const unsubscribe = usePomodoro.subscribe(apply);
    document.addEventListener("visibilitychange", apply);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", apply);
      void syncWakeLock(false, false);
    };
  }, [hydrated]);
}

function useTimerEngine() {
  useEffect(() => {
    let alive = true;
    let interval = 0;
    let timeout = 0;

    const sync = () => usePomodoro.getState().sync();
    const arm = () => {
      window.clearTimeout(timeout);
      const state = usePomodoro.getState();
      if (state.status !== "running" || state.endsAt == null) return;
      const delay = Math.min(Math.max(0, state.endsAt - Date.now()), 2_147_483_647);
      timeout = window.setTimeout(sync, delay);
    };

    const onWake = () => {
      sync();
      arm();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }
      event.preventDefault();
      const state = usePomodoro.getState();
      if (state.status === "running") state.pause();
      else {
        unlockAudio();
        state.start();
      }
    };

    void usePomodoro.getState().hydrate().then(() => {
      if (!alive) return;
      arm();
      interval = window.setInterval(sync, 250);
    });

    const unsubscribe = usePomodoro.subscribe((state, prev) => {
      if (state.endsAt !== prev.endsAt || state.status !== prev.status) arm();
    });

    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("focus", onWake);
    document.addEventListener("resume", onWake);
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.clearInterval(interval);
      window.clearTimeout(timeout);
      unsubscribe();
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("resume", onWake);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const status = usePomodoro((state) => state.status);
  const remainingMs = usePomodoro((state) => state.remainingMs);
  const phase = usePomodoro((state) => state.phase);

  useEffect(() => {
    if (status === "running") {
      document.title = `${formatRemaining(remainingMs)} · ${phaseLabel(phase)}`;
    } else {
      document.title = "Pomodoro";
    }
  }, [status, remainingMs, phase]);
}

function Header() {
  const completedToday = usePomodoro((state) => state.completedToday);
  const cycleCount = usePomodoro((state) => state.cycleCount);
  const longEvery = usePomodoro((state) => state.settings.longEvery);
  const filled = Math.min(cycleCount, longEvery);

  return (
    <header className="flex items-end justify-between gap-4">
      <div>
        <p className="text-xs font-medium tracking-wide text-muted">Focus timer</p>
        <h1 className="font-display text-4xl leading-none font-medium tracking-tight text-balance sm:text-5xl">
          Pomodoro
        </h1>
      </div>
      <div className="text-right">
        <p className="font-display text-4xl leading-none font-medium tabular-nums">{completedToday}</p>
        <p className="mt-1 text-xs text-muted">{completedToday === 1 ? "session today" : "sessions today"}</p>
        <div
          className="mt-2 flex items-center justify-end gap-1"
          aria-hidden="true"
        >
          {Array.from({ length: longEvery }, (_, index) => (
            <span
              key={index}
              className={cn("size-1.5 rounded-full", index < filled ? "bg-accent" : "bg-track")}
            />
          ))}
        </div>
      </div>
    </header>
  );
}

function TimerFace() {
  const phase = usePomodoro((state) => state.phase);
  const status = usePomodoro((state) => state.status);
  const remainingMs = usePomodoro((state) => state.remainingMs);
  const notice = usePomodoro((state) => state.notice);
  const duration = usePomodoro((state) => phaseDurationMs(state.phase, state.settings));
  const activeTitle = usePomodoro((state) => {
    const task = state.tasks.find((item) => item.id === state.activeTaskId && !item.done);
    return task?.title ?? null;
  });

  const progress = duration > 0 ? remainingMs / duration : 0;
  const statusLabel = status === "running" ? "In progress" : status === "paused" ? "Paused" : "Ready";

  return (
    <div>
      <ProgressRing progress={progress}>
        <p className="flex items-center gap-2 text-sm font-medium text-muted">
          {status === "running" && <span className="live-pip" aria-hidden="true" />}
          {phaseLabel(phase)}
        </p>
        <p
          role="timer"
          aria-label={`${phaseLabel(phase)}, ${statusLabel}, ${formatRemaining(remainingMs)} remaining`}
          className="mt-1 font-display text-6xl leading-none font-medium tabular-nums tracking-tight sm:text-7xl"
        >
          {formatRemaining(remainingMs)}
        </p>
        <p className="mt-2 text-sm text-faint">{statusLabel}</p>
      </ProgressRing>
      {activeTitle && (
        <p className="mx-auto mt-2 max-w-xs truncate text-center text-sm text-muted">On {activeTitle}</p>
      )}
      {notice && (
        <p className="notice-in mx-auto mt-4 max-w-sm text-center text-sm text-pretty text-accent" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

function Controls() {
  const phase = usePomodoro((state) => state.phase);
  const status = usePomodoro((state) => state.status);
  const selectPhase = usePomodoro((state) => state.selectPhase);
  const start = usePomodoro((state) => state.start);
  const pause = usePomodoro((state) => state.pause);
  const reset = usePomodoro((state) => state.reset);
  const running = status === "running";
  const cycleCount = usePomodoro((state) => state.cycleCount);
  const longEvery = usePomodoro((state) => state.settings.longEvery);
  const untilLong = Math.max(0, longEvery - Math.min(cycleCount, longEvery));

  return (
    <div className="mt-6">
      <div className="flex rounded-track bg-inset p-1" role="group" aria-label="Interval">
        {PHASES.map((item) => {
          const selected = item.id === phase;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              disabled={running}
              onClick={() => selectPhase(item.id)}
              className={cn(
                "pressable h-11 flex-1 rounded-control text-sm font-medium",
                selected ? "bg-card text-ink shadow-card" : "text-muted",
                running && "opacity-80",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="pressable inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-control bg-accent text-sm font-medium text-on-accent"
          onClick={() => {
            if (running) pause();
            else {
              unlockAudio();
              start();
            }
          }}
        >
          <span className="inline-grid size-4">
            <Play className={cn("icon-swap size-4", running ? "icon-out" : "icon-in")} aria-hidden="true" />
            <Pause className={cn("icon-swap size-4", running ? "icon-in" : "icon-out")} aria-hidden="true" />
          </span>
          {running ? "Pause" : status === "paused" ? "Resume" : "Start"}
        </button>
        <button
          type="button"
          className="pressable inline-flex h-12 items-center justify-center gap-2 rounded-control border border-line bg-card px-4 text-sm font-medium text-ink"
          onClick={reset}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Reset
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        {untilLong === 0 ? "A long break comes next" : `Long break in ${untilLong} ${untilLong === 1 ? "focus" : "focuses"}`}
      </p>
      <p className="mt-1 hidden text-center text-xs text-faint sm:block">Space starts and pauses</p>
    </div>
  );
}

function Settings() {
  const settings = usePomodoro((state) => state.settings);
  const setFocusMinutes = usePomodoro((state) => state.setFocusMinutes);
  const setShortMinutes = usePomodoro((state) => state.setShortMinutes);
  const setLongMinutes = usePomodoro((state) => state.setLongMinutes);
  const setLongEvery = usePomodoro((state) => state.setLongEvery);
  const setSound = usePomodoro((state) => state.setSound);
  const setAutoContinue = usePomodoro((state) => state.setAutoContinue);
  const setNotifications = usePomodoro((state) => state.setNotifications);
  const setWakeLock = usePomodoro((state) => state.setWakeLock);
  const [note, setNote] = useState<string | null>(null);

  return (
    <div className="border-t border-line pt-6">
      <h2 className="text-sm font-medium">Intervals</h2>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stepper
          label="Focus"
          unit="min"
          value={settings.focusMinutes}
          min={1}
          max={90}
          onChange={setFocusMinutes}
        />
        <Stepper
          label="Short break"
          unit="min"
          value={settings.shortMinutes}
          min={1}
          max={45}
          onChange={setShortMinutes}
        />
        <Stepper
          label="Long break"
          unit="min"
          value={settings.longMinutes}
          min={1}
          max={60}
          onChange={setLongMinutes}
        />
        <Stepper
          label="Long every"
          unit="sessions"
          value={settings.longEvery}
          min={2}
          max={8}
          onChange={setLongEvery}
        />
      </div>
      <div className="mt-4 flex flex-col gap-1">
        <Toggle
          label="Sound when an interval ends"
          checked={settings.sound}
          onChange={setSound}
        />
        <Toggle
          label="Continue into the next interval"
          checked={settings.autoContinue}
          onChange={setAutoContinue}
        />
        <Toggle
          label="Notify when an interval ends"
          checked={settings.notifications}
          onChange={(value) => {
            if (!value) {
              setNotifications(false);
              setNote(null);
              return;
            }
            if (typeof Notification === "undefined") {
              setNote("Notifications aren't available in this browser.");
              return;
            }
            void Notification.requestPermission().then((result) => {
              if (result === "granted") {
                setNotifications(true);
                setNote(null);
              } else {
                setNotifications(false);
                setNote("Notifications stay off until the browser allows them.");
              }
            });
          }}
        />
        <Toggle
          label="Keep the screen awake while timing"
          checked={settings.wakeLock}
          onChange={(value) => {
            if (value && !("wakeLock" in navigator)) {
              setWakeLock(false);
              setNote("This browser doesn't keep the screen awake.");
              return;
            }
            setNote(null);
            setWakeLock(value);
          }}
        />
      </div>
      {note && <p className="px-1 text-xs text-pretty text-muted">{note}</p>}
    </div>
  );
}

function Stepper({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const fieldId = `interval-${label.toLowerCase().replace(/\s+/g, "-")}`;

  useEffect(() => {
    setText(String(value));
  }, [value]);

  return (
    <div className="rounded-track bg-inset p-1">
      <div className="rounded-control bg-card px-2 py-2">
        <label htmlFor={fieldId} className="block px-1 text-xs font-medium text-muted">
          {label}
        </label>
        <div className="mt-1 flex items-center">
          <button
            type="button"
            className="pressable grid size-11 place-items-center rounded-control text-lg text-ink disabled:opacity-35"
            aria-label={`Decrease ${label}`}
            onClick={() => onChange(Math.max(min, value - 1))}
            disabled={value <= min}
          >
            −
          </button>
          <input
            id={fieldId}
            inputMode="numeric"
            aria-label={`${label} in ${unit}`}
            value={text}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, "").slice(0, 3);
              setText(next);
              const parsed = Number(next);
              if (next && parsed >= min && parsed <= max) onChange(parsed);
            }}
            onBlur={() => {
              const parsed = Number(text);
              const clamped = !text || parsed < min ? min : parsed > max ? max : parsed;
              onChange(clamped);
              setText(String(clamped));
            }}
            className="w-full min-w-0 bg-transparent text-center text-lg font-medium tabular-nums outline-none"
          />
          <button
            type="button"
            className="pressable grid size-11 place-items-center rounded-control text-lg text-ink disabled:opacity-35"
            aria-label={`Increase ${label}`}
            onClick={() => onChange(Math.min(max, value + 1))}
            disabled={value >= max}
          >
            +
          </button>
        </div>
        <p className="px-1 text-center text-xs text-faint">{unit}</p>
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="pressable flex min-h-11 items-center justify-between gap-4 rounded-control py-2 text-left"
    >
      <span className="text-sm">{label}</span>
      <span
        className={cn("relative h-7 w-11 shrink-0 rounded-full", checked ? "bg-accent" : "bg-inset")}
        aria-hidden="true"
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-6 rounded-full bg-knob shadow-card transition-transform duration-150",
            checked && "translate-x-4",
          )}
        />
      </span>
    </button>
  );
}

function TaskCard() {
  const tasks = usePomodoro((state) => state.tasks);
  const activeTaskId = usePomodoro((state) => state.activeTaskId);
  const addTask = usePomodoro((state) => state.addTask);
  const toggleTask = usePomodoro((state) => state.toggleTask);
  const removeTask = usePomodoro((state) => state.removeTask);
  const setActiveTask = usePomodoro((state) => state.setActiveTask);
  const clearDone = usePomodoro((state) => state.clearDone);
  const [draft, setDraft] = useState("");
  const openCount = tasks.filter((task) => !task.done).length;
  const doneCount = tasks.length - openCount;

  return (
    <div className="task-card rounded-card border border-line bg-card p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-sm font-medium">This session</h2>
        <p className="text-xs text-muted tabular-nums">
          {tasks.length === 0 ? "No tasks" : `${openCount} open`}
        </p>
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          addTask(draft);
          setDraft("");
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a task"
          maxLength={140}
          aria-label="Task title"
          className="h-12 min-w-0 flex-1 rounded-control border border-line bg-paper px-3 text-sm outline-none placeholder:text-faint"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="pressable inline-flex h-12 items-center gap-1 rounded-control bg-ink px-3 text-sm font-medium text-paper disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add
        </button>
      </form>
      {tasks.length === 0 ? (
        <p className="px-1 py-8 text-sm text-pretty text-muted">
          Nothing queued. Add what this session is for — it stays on this device.
        </p>
      ) : (
        <ul className="mt-3 flex max-h-80 flex-col gap-1 overflow-y-auto lg:max-h-[28rem] lg:flex-1">
          {tasks.map((task) => {
            const active = task.id === activeTaskId;
            return (
              <li
                key={task.id}
                className={cn("flex items-center rounded-control pr-1", active && "bg-accent-soft")}
              >
                <button
                  type="button"
                  aria-pressed={task.done}
                  aria-label={task.done ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
                  onClick={() => toggleTask(task.id)}
                  className="pressable grid size-11 shrink-0 place-items-center"
                >
                  <span
                    className={cn(
                      "grid size-5 place-items-center rounded-full border",
                      task.done ? "border-accent bg-accent text-on-accent" : "border-line bg-card",
                    )}
                  >
                    {task.done && <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTask(task.id)}
                  className="min-w-0 flex-1 py-2 text-left"
                >
                  <span className="flex items-baseline gap-2">
                    <span className={cn("truncate text-sm", task.done && "text-muted line-through")}>{task.title}</span>
                    {active && !task.done && <span className="shrink-0 text-xs font-medium text-accent">Now</span>}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${task.title}`}
                  onClick={() => removeTask(task.id)}
                  className="pressable grid size-11 shrink-0 place-items-center text-faint"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {doneCount > 0 && (
        <button type="button" onClick={clearDone} className="mt-2 self-start px-1 py-2 text-xs font-medium text-muted">
          Clear done
        </button>
      )}
    </div>
  );
}
