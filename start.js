// The start page. In Safari it shows the three steps; opened from the Home Screen it asks for the key, fetches Venus and hands over.
import { saved, remember, check, install, installed } from "./install.mjs";

const $ = id => document.getElementById(id), say = (words, bad) => { $("say").textContent = words; $("say").className = bad ? "bad" : ""; };
const home = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches, again = new URLSearchParams(location.search).has("start");
const who = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
$("make1").href = $("make2").href = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Venus on my iPhone", description: "Lets Venus on this phone open and save the documents in the private copy.", expires_in: "366", contents: "write", ...(who ? { target_name: who[1] } : {}) });

// The helper (sw.js) lets Venus start without a signal. First it is started, then it fetches the files it needs; what fails is tried again, and nothing here waits without an end.
const wait = ms => new Promise(r => setTimeout(r, ms)), within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw new Error("late"); })]);
const ready = reg => new Promise((ok, no) => { if (reg.active) return ok(reg); const w = reg.installing || reg.waiting; if (!w) return no(new Error("gone")); const look = () => { if (w.state === "activated") ok(reg); if (w.state === "redundant") no(new Error("gone")); }; w.addEventListener("statechange", look); look(); });
const fill = reg => new Promise((ok, no) => { const c = new MessageChannel(); c.port1.onmessage = e => (e.data === "filled" ? ok() : no(new Error("failed"))); reg.active.postMessage("fill", [c.port2]); });
async function setUp() {
  const there = navigator.serviceWorker.ready;                         // asked as well: opened twice in quick succession, Safari may not answer the second "register", though the helper is there
  for (let n = 1; ; n++) { try { return await within(fill(await within(Promise.race([there, navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(ready)]), 10000)), 12000); } catch (e) { if (n === 3) throw e; await wait(n * 1000); } }
}
const helper = setUp(); helper.catch(() => {});
async function handOver() {
  try { await helper; } catch { return say("Venus is on this phone, but the iPhone couldn't finish setting it up. Check the signal, then close Venus and open it again.", true); }
  const n = +(sessionStorage.getItem("venus-tries") || 0); if (n > 3) { sessionStorage.removeItem("venus-tries"); return say("Venus is on this phone but didn't start. Close it and open it again.", true); }
  sessionStorage.setItem("venus-tries", n + 1); location.replace("./");
}
async function get(k) { say("Getting Venus…"); await install(k); remember(k); await handOver(); }

if (!window.CompressionStream) say("Venus needs a newer iPhone system: iOS 16.4 or later (Settings, General, Software Update).", true);
else if (!home) $("steps").hidden = false;
else (async () => {
  const k = saved();
  if (k && !again) { try { if (await installed()) { say("Starting Venus…"); return await handOver(); } return await get(k); } catch (e) { say(e.kind === "offline" ? "Venus needs a signal once more to set itself up. Your writing on this phone is still here." : e.message, true); } }
  $("ask").hidden = false;
})();

$("ask").addEventListener("submit", async e => {
  e.preventDefault(); const key = $("key").value.replace(/\s+/g, ""); if (!key) return;
  if (!/^(github_pat_|gh[a-z]_)\w+$/.test(key)) return say("That doesn't look like a whole key. It starts with github_pat_.", true);
  $("open").disabled = true; $("key").blur(); say("Checking the key…");
  try { const k = await check(key); sessionStorage.removeItem("venus-tries"); await get(k); } catch (x) { say(x.message, true); } finally { $("open").disabled = false; }
});
