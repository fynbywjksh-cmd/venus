// The start page. In Safari it shows the three steps; opened from the Home Screen it asks for the key, fetches Venus and hands over.
import { saved, remember, check, install, installed } from "./install.mjs";

const $ = id => document.getElementById(id), say = (words, bad) => { $("say").textContent = words; $("say").className = bad ? "bad" : ""; };
const home = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches, again = new URLSearchParams(location.search).has("start");
const who = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
$("make1").href = $("make2").href = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Venus on my iPhone", description: "Lets Venus on this phone open and save the documents in the private copy.", expires_in: "366", contents: "write", ...(who ? { target_name: who[1] } : {}) });

const worker = navigator.serviceWorker ? navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(() => navigator.serviceWorker.ready) : Promise.reject(new Error("This browser can't keep Venus for use without a signal."));
worker.catch(() => {});
async function handOver() {
  await worker; const n = +(sessionStorage.getItem("venus-tries") || 0); if (n > 3) { sessionStorage.removeItem("venus-tries"); return say("Venus is on this phone but didn't start. Close it and open it again.", true); }
  sessionStorage.setItem("venus-tries", n + 1); location.replace("./");
}
async function get(k) { say("Getting Venus…"); await install(k); remember(k); await handOver(); }

if (!window.CompressionStream) say("Venus needs a newer iPhone system: iOS 16.4 or later (Settings, General, Software Update).", true);
else if (!home) $("steps").hidden = false;
else (async () => {
  const k = saved();
  if (k && !again) { try { if (await installed()) return await handOver(); return await get(k); } catch (e) { say(e.kind === "offline" ? "Venus needs a signal once more to set itself up. Your writing on this phone is still here." : e.message, true); } }
  $("ask").hidden = false;
})();

$("ask").addEventListener("submit", async e => {
  e.preventDefault(); const key = $("key").value.replace(/\s+/g, ""); if (!key) return;
  if (!/^(github_pat_|gh[a-z]_)\w+$/.test(key)) return say("That doesn't look like a whole key. It starts with github_pat_.", true);
  $("open").disabled = true; $("key").blur(); say("Checking the key…");
  try { await worker; sessionStorage.removeItem("venus-tries"); await get(await check(key)); } catch (x) { say(x.message, true); } finally { $("open").disabled = false; }
});
