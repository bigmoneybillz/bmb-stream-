// BMB payouts API — reads saved stream reports and tracks which weeks are paid.
//
// ┌──────────────────────────────────────────────────────────────┐
// │  YOUR ACCESS CODE — change it here, commit, and you're done.   │
// └──────────────────────────────────────────────────────────────┘
const ACCESS_CODE = "crown2026";

import { getStore } from "@netlify/blobs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;

export default async (req) => {
  if ((req.headers.get("x-access-code") || "").trim() !== ACCESS_CODE) {
    return json({ error: "Wrong code" }, 401);
  }

  const paidStore = getStore("bmb-payouts");

  // Mark a streamer's week paid / unpaid
  if (req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
    const { action, week, email, name, amount, streams } = b || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week || "") || !email) return json({ error: "Missing week or streamer" }, 400);
    const key = `${week}|${String(email).trim().toLowerCase()}`;
    if (action === "paid") {
      await paidStore.setJSON(key, { week, email, name, amount: r2(num(amount)), streams: streams || 0, paidAt: new Date().toISOString() });
    } else if (action === "unpaid") {
      await paidStore.delete(key);
    } else return json({ error: "Unknown action" }, 400);
    return json({ ok: true });
  }

  // Load everything
  const reports = getStore("bmb-reports");
  const [{ blobs: rb }, { blobs: pb }] = await Promise.all([reports.list(), paidStore.list()]);

  const submissions = (await Promise.all(rb.map((b) => reports.get(b.key, { type: "json" }))))
    .filter(Boolean)
    .map((s) => ({
      ...s,
      products: Array.isArray(s.products)
        ? s.products.map((p) => `${p.qty} × ${p.name} @ $${p.cost.toFixed(2)} = $${(p.qty * p.cost).toFixed(2)}`).join("\n")
        : String(s.products || ""),
    }));

  const paid = {};
  await Promise.all(pb.map(async (b) => { paid[b.key] = await paidStore.get(b.key, { type: "json" }); }));

  return json({ submissions, paid });
};

export const config = { path: "/api/payouts" };
