// Lets Venus start without a signal: answers the page's requests for its own files from what is kept on the phone.
// It never touches GitHub's answers or the documents, and never opens the phone's database (a second user of it can make saving hang on iPhones older than 27).
const SHELL = "venus-shell-1", NOW = "venus-current";                  // a changed start page needs a new number here
const FILES = ["./", "start.css", "start.js", "install.mjs", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const HOME = self.registration.scope;

self.addEventListener("install", e => e.waitUntil((async () => { const c = await caches.open(SHELL); await c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))); await self.skipWaiting(); })()));
self.addEventListener("activate", e => e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith("venus-shell-") && n !== SHELL) await caches.delete(n); await self.clients.claim(); })()));
self.addEventListener("fetch", e => { const u = new URL(e.request.url); if (e.request.method === "GET" && u.href.startsWith(HOME)) e.respondWith(answer(e.request, u)); });

async function program(file) { const n = await (await caches.open(NOW)).match(HOME + "current"); return n ? (await caches.open(await n.text())).match(HOME + file) : undefined; }
async function answer(req, u) {
  const name = u.href.slice(HOME.length).split(/[?#]/)[0];
  if (name.startsWith("app/")) return (await program(name)) || new Response("", { status: 404 });
  const page = name === "" || name === "index.html";
  if (page && !u.searchParams.has("start")) { const p = await program("app/index.html"); if (p) return p; }      // Venus itself, once it is on the phone
  return (await (await caches.open(SHELL)).match(page ? HOME : HOME + name)) || fetch(req);
}
