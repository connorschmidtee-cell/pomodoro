import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseLegacy } from "./legacy.ts";
import {
  DEFAULT_SETTINGS,
  phaseDurationMs,
  projectTimer,
  todayKey,
  type Settings,
  type TimerSnapshot,
} from "./timer-clock.ts";

const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

function running(patch: Partial<TimerSnapshot> = {}): TimerSnapshot {
  return {
    phase: "focus",
    status: "running",
    remainingMs: 25 * 60_000,
    endsAt: 1_000_000,
    completedToday: 0,
    dayKey: todayKey(new Date(1_000_000)),
    cycleCount: 0,
    notice: null,
    ...patch,
  };
}

describe("projectTimer", () => {
  it("derives remaining time from the end timestamp", () => {
    const endsAt = 1_000_000 + 90_000;
    const result = projectTimer(running({ endsAt, remainingMs: 25 * 60_000 }), settings(), endsAt - 30_000);
    assert.equal(result.completed, 0);
    assert.equal(result.snapshot.status, "running");
    assert.equal(result.snapshot.remainingMs, 30_000);
    assert.equal(result.snapshot.phase, "focus");
  });

  it("finishes a phase that elapsed while the screen was off", () => {
    const endsAt = 5_000_000;
    const result = projectTimer(running({ endsAt, dayKey: todayKey(new Date(endsAt)) }), settings(), endsAt + 5_000);
    assert.equal(result.completed, 1);
    assert.equal(result.snapshot.status, "idle");
    assert.equal(result.snapshot.phase, "short");
    assert.equal(result.snapshot.endsAt, null);
    assert.equal(result.snapshot.remainingMs, phaseDurationMs("short", settings()));
    assert.equal(result.snapshot.notice, "Focus finished. A short break is ready.");
    assert.equal(result.snapshot.completedToday, 1);
    assert.equal(result.snapshot.cycleCount, 1);
  });

  it("keeps auto-continue anchored to the original end time", () => {
    const endsAt = 8_000_000;
    const prefs = settings({ autoContinue: true, focusMinutes: 1, shortMinutes: 1 });
    const now = endsAt + 90_000;
    const result = projectTimer(
      running({ endsAt, remainingMs: 60_000, dayKey: todayKey(new Date(now)) }),
      prefs,
      now,
    );
    assert.equal(result.completed, 2);
    assert.equal(result.snapshot.phase, "focus");
    assert.equal(result.snapshot.status, "running");
    assert.equal(result.snapshot.endsAt, endsAt + 120_000);
    assert.equal(result.snapshot.remainingMs, 30_000);
    assert.equal(result.snapshot.completedToday, 1);
    assert.equal(result.snapshot.cycleCount, 1);
    assert.match(result.alert ?? "", /Caught up through 2 intervals/);
  });

  it("opens a long break on the scheduled focus", () => {
    const endsAt = 9_000_000;
    const result = projectTimer(
      running({ endsAt, cycleCount: 3, dayKey: todayKey(new Date(endsAt)) }),
      settings({ longEvery: 4 }),
      endsAt + 1,
    );
    assert.equal(result.snapshot.phase, "long");
    assert.equal(result.snapshot.cycleCount, 4);
    assert.equal(result.snapshot.notice, "Focus finished. A long break is ready.");
  });

  it("does not count a focus that ended on a previous day", () => {
    const endsAt = Date.parse("2026-12-08T23:50:00");
    const now = Date.parse("2026-12-09T00:10:00");
    const result = projectTimer(
      running({ endsAt, completedToday: 3, dayKey: "2026-12-8" }),
      settings({ autoContinue: false }),
      now,
    );
    assert.equal(result.snapshot.dayKey, "2026-12-9");
    assert.equal(result.snapshot.completedToday, 0);
    assert.equal(result.snapshot.phase, "short");
  });

  it("leaves a paused timer's remaining time alone and rolls the day", () => {
    const result = projectTimer(
      running({
        status: "paused",
        endsAt: null,
        remainingMs: 12_000,
        completedToday: 4,
        dayKey: "2020-1-1",
      }),
      settings(),
      Date.parse("2026-12-09T12:00:00"),
    );
    assert.equal(result.completed, 0);
    assert.equal(result.snapshot.status, "paused");
    assert.equal(result.snapshot.remainingMs, 12_000);
    assert.equal(result.snapshot.completedToday, 0);
    assert.equal(result.snapshot.dayKey, "2026-12-9");
  });
});

describe("parseLegacy", () => {
  it("reads a zustand persist blob and defaults the new toggles off", () => {
    const raw = JSON.stringify({
      state: {
        phase: "short",
        status: "paused",
        remainingMs: 120_000,
        endsAt: 50,
        completedToday: 2,
        dayKey: "2026-12-9",
        cycleCount: 2,
        tasks: [{ id: "a", title: "Draft the opening", done: false }],
        activeTaskId: "a",
        settings: { focusMinutes: 30, shortMinutes: 5, longMinutes: 15, longEvery: 4, sound: false, autoContinue: true },
        notice: null,
      },
      version: 0,
    });
    const parsed = parseLegacy(raw);
    assert.ok(parsed);
    assert.equal(parsed.settings.focusMinutes, 30);
    assert.equal(parsed.settings.autoContinue, true);
    assert.equal(parsed.settings.notifications, false);
    assert.equal(parsed.settings.wakeLock, false);
    assert.equal(parsed.settings.sound, false);
    assert.equal(parsed.timer.phase, "short");
    assert.equal(parsed.timer.status, "paused");
    assert.equal(parsed.timer.endsAt, null);
    assert.equal(parsed.tasks[0]?.title, "Draft the opening");
    assert.equal(parsed.activeTaskId, "a");
  });

  it("rejects junk", () => {
    assert.equal(parseLegacy("not json"), null);
    assert.equal(parseLegacy("{\"hello\":1}"), null);
  });
});
