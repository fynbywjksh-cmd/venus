// What the start page and Venus itself share: the key, talking to GitHub, and keeping Venus's own files on the phone.
// This file is public. It holds no name, no key and no writing: everything it needs, it learns from the key.
export const API = "https://api.github.com";
const HOME = new URL("./", import.meta.url).href;                       // the start page's own address
const SPOT = "venus-key", NOW = "venus-current", PROGRAM = "venus-program-";

// ---------- the key: only ever kept on this phone ----------
export const saved = () => { try { return JSON.parse(localStorage.getItem(SPOT)); } catch { return null; } };
export const remember = k => localStorage.setItem(SPOT, JSON.stringify(k));
export const forget = () => localStorage.removeItem(SPOT);

// ---------- talking to GitHub ----------
// kind: "offline" (nothing came back), "key" (the key was refused), "moved" (the file there is not the one we started from), "wait" (too many saves), "other"
export class Trouble extends Error { constructor(kind, words, wait = 0) { super(words); this.kind = kind; this.wait = wait; } }
export async function ask(key, path, { method = "GET", body, raw = false, limit = 45000 } = {}) {
  let r, out;
  try {
    r = await fetch(API + path, { method, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(limit), body: body ? JSON.stringify(body) : undefined,
      headers: { authorization: "Bearer " + key, accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "x-github-api-version": "2022-11-28", ...(body ? { "content-type": "application/json" } : {}) } });
    out = raw && r.ok ? new Uint8Array(await r.arrayBuffer()) : await r.text();
  } catch { throw new Trouble("offline", "No signal, or GitHub can't be reached."); }
  if (r.ok) return raw ? out : out ? JSON.parse(out) : null;
  let msg = ""; try { msg = JSON.parse(out).message || ""; } catch {}
  const wait = +r.headers.get("retry-after") || 0, trouble = (kind, words, wait) => Object.assign(new Trouble(kind, words, wait), { status: r.status });
  if (r.status === 429 || (r.status === 403 && (wait || /rate limit/i.test(msg) || r.headers.get("x-ratelimit-remaining") === "0"))) throw trouble("wait", "GitHub asks for a short break.", wait || 60);
  if (r.status === 401) throw trouble("key", "GitHub refused the key.");
  if (r.status === 403) throw trouble("key", "The key may not do that.");
  if (r.status === 409 || (r.status === 422 && /sha/i.test(msg))) throw trouble("moved", msg);
  if (r.status >= 500) throw trouble("offline", "GitHub has a problem at the moment.");
  throw trouble("other", `GitHub answered ${r.status}${msg ? " (" + msg + ")" : ""}.`);
}
// every file in the private copy, each with its fingerprint. The odd number keeps a minute-old answer from being given again.
export const files = (key, repo, branch) => ask(key, `/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1&_=${Date.now()}`);
// GitHub's own fingerprint of a file, worked out here
export async function print(bytes) { const head = new TextEncoder().encode(`blob ${bytes.length}\0`); const all = new Uint8Array(head.length + bytes.length); all.set(head); all.set(bytes, head.length); return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map(b => b.toString(16).padStart(2, "0")).join(""); }
// one file, checked against its fingerprint so half a file is never taken for a whole one
export async function read(key, repo, sha) { const b = await ask(key, `/repos/${repo}/git/blobs/${sha}`, { raw: true, limit: 120000 }); if (await print(b) !== sha) throw new Trouble("offline", "The file did not arrive in one piece."); return b; }
const base64 = bytes => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([bytes])); });
// was: the fingerprint of the file this one replaces, or nothing for a new file. GitHub refuses ("moved") when the file there is a different one.
export async function send(key, repo, path, bytes, was, words) { const r = await ask(key, `/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, { method: "PUT", limit: 120000, body: { message: words, content: await base64(bytes), ...(was ? { sha: was } : {}) } }); return r.content.sha; }

// ---------- checking a new key ----------
// The copy that belongs to this page has the page's name plus "-library". GitHub's own list is asked too, so a key that opens more than it should is noticed.
export async function check(key, here = location) {
  const spots = new Map(), open = [], spot = (repo, branch) => spots.set(repo.toLowerCase(), { repo, branch }), own = /^([a-z0-9-]+)\.github\.io$/i.exec(here.hostname), name = here.pathname.split("/")[1];
  if (own && name) spot(`${own[1]}/${name}-library`, "main");
  try { for (const r of (await ask(key, "/user/repos?visibility=private&per_page=100")).slice(0, 12)) spot(r.full_name, r.default_branch); } catch (e) { if (e.status === 401 || e.kind === "offline" || e.kind === "wait") throw e; }
  for (const { repo, branch } of spots.values()) { try { const t = await files(key, repo, branch); open.push({ repo, branch, venus: t.tree.some(f => f.path === "app/index.html") }); } catch (e) { if (e.kind === "offline" || e.kind === "wait") throw e; } }
  if (open.length > 1) throw new Trouble("key", "This key opens more than your private Venus copy. Make a new one, choose “Only select repositories”, and pick only that one.");
  if (!open.length || !open[0].venus) throw new Trouble("key", "This key doesn't open your private Venus copy. When you make it, choose “Only select repositories” and pick that copy.");
  try { await ask(key, `/repos/${open[0].repo}/git/blobs`, { method: "POST", body: { content: "Venus", encoding: "utf-8" } }); }      // may it save? (this leaves nothing behind in the files)
  catch (e) { if (e.kind === "key") throw new Trouble("key", "This key can read but not save. When you make it, set Contents to “Read and write”."); throw e; }
  return { key, repo: open[0].repo, branch: open[0].branch };
}

// ---------- Venus's own files ----------
const TYPES = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", json: "application/json", png: "image/png", woff2: "font/woff2", svg: "image/svg+xml" };
export async function installed() { const r = await (await caches.open(NOW)).match(HOME + "current"); return r ? r.text() : null; }
// Fetches Venus if the private copy holds a different one than this phone. The switch happens in one stroke, once every file has arrived. -> whether there is a new one
export async function install(k, tree = null) {
  const t = tree || await files(k.key, k.repo, k.branch); const dir = t.tree.find(f => f.type === "tree" && f.path === "app"), mine = t.tree.filter(f => f.type === "blob" && f.path.startsWith("app/"));
  if (!dir || !mine.length) throw new Trouble("key", "There is no Venus in the private copy.");
  const name = PROGRAM + dir.sha; if (await installed() === name) return false;
  const box = await caches.open(name);
  await Promise.all(mine.map(async f => { const url = HOME + f.path; if (await box.match(url)) return; const b = await read(k.key, k.repo, f.sha); await box.put(url, new Response(b, { headers: { "content-type": TYPES[f.path.split(".").pop()] || "application/octet-stream" } })); }));
  await (await caches.open(NOW)).put(HOME + "current", new Response(name)); return true;
}
// older versions go once the new one is running
export async function tidy() { const now = await installed(); for (const n of await caches.keys()) if (n.startsWith(PROGRAM) && n !== now) await caches.delete(n); }
