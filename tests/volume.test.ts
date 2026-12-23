import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockRose, sleep, until } from "./harness";

let rose: MockRose;
let deck: FakeDeck;
beforeAll(async () => {
	rose = await new MockRose().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${rose.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), rose.stop()));

it("adds up quick volume steps, and respects the limit", async () => {
	for (const id of ["volume-up", "volume-down", "volume-set", "volume-dial"]) deck.event("willAppear", id);
	rose.volume = 50;
	for (let i = 0; i < 6; i++) deck.event("keyDown", "volume-up", { step: 3 });
	await until("68", () => rose.volume === 68);
	deck.event("keyDown", "volume-down", {});
	await until("66", () => rose.volume === 66);
	deck.event("dialRotate", "volume-dial", { step: 2 }, { ticks: -3, pressed: false });
	await until("60", () => rose.volume === 60);

	deck.setGlobals({ address: `127.0.0.1:${rose.port}`, pollSeconds: 300, volumeLimit: 62 });
	deck.event("dialRotate", "volume-dial", {}, { ticks: 30, pressed: false });
	await until("62", () => rose.volume === 62);
	deck.event("keyDown", "volume-set", { level: 95 });
	await sleep(300);
	expect(rose.volume).toBe(62);
	await sleep(2100); // Until the known level is no longer trusted.
	rose.volume = 80; // Raised elsewhere, above the limit: a step up must neither raise nor drop it.
	deck.event("keyDown", "volume-up", {});
	await sleep(300);
	expect(rose.volume).toBe(80);
	deck.event("keyDown", "volume-down", {});
	await until("78", () => rose.volume === 78);
}, 15_000);
