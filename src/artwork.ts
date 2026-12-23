const MAX_BYTES = 4_000_000;
let last: { url: string; image: Promise<string | undefined> } | undefined;

/** Fetches album art as a data URI. Only the latest is kept: every key shows the same one. */
export function fetchArt(url: string): Promise<string | undefined> {
	if (last?.url !== url) {
		const entry = { url, image: load(url) };
		last = entry;
		// Try again next time if it failed.
		void entry.image.then((i) => {
			if (!i && last === entry) last = undefined;
		});
	}
	return last!.image;
}

async function load(url: string): Promise<string | undefined> {
	if (!/^https?:\/\//i.test(url)) return undefined;
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
		if (!res.ok) return undefined;
		const data = Buffer.from(await res.arrayBuffer());
		const type = imageType(data);
		return type && data.length <= MAX_BYTES ? `data:${type};base64,${data.toString("base64")}` : undefined;
	} catch {
		return undefined;
	}
}

/** Goes by the bytes: Roon's image server doesn't say what type it sends. */
function imageType(b: Buffer): string | undefined {
	if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
	if (b.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
	if (b.subarray(0, 3).toString("latin1") === "GIF") return "image/gif";
	if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
	return undefined;
}
