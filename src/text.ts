/** Text fitting for the keys. Widths are estimates for Segoe UI Semibold, on the generous side. */

function charWidth(c: string): number {
	if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(c)) return 1.02;
	if (/[iljI.,:;'|!()[\]\u2019 ]/.test(c)) return 0.32;
	if (/[frt/\-"]/.test(c)) return 0.39;
	if (/[mwMW@%\u2026]/.test(c)) return 0.92;
	if (/[A-Z&\u00c0-\u00de]/.test(c)) return 0.69;
	return 0.55;
}

export const textWidth = (s: string, size: number): number => [...s].reduce((w, c) => w + charWidth(c), 0) * size;

function wrap(s: string, width: number, size: number): string[] {
	const lines: string[] = [];
	for (const part of s.split("\n")) {
		let current = "";
		for (const word of part.split(/\s+/).filter(Boolean)) {
			const joined = current ? `${current} ${word}` : word;
			if (textWidth(joined, size) <= width) {
				current = joined;
				continue;
			}
			if (current) lines.push(current);
			current = "";
			// A word that is too long for a line by itself is broken anywhere.
			for (const c of word) {
				if (textWidth(current + c, size) > width && current) {
					lines.push(current);
					current = "";
				}
				current += c;
			}
		}
		if (current) lines.push(current);
	}
	return lines;
}

/** The largest of `sizes` at which `s` fits in `maxLines` without breaking a word; else the smallest, cut short. */
export function fit(s: string, width: number, maxLines: number, sizes: number[], maxHeight = Infinity): { size: number; lines: string[] } {
	const clean = s.trim();
	const room = (size: number): number => Math.min(maxLines, Math.floor(maxHeight / (size * 1.18)));
	for (const size of sizes) {
		const lines = wrap(clean, width, size);
		const whole = clean.split(/\s+/).every((w) => textWidth(w, size) <= width);
		if (lines.length <= room(size) && whole) return { size, lines };
	}
	const size = sizes[sizes.length - 1]!;
	const lines = wrap(clean, width, size);
	const count = Math.max(1, room(size));
	if (lines.length <= count) return { size, lines };
	const kept = lines.slice(0, count);
	let last = [...kept[count - 1]!];
	while (last.length > 0 && textWidth(`${last.join("")}…`, size) > width) last = last.slice(0, -1);
	kept[count - 1] = `${last.join("").trimEnd()}…`;
	return { size, lines: kept };
}
