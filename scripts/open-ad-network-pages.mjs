// Pages that never carry the open ad network, read by the build and by its check.
// Educational lab pages and the display-only shelf do not load ad-network scripts or collect activity.
// Two Bells shows prices, so nothing is advertised beside them.
export const quietSections = ["communications-lab", "ai-thesis-atlas", "shelf", "two-bells"];

// Pages that promise nothing leaves the browser stay uncounted too.
export const visitsQuietPromise = /nothing leaves your browser|no tracking|no analytics|nobody.{0,3}s counting/i;
export const visitsScriptUrl = "https://pointcast.xyz/visits.js";
export const visitsScriptElement = `  <script src="${visitsScriptUrl}" defer></script>`;

// Whether nothing but spaces comes before this point on its line.
export const startsItsLine = (html, index) => !html.slice(html.lastIndexOf("\n", index) + 1, index).trim();

// Puts an element on a line of its own, just before a tag. When the tag shares its line with something else (a page
// written on one long line, say), the line is split at the tag: going back to the start of that line would land in the
// middle of the page's own script and stop it.
export function insertBefore(html, index, element) {
  const at = startsItsLine(html, index) ? html.lastIndexOf("\n", index) + 1 : index;
  return `${html.slice(0, at)}${at === index && at > 0 && html[at - 1] !== "\n" ? "\n" : ""}${element}\n${html.slice(at)}`;
}
