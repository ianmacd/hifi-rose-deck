/**
 * All key artwork, as 144 x 144 SVG. Stream Deck draws SVG with a basic renderer, so this keeps to shapes, gradients
 * and opacity: no filters, masks or clip paths.
 */
import { fit } from "./text";

const FONT = "Segoe UI, Arial, sans-serif";

export function esc(s: string): string {
	return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

type Palette = readonly [from: string, to: string, glow: string];

/** One hue per family, so that a page of keys can be read by colour. */
export const PALETTES = {
	home: ["#ff9a3d", "#d6246e", "#ffe28a"],
	back: ["#19c9b4", "#0b4f8a", "#a5fff0"],
	playing: ["#ff4fa3", "#5b1fb8", "#ffc1ec"],
	clock: ["#3a55e8", "#1a0f52", "#8fd0ff"],
	screen: ["#23b5ff", "#1b3fb5", "#c4f1ff"],
	standby: ["#4a2fa8", "#0d0a33", "#b9a2ff"],
	input: ["#22c77a", "#065a63", "#c5ffd9"],
	inputOff: ["#2f5550", "#12262b", "#7fb3a6"],
	vuOff: ["#4a4550", "#17151c", "#8d8797"],
	previous: ["#7a5cff", "#2b1a8f", "#d3c8ff"],
	play: ["#ff5a5f", "#a3123f", "#ffd0a8"],
	pause: ["#ff8a2b", "#c01f4a", "#ffe3a3"],
	next: ["#5c7cff", "#1a2f9c", "#c8d8ff"],
	repeat: ["#ffb81f", "#c7480a", "#fff0a6"],
	shuffle: ["#9bd62a", "#0f7a4c", "#f2ffb0"],
	modeOff: ["#4b5163", "#1c1f2b", "#8f98b3"],
	volume: ["#1fd0e8", "#1450b0", "#c9fbff"],
	mute: ["#ff5b4d", "#7d0f2e", "#ffc3b0"],
	seek: ["#d95cff", "#4b1a9e", "#f5cfff"],
	sleep: ["#5b6cff", "#2a0f5e", "#ffd9a0"],
	restart: ["#ff9f1c", "#8f2a0b", "#ffe6a8"],
	power: ["#ff3d4f", "#5e0718", "#ffb0a8"],
	title: ["#ff5fa0", "#571a63", "#ffc7e0"],
	album: ["#ffab40", "#7a2a28", "#ffe5b0"],
	artist: ["#35d0a5", "#0f4a68", "#c6ffe9"],
	info: ["#4fa8ff", "#1f2f80", "#cbe6ff"],
	signal: ["#ffd23f", "#8a3d12", "#fff3b8"],
	device: ["#ff6f91", "#3d2a7a", "#ffd3de"],
	problem: ["#5a5f70", "#1b1d26", "#9aa0b5"],
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;

function svg(p: Palette, body: string, defs = ""): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144" viewBox="0 0 144 144"><defs>` +
		`<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>` +
		`<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p[2]}" stop-opacity="0.6"/><stop offset="1" stop-color="${p[2]}" stop-opacity="0"/></radialGradient>` +
		`<linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="24" x2="0" y2="96"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>` +
		`<linearGradient id="badge" gradientUnits="userSpaceOnUse" x1="0" y1="-26" x2="0" y2="26"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>` +
		`<linearGradient id="foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.45"/></linearGradient>` +
		`${defs}</defs><rect width="144" height="144" fill="url(#bg)"/>` +
		`<circle cx="22" cy="12" r="70" fill="#ffffff" fill-opacity="0.07"/><circle cx="132" cy="120" r="58" fill="#000000" fill-opacity="0.08"/>` +
		`<circle cx="72" cy="58" r="66" fill="url(#glow)"/><rect y="88" width="144" height="56" fill="url(#foot)"/>${body}</svg>`
	);
}

function text(s: string, x: number, y: number, size: number, o: { fill?: string; anchor?: string; weight?: number; opacity?: number } = {}): string {
	return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${o.weight ?? 700}" text-anchor="${o.anchor ?? "middle"}" fill="${o.fill ?? "#ffffff"}" fill-opacity="${o.opacity ?? 1}">${esc(s)}</text>`;
}

function label(s: string): string {
	const f = fit(s, 132, 1, [20, 18, 16, 14, 12]);
	return text(f.lines[0] ?? "", 72, 130, f.size);
}

const line = (d: string, width = 8, stroke = "url(#ink)", extra = ""): string =>
	`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const fill = (d: string, colour = "url(#ink)", extra = ""): string => `<path d="${d}" fill="${colour}" stroke="${colour}" stroke-width="5" stroke-linejoin="round" ${extra}/>`;
const shade = (inner: string): string => `<g transform="translate(0 4)" opacity="0.28">${inner}</g>`;
/** A line with a soft drop shadow. */
const drawn = (d: string, width = 8): string => shade(line(d, width, "#000000")) + line(d, width);
const solid = (d: string): string => shade(fill(d, "#000000")) + fill(d);

// ---------- Remote control ----------

export function home(): string {
	return svg(
		PALETTES.home,
		solid("M72 26 L112 60 L102 60 L102 96 L42 96 L42 60 L32 60 Z") +
			`<rect x="62" y="68" width="20" height="29" rx="4" fill="#d6246e"/><rect x="64.500" y="70.500" width="15" height="26" rx="2.500" fill="#ffd257"/><circle cx="76" cy="84" r="1.800" fill="#b3400f"/>` +
			`<rect x="88" y="30" width="9" height="16" rx="2" fill="#ffffff"/>` +
			label("Home"),
	);
}

export function back(): string {
	return svg(PALETTES.back, drawn("M54 32 L32 54 L54 76 M34 54 L88 54 A20 20 0 0 1 88 94 L58 94", 10) + label("Back"));
}

export function nowPlaying(): string {
	const bars = [
		[88, 26, "#ffe066"],
		[98, 42, "#7dffcf"],
		[108, 18, "#8fd0ff"],
	]
		.map(([x, h, c]) => `<rect x="${x}" y="${84 - Number(h)}" width="7" height="${h}" rx="3" fill="${c}"/>`)
		.join("");
	return svg(
		PALETTES.playing,
		`<rect x="22" y="28" width="100" height="68" rx="10" fill="#000000" fill-opacity="0.25" transform="translate(0 4)"/><rect x="22" y="28" width="100" height="68" rx="10" fill="#22093f" stroke="url(#ink)" stroke-width="5"/>` +
			vinyl(54, 62, 24, "#ff4fa3") +
			bars +
			label("Now Playing"),
	);
}

function vinyl(x: number, y: number, r: number, colour: string): string {
	return (
		`<circle cx="${x}" cy="${y}" r="${r}" fill="#0c0714"/><circle cx="${x}" cy="${y}" r="${r * 0.82}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.500"/>` +
		`<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.500"/><circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="${colour}"/><circle cx="${x}" cy="${y}" r="${r * 0.1}" fill="#ffffff"/>`
	);
}

export function clock(): string {
	const ticks = Array.from({ length: 12 }, (_, i) => {
		const a = (i * Math.PI) / 6;
		const inner = i % 3 === 0 ? 27 : 30;
		const p = (r: number): string => `${(72 + r * Math.sin(a)).toFixed(1)} ${(60 - r * Math.cos(a)).toFixed(1)}`;
		return line(`M${p(inner)} L${p(33)}`, i % 3 === 0 ? 4 : 2, "#1a0f52");
	}).join("");
	return svg(
		PALETTES.clock,
		`<circle cx="72" cy="64" r="42" fill="#000000" fill-opacity="0.28"/><circle cx="72" cy="60" r="42" fill="url(#rim)"/><circle cx="72" cy="60" r="36" fill="#f4f8ff"/>` +
			ticks +
			line("M72 60 L56 49", 6, "#2437b8") +
			line("M72 60 L90 42", 4.5, "#2437b8") +
			line("M72 66 L72 34", 2.5, "#ff5a3d") +
			`<circle cx="72" cy="60" r="4.500" fill="#ff5a3d"/>` +
			label("Clock"),
		`<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff0ff"/><stop offset="1" stop-color="#b06bff"/></linearGradient>`,
	);
}

export function screen(): string {
	const rays = Array.from({ length: 8 }, (_, i) => {
		const a = (i * Math.PI) / 4;
		return line(`M${(72 + 17 * Math.cos(a)).toFixed(1)} ${(56 + 17 * Math.sin(a)).toFixed(1)} L${(72 + 23 * Math.cos(a)).toFixed(1)} ${(56 + 23 * Math.sin(a)).toFixed(1)}`, 4, "#ffd84a");
	}).join("");
	return svg(
		PALETTES.screen,
		`<rect x="22" y="30" width="100" height="60" rx="9" fill="#000000" fill-opacity="0.28"/><rect x="22" y="26" width="100" height="60" rx="9" fill="#0a1c4d" stroke="url(#ink)" stroke-width="5"/>` +
			rays +
			`<circle cx="72" cy="56" r="11" fill="#ffd84a"/>` +
			line("M56 98 L88 98", 7) +
			label("Screen"),
	);
}

export function standby(): string {
	const star = (x: number, y: number, r: number, c: string): string =>
		`<path d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z" fill="${c}"/>`;
	const moon = "M78 24 A37 37 0 1 0 104 76 A30 30 0 0 1 78 24 Z";
	return svg(
		PALETTES.standby,
		shade(`<path d="${moon}" fill="#000000"/>`) +
			`<path d="${moon}" fill="url(#moon)"/>` +
			star(101, 36, 9, "#ffffff") +
			star(118, 58, 6, "#8fd0ff") +
			star(90, 55, 5, "#ffd9a0") +
			label("Standby"),
		`<linearGradient id="moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c9"/><stop offset="1" stop-color="#ffb347"/></linearGradient>`,
	);
}

export function restart(): string {
	return svg(PALETTES.restart, drawn("M100 44 A34 34 0 1 0 106 64", 10) + solid("M106 24 L106 50 L82 46 Z") + label("Restart"));
}

export function power(): string {
	return svg(PALETTES.power, drawn("M52 38 A34 34 0 1 0 92 38 M72 24 L72 58", 10) + label("Power Off"));
}

/** Shown while a key that must be held is held. `part` runs from 0 to 1. */
export function holding(p: PaletteName, part: number, what: string): string {
	const end = Math.min(0.999, Math.max(0.001, part)) * 2 * Math.PI;
	return svg(
		PALETTES[p],
		`<circle cx="72" cy="58" r="36" fill="none" stroke="#000000" stroke-opacity="0.3" stroke-width="10"/>` +
			line(`M72 22 A36 36 0 ${end > Math.PI ? 1 : 0} 1 ${(72 + 36 * Math.sin(end)).toFixed(1)} ${(58 - 36 * Math.cos(end)).toFixed(1)}`, 10) +
			text("Hold", 72, 65, 20) +
			label(what),
	);
}

// ---------- Inputs ----------

export type InputInfo = { name: string; short: string };
/** The RS151's inputs, by the API's "funcMode". */
export const INPUTS: Record<number, InputInfo> = {
	0: { name: "Rose (internal player)", short: "Rose" },
	4: { name: "USB", short: "USB" },
	2: { name: "Optical", short: "Optical" },
	130: { name: "Coaxial", short: "Coaxial" },
	5: { name: "AES/EBU", short: "AES/EBU" },
	3: { name: "HDMI eARC", short: "eARC" },
	1: { name: "Line in", short: "Line In" },
	6: { name: "Bluetooth", short: "Bluetooth" },
};

export const inputName = (mode: number): string => INPUTS[mode]?.short ?? `Input ${mode}`;

function inputGlyph(mode: number, dark: string): string {
	switch (mode) {
		case 0: {
			const petals = Array.from({ length: 5 }, (_, i) => `<ellipse cx="72" cy="40" rx="14" ry="17" fill="${i % 2 ? "#ff8fbd" : "#ff5f9e"}" transform="rotate(${i * 72} 72 58)"/>`).join("");
			return shade(`<circle cx="72" cy="58" r="33" fill="#000000"/>`) + petals + `<circle cx="72" cy="58" r="12" fill="#ffe066"/><circle cx="72" cy="58" r="5.500" fill="#ff9a3d"/>`;
		}
		case 4:
			return (
				drawn("M72 94 L72 34 M72 78 L48 64 L48 52 M72 70 L96 56 L96 46", 7) +
				solid("M72 20 L81 35 L63 35 Z") +
				`<circle cx="72" cy="94" r="8.500" fill="url(#ink)"/><circle cx="48" cy="49" r="7" fill="#ffe066"/><rect x="89.500" y="37" width="13" height="13" rx="2" fill="#7dffcf"/>`
			);
		case 2:
			return (
				solid("M46 32 L98 32 L98 74 L86 88 L58 88 L46 74 Z") +
				`<rect x="56" y="44" width="32" height="28" rx="5" fill="${dark}"/><circle cx="72" cy="58" r="15" fill="#ff3b3b" fill-opacity="0.35"/><circle cx="72" cy="58" r="8" fill="#ff4b4b"/><circle cx="70" cy="56" r="2.800" fill="#ffd6d0"/>`
			);
		case 130:
			return socket(72, 58, 34, "#ff9a3d", dark);
		case 1:
			return socket(48, 58, 21, "#ffffff", dark) + socket(96, 58, 21, "#ff4b4b", dark);
		case 5: {
			const pin = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="6" fill="#ffd257"/>`;
			return shade(`<circle cx="72" cy="58" r="36" fill="#000000"/>`) + `<circle cx="72" cy="58" r="36" fill="url(#ink)"/><circle cx="72" cy="58" r="27" fill="${dark}"/><rect x="66" y="22" width="12" height="12" rx="3" fill="${dark}"/>` + pin(59, 51) + pin(85, 51) + pin(72, 72);
		}
		case 3:
			return solid("M34 40 L110 40 L110 62 L98 76 L46 76 L34 62 Z") + `<path d="M43 48 L101 48 L101 60 L94 68 L50 68 L43 60 Z" fill="${dark}"/>` + [54, 63, 72, 81, 90].map((x) => `<rect x="${x - 2}" y="53" width="4" height="9" rx="1" fill="#ffd257"/>`).join("");
		case 6:
			return `<rect x="46" y="20" width="52" height="76" rx="26" fill="#000000" fill-opacity="0.25" transform="translate(0 4)"/><rect x="46" y="20" width="52" height="76" rx="26" fill="#2f7bff"/>` + line("M58 44 L86 72 L72 86 L72 30 L86 44 L58 72", 6, "#ffffff");
		default:
			return drawn("M38 58 L92 58 M74 38 L94 58 L74 78", 9) + line("M108 30 L108 86", 8);
	}
}

function socket(x: number, y: number, r: number, ring: string, dark: string): string {
	return shade(`<circle cx="${x}" cy="${y}" r="${r}" fill="#000000"/>`) + `<circle cx="${x}" cy="${y}" r="${r}" fill="${ring}"/><circle cx="${x}" cy="${y}" r="${r * 0.68}" fill="${dark}"/><circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="#e9edf2"/><circle cx="${x}" cy="${y}" r="${r * 0.18}" fill="${dark}"/>`;
}

/** The input switch, showing the input in use. */
export function input(mode: number): string {
	return svg(PALETTES.input, inputGlyph(mode, "#06343d") + label(inputName(mode)));
}

/** One fixed input: bright when it is in use. */
export function inputSelect(mode: number, active: boolean | undefined): string {
	const p = active === false ? PALETTES.inputOff : PALETTES.input;
	const lamp = active ? `<circle cx="126" cy="18" r="10" fill="#7dffcf" fill-opacity="0.35"/><circle cx="126" cy="18" r="6" fill="#d8ffe9"/>` : "";
	return svg(p, (active === false ? `<g opacity="0.62">${inputGlyph(mode, "#12262b")}</g>` : inputGlyph(mode, "#06343d")) + lamp + label(inputName(mode)));
}

export function inputToggle(): string {
	return svg(PALETTES.input, drawn("M34 44 L104 44 M88 28 L106 44 L88 60 M110 78 L40 78 M56 62 L38 78 L56 94", 9) + label("Input"));
}

// ---------- VU meter ----------

export const VU_NAMES = ["Off", "Rose", "Green", "Purple", "Red", "White", "A", "B", "C", "D", "E", "F", "RA180"];
const VU_COLOURS: Palette[] = [
	PALETTES.vuOff,
	["#ff6fa8", "#7a1550", "#ffd0e2"],
	["#3ddc6f", "#0b5a3a", "#d0ffd9"],
	["#a05cff", "#3a1287", "#e4d0ff"],
	["#ff4a4a", "#7a0c1c", "#ffc9bd"],
	["#dfe6f2", "#66708a", "#ffffff"],
	["#ffb347", "#8a3a0a", "#ffe9b8"],
	["#2fc4ff", "#0f3f8f", "#c9f2ff"],
	["#2fe0c2", "#0a5560", "#cafff4"],
	["#ffd93b", "#8f5a05", "#fff6bd"],
	["#ff7a3d", "#7a1f2e", "#ffd7b8"],
	["#7a8cff", "#252a87", "#d5dcff"],
	["#f0a860", "#4a2415", "#ffe6c4"],
];

function meter(on: boolean, needle: number, accent: string): string {
	const a = needle * 0.8;
	const tip = `${(72 + 46 * Math.sin(a)).toFixed(1)} ${(88 - 46 * Math.cos(a)).toFixed(1)}`;
	const ticks = Array.from({ length: 9 }, (_, i) => {
		const t = (-1 + i / 4) * 0.8;
		const p = (r: number): string => `${(72 + r * Math.sin(t)).toFixed(1)} ${(88 - r * Math.cos(t)).toFixed(1)}`;
		return line(`M${p(43)} L${p(50)}`, 3, i > 5 ? "#e8323c" : on ? "#3b2a1c" : "#77727f");
	}).join("");
	return (
		`<rect x="16" y="30" width="112" height="68" rx="10" fill="#000000" fill-opacity="0.35"/><rect x="16" y="26" width="112" height="68" rx="10" fill="#15121a"/>` +
		`<rect x="22" y="32" width="100" height="56" rx="6" fill="${on ? "url(#face)" : "#2c2933"}"/>${ticks}` +
		line(`M72 88 L${tip}`, 3.5, on ? "#d9202e" : "#8d8797") +
		`<path d="M58 88 A14 14 0 0 1 86 88 Z" fill="${on ? accent : "#46424f"}"/>`
	);
}

const FACE = (colour: string): string => `<radialGradient id="face" cx="0.5" cy="0.9" r="0.9"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="${colour}"/></radialGradient>`;

export function vuPower(on: boolean): string {
	const p = on ? (["#ffb347", "#a32a1a", "#fff0b8"] as const) : PALETTES.vuOff;
	return svg(p, meter(on, on ? 0.45 : -1, "#a32a1a") + label(on ? "VU On" : "VU Off"), FACE("#ffd98a"));
}

export function vuStyle(mode: number, name = VU_NAMES[mode] ?? `Style ${mode}`): string {
	const p = VU_COLOURS[mode] ?? VU_COLOURS[(mode % (VU_COLOURS.length - 1)) + 1]!;
	return svg(p, meter(mode !== 0, mode === 0 ? -1 : 0.1 + ((mode * 7) % 5) * 0.12, p[1]) + label(mode === 0 ? "Style: Off" : name.length < 3 ? `Style ${name}` : name), FACE(p[0]));
}

// ---------- Transport ----------

export function previous(): string {
	return svg(PALETTES.previous, solid("M106 30 L106 90 L62 60 Z") + solid("M68 30 L68 90 L38 60 Z") + drawn("M34 32 L34 88", 8) + label("Previous"));
}

export function next(): string {
	return svg(PALETTES.next, solid("M38 30 L38 90 L82 60 Z") + solid("M76 30 L76 90 L106 60 Z") + drawn("M110 32 L110 88", 8) + label("Next"));
}

/** `part` is how much of the track has played, from 0 to 1. */
export function playPause(playing: boolean | undefined, part?: number): string {
	const bar =
		part === undefined
			? ""
			: `<rect x="16" y="102" width="112" height="6" rx="3" fill="#000000" fill-opacity="0.35"/><rect x="16" y="102" width="${Math.max(6, 112 * Math.min(1, part)).toFixed(1)}" height="6" rx="3" fill="#ffe28a"/>`;
	const pauseGlyph = (x: number, h: number): string => solid(`M${x} ${58 - h} L${x + 14} ${58 - h} L${x + 14} ${58 + h} L${x} ${58 + h} Z`);
	if (playing === undefined) return svg(PALETTES.play, solid("M28 30 L28 86 L72 58 Z") + pauseGlyph(82, 28) + pauseGlyph(106, 28) + label("Play / Pause"));
	return playing ? svg(PALETTES.pause, pauseGlyph(47, 30) + pauseGlyph(83, 30) + bar + label("Pause")) : svg(PALETTES.play, solid("M52 26 L52 90 L104 58 Z") + bar + label("Play"));
}

/** The streamer's repeat modes: 0 is off, 2 is all, and any other is one. */
export function repeat(mode: number | undefined): string {
	const off = mode === 0;
	const one = mode !== undefined && mode !== 0 && mode !== 2;
	return svg(
		off ? PALETTES.modeOff : PALETTES.repeat,
		drawn("M34 58 L34 50 Q34 38 46 38 L104 38 M92 24 L107 38 L92 52 M110 62 L110 70 Q110 82 98 82 L40 82 M52 68 L37 82 L52 96", 8) +
			(one ? `<circle cx="72" cy="60" r="16" fill="#8f2a0b"/>${text("1", 72, 68, 23)}` : "") +
			label(mode === undefined ? "Repeat" : off ? "Repeat Off" : one ? "Repeat One" : "Repeat All"),
	);
}

export function shuffle(on: boolean | undefined): string {
	return svg(
		on === false ? PALETTES.modeOff : PALETTES.shuffle,
		drawn("M32 82 L46 82 C70 82 72 38 98 38 L108 38 M96 25 L110 38 L96 51", 8) + drawn("M32 38 L46 38 C54 38 59 43 63 49 M81 71 C85 77 90 82 98 82 L108 82 M96 69 L110 82 L96 95", 8) + label(on === undefined ? "Shuffle" : on ? "Shuffle On" : "Shuffle Off"),
	);
}

export function seek(seconds: number): string {
	const forward = seconds >= 0;
	const arc = forward ? "M70 28 A34 34 0 1 0 106 62" : "M74 28 A34 34 0 1 1 38 62";
	const head = forward ? "M72 17 L72 39 L89 28 Z" : "M72 17 L72 39 L55 28 Z";
	return svg(PALETTES.seek, drawn(arc, 8) + solid(head) + text(String(Math.abs(seconds)), 72, 72, 27) + label(forward ? "Forward" : "Rewind"));
}

// ---------- Volume ----------

const SPEAKER = "M30 48 L44 48 L62 32 L62 86 L44 70 L30 70 Z";

function levelBar(level: number, max: number): string {
	return `<rect x="16" y="104" width="112" height="6" rx="3" fill="#000000" fill-opacity="0.35"/><rect x="16" y="104" width="${Math.max(0, (112 * level) / max).toFixed(1)}" height="6" rx="3" fill="#ffe066"/>`;
}

export function volumeStep(direction: 1 | -1, level?: number, max = 99): string {
	const sign = direction > 0 ? "M80 58 L114 58 M97 41 L97 75" : "M80 58 L114 58";
	return svg(PALETTES.volume, solid(SPEAKER) + drawn(sign, 10) + (level === undefined ? "" : levelBar(level, max)) + label(level === undefined ? (direction > 0 ? "Volume Up" : "Volume Down") : `Volume ${level}`));
}

export function volumePreset(target: number, level?: number, max = 99): string {
	return svg(PALETTES.volume, solid("M22 52 L32 52 L46 38 L46 80 L32 66 L22 66 Z") + text(String(target), 90, 74, 44) + (level === undefined ? "" : levelBar(level, max)) + label("Set Volume"));
}

export function mute(muted: boolean | undefined): string {
	const waves = drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 8);
	const cross = drawn("M80 44 L110 74 M110 44 L80 74", 9);
	return svg(muted === false ? PALETTES.volume : PALETTES.mute, solid(SPEAKER) + (muted === false ? waves : cross) + label(muted === undefined ? "Mute" : muted ? "Muted" : "Sound On"));
}

// ---------- Sleep timer ----------

export function sleepTimer(minutes: number | undefined, fixed?: number): string {
	const on = !!minutes;
	const part = on ? Math.min(1, minutes / 90) : 0;
	const end = Math.max(0.001, Math.min(0.999, part)) * 2 * Math.PI;
	const big = on ? String(minutes) : fixed ? String(fixed) : "Z";
	return svg(
		on ? PALETTES.sleep : minutes === undefined ? PALETTES.sleep : PALETTES.modeOff,
		`<circle cx="72" cy="60" r="36" fill="#000000" fill-opacity="0.25" stroke="#ffffff" stroke-opacity="0.25" stroke-width="7"/>` +
			(on ? line(`M72 24 A36 36 0 ${end > Math.PI ? 1 : 0} 1 ${(72 + 36 * Math.sin(end)).toFixed(1)} ${(60 - 36 * Math.cos(end)).toFixed(1)}`, 7, "#ffc46b") : "") +
			text(big, 72, 71, 32) +
			(big === "Z" ? text("z", 90, 50, 20, { opacity: 0.85 }) + text("z", 102, 36, 14, { opacity: 0.7 }) : "") +
			line("M62 15 L82 15", 7) +
			label(on ? "min to sleep" : minutes === undefined ? "Sleep Timer" : "Sleep: Off"),
	);
}

// ---------- Information cards ----------

export type CardKind = "title" | "album" | "artist" | "info" | "signal" | "device";

function badge(kind: CardKind, x: number, y: number, k: number): string {
	const g: Record<CardKind, string> = {
		title: line("M-4 17 L-4 -14 L16 -19 L16 8", 5) + `<ellipse cx="-10" cy="17" rx="8" ry="6.500" fill="url(#ink)"/><ellipse cx="10" cy="11" rx="8" ry="6.500" fill="url(#ink)"/>`,
		album: vinyl(0, 0, 25, "#ff8a2b"),
		artist: `<rect x="-9" y="-24" width="18" height="30" rx="9" fill="url(#ink)"/>` + line("M-17 -4 Q-17 14 0 14 Q17 14 17 -4 M0 14 L0 24 M-10 24 L10 24", 5),
		info: line("M-24 0 L-16 0 L-10 -16 L0 18 L9 -20 L15 0 L24 0", 5.5),
		signal: `<circle cx="-19" cy="0" r="7" fill="#7dffcf"/><circle cx="19" cy="-14" r="7" fill="#ff8fbd"/><circle cx="19" cy="14" r="7" fill="#8fd0ff"/>` + line("M-10 0 L0 0 M0 0 Q4 -14 10 -14 M0 0 Q4 14 10 14", 5),
		device: `<rect x="-25" y="-15" width="50" height="30" rx="5" fill="url(#ink)"/><rect x="-19" y="-9" width="28" height="18" rx="2" fill="#3d2a7a"/><circle cx="17" cy="0" r="4.500" fill="#ff5f9e"/>`,
	};
	return `<g transform="translate(${x} ${y}) scale(${k})">${g[kind].replaceAll("url(#ink)", "url(#badge)")}</g>`;
}

export function cardIcon(kind: CardKind, name: string): string {
	return svg(PALETTES[kind], badge(kind, 72, 60, 1.45) + label(name));
}

/** A key of text, with a small coloured header. */
export function card(kind: CardKind, header: string, value: string): string {
	const f = fit(value, 138, 5, [25, 22, 19, 17, 15], 98);
	const step = f.size * 1.18;
	const first = 90 - ((f.lines.length - 1) * step) / 2 + f.size * 0.35;
	return svg(
		PALETTES[kind],
		`<rect y="36" width="144" height="108" fill="#0a0812" fill-opacity="0.62"/><rect y="36" width="144" height="2.500" fill="${PALETTES[kind][2]}" fill-opacity="0.8"/>` +
			badge(kind, 21, 18, 0.5) +
			text(header, 40, 24, 16, { anchor: "start" }) +
			f.lines.map((l, i) => text(l, 72, first + i * step, f.size, { weight: 600 })).join(""),
	);
}

/** Shown on live keys when there is nothing to show. */
export function problem(message: string): string {
	const f = fit(message, 128, 2, [18, 16, 14]);
	return svg(
		PALETTES.problem,
		drawn("M40 52 Q72 24 104 52 M54 67 Q72 51 90 67", 7) + `<circle cx="72" cy="82" r="6" fill="url(#ink)"/>` + line("M44 90 L100 30", 7, "#ff6b6b") + f.lines.map((l, i) => text(l, 72, (f.lines.length > 1 ? 114 : 126) + i * 20, f.size)).join(""),
	);
}

// ---------- Plug-in and dials ----------

export function plugin(): string {
	return svg(["#ff4f8b", "#4a1fa8", "#ffd1e6"], `<g transform="translate(0 14)">${inputGlyph(0, "#000")}</g>` + [20, 32, 106, 118].map((x, i) => `<rect x="${x}" y="${72 - [14, 26, 26, 14][i]!}" width="7" height="${2 * [14, 26, 26, 14][i]!}" rx="3.500" fill="#ffffff" fill-opacity="0.85"/>`).join(""));
}

export const volumeDialIcon = (): string => svg(PALETTES.volume, dialRing() + `<g transform="translate(29 25) scale(0.6)">${solid(SPEAKER)}${drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 9)}</g>` + label("Volume Dial"));
export const playingDialIcon = (): string => svg(PALETTES.playing, dialRing() + vinyl(72, 60, 23, "#ff4fa3") + label("Now Playing"));

function dialRing(): string {
	return `<circle cx="72" cy="60" r="38" fill="#000000" fill-opacity="0.25" stroke="#ffffff" stroke-opacity="0.25" stroke-width="7"/>` + line("M45 87 A38 38 0 1 1 110 60", 7, "#ffe066");
}

/** The little picture at the left of a dial's display. */
export function dialBadge(kind: "volume" | "muted" | "disc"): string {
	const p = kind === "volume" ? PALETTES.volume : kind === "muted" ? PALETTES.mute : PALETTES.playing;
	const body = kind === "disc" ? vinyl(72, 72, 52, "#ff4fa3") : `<g transform="translate(0 14)">${solid(SPEAKER)}${kind === "muted" ? drawn("M80 44 L110 74 M110 44 L80 74", 9) : drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 8)}</g>`;
	return svg(p, body);
}

export function toDataUri(s: string): string {
	return `data:image/svg+xml;base64,${Buffer.from(s, "utf8").toString("base64")}`;
}
