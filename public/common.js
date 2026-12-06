const STATUS = ["Submitted", "Assigned", "In progress", "Resolved"];
const COLORS = ["var(--s0)", "var(--s1)", "var(--s2)", "var(--s3)"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 2800); }
async function api(url, method = "GET", body) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || "Request failed"); e.status = r.status; throw e; }
  return data;
}
function card(d, actions = "") {
  const track = STATUS.map((s, i) => `<div class="${i <= d.status ? "on" : ""}">${s}</div>`).join("");
  const hist = d.history.slice().reverse().map(h => `<li>${STATUS[h.status]}, ${fmt(h.at)}</li>`).join("");
  return `<article class="req"><div class="top"><span><span class="id">${esc(d.id)}</span> <span class="meta">${esc(d.category)}</span></span>
  <span class="badge" style="color:${COLORS[d.status]}">${STATUS[d.status]}</span></div>
  <p style="margin:6px 0 2px">${esc(d.description)}</p>
  <div class="meta">${esc(d.location)} · ${esc(d.name)} · ${esc(d.priority)} priority${d.assignee ? " · Assigned to " + esc(d.assignee) : ""}</div>
  <div class="track">${track}</div><ul class="hist">${hist}</ul>${actions}</article>`;
}
