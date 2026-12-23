import streamDeck, {
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type KeyUpEvent,
	type SendToPluginEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
	type DialAction,
} from "@elgato/streamdeck";

import { type Context, KEYS, type KeySpec, num, played, type Settings, unwrap } from "./actions";
import * as art from "./art";
import { fetchArt } from "./artwork";
import { Hub, type Topic } from "./hub";
import { type Json, NotConfiguredError, OfflineError, parseAddress, RoseClient } from "./rose";
import { VolumeControl } from "./volume";

const UUID = "com.ian.hifi-rose";
const HOLD_MS = 1500;

streamDeck.logger.setLevel("info");
const log = streamDeck.logger.createScope("Rose");

const client = new RoseClient();
const hub = new Hub(client);
const volume = new VolumeControl(hub);
const context: Context = { hub, volume };

function describe(e: Error | undefined): string {
	if (e instanceof NotConfiguredError) return "Set IP address";
	if (e instanceof OfflineError) return "Not reachable";
	return "No answer";
}

/** Runs what a press asks for. A failure shows the warning triangle on the key. */
async function act(action: KeyAction<Settings> | DialAction<Settings>, name: string, work: () => Promise<unknown>): Promise<void> {
	try {
		await work();
	} catch (e) {
		log.warn(`${name}: ${(e as Error).message}`);
		await action.showAlert();
	}
}

type Shown = { action: KeyAction<Settings>; settings: Settings; stop: (() => void)[]; last?: string; hold?: NodeJS.Timeout };

class RoseKey extends SingletonAction<Settings> {
	override readonly manifestId: string;
	protected readonly shown = new Map<string, Shown>();

	constructor(protected readonly spec: KeySpec) {
		super();
		this.manifestId = `${UUID}.${spec.id}`;
	}

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isKey()) return;
		this.drop(ev.action.id);
		const shown: Shown = { action: ev.action, settings: ev.payload.settings, stop: [] };
		this.shown.set(ev.action.id, shown);
		// Reading only: nothing here may change anything on the streamer.
		for (const topic of this.spec.topics ?? []) shown.stop.push(hub.subscribe(topic, () => this.draw(shown)));
		this.draw(shown);
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.drop(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<Settings>): void {
		const shown = this.shown.get(ev.action.id);
		if (!shown) return;
		shown.settings = ev.payload.settings;
		this.draw(shown);
	}

	override async onKeyDown(ev: KeyDownEvent<Settings>): Promise<void> {
		const { hold } = this.spec;
		const run = (): Promise<void> => act(ev.action, this.spec.name, () => this.spec.press(context, ev.payload.settings));
		if (!hold) return run();
		const shown = this.shown.get(ev.action.id);
		if (!shown) return;
		clearInterval(shown.hold);
		const start = Date.now();
		const tick = (): void => {
			const part = (Date.now() - start) / HOLD_MS;
			if (part >= 1) {
				this.release(shown);
				void run();
			} else void shown.action.setImage(art.toDataUri(art.holding(hold.palette, part, hold.label)));
		};
		shown.hold = setInterval(tick, 100);
		tick();
	}

	override onKeyUp(ev: KeyUpEvent<Settings>): void {
		const shown = this.shown.get(ev.action.id);
		if (shown?.hold) this.release(shown);
	}

	private release(shown: Shown): void {
		clearInterval(shown.hold);
		shown.hold = undefined;
		void shown.action.setImage();
	}

	private drop(id: string): void {
		const shown = this.shown.get(id);
		clearInterval(shown?.hold);
		for (const stop of shown?.stop ?? []) stop();
		this.shown.delete(id);
	}

	private draw(shown: Shown): void {
		const svg = this.picture(shown.settings);
		if (svg === undefined || svg === shown.last) return;
		shown.last = svg;
		void shown.action.setImage(art.toDataUri(svg));
	}

	private picture(settings: Settings): string | undefined {
		const { topics = [], draw, fallback } = this.spec;
		if (draw) {
			const values = new Map<Topic, Json>();
			let error: Error | undefined;
			for (const t of topics) {
				const r = hub.reading(t);
				const v = unwrap(t, r);
				if (v) values.set(t, v);
				else error ??= r.error;
			}
			if (values.size === topics.length) return draw((t) => values.get(t)!, settings);
			if (error && !fallback) return art.problem(describe(error));
		}
		return fallback?.(settings);
	}
}

/** The cover of the album, as large as the key. Press to play or pause. */
class CoverKey extends SingletonAction<Settings> {
	override readonly manifestId = `${UUID}.cover`;
	private readonly stops = new Map<string, () => void>();

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isKey()) return;
		const action = ev.action;
		this.stops.get(action.id)?.();
		let shown: string | undefined;
		const draw = async (): Promise<void> => {
			const r = hub.reading("state");
			const url: string = r.data?.data?.thumbnail?.[0] ?? "";
			const key = r.data ? url : r.error ? describe(r.error) : "";
			if (key === shown) return;
			shown = key;
			if (!r.data && r.error) return action.setImage(art.toDataUri(art.problem(describe(r.error))));
			const image = url ? await fetchArt(url) : undefined;
			if (shown !== key) return;
			await action.setImage(image);
		};
		this.stops.set(action.id, hub.subscribe("state", () => void draw()));
		void draw();
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.stops.get(ev.action.id)?.();
		this.stops.delete(ev.action.id);
	}

	override onKeyDown(ev: KeyDownEvent<Settings>): Promise<void> {
		return act(ev.action, "Album cover", () => playPause.press(context, {}));
	}
}

const playPause = KEYS.find((k) => k.id === "play-pause")!;
const mute = KEYS.find((k) => k.id === "mute")!;
const skip = { 1: KEYS.find((k) => k.id === "next")!, [-1]: KEYS.find((k) => k.id === "previous")! };

abstract class RoseDial extends SingletonAction<Settings> {
	private readonly stops = new Map<string, (() => void)[]>();
	protected abstract readonly topics: Topic[];
	protected abstract draw(action: DialAction<Settings>): Promise<void>;
	protected abstract push(): Promise<unknown>;

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isDial()) return;
		const action = ev.action;
		this.stop(action.id);
		const draw = (): void => void this.draw(action).catch((e: Error) => log.warn(e.message));
		this.stops.set(
			action.id,
			this.topics.map((t) => hub.subscribe(t, draw)),
		);
		draw();
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.stop(ev.action.id);
	}

	override onDialDown(ev: DialDownEvent<Settings>): Promise<void> {
		return act(ev.action, "Dial", () => this.push());
	}

	override onTouchTap(ev: TouchTapEvent<Settings>): Promise<void> {
		return act(ev.action, "Dial", () => this.push());
	}

	private stop(id: string): void {
		for (const s of this.stops.get(id) ?? []) s();
		this.stops.delete(id);
	}
}

class VolumeDial extends RoseDial {
	override readonly manifestId = `${UUID}.volume-dial`;
	protected readonly topics: Topic[] = ["volume", "mute"];

	protected push(): Promise<unknown> {
		return mute.press(context, {});
	}

	override onDialRotate(ev: DialRotateEvent<Settings>): Promise<void> {
		return act(ev.action, "Volume dial", () => volume.nudge(ev.payload.ticks * num(ev.payload.settings.step, 1, 1, 10)));
	}

	protected async draw(action: DialAction<Settings>): Promise<void> {
		const { data, error } = hub.reading("volume");
		const muted = num(hub.reading("mute").data?.mute, 0) !== 0;
		const level = num(data?.volumeValue, 0);
		const max = num(data?.maxVolume, 99, 1);
		await action.setFeedback({
			icon: art.toDataUri(art.dialBadge(muted ? "muted" : "volume")),
			title: muted ? "Muted" : "Volume",
			value: data ? (data.volumeNotSupported ? "Fixed" : String(level)) : error ? describe(error) : "",
			bar: Math.round((100 * level) / max),
		});
	}
}

class PlayingDial extends RoseDial {
	override readonly manifestId = `${UUID}.playing-dial`;
	protected readonly topics: Topic[] = ["state"];
	private skipped = 0;
	/** The picture each dial has. A cover is large, so it is sent only when it changes. */
	private readonly icons = new Map<string, string>();

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		this.icons.delete(ev.action.id);
		super.onWillAppear(ev);
	}

	protected push(): Promise<unknown> {
		return playPause.press(context, {});
	}

	/** One track for each flick, however many clicks it has. */
	override async onDialRotate(ev: DialRotateEvent<Settings>): Promise<void> {
		const flick = Date.now() - this.skipped > 500;
		this.skipped = Date.now();
		if (flick) await act(ev.action, "Now playing dial", () => skip[ev.payload.ticks > 0 ? 1 : -1].press(context, {}));
	}

	protected async draw(action: DialAction<Settings>): Promise<void> {
		const { data, error } = hub.reading("state");
		const d = data?.data as Json | undefined;
		const cover = d?.thumbnail?.[0] ? await fetchArt(d.thumbnail[0]) : undefined;
		// The cover may have taken a while. Whatever came in meanwhile has its own draw.
		if (hub.reading("state").data !== data) return;
		const icon = cover ?? art.toDataUri(art.dialBadge("disc"));
		const changed = this.icons.get(action.id) !== icon;
		this.icons.set(action.id, icon);
		await action.setFeedback({
			...(changed ? { icon } : {}),
			title: d ? d.titleName || "—" : error ? describe(error) : "",
			value: d ? [d.isPlaying ? "" : "Paused", d.artistName].filter(Boolean).join(" · ") : "",
			bar: Math.round(100 * ((d && played(d)) ?? 0)),
		});
	}
}

for (const spec of KEYS) streamDeck.actions.registerAction(new RoseKey(spec));
for (const a of [new CoverKey(), new VolumeDial(), new PlayingDial()]) streamDeck.actions.registerAction(a);

function apply(g: Settings): void {
	hub.setInterval(num(g.pollSeconds, 5, 2, 300));
	volume.limit = g.volumeLimit === undefined || g.volumeLimit === "" ? undefined : num(g.volumeLimit, 99, 0, 99);
	if (client.configure(parseAddress(g.address))) {
		volume.forget();
		hub.reset();
	}
}

streamDeck.settings.onDidReceiveGlobalSettings<Settings>((ev) => apply(ev.settings));

/** The Test button of the settings page. It only reads. */
streamDeck.ui.onSendToPlugin(async (ev: SendToPluginEvent<Json, Settings>) => {
	if (ev.payload?.event !== "test") return;
	const probe = new RoseClient();
	const address = parseAddress(ev.payload.address);
	let result: Json;
	if (!address) result = { ok: false, message: "That isn't an IP address or host name." };
	else {
		probe.configure(address);
		try {
			const d = (await probe.read("device_name")).data;
			if (!d?.deviceType) throw new Error("Something answered, but it isn't a HiFi Rose streamer.");
			result = { ok: true, message: `Found ${d.deviceName} · ${d.deviceType} · firmware ${d.deviceVersion}` };
		} catch (e) {
			result = { ok: false, message: e instanceof OfflineError ? "No streamer answered at that address." : (e as Error).message };
		}
	}
	await streamDeck.ui.sendToPropertyInspector({ event: "test", ...result });
});

await streamDeck.connect();
apply(await streamDeck.settings.getGlobalSettings<Settings>());
