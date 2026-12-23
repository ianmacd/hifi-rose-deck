/** Draws every key on one sheet, to look them over: tsx scripts/contact.ts <out.png> */
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import * as art from "../src/art";

const keys = [
	art.home(), art.back(), art.nowPlaying(), art.clock(), art.screen(), art.standby(), art.restart(), art.power(), art.holding("power", 0.6, "Power Off"),
	art.inputToggle(), ...Object.keys(art.INPUTS).map((m) => art.input(Number(m))),
	art.inputSelect(4, true), art.inputSelect(4, false), art.vuPower(true), art.vuPower(false), ...[0, 1, 2, 3, 4].map((m) => art.vuStyle(m)),
	...[5, 6, 7, 8, 9, 10, 11, 12].map((m) => art.vuStyle(m)), art.problem("Set IP address"),
	art.previous(), art.playPause(undefined), art.playPause(true, 0.3), art.playPause(false, 0.7), art.next(), art.repeat(undefined), art.repeat(0), art.repeat(1), art.repeat(2),
	art.shuffle(undefined), art.shuffle(false), art.seek(30), art.seek(-10), art.volumeStep(1), art.volumeStep(-1, 85), art.volumePreset(40, 85), art.mute(true), art.mute(false),
	art.sleepTimer(undefined), art.sleepTimer(0), art.sleepTimer(40), art.sleepTimer(0, 30), art.cardIcon("title", "Title"), art.cardIcon("album", "Album"), art.cardIcon("artist", "Artist"), art.cardIcon("info", "Format"), art.cardIcon("signal", "Signal"),
	art.cardIcon("device", "Streamer"), art.card("title", "Title", "Cross Hands (Hidden Orchestra Remix)"), art.card("album", "Album", "Reorchestrations"), art.card("artist", "Artist", "Piano Interrupted / Hidden Orchestra"), art.card("info", "Format", "PCM 24bits 44.1kHz 2ch"), art.card("signal", "Signal", "ROON\nPCM 24bits 44.1kHz 2ch"), art.plugin(), art.volumeDialIcon(), art.playingDialIcon(),
];
const size = 152;
const rows = Math.ceil(keys.length / 9);
const cells = keys.map((k, i) => {
	const png = new Resvg(k, { font: { loadSystemFonts: true, defaultFontFamily: "Segoe UI" } }).render().asPng().toString("base64");
	return `<image x="${(i % 9) * size + 4}" y="${Math.floor(i / 9) * size + 4}" width="144" height="144" href="data:image/png;base64,${png}"/>`;
});
writeFileSync(process.argv[2]!, new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${9 * size}" height="${rows * size}"><rect width="100%" height="100%" fill="#111"/>${cells.join("")}</svg>`).render().asPng());
