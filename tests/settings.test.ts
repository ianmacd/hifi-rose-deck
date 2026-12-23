import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { KEYS } from "../src/actions";

it("offers the refresh setting only for actions that are refreshed", () => {
	const js = readFileSync("com.ian.hifi-rose.sdPlugin/ui/settings.js", "utf8");
	const listed = JSON.parse(/NOT_LIVE = (\[.*?\]);/.exec(js)![1]!);
	expect([...listed].sort()).toEqual(KEYS.filter((k) => !k.topics?.length).map((k) => k.id).sort());
});
