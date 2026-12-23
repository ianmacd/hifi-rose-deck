import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { type Call, FakeDeck, MockRose, sleep, until } from "./harness";

let rose: MockRose;
let deck: FakeDeck;
beforeAll(async () => {
	rose = await new MockRose().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${rose.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), rose.stop()));
beforeEach(() => {
	rose.calls = [];
	deck.sent = [];
});

async function press(id: string, settings: object = {}): Promise<Call[]> {
	const before = rose.writes.length;
	deck.event("willAppear", id, settings);
	deck.event("keyDown", id, settings);
	deck.event("keyUp", id, settings);
	await until(`${id} writes`, () => rose.writes.length > before);
	await sleep(60);
	return rose.writes.slice(before);
}

const roseToken = "ROSE12345AABCD";
const bar = (barControl: string, value = -1): Call[] => [{ path: "remote_bar_order", body: { barControl, value, roseToken } }];
const play = (currentPlayState: number): Call[] => [{ path: "current_play_state", body: { currentPlayState } }];

// What each of the old Fetcher keys sent.
it.each<[string, Call[]]>([
	["home", bar("remote_bar_order.home")],
	["back", bar("remote_bar_order.back")],
	["clock", bar("remote_bar_order.clock", 0)],
	["screen", bar("remote_bar_order.screen_onoff")],
	["standby", bar("remote_bar_order_sleep_on_off")],
	["now-playing-screen", [{ path: "remote_current_play_view", body: undefined }]],
	["repeat", play(24)],
	["previous", play(19)],
	["play-pause", play(17)],
	["next", play(18)],
	["shuffle", play(25)],
	["mute", bar("remote_bar_order.mute")],
	["cover", play(17)],
])("%s sends one command", async (id, expected) => {
	expect(await press(id)).toEqual(expected);
});

// What the old API Monkey scripts did.
it("switches the input there and back", async () => {
	rose.funcMode = 4;
	expect(await press("input-toggle")).toEqual([{ path: "input.mode.set", body: { funcMode: 0 } }]);
	expect(await press("input-toggle")).toEqual([{ path: "input.mode.set", body: { funcMode: 4 } }]);
	await until("USB shown", () => deck.picture("input-toggle").includes("USB"));
	rose.funcMode = 2;
	expect((await press("input-toggle"))[0]!.body).toEqual({ funcMode: 0 });
	expect((await press("input-select", { input: "130" }))[0]!.body).toEqual({ funcMode: 130 });
});

it("switches the VU meter, and steps through its styles", async () => {
	rose.vu = 0;
	expect((await press("vu-toggle"))[0]!.body).toEqual({ vu_mode: 1 });
	rose.vu = 7;
	expect((await press("vu-toggle"))[0]!.body).toEqual({ vu_mode: 0 });
	expect((await press("vu-toggle", { style: "last" }))[0]!.body).toEqual({ vu_mode: 7 });
	rose.vu = 12;
	expect((await press("vu-style"))[0]!.body).toEqual({ vu_mode: 0 });
	rose.vu = 12;
	expect((await press("vu-style", { skipOff: true }))[0]!.body).toEqual({ vu_mode: 1 });
	expect((await press("vu-style", { skipOff: true, direction: "previous" }))[0]!.body).toEqual({ vu_mode: 12 });
});

it("sets the sleep timer", async () => {
	const timer = async (left: number, s = {}): Promise<unknown> => ((rose.timer = left), (await press("sleep-timer", s))[0]!.body.value);
	expect(await timer(0)).toBe(2); // 10 minutes
	expect(await timer(10)).toBe(3); // 20
	expect(await timer(90)).toBe(1); // off
	expect(await timer(0, { minutes: "30" })).toBe(4);
	expect(await timer(12, { minutes: "30" })).toBe(1);
});

it("seeks in the source's own unit, within the track", async () => {
	const seek = async (s: number): Promise<unknown> => (await press("seek", { seconds: String(s) }))[0]!.body;
	expect(await seek(30)).toEqual({ currentPlayState: 22, currentPlaySeekto: 115 });
	expect(await seek(-600)).toEqual({ currentPlayState: 22, currentPlaySeekto: 0 });
	Object.assign(rose.state, { playType: "TIDAL", curPosition: "85000", duration: "351000" });
	expect(await seek(-10)).toEqual({ currentPlayState: 22, currentPlaySeekto: 75000 });
	expect(await seek(600)).toEqual({ currentPlayState: 22, currentPlaySeekto: 350000 });
	Object.assign(rose.state, { playType: "ROON", curPosition: "85", duration: "351" });
});

it("retries a read that answers ERROR, but never a command", async () => {
	rose.funcMode = 4;
	rose.errors.set("in.out.mode.get", 1);
	deck.event("keyDown", "input-toggle");
	await until("the switch", () => rose.funcMode === 0);
	rose.calls = [];
	rose.errors.set("current_play_state", 1);
	deck.event("keyDown", "play-pause");
	await until("an alert", () => deck.of("showAlert", "play-pause").length > 0);
	await sleep(800);
	expect(rose.writes).toEqual(play(17));
	// If the current input can't be read, nothing is switched.
	rose.calls = [];
	rose.errors.set("in.out.mode.get", 9);
	deck.event("keyDown", "input-toggle");
	await until("an alert", () => deck.of("showAlert", "input-toggle").length > 0);
	expect(rose.writes).toEqual([]);
});
