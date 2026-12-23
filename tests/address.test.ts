import { afterAll, beforeAll, expect, it } from "vitest";
import { fit, textWidth } from "../src/text";
import { parseAddress, tokenFromDeviceId } from "../src/rose";
import { FakeDeck, MockRose, sleep, until } from "./harness";

it("reads addresses", () => {
	expect(parseAddress(" 192.168.1.50 ")).toEqual({ host: "192.168.1.50", port: 9283 });
	expect(parseAddress("https://192.168.1.50:9283/x")).toEqual({ host: "192.168.1.50", port: 9283 });
	expect(parseAddress("rose.local:1234")).toEqual({ host: "rose.local", port: 1234 });
	for (const bad of ["", "192.168.0", "192.168.0.256", "1.2.3.4.5", "a b", "x:99999", "-x", undefined, 5]) expect(parseAddress(bad)).toBeUndefined();
});

it("derives the token", () => {
	expect(tokenFromDeviceId("D0:EB:9E:12:34:5A")).toBe("ROSE12345AABCD");
	expect(tokenFromDeviceId("nope")).toBeUndefined();
});

it("fits text", () => {
	const long = fit("A very long title that goes on and on, with a Donaudampfschifffahrtsgesellschaftskapitän in the middle of it and then more", 138, 5, [25, 22, 19, 17, 15], 98);
	expect(long.lines.length).toBeLessThanOrEqual(5);
	expect(long.lines.at(-1)).toMatch(/…$/);
	for (const l of long.lines) expect(textWidth(l, long.size)).toBeLessThanOrEqual(138);
	expect(fit("", 100, 2, [20]).lines).toEqual([]);
});

let rose: MockRose;
let other: MockRose;
let deck: FakeDeck;
beforeAll(async () => {
	[rose, other] = await Promise.all([new MockRose().start(), new MockRose().start()]);
	deck = await new FakeDeck({}).start();
});
afterAll(() => (deck.stop(), rose.stop(), other.stop()));

it("asks for an address, takes one, tests one, and follows a change", async () => {
	deck.event("willAppear", "title");
	await until("the prompt", () => deck.words("title").includes("Set IP"));
	deck.event("willAppear", "home");
	deck.event("keyDown", "home");
	await until("an alert", () => deck.of("showAlert", "home").length === 1);

	deck.setGlobals({ address: `127.0.0.1:${rose.port}` });
	await until("the title", () => deck.words("title").includes("Cross Hands"));

	other.state.titleName = "Elsewhere";
	deck.setGlobals({ address: `127.0.0.1:${other.port}` });
	await until("the new title", () => deck.words("title").includes("Elsewhere"));
	const before = rose.calls.length;
	await sleep(300);
	expect(rose.calls.length).toBe(before);

	deck.setGlobals({ address: "127.0.0.1:1" }); // Nothing listens there.
	await until("not reachable", () => deck.words("title").includes("Not"));

	const test = async (address: string): Promise<any> => {
		deck.sent = [];
		deck.emit({ event: "propertyInspectorDidAppear", action: "com.ian.hifi-rose.title", context: "ctx-title", device: "D" });
		deck.emit({ event: "sendToPlugin", action: "com.ian.hifi-rose.title", context: "ctx-title", payload: { event: "test", address } });
		await until("a result", () => deck.sent.some((m) => m.event === "sendToPropertyInspector"));
		return deck.sent.find((m) => m.event === "sendToPropertyInspector").payload;
	};
	expect(await test(`127.0.0.1:${rose.port}`)).toEqual({ event: "test", ok: true, message: "Found ROSE-RS151 · RS151 · firmware 5.11.08" });
	expect((await test("127.0.0.1:1")).ok).toBe(false);
	expect((await test("what?")).ok).toBe(false);
	expect(rose.writes).toEqual([]);
	expect(other.writes).toEqual([]);
}, 20_000);
