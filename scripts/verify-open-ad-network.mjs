import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { transform } from "esbuild";
import { quietSections, visitsQuietPromise } from "./open-ad-network-pages.mjs";

const publicDir = resolve(import.meta.dirname, "../public");

async function htmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".html")) files.push(path);
  }
  return files;
}

const every = await htmlFiles(publicDir);
const quiet = file => quietSections.some(section => file.startsWith(resolve(publicDir, section) + "/"));
const files = every.filter(file => !quiet(file));
assert.ok(files.length >= 6, `expected Industry Next page set, found ${files.length}`);

for (const file of files) {
  const html = await readFile(file, "utf8");
  assert.match(html, /data-pointcast-network/);
  assert.match(html, /data-publisher="industrynext"/);
  assert.match(html, /data-placement="footer"/);
  // A page that names no campaign uses the shared settings, which is what the home page has to do.
  const mount = html.match(/<div\b[^>]*data-pointcast-network[^>]*>/)?.[0] || "";
  const campaign = mount.match(/\bdata-campaign="([^"]*)"/)?.[1];
  assert.ok(!campaign || campaign === "PC-NOUNS-EVERYBODY-2026", `unknown campaign "${campaign}" on ${file}`);
  if (file === resolve(publicDir, "index.html")) assert.equal(campaign, undefined, "homepage uses shared publisher campaign preferences");
  assert.match(html, /https:\/\/pointcast\.xyz\/open-ad-network\.js/);
  assert.doesNotMatch(html, /<body\b[^>]*>\s*<div data-pointcast-network/);
  assert.ok(
    html.indexOf("data-pointcast-network") > html.indexOf("<main"),
    `expected footer network mount after main content in ${file}`,
  );
  assert.equal((html.match(/data-pointcast-network/g) || []).length, 1);
  assert.equal((html.match(/https:\/\/pointcast\.xyz\/open-ad-network\.js/g) || []).length, 1);
  if (visitsQuietPromise.test(html)) {
    assert.doesNotMatch(html, /https:\/\/pointcast\.xyz\/visits\.js/, `quiet promise respected on ${file}`);
  } else {
    assert.equal((html.match(/https:\/\/pointcast\.xyz\/visits\.js/g) || []).length, 1, `visits.js present once on ${file}`);
    assert.match(html, /<script\s+src="https:\/\/pointcast\.xyz\/visits\.js"\s+defer><\/script>/, `visits.js deferred on ${file}`);
  }
}

for (const file of every.filter(quiet)) {
  assert.doesNotMatch(await readFile(file, "utf8"), /open-ad-network\.js|data-pointcast-network|pointcast\.xyz\/visits\.js/, `nothing is advertised or counted on ${file}`);
}

// Every script written into a page still has to read as a script after the build has added to the page.
let scripts = 0;
for (const file of every) {
  const html = await readFile(file, "utf8");
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const type = attributes.match(/\btype="([^"]*)"/i)?.[1] || "text/javascript";
    if (/\bsrc=/i.test(attributes) || !/^(module|(text|application)\/javascript)$/i.test(type) || !code.trim()) continue;
    await transform(code, { loader: "js", logLevel: "silent" }).catch(error => assert.fail(`a script in ${file} doesn't parse: ${error.errors?.[0]?.text || error.message}`));
    scripts += 1;
  }
}

const home = await readFile(resolve(publicDir, "index.html"), "utf8");
const footerStart = home.search(/<footer\b[^>]*>/);
const footerEnd = home.indexOf("</footer>", footerStart);
const homeMount = home.indexOf("data-pointcast-network");
assert.ok(footerStart !== -1 && homeMount > footerStart && homeMount < footerEnd, "homepage ad must live inside the site footer");

console.log(`Verified footer campaign mount on ${files.length} Industry Next pages, and ${scripts} scripts written into ${every.length} pages.`);
