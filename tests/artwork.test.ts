import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { fetchArt } from "../src/artwork";

it("takes a picture that comes without a content type, and nothing else", async () => {
	const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
	const server = http.createServer((req, res) => res.end(req.url === "/a.jpg" ? jpeg : "<html>"));
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	expect(await fetchArt(`${base}/a.jpg`)).toBe(`data:image/jpeg;base64,${jpeg.toString("base64")}`);
	expect(await fetchArt(`${base}/page`)).toBeUndefined();
	expect(await fetchArt("file:///etc/passwd")).toBeUndefined();
	server.closeAllConnections();
	server.close();
});
