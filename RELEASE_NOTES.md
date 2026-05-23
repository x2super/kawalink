# KawaLink v1.2.16

## Highlights

- Fixed voice update timing so Lavalink only receives voice data after token, endpoint, sessionId, and channelId are available.
- Improved autoplay and queue transitions to avoid stale playback state when the next track fails or autoplay cannot find a replacement.
- Added REST timeout, retry, and clearer Lavalink request errors.
- Added queue utilities for skip, skipTo, moveQueue, duplicate removal, history, and queue update events.
- Added node health scoring, node stats events, and resume reporting.
- Rewrote README with clearer setup, playback, queue, filter, failover, and resume examples.

## Bug Fixes

- Fixed playlist and single-track search parsing.
- Fixed `decodeTracks()` async error handling.
- Fixed `noReplace` being ignored in REST player updates.
- Fixed datastore initialization order.
- Fixed text and voice channel validation.
- Removed direct console logging from library filter updates.

## Verification

Built successfully with:

```sh
bun .\node_modules\typescript\bin\tsc --noEmit
```
