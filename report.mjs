// Saves each streamer report into the site's own storage (Netlify Blobs).
// No tokens or environment variables needed.
import { getStore } from "@netlify/blobs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n) => Math.round(n * 100) / 100;
const clip = (s, n) => String(s ?? "").trim().slice(0, n);

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }

  const id = clip(b.id, 64).replace(/[^a-zA-Z0-9_-]/g, "");
  const name = clip(b.name, 80);
  const email = clip(b.email, 120).toLowerCase();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : "";
  const products = (Array.isArray(b.products) ? b.products : []).slice(0, 100).map((p) => ({
    name: clip(p.name, 120),
    qty: Math.max(0, Math.round(num(p.qty))),
    cost: r2(Math.max(0, num(p.cost))),
  })).filter((p) => p.name || p.cost);

  if (!id || !name || !email || !date || !products.length) return json({ error: "Missing info" }, 400);

  // Math done here so nobody can change it in the browser.
  // 50/50 on profit; losing stream → streamer gets $0, BMB eats the loss.
  const revenue = r2(Math.max(0, num(b.revenue)));
  const cost = r2(products.reduce((s, p) => s + p.qty * p.cost, 0));
  const profit = r2(revenue - cost);
  const share = profit > 0 ? r2(profit / 2) : 0;

  const store = getStore("bmb-reports");
  await store.setJSON(id, {
    id, name, email, date,
    notes: clip(b.notes, 300),
    products, revenue, cost, profit, share,
    created: new Date().toISOString(),
  });
  return json({ ok: true, profit, share });
};

export const config = { path: "/api/report" };
