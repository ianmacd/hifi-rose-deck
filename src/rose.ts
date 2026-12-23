import https from "node:https";

/** The HTTPS control API that HiFi Rose streamers serve on the local network. */
export const DEFAULT_PORT = 9283;

export type Json = Record<string, any>;

export type Address = { host: string; port: number };

/** Accepts "192.168.1.50", "rose.local", "192.168.1.50:9283" or a pasted URL. Returns undefined if it is none of these. */
export function parseAddress(input: unknown): Address | undefined {
	if (typeof input !== "string") return undefined;
	const text = input.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
	const m = /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(text);
	if (!m) return undefined;
	const host = m[1];
	// All digits and dots means an IPv4 address, which must then be a valid one.
	if (/^[\d.]+$/.test(host)) {
		const parts = host.split(".");
		if (parts.length !== 4 || parts.some((p) => p === "" || p.length > 3 || Number(p) > 255)) return undefined;
	}
	const port = m[2] ? Number(m[2]) : DEFAULT_PORT;
	if (port < 1 || port > 65535) return undefined;
	return { host, port };
}

/** The token is "ROSE" + the last six digits of the streamer's MAC address + "ABCD". */
export function tokenFromDeviceId(deviceId: unknown): string | undefined {
	if (typeof deviceId !== "string") return undefined;
	const hex = deviceId.replace(/[^0-9a-f]/gi, "").toUpperCase();
	return hex.length === 12 ? `ROSE${hex.slice(6)}ABCD` : undefined;
}

export class RoseError extends Error {}
/** The streamer could not be reached at all. */
export class OfflineError extends RoseError {}
export class NotConfiguredError extends RoseError {
	constructor() {
		super("Enter the streamer's IP address");
	}
}

type Job = { run: () => Promise<void>; write: boolean };

/**
 * Talks to one streamer, one request at a time.
 *
 * `read` is for getters: it may be called at any time, and is retried once because the streamer now and then
 * answers a good request with a bare "ERROR". `write` changes something: only call it for a press or a turn. It is
 * never retried, since a second toggle would undo the first.
 */
export class RoseClient {
	private address: Address | undefined;
	private token: string | undefined;
	private agent = new https.Agent({ keepAlive: false, rejectUnauthorized: false });
	private readonly jobs: Job[] = [];
	private busy = false;

	constructor(
		private readonly timeoutMs = 4000,
		private readonly retryDelayMs = 250,
	) {}

	get configured(): boolean {
		return this.address !== undefined;
	}

	/** Returns true if the address changed. */
	configure(address: Address | undefined): boolean {
		if (address?.host === this.address?.host && address?.port === this.address?.port) return false;
		this.address = address;
		this.token = undefined;
		return true;
	}

	read(path: string, body?: Json, method: "GET" | "POST" = "POST"): Promise<Json> {
		return this.enqueue(false, async (to) => {
			try {
				return asJson(await this.request(to, path, body, method));
			} catch (e) {
				if (e instanceof OfflineError) throw e;
				await new Promise((r) => setTimeout(r, this.retryDelayMs));
				return asJson(await this.request(to, path, body, method));
			}
		});
	}

	write(path: string, body?: Json): Promise<Json | undefined> {
		return this.enqueue(true, async (to) => checkWrite(await this.request(to, path, body, "POST")));
	}

	/** A button of the remote control, such as "remote_bar_order.home". */
	async remote(barControl: string, value = -1): Promise<void> {
		await this.write("remote_bar_order", { barControl, value, roseToken: await this.roseToken() });
	}

	private async roseToken(): Promise<string> {
		if (this.token) return this.token;
		const asked = this.address;
		const token = tokenFromDeviceId((await this.read("device_name")).data?.deviceID);
		if (!token) throw new RoseError("The streamer didn't give its device ID");
		if (asked !== this.address) throw new RoseError("The streamer's address changed");
		return (this.token = token);
	}

	private enqueue<T>(write: boolean, task: (to: Address) => Promise<T>): Promise<T> {
		const to = this.address;
		if (!to) return Promise.reject(new NotConfiguredError());
		return new Promise<T>((resolve, reject) => {
			const job: Job = { write, run: () => task(to).then(resolve, reject) };
			// Presses overtake waiting refreshes, but stay in order among themselves.
			const firstRead = write ? this.jobs.findIndex((j) => !j.write) : -1;
			if (firstRead >= 0) this.jobs.splice(firstRead, 0, job);
			else this.jobs.push(job);
			void this.pump();
		});
	}

	private async pump(): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		for (let job = this.jobs.shift(); job; job = this.jobs.shift()) await job.run();
		this.busy = false;
	}

	private request(to: Address, path: string, body: Json | undefined, method: string): Promise<string> {
		const payload = body ? JSON.stringify(body) : "";
		return new Promise((resolve, reject) => {
			const req = https.request(
				{
					host: to.host,
					port: to.port,
					path: `/${path}`,
					method,
					agent: this.agent,
					headers: { "Content-Length": Buffer.byteLength(payload), ...(body ? { "Content-Type": "application/json" } : {}) },
				},
				(res) => {
					const chunks: Buffer[] = [];
					res.on("data", (c: Buffer) => chunks.push(c));
					res.on("error", (e) => reject(new OfflineError(e.message)));
					res.on("end", () => {
						clearTimeout(deadline);
						const text = Buffer.concat(chunks).toString("utf8");
						if (res.statusCode && res.statusCode >= 400) reject(new RoseError(`HTTP ${res.statusCode} from ${path}`));
						else resolve(text);
					});
				},
			);
			const deadline = setTimeout(() => req.destroy(new Error("timed out")), this.timeoutMs);
			req.on("error", (e) => {
				clearTimeout(deadline);
				reject(new OfflineError(e.message));
			});
			req.end(payload);
		});
	}
}

function asJson(text: string): Json {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		throw new RoseError(`Unexpected answer: ${text.trim().slice(0, 40) || "nothing"}`);
	}
	if (typeof json !== "object" || json === null) throw new RoseError("Unexpected answer");
	return json as Json;
}

/** Setters answer in more than one format. Only a clear refusal counts as a failure. */
function checkWrite(text: string): Json | undefined {
	if (/^\s*ERROR/.test(text)) throw new RoseError("The streamer answered ERROR");
	let json: Json;
	try {
		json = JSON.parse(text) as Json;
	} catch {
		return undefined;
	}
	const outs = json?.status?.outs;
	if (typeof outs === "string" && outs !== "OK") throw new RoseError(json.status.errorMsg || outs);
	return json;
}
