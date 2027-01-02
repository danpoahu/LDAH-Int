/* OFFICE SCREEN builder, browser copy. Same rules as the server: copied from W2
   functions/officeTv.js (everything above makeHandler). Change it there first, then copy. */
(function () {
"use strict";
/* OFFICE TV (2027-01-02). The screen on Daniel's TV, later the LDAH office.
   buildTv() is pure: it takes raw records and returns ONLY what a public screen
   may show. Every output field is written by hand below. Never spread a record
   into the output: no family or child names, no notes, phones, emails or task
   text. Families are counts. Each block is its own function; to add one, write
   block_x(), add it to BLOCKS, and add a renderer with the same name in tv.html. */

const HST = "Pacific/Honolulu";
const ZONES = [
  [/samoa/i, "American Samoa", "Pacific/Pago_Pago"], [/guam/i, "Guam", "Pacific/Guam"],
  [/cnmi|mariana|saipan/i, "CNMI", "Pacific/Guam"], [/micronesia|fsm|pohnpei|kosrae/i, "FSM", "Pacific/Pohnpei"],
  [/marshall/i, "Marshall Is.", "Pacific/Majuro"], [/palau/i, "Palau", "Pacific/Palau"],
  [/hawai.?i island|big island|hilo|kona/i, "Hawaiʻi Island", ""],
];
const first = (n) => String(n || "").trim().split(/\s+/)[0] || "";
const ms = (v) => !v ? 0 : typeof v.toMillis === "function" ? v.toMillis() : (Date.parse(v) || 0);
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const dayKey = (now) => new Date(now).toLocaleDateString("en-CA", { timeZone: HST });
const addDays = (k, n) => { const d = new Date(k + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (k) => new Date(k + "T12:00:00Z").getUTCDay();
// "Screening: X (day 1 of 2) (85 children)" -> title "Screening: X", note "day 1 of 2, 85 children"
const kids = (t) => { const n = []; return { t: String(t || "").replace(/\s*\((\d+ children|day \d+ of \d+)\)/gi, (_, x) => { n.push(x); return ""; }), n: n.join(", ") }; };
const hhmm = (t) => { const m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, "0") + ":" + m[2] : ""; };

function place(location) {
  for (const [re, label, tz] of ZONES) if (re.test(String(location || ""))) return { place: label, tz };
  return { place: "Oʻahu", tz: "" };
}
function isManagement(x) {
  return x.serviceLevel === "management" || (!x.serviceLevel && x.caseAdvocacySource === "lions-screening");
}
/* Same dates as _staffCalDates in DAN. */
function staffCalDates(x, from, to) {
  const d0 = String(x.date || "").slice(0, 10), out = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d0)) return out;
  const skip = x.skipDates || [], last = x.repeat && x.repeatUntil && x.repeatUntil < to ? x.repeatUntil : to;
  if (!x.repeat) { if (d0 >= from && d0 <= to && !skip.includes(d0)) out.push(d0); return out; }
  for (let k = d0 > from ? d0 : from; k <= last; k = addDays(k, 1)) {
    const gap = Math.round((Date.parse(k) - Date.parse(d0)) / 864e5);
    const nth = (q) => Math.ceil(Number(q.slice(8, 10)) / 7);
    const hit = x.repeat === "daily" ? true : x.repeat === "weekly" ? gap % 7 === 0 : x.repeat === "biweekly" ? gap % 14 === 0
      : x.repeat === "monthly" ? dow(k) === dow(d0) && nth(k) === nth(d0) : gap === 0;
    if (hit && !skip.includes(k)) out.push(k);
  }
  return out;
}

/* Everything on the calendars between two days, cleaned. `_uids` stays on the server. */
function agenda(raw, from, to, sessionsOf) {
  const rows = [], staffName = {};
  (raw.userRoles || []).forEach((u) => { if (u.displayName) staffName[u.displayName.trim().toLowerCase()] = u.id; });
  for (const x of raw.staffCalendar || []) {
    for (const k of staffCalDates(x, from, to)) {
      const uids = [...(x.peopleUids || []), ...(x.participantUids || [])];
      rows.push({ date: k, start: hhmm(x.startTime), end: hhmm(x.endTime), title: clip(kids(x.title).t, 70), where: clip([String(x.location || "").split(",")[0], kids(x.title).n].filter(Boolean).join(", "), 60), who: [], seats: null, _uids: uids });
    }
  }
  for (const ev of raw.events || []) {
    if (ev.isOneOff || ev.archived === true || ev.active === false || ev.infoOnly || ev.flyerOnly || ev.eventType === "flyer") continue;
    for (const s of sessionsOf(ev, { fromDateKey: from, toDateKey: to, isRecurring: !!ev._recurring })) {
      if (!s || s.dateKey < from || s.dateKey > to) continue;
      const loc = String(s.location || "");
      const same = (key) => { const p = String(key).split("|"); return p[0].trim() === s.dateKey && (!p[1] || !loc || p[1].trim().toLowerCase().startsWith(loc.toLowerCase())); };
      const sum = Object.entries(ev.sessionSummaries || {}).filter(([k]) => same(k)).map(([, v]) => v)[0] || (ev._recurring ? {} : ev.summary || {});
      const uid = sum.presenterUid || staffName[String(sum.presenter || "").trim().toLowerCase()] || "";
      let seats = null;
      if (ev.eventType === "connect_gen") seats = { taken: (ev._sessionKeys || []).filter(same).length, of: 3, closed: (ev.closedSessions || []).some(same) };
      rows.push({ date: s.dateKey, start: hhmm(s.startTime), end: hhmm(s.endTime), title: clip(ev.title, 60), where: clip(/virtual|zoom/i.test(loc) ? "Zoom" : loc.split(",")[0].replace(/^o['ʻ‘’]?ahu$/i, "Oʻahu"), 40), who: [], seats, _uids: uid ? [uid] : [] });
    }
  }
  for (const d of raw.officeScreeningDays || []) {
    if (d.published === true && d.date >= from && d.date <= to) rows.push({ date: d.date, start: hhmm(d.start), end: hhmm(d.end), title: "Office screenings", where: "LDAH office", who: [], seats: null, _uids: d.leadUid ? [d.leadUid] : [] });
  }
  const shifts = {};
  for (const v of raw.officeVolunteerSignups || []) {
    if (/cancel|declin/i.test(v.status || "")) continue;
    for (let k = from; k <= to; k = addDays(k, 1)) {
      if (v.date ? v.date !== k : Number(v.weekday) !== dow(k)) continue;
      const id = k + "|" + hhmm(v.start); shifts[id] = (shifts[id] || 0) + 1;
    }
  }
  for (const [id, n] of Object.entries(shifts)) { const [k, t] = id.split("|"); rows.push({ date: k, start: t, end: "", title: "Office volunteers", where: n === 1 ? "1 person" : n + " people", who: [], seats: null, _uids: [] }); }
  // A screening can be on both calendars: keep one row per day, time and name.
  const out = [], norm = (t) => t.toLowerCase().replace(/^screening:\s*/, "").replace(/[^a-z0-9]/g, "");
  rows.sort((a, b) => (a.date + (a.start || "00:00")).localeCompare(b.date + (b.start || "00:00")));
  for (const r of rows) {
    const dup = out.find((o) => o.date === r.date && o.start === r.start && (norm(o.title).startsWith(norm(r.title)) || norm(r.title).startsWith(norm(o.title))));
    if (dup) { dup._uids.push(...r._uids); dup.seats = dup.seats || r.seats; } else out.push(r);
  }
  return out;
}

function holidays(raw, from, to) {
  return (((raw.officeHolidays || {}).items) || []).filter((h) => h.date && (h.end || h.date) >= from && h.date <= to)
    .map((h) => ({ date: h.date, end: h.end || "", title: clip(h.name, 60) })).sort((a, b) => a.date.localeCompare(b.date));
}

const BLOCKS = {
  staff(c) {
    const pres = {}; (c.raw.chatPresence || []).forEach((p) => { pres[p.id] = p; });
    const sunday = addDays(c.today, (7 - dow(c.today)) % 7);
    const due = {};
    for (const x of c.raw.cases || []) {
      if (x.interactionType !== "Case Advocacy" || x.needsAdvocateAssignment === true || !x.ownerUid) continue;
      const f = String(x.followUpDate || "").slice(0, 10); if (!f || f > sunday) continue;
      const d = due[x.ownerUid] = due[x.ownerUid] || { adv: 0, mgmt: 0, lateAdv: 0, lateMgmt: 0 };
      const m = isManagement(x); if (f < c.today) d[m ? "lateMgmt" : "lateAdv"]++; else d[m ? "mgmt" : "adv"]++;
    }
    const people = [];
    for (const u of c.raw.userRoles || []) {
      if (u.isArchived === true || u.archived === true || !u.role || !/^[A-Za-zÀ-ž]/.test(u.displayName || "") || /it_help/i.test(u.displayName)) continue;
      const p = pres[u.id] || {}, seen = ms(p.lastSeen);
      // Only people in DAN within the last few hours (Daniel 2027-01-02). Someone set to invisible never shows.
      const recent = p.invisible !== true && seen > 0 && c.now - seen <= (Number(c.cfg.recentHours) || 4) * 36e5;
      const state = !recent || p.online !== true ? "off" : c.now - seen > 15 * 6e4 ? "away" : "on";
      if (!recent && !c.cfg.showOffline) continue;
      const mine = c.week.filter((r) => r.date === c.today && r._uids.includes(u.id));
      const doing = mine.map((r) => r.title + (r.start ? "@" + r.start : "")).slice(0, 2);
      const d = due[u.id] || { adv: 0, mgmt: 0, lateAdv: 0, lateMgmt: 0 };
      if (!c.cfg.showLate) { d.lateAdv = 0; d.lateMgmt = 0; }
      people.push({ name: first(u.displayName), group: /partner/i.test(u.role) ? "pti" : "ldah", ...place(u.location), state, seen: recent ? new Date(seen).toLocaleTimeString("en-GB", { timeZone: HST, hour: "2-digit", minute: "2-digit" }) : "", doing, due: d });
    }
    const rank = { on: 0, away: 1, off: 2 };
    return people.sort((a, b) => rank[a.state] - rank[b.state] || a.name.localeCompare(b.name));
  },
  days(c) {
    const pub = (r) => ({ date: r.date, start: r.start, end: r.end, title: r.title, where: r.where, seats: r.seats, who: [...new Set(r._uids.map((id) => c.names[id]).filter(Boolean))].slice(0, 9) });
    return { today: c.today, items: c.week.map(pub).slice(0, 40), holidays: holidays(c.raw, c.today, addDays(c.today, 30)) };
  },
  flyers(c) {
    return (c.raw.events || []).filter((e) => e.imageUrl && !/\.pdf(\?|$)/i.test(e.imageUrl) && !e.isOneOff && e.archived !== true && e.active !== false && !e.homeOnly && !e.partnerIsland
      && (!e.startDate || String(e.startDate).slice(0, 10) <= c.today) && (!e.removeDate || String(e.removeDate).slice(0, 10) > c.today)
      && (e._recurring || String(e.eventDate || "").slice(0, 10) >= c.today))
      .map((e) => ({ title: clip(e.title, 70), image: String(e.imageUrl) })).slice(0, 6);
  },
  ticker(c) { return (Array.isArray(c.cfg.ticker) ? c.cfg.ticker : []).map((t) => clip(t, 160)).filter(Boolean).slice(0, 12); },
};

function buildTv(raw, cfg, now, sessionsOf) {
  cfg = cfg || {};
  const today = dayKey(now), names = {};
  (raw.userRoles || []).forEach((u) => { if (u.role && u.isArchived !== true && u.archived !== true && !/it_help/i.test(u.displayName || "")) names[u.id] = first(u.displayName); });
  const c = { raw, cfg, now, today, names, week: agenda(raw, today, addDays(today, 14), sessionsOf) };
  const on = Array.isArray(cfg.blocks) && cfg.blocks.length ? cfg.blocks : Object.keys(BLOCKS), out = { at: now, title: clip(cfg.name || "Office TV", 40), blocks: {} };
  for (const b of on) {
    if (!BLOCKS[b]) continue;
    try { out.blocks[b] = BLOCKS[b](c); } catch (e) { console.error("officeTv block " + b + ":", e.message); }   // one bad block never takes the screen down
  }
  return out;
}
window.buildTv = buildTv;
})();
