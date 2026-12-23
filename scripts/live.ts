/** Shows every action against a real streamer, reading only, and draws the result: tsx scripts/live.ts <address> <out.png> */
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { FakeDeck, sleep } from "../tests/harness";

const [address, out] = process.argv.slice(2) as [string, string];
const ids: string[] = JSON.parse(readFileSync("com.ian.hifi-rose.sdPlugin/manifest.json", "utf8")).Actions.map((a: any) => a.UUID.replace("com.ian.hifi-rose.", ""));
const deck = await new FakeDeck({ address }).start();
for (const id of ids) deck.event("willAppear", id);
await sleep(7000);
const live = ids.filter((id) => deck.of("setImage", id).at(-1)?.payload.image);
const cells = live.map((id, i) => {
	const uri: string = deck.of("setImage", id).at(-1).payload.image;
	const png = uri.startsWith("data:image/svg") ? `data:image/png;base64,${new Resvg(Buffer.from(uri.split(",")[1]!, "base64").toString(), { font: { loadSystemFonts: true } }).render().asPng().toString("base64")}` : uri;
	return `<image x="${(i % 8) * 152 + 4}" y="${Math.floor(i / 8) * 152 + 4}" width="144" height="144" href="${png}"/>`;
});
writeFileSync(out, new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="1216" height="${Math.ceil(live.length / 8) * 152}"><rect width="100%" height="100%" fill="#111"/>${cells.join("")}</svg>`).render().asPng());
for (const id of ["volume-dial", "playing-dial"]) console.log(id, JSON.stringify(deck.of("setFeedback", id).at(-1)?.payload, (_k, v) => (typeof v === "string" && v.length > 60 ? `${v.slice(0, 25)}… ${v.length}` : v)));
console.log("alerts", deck.sent.filter((m) => m.event === "showAlert").length, "stderr", deck.stderr || "none");
deck.stop();
process.exit(0);
