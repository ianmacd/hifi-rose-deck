# HiFi Rose for Stream Deck

Controls a HiFi Rose network streamer over the local network. Written for and tested against an RS151 (firmware 5.11.08).

It may also work on other HiFi Rose devices, but that is untested. The inputs offered are the RS151's, and other models may
number theirs differently or lack some functions.

## Set-up

You need Windows 10 or later and Stream Deck 7.1 or later. There is no Mac version.

1. Download `com.ian.hifi-rose.streamDeckPlugin` from the
   [latest release](https://github.com/ianmacd/hifi-rose-deck/releases/latest), open it, and let Stream Deck install it.
2. Put any **HiFi Rose** action on a key, type the streamer's IP address in its settings, and press **Test**.

The address is shared by every HiFi Rose key. A host name, or `address:port`, works too (the port is 9283 otherwise).
A **volume limit** can be set there as well: the volume keys and dial never raise the volume past it.
**Refresh every** sets how often live information is read; it is shown only for actions that have any.

## Nothing happens without a press

Keys that show something only call the streamer's getters, and only while they are visible. Commands are sent only for
a key press or a turn or push of a dial, and are never retried, because a second toggle would undo the first.
`tests/quiet.test.ts` checks this for every action. Restart and Power off must be held for 1.5 seconds.

## The API

HiFi Rose publishes no documentation. These calls come from the author's earlier keys and from the RoseConnect One app.
All are `POST https://<address>:9283/<path>` with a self-signed certificate, which is why it isn't verified.

| Path | Body |
| --- | --- |
| `remote_bar_order` | `{barControl, value: -1, roseToken}`; `barControl` is `remote_bar_order.home`, `.back`, `.clock` (value 0), `.screen_onoff`, `.mute`, `.reboot`, `.power_onoff`, `.timer` (value 1 = off, 2 to 10 = 10 to 90 minutes), or `remote_bar_order_sleep_on_off` |
| `remote_current_play_view` | |
| `current_play_state` | `{currentPlayState}`: 17 play/pause, 18 next, 19 previous, 22 seek (with `currentPlaySeekto`), 24 repeat, 25 shuffle |
| `input.mode.set` | `{funcMode}`: 0 Rose, 1 line, 2 optical, 3 eARC, 4 USB, 5 AES/EBU, 6 Bluetooth, 130 coaxial |
| `vu.mode.type.set` | `{vu_mode}`: 0 off, 1 to 12 styles |
| `volume` | `{volumeType: "volume_get"}` or `{volumeType: "volume_set", volumeValue}` |
| getters | `get_current_state`, `in.out.mode.get`, `vu.mode.type.get`, `signal.path.get`, `mute.state.get`, `sleep.time.get`, `device_name` |

`roseToken` is `ROSE` + the last six digits of the MAC address + `ABCD`; the plug-in works it out from `device_name`.
A getter now and then answers a good request with a bare `ERROR`, so reads are retried once.

## Development

To build the package yourself, run `npm install`, `npm run build` and `npm run pack`, then open the file in `dist`.

The other steps are `npm run icons` (writes the manifest and PNGs from `src/actions.ts` and `src/art.ts`),
`npm test` (after a build) and `npm run validate`.
`npx tsx scripts/live.ts <address> out.png` shows every action against a real streamer, reading only.

## Licence

Copyright © 2026 Ian Macdonald. GPL-3.0-or-later; see [LICENSE](LICENSE).
