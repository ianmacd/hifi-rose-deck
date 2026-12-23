import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockRose, sleep } from "./harness";

const ids: string[] = JSON.parse(readFileSync("com.ian.hifi-rose.sdPlugin/manifest.json", "utf8")).Actions.map((a: any) => a.UUID.replace("com.ian.hifi-rose.", ""));
let rose: MockRose;
let deck: FakeDeck;
beforeAll(async () => {
	rose = await new MockRose().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${rose.port}`, pollSeconds: 2 }).start();
});
afterAll(() => (deck.stop(), rose.stop()));

it("changes nothing on the streamer until a key is pressed", async () => {
	expect(ids.length).toBeGreaterThan(30);
	for (const id of ids) deck.event("willAppear", id);
	await sleep(3000); // Long enough for a second round of polling.
	for (const id of ids) deck.event("didReceiveSettings", id, { step: 5, level: 70, input: 2, minutes: 30, seconds: -10 });
	for (const id of ids) deck.event("willDisappear", id);
	for (const id of ids) deck.event("willAppear", id);
	for (const id of ids) deck.event("keyUp", id); // A release without a press.
	deck.emit({ event: "systemDidWakeUp" });
	deck.setGlobals({ address: `localhost:${rose.port}`, pollSeconds: 2, volumeLimit: 20 });
	await sleep(3000);
	expect(rose.writes).toEqual([]);
	// And it did read.
	for (const p of ["get_current_state", "volume", "mute.state.get", "in.out.mode.get", "vu.mode.type.get", "signal.path.get", "sleep.time.get", "device_name"]) expect(rose.calls.map((c) => c.path)).toContain(p);
	expect(deck.words("title")).toContain("Cross Hands");
	expect(deck.picture("input-toggle")).toContain("USB");
	expect(deck.picture("volume-up")).toContain("Volume 50");
	expect(deck.of("setFeedback", "volume-dial").at(-1).payload).toMatchObject({ title: "Volume", value: "50" });
	expect(deck.stderr).toBe("");
	expect(deck.sent.filter((m) => m.event === "showAlert")).toEqual([]);

	for (const id of ids) deck.event("willDisappear", id);
	await sleep(400);
	const before = rose.calls.length;
	await sleep(2600);
	expect(rose.calls.length).toBe(before); // No polling for keys that aren't visible.
}, 30_000);
