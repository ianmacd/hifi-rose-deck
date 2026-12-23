// The settings page of every action. Stream Deck calls connectElgatoStreamDeckSocket when it opens.
const INPUTS = [[0, "Rose (internal player)"], [4, "USB"], [2, "Optical"], [130, "Coaxial"], [5, "AES/EBU"], [3, "HDMI eARC"], [1, "Line in"], [6, "Bluetooth"]];
const STYLES = ["Rose", "Green", "Purple", "Red", "White", "A", "B", "C", "D", "E", "F", "RA180"].map((n, i) => [i + 1, n]);
const MINUTES = [10, 20, 30, 40, 50, 60, 70, 80, 90].map((m) => [m, `${m} minutes, on or off`]);
const SEEKS = [30, 10, 60, -10, -30, -60].map((s) => [s, `${Math.abs(s)} seconds ${s > 0 ? "forward" : "back"}`]);

/** Each action's own settings: [name, label, default, choices | "number" | "check", low, high] */
const FIELDS = {
	"input-toggle": [["inputA", "First input", 0, INPUTS], ["inputB", "Second input", 4, INPUTS]],
	"input-select": [["input", "Input", 4, INPUTS]],
	"vu-toggle": [["style", "Style when on", 1, [["last", "The last one used"], ...STYLES]]],
	"vu-style": [["direction", "Direction", "next", [["next", "Next style"], ["previous", "Previous style"]]], ["skipOff", "Skip Off", false, "check"]],
	"volume-up": [["step", "Step", 2, "number", 1, 20]],
	"volume-down": [["step", "Step", 2, "number", 1, 20]],
	"volume-dial": [["step", "Step per click", 1, "number", 1, 10]],
	"volume-set": [["level", "Volume", 30, "number", 0, 99]],
	"sleep-timer": [["minutes", "Each press", 0, [[0, "10 minutes more, then off"], ...MINUTES]]],
	seek: [["seconds", "Jump", 30, SEEKS]],
};

/** Actions that show nothing live, so are never refreshed. */
const NOT_LIVE = ["home", "back", "now-playing-screen", "clock", "screen", "standby", "restart", "power-off", "previous", "next", "seek"];

const $ = (id) => document.getElementById(id);
let socket, uuid, actionId;
let settings = {};
let shared = {};

const send = (event, payload, extra = {}) => socket.send(JSON.stringify({ event, context: uuid, ...extra, payload }));

function field([name, label, initial, kind, low, high]) {
	const row = document.createElement("div");
	row.className = "row";
	const caption = document.createElement("label");
	caption.textContent = label;
	caption.htmlFor = `own-${name}`;
	const input = document.createElement(Array.isArray(kind) ? "select" : "input");
	input.id = `own-${name}`;
	const value = settings[name] ?? initial;
	if (Array.isArray(kind)) {
		for (const [v, text] of kind) input.add(new Option(text, String(v)));
		input.value = String(value);
	} else if (kind === "check") {
		input.type = "checkbox";
		input.checked = !!value;
	} else {
		Object.assign(input, { type: "number", min: low, max: high, value });
	}
	input.addEventListener("change", () => {
		if (kind === "check") settings[name] = input.checked;
		else if (kind === "number") settings[name] = Math.min(high, Math.max(low, Math.round(Number(input.value) || low)));
		else settings[name] = input.value;
		if (kind === "number") input.value = settings[name];
		send("setSettings", settings);
	});
	row.append(caption, input);
	return row;
}

function showOwn() {
	const fields = FIELDS[actionId] ?? [];
	$("refresh").hidden = $("refreshNote").hidden = NOT_LIVE.includes(actionId);
	$("own").replaceChildren(...fields.map(field));
	$("shared").style.cssText = fields.length ? "" : "border: 0; padding-top: 0; margin-top: 4px";
}

function showShared() {
	if (document.activeElement !== $("address")) $("address").value = shared.address ?? "";
	if (document.activeElement !== $("volumeLimit")) $("volumeLimit").value = shared.volumeLimit ?? "";
	$("pollSeconds").value = String(shared.pollSeconds ?? 5);
}

function result(message, state = "") {
	$("result").textContent = message;
	$("result").className = state;
}

function save(change) {
	shared = { ...shared, ...change };
	send("setGlobalSettings", shared);
}

function test() {
	const address = $("address").value.trim();
	if (address !== (shared.address ?? "")) save({ address });
	if (!address) return result("Enter the streamer's IP address.", "bad");
	result("Looking…");
	send("sendToPlugin", { event: "test", address }, { action: `com.ian.hifi-rose.${actionId}` });
}

$("address").addEventListener("change", test);
$("address").addEventListener("keydown", (e) => e.key === "Enter" && test());
$("test").addEventListener("click", test);
$("volumeLimit").addEventListener("change", () => {
	const v = $("volumeLimit").value.trim();
	const limit = v === "" ? "" : Math.min(99, Math.max(0, Math.round(Number(v) || 0)));
	$("volumeLimit").value = limit;
	save({ volumeLimit: limit });
});
$("pollSeconds").addEventListener("change", () => save({ pollSeconds: Number($("pollSeconds").value) }));

window.connectElgatoStreamDeckSocket = (port, id, registerEvent, _info, actionInfo) => {
	const info = JSON.parse(actionInfo);
	uuid = id;
	actionId = info.action.replace("com.ian.hifi-rose.", "");
	settings = info.payload.settings ?? {};
	showOwn();
	socket = new WebSocket(`ws://127.0.0.1:${port}`);
	socket.onopen = () => {
		socket.send(JSON.stringify({ event: registerEvent, uuid }));
		send("getGlobalSettings");
	};
	socket.onmessage = ({ data }) => {
		const m = JSON.parse(data);
		if (m.event === "didReceiveGlobalSettings") {
			shared = m.payload.settings ?? {};
			showShared();
		} else if (m.event === "didReceiveSettings") {
			settings = m.payload.settings ?? {};
			showOwn();
		} else if (m.event === "sendToPropertyInspector" && m.payload?.event === "test") {
			result(m.payload.message, m.payload.ok ? "good" : "bad");
		}
	};
};
