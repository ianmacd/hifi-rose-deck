import { NotConfiguredError, type Json, type RoseClient } from "./rose";

/** Everything the plug-in reads from the streamer. Each topic is polled only while a visible key or dial shows it. */
export type Topic = "state" | "volume" | "mute" | "inout" | "vu" | "signal" | "sleep" | "device";

const READS: Record<Topic, { path: string; body?: Json; slow?: number }> = {
	state: { path: "get_current_state" },
	volume: { path: "volume", body: { volumeType: "volume_get" } },
	mute: { path: "mute.state.get" },
	inout: { path: "in.out.mode.get" },
	vu: { path: "vu.mode.type.get" },
	signal: { path: "signal.path.get" },
	sleep: { path: "sleep.time.get" },
	device: { path: "device_name", slow: 60 },
};

export type Reading = { data?: Json; error?: Error };
type Entry = Reading & { listeners: Set<() => void>; timer?: NodeJS.Timeout; failures: number; generation: number };

const OFFLINE_SECONDS = 15;

export class Hub {
	private readonly entries = new Map<Topic, Entry>();
	private seconds = 5;

	constructor(readonly client: RoseClient) {}

	setInterval(seconds: number): void {
		this.seconds = seconds;
	}

	reading(topic: Topic): Reading {
		return this.entries.get(topic) ?? {};
	}

	subscribe(topic: Topic, listener: () => void): () => void {
		const e = this.entry(topic);
		e.listeners.add(listener);
		if (e.listeners.size === 1) void this.refresh(topic);
		return () => {
			e.listeners.delete(listener);
			if (e.listeners.size === 0) clearTimeout(e.timer);
		};
	}

	/** Reads a topic now and tells everyone showing it. Never throws: the reading holds the error. */
	async refresh(topic: Topic): Promise<Reading> {
		const e = this.entry(topic);
		const generation = ++e.generation;
		clearTimeout(e.timer);
		let data: Json | undefined;
		let error: Error | undefined;
		try {
			const r = READS[topic];
			data = await this.client.read(r.path, r.body);
		} catch (err) {
			error = err as Error;
		}
		// A newer refresh, or a change of address, has overtaken this one.
		if (generation !== e.generation) return error ? { error } : { data };
		if (data) {
			e.data = data;
			e.error = undefined;
			e.failures = 0;
		} else {
			// Keep showing the last value through a single hiccup.
			e.failures++;
			if (e.failures > 1 || !e.data) {
				e.error = error;
				e.data = undefined;
			}
		}
		if (e.listeners.size > 0 && !(error instanceof NotConfiguredError)) {
			const normal = Math.max(this.seconds, READS[topic].slow ?? 0);
			const wait = e.error ? Math.max(this.seconds, OFFLINE_SECONDS) : normal;
			e.timer = setTimeout(() => void this.refresh(topic), wait * 1000);
		}
		this.tell(e);
		return error ? { error } : { data };
	}

	/** Reads a topic now for a press, which must not act on an old value. Throws if it can't. */
	async fresh(topic: Topic): Promise<Json> {
		const r = await this.refresh(topic);
		if (!r.data) throw r.error ?? new Error("No answer");
		return r.data;
	}

	/** Shows a value at once, before the streamer confirms it. */
	patch(topic: Topic, change: Json): void {
		const e = this.entry(topic);
		if (!e.data) return;
		// This drops any read under way, so book the next one here.
		e.generation++;
		clearTimeout(e.timer);
		if (e.listeners.size > 0) e.timer = setTimeout(() => void this.refresh(topic), this.seconds * 1000);
		e.data = { ...e.data, ...change };
		this.tell(e);
	}

	/** The streamer takes a moment to act on a command, so look twice. */
	refreshSoon(...topics: Topic[]): void {
		for (const topic of topics) {
			for (const ms of [350, 1500]) {
				setTimeout(() => {
					if (this.entry(topic).listeners.size > 0) void this.refresh(topic);
				}, ms);
			}
		}
	}

	/** Forgets everything, for a new address. */
	reset(): void {
		for (const [topic, e] of this.entries) {
			e.generation++;
			e.data = e.error = undefined;
			e.failures = 0;
			if (e.listeners.size > 0) void this.refresh(topic);
		}
	}

	private tell(e: Entry): void {
		for (const l of [...e.listeners]) l();
	}

	private entry(topic: Topic): Entry {
		let e = this.entries.get(topic);
		if (!e) this.entries.set(topic, (e = { listeners: new Set(), failures: 0, generation: 0 }));
		return e;
	}
}
