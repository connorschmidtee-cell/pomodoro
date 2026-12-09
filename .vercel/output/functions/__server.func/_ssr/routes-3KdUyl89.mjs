import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as Play, i as Plus, n as Trash2, o as Pause, r as RotateCcw, s as Check } from "../_libs/lucide-react.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
import { t as clsx } from "../_libs/clsx.mjs";
import { t as twMerge } from "../_libs/tailwind-merge.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-3KdUyl89.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var RADIUS = 46;
var CIRC = 2 * Math.PI * RADIUS;
function ProgressRing({ progress, children }) {
	const amount = Math.min(1, Math.max(0, progress));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative mx-auto grid h-64 w-64 place-items-center sm:h-72 sm:w-72",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
			viewBox: "0 0 120 120",
			className: "h-full w-full",
			"aria-hidden": "true",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "60",
				cy: "60",
				r: RADIUS,
				fill: "none",
				className: "stroke-track",
				strokeWidth: "4.5"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "60",
				cy: "60",
				r: RADIUS,
				fill: "none",
				className: "ring-progress stroke-accent",
				strokeWidth: "4.5",
				strokeLinecap: "round",
				strokeDasharray: CIRC,
				strokeDashoffset: CIRC * (1 - amount),
				transform: "rotate(-90 60 60)",
				opacity: amount <= .004 ? 0 : 1
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "absolute inset-0 flex flex-col items-center justify-center px-10 text-center",
			children
		})]
	});
}
var audio = null;
function context() {
	if (typeof window === "undefined") return null;
	const Ctx = window.AudioContext || window.webkitAudioContext;
	if (!Ctx) return null;
	if (!audio) audio = new Ctx();
	return audio;
}
function unlockAudio() {
	const ctx = context();
	if (ctx && ctx.state === "suspended") ctx.resume();
}
function playChime() {
	const ctx = context();
	if (!ctx) return;
	if (ctx.state === "suspended") ctx.resume();
	const now = ctx.currentTime;
	const notes = [
		523.25,
		659.25,
		783.99
	];
	for (let i = 0; i < notes.length; i++) {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = "sine";
		osc.frequency.value = notes[i] ?? 523.25;
		const start = now + i * .11;
		gain.gain.setValueAtTime(1e-4, start);
		gain.gain.exponentialRampToValueAtTime(.05, start + .03);
		gain.gain.exponentialRampToValueAtTime(1e-4, start + .85);
		osc.connect(gain);
		gain.connect(ctx.destination);
		osc.start(start);
		osc.stop(start + .9);
	}
}
var DEFAULT_SETTINGS = {
	focusMinutes: 25,
	shortMinutes: 5,
	longMinutes: 15,
	longEvery: 4,
	sound: true,
	autoContinue: false
};
var LIMITS = {
	focusMinutes: [1, 90],
	shortMinutes: [1, 45],
	longMinutes: [1, 60],
	longEvery: [2, 8]
};
function todayKey(now = /* @__PURE__ */ new Date()) {
	return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}
function phaseDurationMs(phase, settings) {
	return (phase === "focus" ? settings.focusMinutes : phase === "short" ? settings.shortMinutes : settings.longMinutes) * 6e4;
}
function phaseLabel(phase) {
	if (phase === "focus") return "Focus";
	if (phase === "short") return "Short break";
	return "Long break";
}
function formatRemaining(ms) {
	const total = Math.max(0, Math.ceil(ms / 1e3));
	return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
}
function clamp(value, min, max) {
	if (!Number.isFinite(value)) return min;
	return Math.min(max, Math.max(min, Math.round(value)));
}
function sanitizeSettings(input) {
	return {
		focusMinutes: clamp(input?.focusMinutes ?? DEFAULT_SETTINGS.focusMinutes, ...LIMITS.focusMinutes),
		shortMinutes: clamp(input?.shortMinutes ?? DEFAULT_SETTINGS.shortMinutes, ...LIMITS.shortMinutes),
		longMinutes: clamp(input?.longMinutes ?? DEFAULT_SETTINGS.longMinutes, ...LIMITS.longMinutes),
		longEvery: clamp(input?.longEvery ?? DEFAULT_SETTINGS.longEvery, ...LIMITS.longEvery),
		sound: input?.sound ?? DEFAULT_SETTINGS.sound,
		autoContinue: input?.autoContinue ?? DEFAULT_SETTINGS.autoContinue
	};
}
function nextPhase(phase, cycleCount, longEvery) {
	if (phase === "focus") {
		const nextCount = cycleCount + 1;
		if (nextCount >= longEvery) return {
			phase: "long",
			cycleCount: nextCount,
			notice: "Focus finished. A long break is ready."
		};
		return {
			phase: "short",
			cycleCount: nextCount,
			notice: "Focus finished. A short break is ready."
		};
	}
	if (phase === "long") return {
		phase: "focus",
		cycleCount: 0,
		notice: "Long break finished. Ready when you are."
	};
	return {
		phase: "focus",
		cycleCount,
		notice: "Short break finished. Ready when you are."
	};
}
function newId() {
	if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
	return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
var memoryStorage = {
	getItem: () => null,
	setItem: () => {},
	removeItem: () => {}
};
var usePomodoro = create()(persist((set, get) => ({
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
			notice: null
		});
	},
	pause: () => {
		const state = get();
		if (state.status !== "running" || state.endsAt == null) return;
		set({
			status: "paused",
			remainingMs: Math.max(0, state.endsAt - Date.now()),
			endsAt: null
		});
	},
	reset: () => {
		const state = get();
		set({
			status: "idle",
			remainingMs: phaseDurationMs(state.phase, state.settings),
			endsAt: null,
			notice: null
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
			notice: null
		});
	},
	setFocusMinutes: (value) => applyLength(set, get, "focusMinutes", value, "focus"),
	setShortMinutes: (value) => applyLength(set, get, "shortMinutes", value, "short"),
	setLongMinutes: (value) => applyLength(set, get, "longMinutes", value, "long"),
	setLongEvery: (value) => {
		set({ settings: {
			...get().settings,
			longEvery: clamp(value, ...LIMITS.longEvery)
		} });
	},
	setSound: (value) => set({ settings: {
		...get().settings,
		sound: value
	} }),
	setAutoContinue: (value) => set({ settings: {
		...get().settings,
		autoContinue: value
	} }),
	addTask: (title) => {
		const trimmed = title.trim().slice(0, 140);
		if (!trimmed) return;
		const state = get();
		if (state.tasks.length >= 40) return;
		const task = {
			id: newId(),
			title: trimmed,
			done: false
		};
		set({
			tasks: [...state.tasks, task],
			activeTaskId: state.activeTaskId ?? task.id
		});
	},
	toggleTask: (id) => {
		set({ tasks: get().tasks.map((task) => task.id === id ? {
			...task,
			done: !task.done
		} : task) });
	},
	removeTask: (id) => {
		const state = get();
		const tasks = state.tasks.filter((task) => task.id !== id);
		set({
			tasks,
			activeTaskId: state.activeTaskId === id ? tasks.find((task) => !task.done)?.id ?? tasks[0]?.id ?? null : state.activeTaskId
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
			activeTaskId: tasks.some((task) => task.id === state.activeTaskId) ? state.activeTaskId : tasks[0]?.id ?? null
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
		const phase = state.phase === "short" || state.phase === "long" ? state.phase : "focus";
		const base = {
			hydrated: true,
			settings,
			phase,
			dayKey: day,
			completedToday: day !== state.dayKey ? 0 : Math.max(0, state.completedToday || 0),
			cycleCount: Math.max(0, state.cycleCount || 0),
			tasks: Array.isArray(state.tasks) ? state.tasks.filter((task) => task && task.id && task.title).slice(0, 40) : []
		};
		if (state.status === "running" && state.endsAt != null && state.endsAt <= Date.now()) {
			set({
				...base,
				status: "running",
				remainingMs: 0,
				endsAt: state.endsAt
			});
			get().completePhase({
				silent: true,
				hold: true
			});
			return;
		}
		if (state.status === "running" && state.endsAt != null) {
			set({
				...base,
				status: "running",
				endsAt: state.endsAt,
				remainingMs: Math.max(0, state.endsAt - Date.now())
			});
			return;
		}
		const remaining = Number.isFinite(state.remainingMs) ? Math.min(Math.max(0, state.remainingMs), phaseDurationMs(phase, settings)) : phaseDurationMs(phase, settings);
		set({
			...base,
			status: state.status === "paused" ? "paused" : "idle",
			endsAt: null,
			remainingMs: remaining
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
			notice: auto ? null : step.notice
		});
		if (state.settings.sound && !opts?.silent) try {
			playChime();
		} catch {}
	}
}), {
	name: "pomodoro-still",
	skipHydration: true,
	storage: createJSONStorage(() => typeof window === "undefined" ? memoryStorage : localStorage),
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
		notice: state.notice
	})
}));
function applyLength(set, get, key, value, phase) {
	const state = get();
	const limits = LIMITS[key];
	const settings = {
		...state.settings,
		[key]: clamp(value, limits[0], limits[1])
	};
	let remainingMs = state.remainingMs;
	if (state.phase === phase && state.status !== "running") {
		const previous = phaseDurationMs(phase, state.settings);
		const next = phaseDurationMs(phase, settings);
		remainingMs = state.status === "idle" || state.remainingMs === previous ? next : Math.min(state.remainingMs, next);
	}
	set({
		settings,
		remainingMs
	});
}
function cn(...inputs) {
	return twMerge(clsx(inputs));
}
var PHASES = [
	{
		id: "focus",
		label: "Focus"
	},
	{
		id: "short",
		label: "Short"
	},
	{
		id: "long",
		label: "Long"
	}
];
function PomodoroApp() {
	useTimerEngine();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto w-full max-w-4xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Header, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "layout mt-8 sm:mt-10",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "area-timer",
					"aria-label": "Timer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TimerFace, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Controls, {})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					className: "area-tasks",
					"aria-label": "Session tasks",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TaskCard, {})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					className: "area-settings",
					"aria-label": "Interval settings",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, {})
				})
			]
		})]
	});
}
function useTimerEngine() {
	(0, import_react.useEffect)(() => {
		let alive = true;
		let timer = 0;
		Promise.resolve(usePomodoro.persist.rehydrate()).then(() => {
			if (!alive) return;
			usePomodoro.getState().afterHydrate();
			timer = window.setInterval(() => usePomodoro.getState().sync(), 100);
		});
		const onVis = () => usePomodoro.getState().sync();
		const onKey = (event) => {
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
		document.addEventListener("visibilitychange", onVis);
		window.addEventListener("keydown", onKey);
		return () => {
			alive = false;
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", onVis);
			window.removeEventListener("keydown", onKey);
		};
	}, []);
	const status = usePomodoro((state) => state.status);
	const remainingMs = usePomodoro((state) => state.remainingMs);
	const phase = usePomodoro((state) => state.phase);
	(0, import_react.useEffect)(() => {
		if (status === "running") document.title = `${formatRemaining(remainingMs)} · ${phaseLabel(phase)}`;
		else document.title = "Pomodoro";
	}, [
		status,
		remainingMs,
		phase
	]);
}
function Header() {
	const completedToday = usePomodoro((state) => state.completedToday);
	const cycleCount = usePomodoro((state) => state.cycleCount);
	const longEvery = usePomodoro((state) => state.settings.longEvery);
	const filled = Math.min(cycleCount, longEvery);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
		className: "flex items-end justify-between gap-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-xs font-medium tracking-wide text-muted",
			children: "Focus timer"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "font-display text-4xl leading-none font-medium tracking-tight text-balance sm:text-5xl",
			children: "Pomodoro"
		})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "text-right",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "font-display text-4xl leading-none font-medium tabular-nums",
					children: completedToday
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1 text-xs text-muted",
					children: completedToday === 1 ? "session today" : "sessions today"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-2 flex items-center justify-end gap-1",
					"aria-hidden": "true",
					children: Array.from({ length: longEvery }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: cn("size-1.5 rounded-full", index < filled ? "bg-accent" : "bg-track") }, index))
				})
			]
		})]
	});
}
function TimerFace() {
	const phase = usePomodoro((state) => state.phase);
	const status = usePomodoro((state) => state.status);
	const remainingMs = usePomodoro((state) => state.remainingMs);
	const notice = usePomodoro((state) => state.notice);
	const duration = usePomodoro((state) => phaseDurationMs(state.phase, state.settings));
	const activeTitle = usePomodoro((state) => {
		return state.tasks.find((item) => item.id === state.activeTaskId && !item.done)?.title ?? null;
	});
	const progress = duration > 0 ? remainingMs / duration : 0;
	const statusLabel = status === "running" ? "In progress" : status === "paused" ? "Paused" : "Ready";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(ProgressRing, {
			progress,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "flex items-center gap-2 text-sm font-medium text-muted",
					children: [status === "running" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "live-pip",
						"aria-hidden": "true"
					}), phaseLabel(phase)]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					role: "timer",
					"aria-label": `${phaseLabel(phase)}, ${statusLabel}, ${formatRemaining(remainingMs)} remaining`,
					className: "mt-1 font-display text-6xl leading-none font-medium tabular-nums tracking-tight sm:text-7xl",
					children: formatRemaining(remainingMs)
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-sm text-faint",
					children: statusLabel
				})
			]
		}),
		activeTitle && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "mx-auto mt-2 max-w-xs truncate text-center text-sm text-muted",
			children: ["On ", activeTitle]
		}),
		notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "notice-in mx-auto mt-4 max-w-sm text-center text-sm text-pretty text-accent",
			role: "status",
			children: notice
		})
	] });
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex rounded-track bg-inset p-1",
				role: "group",
				"aria-label": "Interval",
				children: PHASES.map((item) => {
					const selected = item.id === phase;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": selected,
						disabled: running,
						onClick: () => selectPhase(item.id),
						className: cn("pressable h-11 flex-1 rounded-control text-sm font-medium", selected ? "bg-card text-ink shadow-card" : "text-muted", running && "opacity-80"),
						children: item.label
					}, item.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "pressable inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-control bg-accent text-sm font-medium text-on-accent",
					onClick: () => {
						if (running) pause();
						else {
							unlockAudio();
							start();
						}
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-grid size-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, {
							className: cn("icon-swap size-4", running ? "icon-out" : "icon-in"),
							"aria-hidden": "true"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, {
							className: cn("icon-swap size-4", running ? "icon-in" : "icon-out"),
							"aria-hidden": "true"
						})]
					}), running ? "Pause" : status === "paused" ? "Resume" : "Start"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "pressable inline-flex h-12 items-center justify-center gap-2 rounded-control border border-line bg-card px-4 text-sm font-medium text-ink",
					onClick: reset,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, {
						className: "size-4",
						"aria-hidden": "true"
					}), "Reset"]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-center text-xs text-muted",
				children: untilLong === 0 ? "A long break comes next" : `Long break in ${untilLong} ${untilLong === 1 ? "focus" : "focuses"}`
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 hidden text-center text-xs text-faint sm:block",
				children: "Space starts and pauses"
			})
		]
	});
}
function Settings() {
	const settings = usePomodoro((state) => state.settings);
	const setFocusMinutes = usePomodoro((state) => state.setFocusMinutes);
	const setShortMinutes = usePomodoro((state) => state.setShortMinutes);
	const setLongMinutes = usePomodoro((state) => state.setLongMinutes);
	const setLongEvery = usePomodoro((state) => state.setLongEvery);
	const setSound = usePomodoro((state) => state.setSound);
	const setAutoContinue = usePomodoro((state) => state.setAutoContinue);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "border-t border-line pt-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "text-sm font-medium",
				children: "Intervals"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 grid grid-cols-2 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stepper, {
						label: "Focus",
						unit: "min",
						value: settings.focusMinutes,
						min: 1,
						max: 90,
						onChange: setFocusMinutes
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stepper, {
						label: "Short break",
						unit: "min",
						value: settings.shortMinutes,
						min: 1,
						max: 45,
						onChange: setShortMinutes
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stepper, {
						label: "Long break",
						unit: "min",
						value: settings.longMinutes,
						min: 1,
						max: 60,
						onChange: setLongMinutes
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stepper, {
						label: "Long every",
						unit: "sessions",
						value: settings.longEvery,
						min: 2,
						max: 8,
						onChange: setLongEvery
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 flex flex-col gap-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
					label: "Sound when an interval ends",
					checked: settings.sound,
					onChange: setSound
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
					label: "Continue into the next interval",
					checked: settings.autoContinue,
					onChange: setAutoContinue
				})]
			})
		]
	});
}
function Stepper({ label, unit, value, min, max, onChange }) {
	const [text, setText] = (0, import_react.useState)(String(value));
	const fieldId = `interval-${label.toLowerCase().replace(/\s+/g, "-")}`;
	(0, import_react.useEffect)(() => {
		setText(String(value));
	}, [value]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "rounded-track bg-inset p-1",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-control bg-card px-2 py-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
					htmlFor: fieldId,
					className: "block px-1 text-xs font-medium text-muted",
					children: label
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-1 flex items-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "pressable grid size-11 place-items-center rounded-control text-lg text-ink disabled:opacity-35",
							"aria-label": `Decrease ${label}`,
							onClick: () => onChange(Math.max(min, value - 1)),
							disabled: value <= min,
							children: "−"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							id: fieldId,
							inputMode: "numeric",
							"aria-label": `${label} in ${unit}`,
							value: text,
							onChange: (event) => {
								const next = event.target.value.replace(/\D/g, "").slice(0, 3);
								setText(next);
								const parsed = Number(next);
								if (next && parsed >= min && parsed <= max) onChange(parsed);
							},
							onBlur: () => {
								const parsed = Number(text);
								const clamped = !text || parsed < min ? min : parsed > max ? max : parsed;
								onChange(clamped);
								setText(String(clamped));
							},
							className: "w-full min-w-0 bg-transparent text-center text-lg font-medium tabular-nums outline-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "pressable grid size-11 place-items-center rounded-control text-lg text-ink disabled:opacity-35",
							"aria-label": `Increase ${label}`,
							onClick: () => onChange(Math.min(max, value + 1)),
							disabled: value >= max,
							children: "+"
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-1 text-center text-xs text-faint",
					children: unit
				})
			]
		})
	});
}
function Toggle({ label, checked, onChange }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		role: "switch",
		"aria-checked": checked,
		onClick: () => onChange(!checked),
		className: "pressable flex min-h-11 items-center justify-between gap-4 rounded-control py-2 text-left",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-sm",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: cn("relative h-7 w-11 shrink-0 rounded-full", checked ? "bg-accent" : "bg-inset"),
			"aria-hidden": "true",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: cn("absolute top-0.5 left-0.5 size-6 rounded-full bg-card shadow-card transition-transform duration-150", checked && "translate-x-4") })
		})]
	});
}
function TaskCard() {
	const tasks = usePomodoro((state) => state.tasks);
	const activeTaskId = usePomodoro((state) => state.activeTaskId);
	const addTask = usePomodoro((state) => state.addTask);
	const toggleTask = usePomodoro((state) => state.toggleTask);
	const removeTask = usePomodoro((state) => state.removeTask);
	const setActiveTask = usePomodoro((state) => state.setActiveTask);
	const clearDone = usePomodoro((state) => state.clearDone);
	const [draft, setDraft] = (0, import_react.useState)("");
	const openCount = tasks.filter((task) => !task.done).length;
	const doneCount = tasks.length - openCount;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "task-card rounded-card border border-line bg-card p-4 shadow-card",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-baseline justify-between gap-3 px-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-sm font-medium",
					children: "This session"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-muted tabular-nums",
					children: tasks.length === 0 ? "No tasks" : `${openCount} open`
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: "mt-3 flex gap-2",
				onSubmit: (event) => {
					event.preventDefault();
					addTask(draft);
					setDraft("");
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					value: draft,
					onChange: (event) => setDraft(event.target.value),
					placeholder: "Add a task",
					maxLength: 140,
					"aria-label": "Task title",
					className: "h-12 min-w-0 flex-1 rounded-control border border-line bg-paper px-3 text-sm outline-none placeholder:text-faint"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "submit",
					disabled: !draft.trim(),
					className: "pressable inline-flex h-12 items-center gap-1 rounded-control bg-ink px-3 text-sm font-medium text-paper disabled:opacity-40",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
						className: "size-4",
						"aria-hidden": "true"
					}), "Add"]
				})]
			}),
			tasks.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "px-1 py-8 text-sm text-pretty text-muted",
				children: "Nothing queued. Add what this session is for — it stays on this device."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "mt-3 flex max-h-80 flex-col gap-1 overflow-y-auto lg:max-h-[28rem] lg:flex-1",
				children: tasks.map((task) => {
					const active = task.id === activeTaskId;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: cn("flex items-center rounded-control pr-1", active && "bg-accent-soft"),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-pressed": task.done,
								"aria-label": task.done ? `Mark ${task.title} not done` : `Mark ${task.title} done`,
								onClick: () => toggleTask(task.id),
								className: "pressable grid size-11 shrink-0 place-items-center",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: cn("grid size-5 place-items-center rounded-full border", task.done ? "border-accent bg-accent text-on-accent" : "border-line bg-card"),
									children: task.done && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, {
										className: "size-3",
										strokeWidth: 2.5,
										"aria-hidden": "true"
									})
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setActiveTask(task.id),
								className: "min-w-0 flex-1 py-2 text-left",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-baseline gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("truncate text-sm", task.done && "text-muted line-through"),
										children: task.title
									}), active && !task.done && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 text-xs font-medium text-accent",
										children: "Now"
									})]
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": `Remove ${task.title}`,
								onClick: () => removeTask(task.id),
								className: "pressable grid size-11 shrink-0 place-items-center text-faint",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, {
									className: "size-4",
									"aria-hidden": "true"
								})
							})
						]
					}, task.id);
				})
			}),
			doneCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: clearDone,
				className: "mt-2 self-start px-1 py-2 text-xs font-medium text-muted",
				children: "Clear done"
			})
		]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PomodoroApp, {});
}
//#endregion
export { Home as component };
