import * as art from "./art";
import type { Hub, Reading, Topic } from "./hub";
import { type Json, RoseError } from "./rose";
import type { VolumeControl } from "./volume";

export type Settings = Json;

export type Context = { hub: Hub; volume: VolumeControl };

/**
 * One kind of key. `press` is the only place that may change anything on the streamer: it runs only when the key is
 * pressed. `topics` are read, never written, to draw the key.
 */
export type KeySpec = {
	id: string;
	name: string;
	tooltip: string;
	/** The picture in the action list, and on the key until there is something live to show. */
	icon: () => string;
	topics?: Topic[];
	draw?: (read: (t: Topic) => Json, s: Settings) => string;
	/** Drawn even before the first reading, or while the streamer is away. */
	fallback?: (s: Settings) => string;
	press: (c: Context, s: Settings) => Promise<unknown>;
	/** Must be held, so that a stray touch does nothing. The label shown meanwhile. */
	hold?: { palette: art.PaletteName; label: string };
};

const TRANSPORT = { playPause: 17, next: 18, previous: 19, seek: 22, repeat: 24, shuffle: 25 };

const transport = async (c: Context, state: number, extra: Json = {}): Promise<void> => {
	await c.hub.client.write("current_play_state", { currentPlayState: state, ...extra });
	c.hub.refreshSoon("state");
};
const remote = (barControl: string, value?: number) => (c: Context): Promise<void> => c.hub.client.remote(barControl, value);

export function num(v: unknown, otherwise: number, low = -Infinity, high = Infinity): number {
	const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v ?? NaN);
	return Number.isFinite(n) ? Math.min(high, Math.max(low, Math.round(n))) : otherwise;
}

async function setInput(c: Context, funcMode: number): Promise<void> {
	await c.hub.client.write("input.mode.set", { funcMode });
	c.hub.patch("inout", { funcMode });
	c.hub.refreshSoon("inout", "state", "signal", "volume");
}

async function setVu(c: Context, vu_mode: number): Promise<void> {
	await c.hub.client.write("vu.mode.type.set", { vu_mode });
	c.hub.patch("vu", { vu_mode });
	c.hub.refreshSoon("vu");
}

/** The style last seen, for switching the meter back on. */
let lastVu: number | undefined;
function vuMode(d: Json): number {
	const mode = num(d.vu_mode, 0);
	if (mode > 0) lastVu = mode;
	return mode;
}

function vuName(d: Json, mode: number): string {
	const given = (d.roseOneArr ?? d.arr)?.[mode];
	return mode > 0 && typeof given === "string" ? given.replace(/\s*style$/i, "") : (art.VU_NAMES[mode] ?? `Style ${mode}`);
}

export function played(d: Json): number | undefined {
	const at = Number(d.curPosition);
	const of = Number(d.duration);
	return of > 0 && at >= 0 ? Math.min(1, at / of) : undefined;
}

/** Roon counts in seconds; every other source counts in milliseconds. */
export const ticksPerSecond = (d: Json): number => (d.playType === "ROON" ? 1 : 1000);

const levels = (d: Json): [number, number] => [num(d.volumeValue, 0), num(d.maxVolume, 99, 1)];

const cardSpec = (kind: art.CardKind, id: string, name: string, tooltip: string, topic: Topic, value: (d: Json) => unknown): KeySpec => ({
	id,
	name,
	tooltip: `${tooltip} Press to refresh.`,
	icon: () => art.cardIcon(kind, name),
	topics: [topic],
	draw: (read) => art.card(kind, name, String(value(read(topic)) || "—")),
	press: (c) => c.hub.fresh(topic),
});

const volumeStep = (direction: 1 | -1): KeySpec => ({
	id: direction > 0 ? "volume-up" : "volume-down",
	name: direction > 0 ? "Volume up" : "Volume down",
	tooltip: `Turns the volume ${direction > 0 ? "up" : "down"} by a step you choose, and shows the level.`,
	icon: () => art.volumeStep(direction),
	topics: ["volume"],
	draw: (read) => (read("volume").volumeNotSupported ? art.volumeStep(direction) : art.volumeStep(direction, ...levels(read("volume")))),
	fallback: () => art.volumeStep(direction),
	press: (c, s) => c.volume.nudge(direction * num(s.step, 2, 1, 20)),
});

export const KEYS: KeySpec[] = [
	// ---- The streamer's own screen
	{ id: "home", name: "Home", tooltip: "Shows the home screen on the streamer.", icon: art.home, press: remote("remote_bar_order.home") },
	{ id: "back", name: "Back", tooltip: "Goes back one screen on the streamer.", icon: art.back, press: remote("remote_bar_order.back") },
	{ id: "now-playing-screen", name: "Now Playing screen", tooltip: "Shows the Now Playing screen on the streamer.", icon: art.nowPlaying, press: (c) => c.hub.client.write("remote_current_play_view") },
	{ id: "clock", name: "Clock", tooltip: "Shows the clock on the streamer's screen.", icon: art.clock, press: remote("remote_bar_order.clock", 0) },
	{ id: "screen", name: "Screen on/off", tooltip: "Switches the streamer's screen on or off. The music goes on.", icon: art.screen, press: remote("remote_bar_order.screen_onoff") },
	{ id: "standby", name: "Standby", tooltip: "Puts the streamer in standby, or wakes it.", icon: art.standby, press: remote("remote_bar_order_sleep_on_off") },
	{ id: "restart", name: "Restart", tooltip: "Restarts the streamer. Hold the key for 1.5 seconds.", icon: art.restart, hold: { palette: "restart", label: "Restart" }, press: remote("remote_bar_order.reboot") },
	{ id: "power-off", name: "Power off", tooltip: "Switches the streamer off. Hold the key for 1.5 seconds.", icon: art.power, hold: { palette: "power", label: "Power Off" }, press: remote("remote_bar_order.power_onoff") },

	// ---- Inputs and VU meter
	{
		id: "input-toggle",
		name: "Input switch",
		tooltip: "Switches between two inputs, and shows the one in use.",
		icon: art.inputToggle,
		topics: ["inout"],
		draw: (read) => art.input(num(read("inout").funcMode, 0)),
		press: async (c, s) => {
			const a = num(s.inputA, 0);
			const now = num((await c.hub.fresh("inout")).funcMode, NaN);
			if (Number.isNaN(now)) throw new RoseError("The streamer didn't say which input is in use");
			await setInput(c, now === a ? num(s.inputB, 4) : a);
		},
	},
	{
		id: "input-select",
		name: "Select input",
		tooltip: "Goes straight to one input. Bright when that input is in use.",
		icon: () => art.inputSelect(4, undefined),
		topics: ["inout"],
		draw: (read, s) => art.inputSelect(num(s.input, 4), num(read("inout").funcMode, -1) === num(s.input, 4)),
		fallback: (s) => art.inputSelect(num(s.input, 4), undefined),
		press: (c, s) => setInput(c, num(s.input, 4)),
	},
	{
		id: "vu-toggle",
		name: "VU meter on/off",
		tooltip: "Switches the VU meter on the streamer's screen on or off, and shows its state.",
		icon: () => art.vuPower(true),
		topics: ["vu"],
		draw: (read) => art.vuPower(vuMode(read("vu")) > 0),
		press: async (c, s) => {
			const on = vuMode(await c.hub.fresh("vu")) > 0;
			await setVu(c, on ? 0 : s.style === "last" ? (lastVu ?? 1) : num(s.style, 1, 1));
		},
	},
	{
		id: "vu-style",
		name: "VU meter style",
		tooltip: "Steps through the VU meter styles, and shows the one in use.",
		icon: () => art.vuStyle(1, "VU Style"),
		topics: ["vu"],
		draw: (read) => {
			const mode = vuMode(read("vu"));
			return art.vuStyle(mode, vuName(read("vu"), mode));
		},
		press: async (c, s) => {
			const d = await c.hub.fresh("vu");
			const count = Array.isArray(d.arr) && d.arr.length > 1 ? d.arr.length : art.VU_NAMES.length;
			const step = s.direction === "previous" ? -1 : 1;
			let next = (vuMode(d) + step + count) % count;
			if (next === 0 && s.skipOff) next = step > 0 ? 1 : count - 1;
			await setVu(c, next);
		},
	},

	// ---- Transport
	{ id: "previous", name: "Previous", tooltip: "Goes to the previous track.", icon: art.previous, press: (c) => transport(c, TRANSPORT.previous) },
	{
		id: "play-pause",
		name: "Play / Pause",
		tooltip: "Plays or pauses. Shows the state and how much of the track has played.",
		icon: () => art.playPause(undefined),
		topics: ["state"],
		draw: (read) => art.playPause(!!read("state").isPlaying, played(read("state"))),
		fallback: () => art.playPause(undefined),
		press: (c) => transport(c, TRANSPORT.playPause),
	},
	{ id: "next", name: "Next", tooltip: "Goes to the next track.", icon: art.next, press: (c) => transport(c, TRANSPORT.next) },
	{
		id: "repeat",
		name: "Repeat",
		tooltip: "Steps through the repeat modes, and shows the one in use.",
		icon: () => art.repeat(undefined),
		topics: ["state"],
		draw: (read) => art.repeat(num(read("state").repeatMode, 0)),
		fallback: () => art.repeat(undefined),
		press: (c) => transport(c, TRANSPORT.repeat),
	},
	{
		id: "shuffle",
		name: "Shuffle",
		tooltip: "Switches shuffle on or off, and shows its state.",
		icon: () => art.shuffle(undefined),
		topics: ["state"],
		draw: (read) => art.shuffle(num(read("state").shuffleMode, 0) !== 0),
		fallback: () => art.shuffle(undefined),
		press: (c) => transport(c, TRANSPORT.shuffle),
	},
	{
		id: "seek",
		name: "Seek",
		tooltip: "Jumps forward or back in the track by the seconds you choose.",
		icon: () => art.seek(30),
		fallback: (s) => art.seek(num(s.seconds, 30, -600, 600)),
		press: async (c, s) => {
			const d: Json = (await c.hub.fresh("state")).data ?? {};
			const length = Number(d.duration);
			if (!(length > 0)) throw new RoseError("This source can't seek");
			const to = Number(d.curPosition) + num(s.seconds, 30, -600, 600) * ticksPerSecond(d);
			await transport(c, TRANSPORT.seek, { currentPlaySeekto: Math.round(Math.min(Math.max(0, to), length - ticksPerSecond(d))) });
		},
	},

	// ---- Volume
	volumeStep(1),
	volumeStep(-1),
	{
		id: "volume-set",
		name: "Set volume",
		tooltip: "Goes straight to a volume you choose.",
		icon: () => art.volumePreset(30),
		topics: ["volume"],
		draw: (read, s) => art.volumePreset(num(s.level, 30, 0, 99), ...levels(read("volume"))),
		fallback: (s) => art.volumePreset(num(s.level, 30, 0, 99)),
		press: (c, s) => c.volume.set(num(s.level, 30, 0, 99)),
	},
	{
		id: "mute",
		name: "Mute",
		tooltip: "Mutes the sound or brings it back, and shows the state.",
		icon: () => art.mute(undefined),
		topics: ["mute"],
		draw: (read) => art.mute(num(read("mute").mute, 0) !== 0),
		fallback: () => art.mute(undefined),
		press: async (c) => {
			await c.hub.client.remote("remote_bar_order.mute");
			c.hub.refreshSoon("mute");
		},
	},

	// ---- Sleep timer
	{
		id: "sleep-timer",
		name: "Sleep timer",
		tooltip: "Sets the streamer's sleep timer, and shows the minutes left.",
		icon: () => art.sleepTimer(undefined),
		topics: ["sleep"],
		draw: (read, s) => art.sleepTimer(num(read("sleep").timer, 0, 0), num(s.minutes, 0, 0, 90)),
		fallback: () => art.sleepTimer(undefined),
		press: async (c, s) => {
			const left = num((await c.hub.fresh("sleep")).timer, 0, 0);
			const fixed = num(s.minutes, 0, 0, 90);
			// Either a fixed time, on or off; or ten minutes more at each press, and off after 90.
			const minutes = fixed ? (left ? 0 : fixed) : left >= 90 ? 0 : (Math.floor(left / 10) + 1) * 10;
			await c.hub.client.remote("remote_bar_order.timer", Math.round(minutes / 10) + 1);
			c.hub.patch("sleep", { timer: minutes });
			c.hub.refreshSoon("sleep");
		},
	},

	// ---- Information
	cardSpec("title", "title", "Title", "The title of the track.", "state", (d) => d.titleName),
	cardSpec("album", "album", "Album", "The album.", "state", (d) => d.albumName),
	cardSpec("artist", "artist", "Artist", "The artist.", "state", (d) => d.artistName),
	cardSpec("info", "format", "Format", "The format of the track, such as PCM 24bits 96kHz.", "state", (d) => d.trackInfo),
	cardSpec("signal", "signal", "Signal", "The source, and the signal it gives.", "signal", (d) => [d.item?.playType, d.item?.source].filter(Boolean).join("\n")),
	cardSpec("device", "device", "Streamer", "The streamer's model and firmware.", "device", (d) => [d.data?.deviceName, d.data?.deviceVersion].filter(Boolean).join("\n")),
];

/** The state topic keeps its values one level down. */
export function unwrap(topic: Topic, r: Reading): Json | undefined {
	return topic === "state" ? r.data?.data : r.data;
}
