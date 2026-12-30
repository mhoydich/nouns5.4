import { twoBellsText } from "../_lib/two-bells-text.js";

const KEPT = "https://raw.githubusercontent.com/mhoydich/nouns5.4/two-bells-data/";
const headers = { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" };

async function kept(name) {
  const response = await fetch(`${KEPT}${name}.json`, { cf: { cacheTtl: 300, cacheEverything: true }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  return response.json();
}

export async function onRequestGet() {
  try {
    const [desk, wire] = await Promise.all([kept("desk"), kept("wire").catch(() => null)]);
    return new Response(twoBellsText(desk, wire), { headers: { ...headers, "Cache-Control": "public, max-age=300" } });
  } catch {
    return new Response("The Two Bells readings can't be reached right now. Try again in a few minutes, or open https://www.industrynext.xyz/two-bells/\n", {
      status: 503,
      headers: { ...headers, "Cache-Control": "public, max-age=60" },
    });
  }
}
