import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockRose, sleep } from "./harness";

let rose: MockRose;
let deck: FakeDeck;
beforeAll(async () => {
	rose = await new MockRose().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${rose.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), rose.stop()));

it.concurrent.each([
	["restart", "remote_bar_order.reboot"],
	["power-off", "remote_bar_order.power_onoff"],
])("%s works only when held", async (id, order) => {
	const sent = (): number => rose.writes.filter((w) => w.body.barControl === order).length;
	deck.event("willAppear", id);
	deck.event("keyDown", id);
	await sleep(900);
	deck.event("keyUp", id);
	await sleep(1000);
	expect(sent()).toBe(0);
	deck.event("keyDown", id);
	await sleep(900);
	deck.event("willDisappear", id); // Leaving the page also cancels.
	await sleep(900);
	expect(sent()).toBe(0);
	deck.event("willAppear", id);
	deck.event("keyDown", id);
	await sleep(2300);
	deck.event("keyUp", id);
	expect(sent()).toBe(1);
}, 20_000);
