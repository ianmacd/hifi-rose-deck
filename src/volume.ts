import type { Hub } from "./hub";
import { RoseError } from "./rose";

/** A known level is trusted this long, so a quick turn of the dial doesn't wait for a read at each click. */
const TRUST_MS = 2000;

/** Steps the volume. Fast turns are added up and sent as one change. */
export class VolumeControl {
	private pending = 0;
	private running: Promise<void> | undefined;
	private known: { level: number; max: number; at: number } | undefined;
	/** The user's own limit. Raising the volume stops here. */
	limit: number | undefined;

	constructor(private readonly hub: Hub) {}

	forget(): void {
		this.known = undefined;
		this.pending = 0;
	}

	nudge(delta: number): Promise<void> {
		this.pending += delta;
		this.running ??= this.drain().finally(() => {
			this.running = undefined;
			this.pending = 0;
		});
		return this.running;
	}

	async set(level: number): Promise<void> {
		await this.running?.catch(() => undefined);
		const { max } = await this.current();
		await this.send(clamp(level, 0, Math.min(max, this.limit ?? max)), max);
	}

	private async drain(): Promise<void> {
		while (this.pending !== 0) {
			const { level, max } = await this.current();
			const delta = this.pending;
			this.pending = 0;
			// If the level is already above the limit, a step up leaves it alone and doesn't drop it.
			const top = Math.max(level, Math.min(max, this.limit ?? max));
			const next = clamp(level + delta, 0, top);
			if (next !== level) await this.send(next, max);
		}
	}

	private async current(): Promise<{ level: number; max: number }> {
		if (this.known && Date.now() - this.known.at < TRUST_MS) return this.known;
		const d = await this.hub.fresh("volume");
		if (d.volumeNotSupported) throw new RoseError("Volume is fixed");
		const level = Number(d.volumeValue);
		if (!Number.isFinite(level)) throw new RoseError("The streamer gave no volume");
		return { level, max: Number(d.maxVolume) > 0 ? Number(d.maxVolume) : 99 };
	}

	private async send(level: number, max: number): Promise<void> {
		this.hub.patch("volume", { volumeValue: level });
		try {
			await this.hub.client.write("volume", { volumeType: "volume_set", volumeValue: level });
			this.known = { level, max, at: Date.now() };
		} catch (e) {
			this.known = undefined;
			throw e;
		} finally {
			this.hub.refreshSoon("volume");
		}
	}
}

function clamp(n: number, low: number, high: number): number {
	return Math.min(high, Math.max(low, Math.round(n)));
}
