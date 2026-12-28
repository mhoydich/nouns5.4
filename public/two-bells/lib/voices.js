// voices.js: which of the device's own voices reads for Calendar, and which for Calculator.
// Nothing is downloaded and nothing is sent. A Mac lists its joke voices first ("Albert", "Bad News", "Bells"), so the
// first two on the list won't do. These are the plain-spoken ones, best first.
const JOKES = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|junior|kathy|ralph|fred|princess|agnes|bruce|vicki|victoria|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
const CALENDAR = ["Ava", "Zoe", "Samantha", "Allison", "Joelle", "Noelle", "Susan", "Nicky", "Google US English", "Aria", "Jenny", "Michelle", "Zira", "Karen", "Moira", "Serena", "Tessa"];
const CALCULATOR = ["Evan", "Nathan", "Aaron", "Tom", "Alex", "Guy", "Christopher", "Davis", "Mark", "David", "Daniel", "Arthur", "Oliver", "Gordon", "Google UK English Male", "Rishi"];

const english = v => /^en\b/i.test(String(v?.lang || "").replace("_", "-"));
const same = (a, b) => a && b && (a.voiceURI || a.name) === (b.voiceURI || b.name) && a.lang === b.lang;

export function choose(voices) {
  const plain = (voices || []).filter(v => english(v) && !JOKES.test(v.name || ""));
  const worth = v => (/premium/i.test(v.name + v.voiceURI) ? 4 : /enhanced|natural|neural/i.test(v.name + v.voiceURI) ? 3 : 0) + (/^en[-_]us/i.test(v.lang) ? 2 : 0) + (v.localService ? 1 : 0);
  const find = (names, not) => {
    for (const name of names) {
      const word = new RegExp(`\\b${name}\\b`, "i");
      const found = plain.filter(v => word.test(v.name) && !same(v, not)).sort((a, b) => worth(b) - worth(a))[0];
      if (found) return found;
    }
    return null;
  };
  const rest = not => plain.filter(v => !same(v, not)).sort((a, b) => worth(b) - worth(a))[0] || null;
  const calendar = find(CALENDAR, null) || rest(null);
  const calculator = find(CALCULATOR, calendar) || rest(calendar) || calendar;
  const alone = !calendar || same(calendar, calculator);          // one voice for the two of them: tell them apart by pitch
  return {
    Calendar: { voice: calendar, pitch: alone ? 1.12 : 1, rate: 1.03 },
    Calculator: { voice: calculator, pitch: alone ? 0.84 : 1, rate: 1.03 }
  };
}

// Say one line, and call done() once, whether or not the device remembers to tell us it has finished. Some don't.
export function speaker(synthesis = globalThis.speechSynthesis) {
  if (!synthesis || typeof globalThis.SpeechSynthesisUtterance !== "function") return null;
  let cast = choose(synthesis.getVoices()), current = null, turn = 0, guard = 0;
  synthesis.addEventListener?.("voiceschanged", () => { cast = choose(synthesis.getVoices()); });
  return {
    get cast() { return cast; },
    // An iPhone only lets a page speak if its first word comes straight from a tap. This is that word, and it's silent.
    unlock() { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synthesis.speak(u); } catch {} },
    stop() { turn++; clearTimeout(guard); current = null; synthesis.cancel(); },
    say(who, copy, seconds, done) {
      const mine = ++turn, part = cast[who] || cast.Calendar, once = ok => { if (mine !== turn) return; turn++; clearTimeout(guard); current = null; done(ok); };
      const u = current = new SpeechSynthesisUtterance(copy);        // kept, or some browsers forget it halfway through
      u.lang = part.voice?.lang || "en-US"; if (part.voice) u.voice = part.voice; u.rate = part.rate; u.pitch = part.pitch;
      let started = false;
      u.onend = () => once(true); u.onerror = () => once(false);
      const give_up = ms => { clearTimeout(guard); guard = setTimeout(() => { if (mine !== turn) return; const ok = started; synthesis.cancel(); once(ok); }, ms); };
      u.onstart = () => { started = true; give_up(seconds * 1600 + 2500); };
      give_up(4000);                                                // a device with no voices says nothing at all, so don't wait long for it
      try { synthesis.speak(u); } catch { once(false); }
    }
  };
}
