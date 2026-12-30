import { sanitizeRoomId } from "./_lib/jam-store.js";
import { buildJamUrl } from "../shared/drum-jam-telemetry.js";

// Older shares point at /?room=NAME, from when the jam's board was the home page. The room is at /jam/ now.
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  if (url.pathname === "/" && url.searchParams.has("room")) {
    return Response.redirect(buildJamUrl(sanitizeRoomId(url.searchParams.get("room"))), 301);
  }
  return context.next();
}
