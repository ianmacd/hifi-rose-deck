import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import selfsigned from "selfsigned";
import { type WebSocket, WebSocketServer } from "ws";

export type Call = { path: string; body: any };
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function until(what: string, ok: () => unknown, ms = 6000): Promise<void> {
	const end = Date.now() + ms;
	while (!ok()) {
		if (Date.now() > end) throw new Error(`Timed out: ${what}`);
		await sleep(15);
	}
}

const GETTERS = new Set(["get_current_state", "mute.state.get", "in.out.mode.get", "vu.mode.type.get", "signal.path.get", "sleep.time.get", "device_name"]);
export const isWrite = (c: Call): boolean => !(GETTERS.has(c.path) || (c.path === "volume" && c.body?.volumeType === "volume_get"));

/** A pretend RS151, with answers copied from a real one. */
export class MockRose {
	calls: Call[] = [];
	/** Paths that answer a bare "ERROR", and how many more times. */
	errors = new Map<string, number>();
	funcMode = 4;
	vu = 0;
	volume = 50;
	muted = 0;
	timer = 0;
	state: Record<string, unknown> = { titleName: "Cross Hands", albumName: "Reorchestrations", artistName: "Piano Interrupted", trackInfo: "PCM 24bits 44.1kHz 2ch", playType: "ROON", isPlaying: true, repeatMode: 0, shuffleMode: 0, curPosition: "85", duration: "351", thumbnail: [] };
	private server!: https.Server;
	port = 0;

	async start(): Promise<this> {
		const pems = selfsigned.generate([{ name: "commonName", value: "rose" }], { days: 2, keySize: 2048 });
		this.server = https.createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
			let text = "";
			req.on("data", (d) => (text += d));
			req.on("end", () => {
				const call = { path: req.url!.slice(1), body: text ? JSON.parse(text) : undefined };
				this.calls.push(call);
				const left = this.errors.get(call.path) ?? 0;
				if (left > 0) {
					this.errors.set(call.path, left - 1);
					res.setHeader("Content-Type", "text/html");
					return res.end("ERROR\n");
				}
				res.setHeader("Content-Type", "application/json");
				res.end(JSON.stringify({ ...this.answer(call), code: "G0000", status: { errorCd: "", errorMsg: "", outs: "OK" } }));
			});
		});
		await new Promise<void>((r) => this.server.listen(0, "127.0.0.1", r));
		this.port = (this.server.address() as AddressInfo).port;
		return this;
	}

	stop(): void {
		this.server.closeAllConnections();
		this.server.close();
	}

	get writes(): Call[] {
		return this.calls.filter(isWrite);
	}

	private answer({ path: p, body }: Call): object {
		switch (p) {
			case "get_current_state": return { data: this.state };
			case "volume":
				if (body.volumeType === "volume_set") this.volume = body.volumeValue;
				return { volumeValue: this.volume, maxVolume: 99, volumeNotSupported: 0 };
			case "mute.state.get": return { mute: this.muted };
			case "in.out.mode.get": return { funcMode: this.funcMode, outputMode: 2 };
			case "input.mode.set": this.funcMode = body.funcMode; return {};
			case "vu.mode.type.get": return { vu_mode: this.vu, arr: Array.from({ length: 13 }, (_, i) => `${i} Style`) };
			case "vu.mode.type.set": this.vu = body.vu_mode; return {};
			case "signal.path.get": return { item: { playType: "ROON", source: "PCM 24bits" } };
			case "sleep.time.get": return { timer: this.timer };
			case "device_name": return { data: { deviceID: "D0:EB:9E:12:34:5A", deviceName: "ROSE-RS151", deviceType: "RS151", deviceVersion: "5.11.08" } };
			default: return {};
		}
	}
}

/** Runs the built plug-in the way Stream Deck does. */
export class FakeDeck {
	sent: any[] = [];
	stderr = "";
	private socket!: WebSocket;
	private readonly server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
	private child!: ChildProcess;
	/** Its own copy: the SDK rotates its log files at start-up, which collides if two plug-ins share a folder. */
	private readonly home = mkdtempSync(path.join(tmpdir(), "hifi-rose-test-"));

	constructor(private globals: Record<string, unknown>) {}

	async start(): Promise<this> {
		await new Promise<void>((r) => (this.server.address() ? r() : this.server.once("listening", () => r())));
		const connected = new Promise<void>((r) =>
			this.server.once("connection", (s) => {
				this.socket = s;
				s.on("message", (raw) => {
					const m = JSON.parse(String(raw));
					this.sent.push(m);
					if (m.event === "getGlobalSettings") this.emit({ event: "didReceiveGlobalSettings", id: m.id, payload: { settings: this.globals } });
				});
				r();
			}),
		);
		const info = { application: { font: "Segoe UI", language: "en", platform: "windows", platformVersion: "11", version: "7.1.0" }, colors: {}, devicePixelRatio: 2, devices: [{ id: "D", name: "Deck", size: { columns: 9, rows: 4 }, type: 11 }], plugin: { uuid: "com.ian.hifi-rose", version: "1.0.0.0" } };
		const cwd = path.join(this.home, "com.ian.hifi-rose.sdPlugin");
		for (const part of ["manifest.json", "bin"]) cpSync(`com.ian.hifi-rose.sdPlugin/${part}`, path.join(cwd, part), { recursive: true });
		mkdirSync(path.join(cwd, "logs"));
		this.child = spawn(process.execPath, ["bin/plugin.js", "-port", String((this.server.address() as AddressInfo).port), "-pluginUUID", "P", "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)], { cwd });
		this.child.stderr!.on("data", (d) => (this.stderr += d));
		this.child.on("exit", (code) => code && (this.stderr += `exit ${code}`));
		await Promise.race([connected, sleep(8000).then(() => Promise.reject(new Error(`No connection. ${this.stderr}`)))]);
		await until("global settings asked for", () => this.sent.some((m) => m.event === "getGlobalSettings"));
		await sleep(50);
		return this;
	}

	stop(): void {
		this.child.once("exit", () => rmSync(this.home, { recursive: true, force: true, maxRetries: 5 }));
		this.child.kill();
		this.server.close();
		for (const c of this.server.clients) c.terminate();
	}

	emit(m: object): void {
		this.socket.send(JSON.stringify(m));
	}

	event(event: string, id: string, settings: object = {}, extra: object = {}): void {
		const controller = id.endsWith("-dial") ? "Encoder" : "Keypad";
		this.emit({ event, action: `com.ian.hifi-rose.${id}`, context: `ctx-${id}`, device: "D", payload: { controller, settings, resources: {}, coordinates: { column: 0, row: 0 }, isInMultiAction: false, state: 0, ...extra } });
	}

	setGlobals(g: Record<string, unknown>): void {
		this.globals = g;
		this.emit({ event: "didReceiveGlobalSettings", payload: { settings: g } });
	}

	of(event: string, id: string): any[] {
		return this.sent.filter((m) => m.event === event && m.context === `ctx-${id}`);
	}

	/** The latest picture on a key, as SVG. */
	picture(id: string): string {
		const image: string | undefined = this.of("setImage", id).at(-1)?.payload.image;
		return image ? Buffer.from(image.split(",")[1]!, "base64").toString() : "";
	}

	/** The text on a key, with its lines joined. */
	words(id: string): string {
		return [...this.picture(id).matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]).join(" ");
	}
}
