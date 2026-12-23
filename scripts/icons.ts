/** Writes the manifest and every PNG from the action table: npm run icons */
import { mkdirSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

import { KEYS } from "../src/actions";
import * as art from "../src/art";

const ROOT = "com.ian.hifi-rose.sdPlugin";
const UUID = "com.ian.hifi-rose";

function png(svg: string, path: string, size: number): void {
	for (const [suffix, k] of [["", 1], ["@2x", 2]] as const) {
		const r = new Resvg(svg, { fitTo: { mode: "width", value: size * k }, font: { loadSystemFonts: true, defaultFontFamily: "Segoe UI" } });
		writeFileSync(`${ROOT}/${path}${suffix}.png`, r.render().asPng());
	}
}

type Entry = { id: string; name: string; tooltip: string; icon: () => string; extra?: object };
const dial = (rotate: string, push: string): object => ({
	Controllers: ["Encoder"],
	Encoder: { layout: "layouts/dial.json", TriggerDescription: { Rotate: rotate, Push: push, Touch: push } },
});
const entries: Entry[] = [
	...KEYS.map((k) => ({ ...k, extra: k.hold ? { SupportedInMultiActions: false } : {} })),
	{ id: "cover", name: "Album cover", tooltip: "The cover of the album that is playing. Press to play or pause.", icon: () => art.cardIcon("album", "Cover") },
	{ id: "volume-dial", name: "Volume dial", tooltip: "Turn for volume. Push to mute.", icon: art.volumeDialIcon, extra: dial("Volume", "Mute") },
	{ id: "playing-dial", name: "Now playing dial", tooltip: "Shows the cover, title, artist and progress. Push to play or pause, turn to skip.", icon: art.playingDialIcon, extra: dial("Previous or next track", "Play or pause") },
];

for (const e of entries) {
	mkdirSync(`${ROOT}/imgs/actions/${e.id}`, { recursive: true });
	png(e.icon(), `imgs/actions/${e.id}/key`, 72);
	png(e.icon(), `imgs/actions/${e.id}/icon`, 20);
}
mkdirSync(`${ROOT}/imgs/plugin`, { recursive: true });
png(art.plugin(), "imgs/plugin/marketplace", 256);
png(art.plugin(), "imgs/plugin/category-icon", 28);

const manifest = {
	$schema: "https://schemas.elgato.com/streamdeck/plugins/manifest.json",
	Name: "HiFi Rose",
	Version: "1.0.2.0",
	Author: "Ian Macdonald",
	Actions: entries.map((e) => ({
		Name: e.name,
		UUID: `${UUID}.${e.id}`,
		Icon: `imgs/actions/${e.id}/icon`,
		Tooltip: e.tooltip,
		PropertyInspectorPath: "ui/settings.html",
		Controllers: ["Keypad"],
		States: [{ Image: `imgs/actions/${e.id}/key`, ShowTitle: false }],
		...e.extra,
	})),
	Category: "HiFi Rose",
	CategoryIcon: "imgs/plugin/category-icon",
	CodePath: "bin/plugin.js",
	Description: "Controls a HiFi Rose network streamer, such as the RS151, over your own network.",
	Icon: "imgs/plugin/marketplace",
	SDKVersion: 3,
	Software: { MinimumVersion: "7.1" },
	OS: [{ Platform: "windows", MinimumVersion: "10" }],
	Nodejs: { Version: "24" },
	UUID,
};
writeFileSync(`${ROOT}/manifest.json`, `${JSON.stringify(manifest, null, "\t")}\n`);
console.log(`${entries.length} actions`);
