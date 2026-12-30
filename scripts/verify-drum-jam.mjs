import assert from "node:assert/strict";

import { getRoomSnapshot, joinRoom, recordPulse, recordReaction } from "../functions/_lib/jam-store.js";
import { onRequestGet as onOgRequest } from "../functions/api/og.svg.js";
import { onRequestGet as onIndexRequest } from "../functions/index.js";
import { buildRoomMeta, computeRoomTelemetry } from "../shared/drum-jam-telemetry.js";

const roomId = `qa-${Date.now().toString(36)}`;
const alice = {
  id: `${roomId}-alice`,
  name: "Alice",
  seed: {
    background: 0,
    body: 1,
    accessory: 2,
    head: 3,
    glasses: 4,
  },
  selectedDrop: "Laser Tom",
};
const bob = {
  id: `${roomId}-bob`,
  name: "Bob",
  seed: {
    background: 1,
    body: 4,
    accessory: 3,
    head: 2,
    glasses: 1,
  },
  selectedDrop: "Garage Kick",
};

joinRoom(roomId, alice);
recordPulse(roomId, alice, {
  hits: 12,
  tokens: 48,
  combo: 9,
});
joinRoom(roomId, bob);
recordReaction(roomId, bob, {
  reaction: "CLAP",
});

const snapshot = getRoomSnapshot(roomId);
const telemetry = computeRoomTelemetry(snapshot);
const meta = buildRoomMeta(snapshot, roomId);

assert.equal(snapshot.roomId, roomId);
assert.equal(snapshot.players.length, 2);
assert.ok(telemetry.participantCount >= 2);
assert.ok(telemetry.hypeIndex > 0);
assert.ok(meta.pageTitle.includes(roomId));
assert.ok(meta.ogImageUrl.includes(encodeURIComponent(roomId)));

const roomResponse = await onIndexRequest({
  request: new Request(`https://www.industrynext.xyz/?room=${roomId}`),
  next: async () => new Response("home"),
});
assert.equal(roomResponse.status, 301);
assert.equal(roomResponse.headers.get("Location"), `https://www.industrynext.xyz/jam/?room=${roomId}`);

const ogResponse = await onOgRequest({
  request: new Request(`https://www.industrynext.xyz/api/og.svg?room=${roomId}`),
});
const ogSvg = await ogResponse.text();

assert.match(ogResponse.headers.get("Content-Type") || "", /image\/svg\+xml/);
assert.ok(ogSvg.includes("Drum Nouns Jam"));
assert.ok(ogSvg.includes("Alice"));

console.log("Verified Drum Nouns Jam room links, OG image route, and room telemetry.");
