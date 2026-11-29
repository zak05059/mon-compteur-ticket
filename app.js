// Mon Compteur de Ticket — interface.
import {
  DIFFS, MAIN_DIFFS, DIFF_L, STATUTS, ROLES, EXC_TYPES, JOURS, TIER, DAY_STATE, PERIODS,
  DB, VIEW, data, slug, today, pad, ymd, daysBetween, dow, parseYmd, fmtD, fmtDShort, fmtDur, fmtHeure, parseHMS, secToHMS, esc, pct, nkey, uid,
  settings, zones, zoneByCode, subzonesOf, szLabel, dayInfo, wmStart, wmEnd, weekStart, addDays, periodRange, periodLabel,
  targetFor, dur, tierOf, invalidate, countedOk, stats, byDay, zoneStats, subzoneStats, alerts, makeDemo,
} from "./data.js";
import { createStore, errorText } from "./store.js";
import { makePdf, deliverFile } from "./pdf.js";

const $ = s => document.querySelector(s);
const clean = o => JSON.parse(JSON.stringify(o));
DB.defis = DB.defis || []; DB.consignes = DB.consignes || []; DB.notes = DB.notes || []; DB.invitations = DB.invitations || [];

/* ================= État ================= */
const S = {store: null, mode: "", user: null, profile: null, sync: {pending: false, cache: false}, online: navigator.onLine, subscribed: false, installEvt: null};
const UI = {
  tab: "home", homeScope: "team", authTab: "login", team: "consignes", enter: true, sheetNew: false,
  tk: {q: "", per: "mois", statut: "", zone: "", diff: ""},
  dash: {per: "mois", a: "", b: "", zone: "", tech: "", sec: "prod"},
  rep: {per: "mois-prec", a: "", b: "", zone: ""}, xper: "mois",
  openZone: null, sheet: null,
};
try { const s = JSON.parse(localStorage.getItem("mct:ui") || "{}"); if (s.tab && s.tab !== "menu") UI.tab = s.tab; if (s.homeScope) UI.homeScope = s.homeScope; } catch (e) {}
const rememberUI = () => { try { localStorage.setItem("mct:ui", JSON.stringify({tab: UI.tab, homeScope: UI.homeScope})); } catch (e) {} };

const role = () => VIEW.demo ? "admin" : (S.profile && S.profile.role) || "";
const isMember = () => ["technicien", "chef", "admin"].includes(role());
const isChef = () => ["chef", "admin"].includes(role());
const isAdmin = () => role() === "admin";
const myId = () => VIEW.demo ? "demo-a" : (S.user && S.user.uid) || "";
const canEditTicket = t => VIEW.demo || isChef() || (isMember() && t.techId === myId());
const canZones = () => !VIEW.demo && isChef();
const DEMO_NAMES = {"demo-a": "Technicien A (exemple)", "demo-b": "Technicien B (exemple)"};
function techName(id){
  if (!id) return "Non renseigné";
  if (DEMO_NAMES[id]) return DEMO_NAMES[id];
  const u = DB.users[id]; const n = u && u.nom || "";
  if (id === myId()) return !n || n === "Vous" ? "Vous" : n + " (vous)";
  return n || "Technicien";
}

/* ================= Écriture ================= */
function writeErr(e){ toast(errorText(e)); console.warn(e); }
// Firestore garde l'écriture même hors ligne : on n'attend pas la réponse du serveur pour fermer l'écran.
function put(coll, item){
  if (VIEW.demo){
    if (coll !== "tickets"){ toast("Quittez le mode exemple pour modifier les zones et les rapports."); return false; }
    const i = VIEW.demoTickets.findIndex(x => x.id === item.id); if (i >= 0) VIEW.demoTickets[i] = clean(item); else VIEW.demoTickets.push(clean(item));
    changed(); return true;
  }
  S.store.put(coll, item).catch(writeErr); return true;
}
function del(coll, id){
  if (VIEW.demo){ VIEW.demoTickets = VIEW.demoTickets.filter(x => x.id !== id); changed(); return; }
  S.store.del(coll, id).catch(writeErr);
}
function putSettings(st){ if (VIEW.demo){ toast("Quittez le mode exemple pour modifier les réglages."); return false; } S.store.putSettings(st).catch(writeErr); return true; }

/* ================= Démarrage et comptes ================= */
async function boot(){
  try { S.store = await createStore(); }
  catch (e) { showFatal("Impossible de charger le service en ligne. Vérifiez la connexion internet puis rouvrez l'application."); return; }
  S.mode = S.store.mode;
  let unProfile = null;
  S.store.onAuth(user => {
    S.user = user;
    if (unProfile){ unProfile(); unProfile = null; }
    if (!user){ S.profile = null; showAuth(); return; }
    unProfile = S.store.watchProfile(user, (p, err) => {
      if (!p){ if (err) showFatal(errorText(err)); return; }
      S.profile = p;
      if (p.role === "attente" || !ROLES[p.role]) showPending();
      else showShell();
    });
  });
}
function hideSplash(){ $("#splash").hidden = true; }
const GLOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
const FIBRE = `<svg class="auth-fib" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <path d="M-20 120 C 120 60, 180 220, 420 160"/><path d="M-20 430 C 100 360, 260 520, 420 430"/><path d="M-20 700 C 140 640, 200 780, 420 700"/>
  <path class="pulse" d="M-20 120 C 120 60, 180 220, 420 160"/><path class="pulse b" d="M-20 430 C 100 360, 260 520, 420 430"/><path class="pulse c" d="M-20 700 C 140 640, 200 780, 420 700"/></svg>`;
function authShell(inner){ hideSplash(); $("#shell").hidden = true; closeSheet(); const a = $("#auth"); a.hidden = false; a.innerHTML = `<div class="auth">${FIBRE}<div class="auth-card">${inner}</div></div>`; return a; }
function showFatal(msg){
  authShell(`<div class="auth-brand"><img src="logo.jpg" alt=""><h1>Compteur Ticket</h1></div><div class="card stack"><p class="err" style="margin:0">${esc(msg)}</p><button class="btn btn-ghost btn-block" type="button" onclick="location.reload()">Réessayer</button></div>`);
}
function showAuth(msg){
  const a = authShell(`<div class="auth-brand"><img src="logo.jpg" alt="KBOWD Group"><h1>Compteur Ticket</h1><p>Suivi des installations FTTH · KBOWD Group</p></div>
    <div class="card stack">
      <button class="gbtn" type="button" id="a-google">${GLOGO}<span>Continuer avec Google</span></button>
      <div class="err" id="a-err" role="alert">${msg ? esc(msg) : ""}</div>
      <p class="small muted" style="margin:0;text-align:center">Accès sur invitation. Connectez-vous avec l'adresse Google que l'administrateur a autorisée.</p>
    </div>`);
  const g = a.querySelector("#a-google");
  g.addEventListener("click", async () => {
    const err = a.querySelector("#a-err"); err.textContent = ""; g.disabled = true;
    try { await S.store.signInGoogle(); } catch (x) { err.textContent = errorText(x); g.disabled = false; }
  });
}
function showPending(){
  authShell(`<div class="auth-brand"><img src="logo.jpg" alt=""><h1>Accès en attente</h1>
    <p>Bonjour ${esc((S.profile.nom || "").split(" ")[0])}. Cette adresse n'est pas encore autorisée.</p></div>
    <div class="card stack"><dl class="kv"><dt>Adresse</dt><dd>${esc(S.user.email || "")}</dd><dt>Statut</dt><dd><span class="badge b-gold">En attente de l'administrateur</span></dd></dl>
    <p class="small muted" style="margin:0">Donnez cette adresse à l'administrateur. Dès qu'il l'aura autorisée, cet écran s'ouvrira tout seul.</p>
    <div class="btn-row"><button class="btn btn-ghost" type="button" data-act="copy-mail">Copier l'adresse</button><button class="btn btn-ghost" type="button" data-act="logout">Changer de compte</button></div></div>`);
}
function showShell(){
  hideSplash(); $("#auth").hidden = true; $("#auth").innerHTML = ""; $("#shell").hidden = false; UI.enter = true;
  if (!S.subscribed){
    S.subscribed = true;
    S.store.subscribe((kind, items) => {
      if (kind === "settings") DB.settingsDb = items;
      else if (kind === "users") DB.users = Object.fromEntries(items.map(u => [u.uid, u]));
      else if (kind === "zones") DB.zonesDb = items;
      else DB[kind] = items;
      if (kind === "settings" && items == null && isAdmin() && !VIEW.demo) S.store.putSettings(clean(settings())).catch(() => {});
      changed();
    }, sync => { S.sync = sync; paintSync(); }, e => toast(errorText(e)));
  }
  render();
}

/* ================= Consignes, score, équipe ================= */
const fmtTs = ts => ts ? new Date(ts).toLocaleString("fr-FR", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}) : "";
const initials = n => String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
function memberIds(){
  const ids = new Set(Object.values(DB.users).filter(u => ["technicien", "chef", "admin"].includes(u.role)).map(u => u.uid));
  data().forEach(t => { if (t.techId) ids.add(t.techId); });
  return [...ids];
}
function recipients(c){
  if (c.pour && c.pour !== "all") return [c.pour];
  return Object.values(DB.users).filter(u => ["technicien", "chef", "admin"].includes(u.role) && u.uid !== c.authorId).map(u => u.uid);
}
const forMe = c => c.pour === "all" ? c.authorId !== myId() : c.pour === myId();
const myState = c => (c.suivi && c.suivi[myId()]) || {};
function cState(c){
  const t = today(), late = c.echeance && c.echeance < t;
  return {late, label: late ? "En retard" : c.echeance === t ? "Pour aujourd'hui" : c.echeance ? "Avant le " + fmtD(c.echeance) : "Sans échéance"};
}
const pendingConsignes = () => DB.consignes.filter(c => forMe(c) && !myState(c).fait).sort((x, y) => (x.echeance || "9999").localeCompare(y.echeance || "9999"));
function scoreOf(uid, a, b){
  const st = stats({a, b, tech: uid}), nt = st.timed.length, okn = st.ok.length;
  const real = st.obj ? Math.min(100, pct(okn, st.obj)) : null;
  const cible = nt ? pct(st.tiers.excellent + st.tiers.objectif, nt) : null;
  const reus = okn + st.ko.length ? pct(okn, okn + st.ko.length) : null;
  const w = [[real, .5], [cible, .3], [reus, .2]].filter(x => x[0] != null), tw = w.reduce((s, x) => s + x[1], 0);
  const auto = tw ? w.reduce((s, x) => s + x[0] * x[1], 0) / tw : 0;
  const note = DB.notes.find(n => n.id === uid + "_" + a);
  const app = note && note.appreciation != null && note.appreciation !== "" ? +note.appreciation : null;
  const total = app != null ? auto * .7 + app * 10 * .3 : auto;
  return {uid, st, real, cible, reus, auto, app, note, total, okn};
}
function ranking(){
  const [a, b] = periodRange("mois");
  return memberIds().map(id => scoreOf(id, a, b)).sort((x, y) => y.total - x.total || y.okn - x.okn);
}

/* ================= Rendu ================= */
const TITLES = {home: "Accueil", tickets: "Tickets", dash: "Analyse", team: "Équipe", zones: "Zones", menu: "Menu"};
const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let pending = false;
function changed(){ invalidate(); if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; if (!$("#shell").hidden) render(); }); }
function paintSync(){
  const el = $("#sync"); if (!el) return;
  let cls = "", txt = "Synchronisé";
  if (S.mode === "local"){ cls = "local"; txt = "Sur l'appareil"; }
  else if (!S.online){ cls = "off"; txt = S.sync.pending ? "Hors ligne · en attente d'envoi" : "Hors ligne"; }
  else if (S.sync.pending){ cls = "off"; txt = "Envoi…"; }
  el.className = "sync " + cls; el.title = txt; el.setAttribute("aria-label", txt); el.querySelector("span").textContent = txt;
  document.body.dataset.net = S.mode === "local" ? "local" : S.online ? "on" : "off";
}
function badgeCount(){
  if (VIEW.demo) return 0;
  let n = pendingConsignes().length;
  if (isAdmin()) n += Object.values(DB.users).filter(u => u.role === "attente").length;
  return n;
}
function render(){
  const t = today(), ws = wmStart(t);
  $("#pageTitle").textContent = TITLES[UI.tab] || "Accueil";
  $("#subtitle").textContent = `${JOURS[dow(t)][0].toUpperCase() + JOURS[dow(t)].slice(1, 3)}. ${fmtD(t).slice(0, 5)} · mois ${fmtD(ws).slice(0, 5)} → ${fmtD(wmEnd(ws)).slice(0, 5)}`;
  $("#avatarBtn").textContent = initials((S.profile && S.profile.nom) || "?");
  const nb = badgeCount(), tb = document.querySelector('.dock-btn[data-tab="team"]'); if (nb) tb.dataset.badge = nb; else delete tb.dataset.badge;
  paintSync();
  $(".dock-add").classList.toggle("run", !!chrono.get());
  const banner = $("#banner");
  if (VIEW.demo){ banner.hidden = false; banner.innerHTML = `<span><b>Mode exemple.</b> Essayez librement : rien n'est enregistré.</span><button type="button" data-act="demo-off">Quitter</button>`; }
  else if (S.mode === "local"){ banner.hidden = false; banner.innerHTML = `<span>Firebase n'est pas encore configuré : les tickets restent sur ce téléphone.</span>`; }
  else banner.hidden = true;
  document.querySelectorAll(".dock-btn").forEach(b => b.setAttribute("aria-current", b.dataset.tab === UI.tab ? "page" : "false"));
  const v = $("#view"); v.classList.toggle("enter", !!UI.enter);
  const fn = {home: viewHome, tickets: viewTickets, dash: viewDash, team: viewTeam, zones: viewZones, menu: viewMenu}[UI.tab] || viewHome;
  v.innerHTML = fn();
  if (UI.enter){ UI.enter = false; runCounts(v); }
  if (UI.sheet && UI.sheet.refresh) renderSheet();
  checkBadges(); checkDefis();
}
// Les chiffres montent de 0 à leur valeur à l'ouverture d'un écran (jamais à chaque mise à jour des données).
function runCounts(root){
  if (REDUCE) return;
  root.querySelectorAll("[data-count]").forEach(el => {
    const to = +el.dataset.count; if (!isFinite(to) || to === 0) return;
    const t0 = performance.now(), D = 800, fin = el.textContent;
    const step = now => { const k = Math.min(1, (now - t0) / D); el.textContent = k < 1 ? String(Math.round(to * (1 - Math.pow(1 - k, 3)))) : fin; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

/* Jauge de puissance : arc de 270° gradué, comme un lecteur de niveau optique. */
function gauge(v, max){
  const R = 74, C = 2 * Math.PI * R, ARC = C * .75, p = max ? Math.min(v / max, 1) : 0, done = max && v >= max, off = ARC * (1 - p);
  const N = 36, ticks = [];
  for (let i = 0; i <= N; i++){
    const a = (135 + 270 * i / N) * Math.PI / 180, r1 = R + 13, r2 = R + (i % 3 === 0 ? 21 : 17), lit = p > 0 && i / N <= p + .001;
    ticks.push(`<line class="tk${lit ? " on" : ""}${lit && done ? " done" : ""}" x1="${(100 + r1 * Math.cos(a)).toFixed(1)}" y1="${(100 + r1 * Math.sin(a)).toFixed(1)}" x2="${(100 + r2 * Math.cos(a)).toFixed(1)}" y2="${(100 + r2 * Math.sin(a)).toFixed(1)}"/>`);
  }
  return `<svg class="gauge-svg" viewBox="0 0 200 200" aria-hidden="true" style="--arc:${ARC.toFixed(1)}">
    ${ticks.join("")}
    <circle class="g-track" cx="100" cy="100" r="${R}" stroke-dasharray="${ARC.toFixed(1)} ${C.toFixed(1)}" transform="rotate(135 100 100)"/>
    ${p > 0 ? `<circle class="g-val${done ? " done" : ""}" cx="100" cy="100" r="${R}" stroke-dasharray="${ARC.toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(135 100 100)"/>` : ""}</svg>`;
}
/* Une colonne par jour, une LED par installation : allumée = faite, pointillée = encore attendue. */
function ports(wk, t){
  const L = ["L", "M", "M", "J", "V", "S"];
  return `<div class="ports" role="img" aria-label="Installations de la semaine, une LED par installation">${wk.map((x, i) => {
    let segs = "";
    if (!x.obj && !x.ok) segs = `<i class="rest"></i>`;
    else { const n = Math.min(7, Math.max(x.obj, x.ok, 1)), lit = x.fut ? 0 : Math.min(x.ok, n);
      for (let k = 0; k < n; k++) segs += `<i class="${k < lit ? (x.obj && k >= x.obj ? "on extra" : "on") : (x.obj ? "want" : "")}" style="--k:${k}"></i>`; }
    return `<div class="pcol${x.d === t ? " now" : ""}" style="--c:${i}"><div class="pstack">${segs}</div><b>${!x.obj && !x.ok ? "—" : (x.fut ? "·" : x.ok) + "/" + x.obj}</b><span>${L[i]}</span></div>`;
  }).join("")}</div>`;
}
function emptyBlock(wrap = true){
  return `<div class="${wrap ? "card " : ""}empty"><h3>Aucun ticket pour le moment</h3>
    <p class="muted">Touchez le bouton « + » pour saisir votre première installation.</p>
    <div class="btn-row" style="justify-content:center;margin-top:14px"><button class="btn btn-primary" data-act="new-ticket" type="button">Nouveau ticket</button>
    <button class="btn btn-ghost" data-act="demo-on" type="button">Voir avec des exemples</button></div></div>`;
}
function perfMini(t){
  const tg = targetFor(t.type, t.zone), d = dur(t), tier = tierOf(d, tg), max = tg.objectif * 1.4;
  return `<button class="mini" type="button" data-act="open" data-id="${t.id}">
    <span class="mt"><span class="mono">${esc(t.numero)}</span> · ${esc(szLabel(t.zone, t.sousZone))}</span><span class="md ${TIER[tier].c}">${fmtDur(d)}</span>
    <span class="mb"><i style="width:${Math.min(d / max, 1) * 100}%;background:${TIER[tier].col}"></i><s style="left:${tg.excellent / max * 100}%"></s><s style="left:${tg.objectif / max * 100}%"></s></span></button>`;
}
function installCard(){
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone) return "";
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  if (S.installEvt) return `<section class="card" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 200px"><h2>Installer l'application</h2><p class="small muted" style="margin:4px 0 0">Ajoutez Compteur Ticket à l'écran d'accueil du téléphone.</p></div><button class="btn btn-primary" type="button" data-act="install">Installer</button></section>`;
  if (ios) return `<section class="card"><h2>Installer sur iPhone</h2><p class="small muted" style="margin:6px 0 0">Dans Safari, touchez Partager puis « Sur l'écran d'accueil ».</p></section>`;
  return "";
}
function viewHome(){
  const t = today();
  const f = {a: t, b: t, tech: UI.homeScope === "me" ? myId() : ""};
  const st = stats(f), info = dayInfo(t), tg = targetFor("", "");
  const inTarget = st.timed.length ? pct(st.tiers.excellent + st.tiers.objectif, st.timed.length) : null;
  let msg, cls;
  if (!info.obj){ msg = `${info.type} : pas d'objectif aujourd'hui`; cls = "off"; }
  else if (st.ok.length >= info.obj){ msg = "Objectif du jour atteint"; cls = "ok"; }
  else { msg = `Il en manque ${info.obj - st.ok.length} pour atteindre l'objectif`; cls = st.ok.length ? "warn" : "ko"; }
  const recent = [...data()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5);
  const perfToday = st.timed.slice().sort((a, b) => dur(b) - dur(a));
  const [ma, mb] = periodRange("mois"), stm = stats({a: ma, b: mb, tech: f.tech}), wsd = weekStart(t);
  const wk = [0, 1, 2, 3, 4, 5].map(i => { const d = addDays(wsd, i); return {d, ok: d <= t ? stats({a: d, b: d, tech: f.tech}).ok.length : 0, obj: dayInfo(d).obj, fut: d > t}; });
  const zt = zoneStats({a: ma, b: mb, zone: "", tech: f.tech}).filter(z => z.any).sort((x, y) => y.ok - x.ok).slice(0, 4);
  const pend = VIEW.demo ? [] : pendingConsignes();
  const perDay = stm.worked ? Math.round(stm.ok.length / stm.worked * 10) / 10 : null;
  return `<div class="stack">
    ${installCard()}
    <section class="card hero">
      <div class="hero-top"><div><h2>Production du mois</h2><p class="small muted" style="margin:2px 0 0">${fmtD(ma).slice(0, 5)} → ${fmtD(mb).slice(0, 5)} · ${stm.worked} jour${stm.worked > 1 ? "s" : ""} travaillé${stm.worked > 1 ? "s" : ""}</p>${streakChip()}</div>
        <div class="seg" role="group" aria-label="Portée"><button type="button" data-act="scope" data-v="team" aria-pressed="${UI.homeScope === "team"}">Équipe</button><button type="button" data-act="scope" data-v="me" aria-pressed="${UI.homeScope === "me"}">Moi</button></div></div>
      <div class="gauge">${gauge(stm.ok.length, stm.obj)}<div class="g-in"><span class="g-n num" data-count="${stm.ok.length}">${stm.ok.length}</span><span class="g-o">sur ${stm.obj} prévues</span></div></div>
      <div class="hero-stats">
        <div><b class="num ${stm.realisation >= 100 ? "c-ok" : "c-gold"}">${stm.obj ? Math.round(stm.realisation) + "%" : "—"}</b><span>Réalisation</span></div>
        <div><b class="num ${stm.ecart >= 0 ? "c-ok" : "c-ko"}">${stm.ecart > 0 ? "+" : ""}${stm.ecart}</b><span>Écart</span></div>
        <div><b class="num">${perDay == null ? "—" : String(perDay).replace(".", ",")}</b><span>Par jour</span></div>
      </div>
      ${ports(wk, t)}
      <div class="btn-row two"><button class="btn btn-primary" type="button" data-act="new-ticket">Nouveau ticket</button><button class="btn btn-violet" type="button" data-tab="dash">Analyse</button></div>
    </section>
    ${chronoCard()}
    ${defiStrip()}
    ${pend.length ? `<button class="notice" type="button" data-act="consignes" style="text-align:left;width:100%;color:inherit;min-height:60px"><span class="led warn"></span><span class="main"><b>${pend.length} consigne${pend.length > 1 ? "s" : ""} à traiter</b><span class="small muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(pend[0].titre)}${pend.length > 1 ? " · et " + (pend.length - 1) + " autre" + (pend.length > 2 ? "s" : "") : ""}</span></span><span aria-hidden="true">›</span></button>` : ""}
    <section class="card">
      <div class="card-head"><h2>Aujourd'hui</h2><span class="small muted">${esc(JOURS[dow(t)][0].toUpperCase() + JOURS[dow(t)].slice(1))} ${fmtDShort(t)}</span></div>
      <div class="msg ${cls}"><i class="led ${cls}" aria-hidden="true"></i>${esc(msg)}</div>
      <div class="cells">
        <div class="cell"><span class="cv"><span class="num" data-count="${st.ok.length}">${st.ok.length}</span><small> / ${info.obj}</small></span><span class="ck">Installations</span></div>
        <div class="cell"><span class="cv ${st.ko.length ? "c-ko" : ""}">${st.ko.length}</span><span class="ck">KO du jour</span></div>
        <div class="cell"><span class="cv sm mono">${fmtDur(st.avgDur)}</span><span class="ck">Temps moyen</span></div>
        <div class="cell"><span class="cv ${inTarget == null ? "" : inTarget >= 80 ? "c-ok" : inTarget >= 50 ? "c-gold" : "c-warn"}">${inTarget == null ? "—" : Math.round(inTarget) + "%"}</span><span class="ck">Cible tenue</span></div>
      </div>
      <p class="small muted" style="margin:12px 0 0">Objectif de durée : excellent jusqu'à ${fmtDur(tg.excellent)}, objectif jusqu'à ${fmtDur(tg.objectif)}.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Difficultés du jour</h2><span class="small muted">Touchez pour voir les tickets</span></div>
      <div class="counters">${MAIN_DIFFS.map(d => { const n = st.diffs[d.k].length; return `<button class="counter ${n ? "hot" : ""}" type="button" data-act="diff-list" data-k="${d.k}" data-per="jour"><span class="n num">${n}</span><span class="t">${esc(d.l)}</span></button>`; }).join("")}</div>
    </section>
    ${zt.length ? `<section class="t-aqua"><div class="card-head"><h2>Zones du mois</h2><button class="link" type="button" data-tab="zones">Toutes les zones</button></div><div class="nodes">${zt.map((z, i) => `<div class="node${i === 0 ? " lead" : ""}"><div class="node-h"><b>${esc(z.z.code)}</b><span class="small ${z.ko ? "c-ko" : "muted"}">${z.ko ? z.ko + " KO" : ""}</span></div><div class="node-q">${esc(z.z.quartiers || "")}</div><div class="node-v num">${z.ok}<small> OK</small></div><div class="node-s">${fmtDur(z.avg)}</div></div>`).join("")}</div></section>` : ""}
    ${perfToday.length ? `<section class="card t-green"><div class="card-head"><h2>Performance du jour</h2><span class="small muted">Durée de chaque installation</span></div>${perfToday.map(perfMini).join("")}</section>` : ""}
    ${data().length ? `<section class="card t-violet"><div class="card-head"><h2>Derniers tickets</h2><button class="link" type="button" data-act="tab" data-v="tickets">Tout voir</button></div>
      <div class="list">${recent.map(ticketRow).join("")}</div></section>` : emptyBlock()}
  </div>`;
}
function ticketRow(t){
  const s = STATUTS[t.statut] || STATUTS.ATTENTE, d = dur(t);
  const tier = t.statut === "OK" ? tierOf(d, targetFor(t.type, t.zone)) : null;
  const diffs = (t.difficultes || []).map(k => DIFFS.find(x => x.k === k)?.s || k).join(", ");
  const dup = t.statut === "OK" && !countedOk().has(t.id);
  return `<button class="row" type="button" data-act="open" data-id="${t.id}">
    <span class="dot ${s.c}" aria-hidden="true"></span>
    <span class="main"><span class="t1"><span class="mono">${esc(t.numero)}</span> · ${esc(szLabel(t.zone, t.sousZone))}</span>
      <span class="t2">${fmtD(t.date)} · ${esc(s.s)}${diffs ? " · " + esc(diffs) : ""}${dup ? " · doublon non compté" : ""}</span></span>
    <span class="side">${d != null ? `<span class="mono">${fmtDur(d)}</span>${tier ? `<span class="badge ${TIER[tier].b}">${TIER[tier].l}</span>` : ""}` : `<span class="badge b-${s.c}">${esc(s.s)}</span>`}</span>
  </button>`;
}
function periodSelect(id, val, withTout){
  const opts = Object.entries(PERIODS).concat(withTout ? [["tout", "Tout l'historique"]] : []);
  return `<select id="${id}" data-bind="${id}" aria-label="Période">${opts.map(([k, l]) => `<option value="${k}" ${val === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
}
function zoneSelect(id, val){
  return `<select id="${id}" data-bind="${id}" aria-label="Zone"><option value="">Toutes les zones</option>${zones().filter(z => z.actif !== false || z.code === val).map(z => `<option value="${esc(z.code)}" ${val === z.code ? "selected" : ""}>${esc(z.code)}</option>`).join("")}</select>`;
}
function tabsHtml(act, list, cur, badges = {}){
  return `<div class="tabs" role="tablist">${list.map(([k, l]) => `<button type="button" role="tab" aria-selected="${cur === k}" data-act="${act}" data-v="${k}">${esc(l)}${badges[k] ? `<b class="tb">${badges[k]}</b>` : ""}</button>`).join("")}</div>`;
}
function viewTickets(){
  const k = UI.tk, [a, b] = periodRange(k.per), q = k.q.trim().toLowerCase();
  const list = data().filter(t => t.date >= a && t.date <= b && (!k.statut || t.statut === k.statut) && (!k.zone || t.zone === k.zone) && (!k.diff || (t.difficultes || []).includes(k.diff))
    && (!q || [t.numero, t.client, t.zone, t.sousZone, szLabel(t.zone, t.sousZone), t.obs].join(" ").toLowerCase().includes(q)))
    .sort((x, y) => y.date.localeCompare(x.date) || (y.createdAt || 0) - (x.createdAt || 0));
  return `<div class="stack">
    <section class="card"><div class="filters">
      <input type="search" id="tk-q" data-bind="tk-q" placeholder="Numéro, client, zone…" value="${esc(k.q)}" aria-label="Rechercher" style="flex-basis:100%">
      ${periodSelect("tk-per", k.per, true)}
      <select id="tk-statut" data-bind="tk-statut" aria-label="Statut"><option value="">Tous les statuts</option>${Object.entries(STATUTS).map(([x, s]) => `<option value="${x}" ${k.statut === x ? "selected" : ""}>${s.l}</option>`).join("")}</select>
      ${zoneSelect("tk-zone", k.zone)}
      <select id="tk-diff" data-bind="tk-diff" aria-label="Difficulté"><option value="">Toutes les difficultés</option>${DIFFS.map(d => `<option value="${d.k}" ${k.diff === d.k ? "selected" : ""}>${d.l}</option>`).join("")}</select>
    </div></section>
    <section class="card t-blue">
      <div class="card-head"><h2>${list.length} ticket${list.length > 1 ? "s" : ""}</h2><span class="small muted">${esc(periodLabel(a, b))}</span></div>
      ${list.length ? `<div class="list">${list.slice(0, 300).map(ticketRow).join("")}</div>${list.length > 300 ? `<p class="small muted">300 premiers affichés. Affinez les filtres.</p>` : ""}`
        : data().length ? `<div class="empty"><h3>Aucun ticket pour ces filtres</h3><p class="muted">Élargissez la période ou retirez un filtre.</p></div>` : emptyBlock(false)}
    </section></div>`;
}
const kpi = (k, v, s = "", cls = "") => `<div class="kpi"><div class="k">${k}</div><div class="v ${cls}">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
const DASH_SECS = [["prod", "Production"], ["cal", "Calendrier"], ["temps", "Temps"], ["zones", "Zones"], ["jours", "Jours"]];
function viewDash(){
  const k = UI.dash, [a, b] = periodRange(k.per, k.a, k.b), f = {a, b, zone: k.zone, tech: k.tech};
  const st = stats(f), days = byDay(f), nt = st.timed.length;
  const techs = [...new Set(data().map(t => t.techId).filter(Boolean))];
  const shown = days.slice(-31), maxBar = Math.max(1, ...shown.map(r => Math.max(r.ok, r.obj)));
  const step = shown.length > 16 ? Math.ceil(shown.length / 8) : 1;
  const zs = zoneStats(f).filter(z => z.any || z.ok).sort((x, y) => y.ok - x.ok || y.ko - x.ko);
  const subs = subzoneStats(f).slice(0, 15);
  const perf = st.timed.slice().sort((x, y) => dur(y) - dur(x));
  const color = s => ({ok: "var(--ok)", warn: "var(--orange)", ko: "var(--ko)", run: "var(--wait)", off: "var(--track)"}[s]);
  const filters = `<section class="card"><div class="filters">
      <div style="flex-basis:100%">${periodSelect("d-per", k.per)}</div>${zoneSelect("d-zone", k.zone)}
      ${techs.length ? `<select id="d-tech" data-bind="d-tech" aria-label="Technicien"><option value="">Toute l'équipe</option>${techs.map(id => `<option value="${esc(id)}" ${k.tech === id ? "selected" : ""}>${esc(techName(id))}</option>`).join("")}</select>` : ""}
      ${k.per === "perso" ? `<input type="date" id="d-a" data-bind="d-a" value="${k.a || a}" aria-label="Du"><input type="date" id="d-b" data-bind="d-b" value="${k.b || b}" aria-label="Au">` : ""}
    </div><p class="small muted" style="margin:10px 0 0">${esc(periodLabel(a, b))} · ${st.worked} jour${st.worked > 1 ? "s" : ""} travaillé${st.worked > 1 ? "s" : ""} à ce jour</p></section>`;
  const prod = `
    <section class="card t-green"><div class="card-head"><h2>Production</h2></div>
      <div class="grid4">
        ${kpi("Installations (OK)", st.ok.length, "", "c-ok")}
        ${kpi("Objectif", st.obj, `${settings().objectifJour} par jour travaillé`, "a-violet")}
        ${kpi("Écart", (st.ecart > 0 ? "+" : "") + st.ecart, "", st.ecart >= 0 ? "c-ok" : "c-ko")}
        ${kpi("Réalisation", st.obj ? Math.round(st.realisation) + "%" : "—", "", st.realisation >= 100 ? "c-ok" : st.realisation >= 70 ? "c-gold" : "c-warn")}
        ${kpi("Moyenne / jour", st.worked ? String(Math.round(st.ok.length / st.worked * 10) / 10).replace(".", ",") : "—", "", "a-aqua")}
        ${kpi("KO", st.ko.length, st.ok.length + st.ko.length ? `Réussite ${Math.round(st.reussite)}%` : "", "c-ko")}
        ${kpi("En attente", st.attente.length, "", "c-wait")}
        ${kpi("Annulés", st.annule.length, "", "c-off")}
      </div>${k.zone || k.tech ? `<p class="small muted" style="margin:10px 0 0">L'objectif affiché est celui de toute l'équipe.</p>` : ""}</section>
    <section class="card t-blue"><div class="card-head"><h2>Installations par jour</h2><span class="small muted">${shown.length < days.length ? "31 derniers jours" : ""}</span></div>
      ${shown.length ? `<div class="bars">${shown.map((r, i) => `<div class="bar" title="${fmtD(r.d)} : ${r.ok} OK / objectif ${r.obj}"><div class="b" style="height:${(Math.max(r.ok, r.obj ? 0 : .12) / maxBar * 100).toFixed(1)}%;background:${color(r.state)};animation-delay:${Math.min(i * 14, 420)}ms"></div>${r.obj ? `<div class="tgt" style="bottom:${(r.obj / maxBar * 100).toFixed(1)}%"></div>` : ""}</div>`).join("")}</div>
        <div class="bars-x">${shown.map((r, i) => `<span>${i % step === 0 ? parseYmd(r.d).getDate() : ""}</span>`).join("")}</div>
        <div class="legend"><span><i style="background:var(--ok)"></i>Objectif atteint</span><span><i style="background:var(--orange)"></i>Sous l'objectif</span><span><i style="background:var(--ko)"></i>Aucune</span><span><i style="background:var(--wait)"></i>En cours</span><span><i style="background:var(--ink);opacity:.55;height:2px"></i>Objectif du jour</span></div>`
        : `<p class="muted">La période commence plus tard.</p>`}</section>
    <section class="card t-orange"><div class="card-head"><h2>Difficultés</h2><span class="small muted">Un ticket compte une fois par type</span></div>
      <div class="counters" style="margin-bottom:14px">${MAIN_DIFFS.map(d => { const n = st.diffs[d.k].length; return `<button class="counter ${n ? "hot" : ""}" type="button" data-act="diff-list" data-k="${d.k}" data-per="${k.per}"><span class="n num">${n}</span><span class="t">${esc(d.l)}</span></button>`; }).join("")}</div>
      <div class="small muted">Autres : Mauvaise Box ${st.diffs.BOX.length} · Autre imprévu ${st.diffs.AUTRE.length} · Poteaux demandés ${st.poteaux}</div></section>
    <section class="card t-rose"><div class="card-head"><h2>Points à traiter</h2></div>
      <div class="alerts">${alerts(f).map(x => `<div class="alert ${x.n ? "on" : "off"}"><span>${esc(x.l)}</span><b>${x.n}</b></div>`).join("")}</div></section>`;
  const temps = `
    <section class="card t-aqua"><div class="card-head"><h2>Temps d'installation</h2><span class="small muted">${nt} installation${nt > 1 ? "s" : ""} avec heures</span></div>
      <div class="grid4" style="margin-bottom:14px">
        ${kpi("Durée moyenne", fmtDur(st.avgDur), "", "sm mono a-aqua")}
        ${kpi("Excellent", nt ? Math.round(pct(st.tiers.excellent, nt)) + "%" : "—", `${st.tiers.excellent} ticket${st.tiers.excellent > 1 ? "s" : ""}`, "c-ok")}
        ${kpi("Dans l'objectif", nt ? Math.round(pct(st.tiers.objectif, nt)) + "%" : "—", `${st.tiers.objectif} ticket${st.tiers.objectif > 1 ? "s" : ""}`, "c-gold")}
        ${kpi("Hors objectif", nt ? Math.round(pct(st.tiers.hors, nt)) + "%" : "—", `${st.tiers.hors} ticket${st.tiers.hors > 1 ? "s" : ""}`, "c-warn")}
      </div>
      ${nt ? `<div class="stackbar" role="img" aria-label="Répartition des durées"><i style="width:${pct(st.tiers.excellent, nt)}%;background:var(--ok)"></i><i style="width:${pct(st.tiers.objectif, nt)}%;background:var(--gold-fill)"></i><i style="width:${pct(st.tiers.hors, nt)}%;background:var(--warn)"></i></div>` : `<p class="muted" style="margin:0">Aucune installation avec heures sur cette période.</p>`}
      ${st.noHours ? `<p class="small c-warn" style="margin:10px 0 0">${st.noHours} installation${st.noHours > 1 ? "s" : ""} sans heures : durée non comptée.</p>` : ""}</section>
    ${perf.length ? `<section class="card t-green"><div class="card-head"><h2>Performance par ticket</h2><span class="small muted">Du plus long au plus court · traits = objectifs</span></div>
      ${perf.slice(0, 25).map(perfMini).join("")}${perf.length > 25 ? `<p class="small muted" style="margin:10px 0 0">25 plus longs sur ${perf.length}.</p>` : ""}</section>` : ""}`;
  const zon = `
    <section class="card t-aqua"><div class="card-head"><h2>Installations par zone</h2><span class="small muted">${zs.length} zone${zs.length > 1 ? "s" : ""} active${zs.length > 1 ? "s" : ""}</span></div>
      ${zs.length ? `<div class="tbl-wrap"><table><thead><tr><th>Zone</th><th class="n">OK</th><th class="n">KO</th><th class="n">Durée moy.</th><th class="n">Diff.</th><th>Évaluation</th></tr></thead><tbody>
        ${zs.map(z => `<tr><td><b class="mono">${esc(z.z.code)}</b><div class="small muted">${esc(z.z.quartiers || "")}</div></td><td class="n">${z.ok}</td><td class="n">${z.ko}</td><td class="n mono">${fmtDur(z.avg)}</td><td class="n">${z.nd}</td><td>${z.hard ? `<span class="badge b-warn">Difficile</span>` : z.avg != null ? `<span class="badge b-ok">Dans la cible</span>` : ""}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="muted">Aucun ticket sur la période.</p>`}</section>
    <section class="card t-orange"><div class="card-head"><h2>Sous-zones les plus difficiles</h2><span class="small muted">Classées par durée moyenne</span></div>
      ${subs.length ? `<div class="tbl-wrap"><table><thead><tr><th>Sous-zone</th><th class="n">OK</th><th class="n">Durée moy.</th><th class="n">Hors obj.</th><th class="n">KO</th><th class="n">Diff.</th></tr></thead><tbody>
        ${subs.map(s => `<tr><td><b>${esc(s.label)}</b>${s.hard ? ` <span class="badge b-warn">Difficile</span>` : ""}</td><td class="n">${s.ok}</td><td class="n mono">${fmtDur(s.avg)}</td><td class="n">${s.timed ? Math.round(s.horsPct) + "%" : "—"}</td><td class="n">${s.ko}</td><td class="n">${s.nd}</td></tr>`).join("")}
      </tbody></table></div><p class="small muted" style="margin:10px 0 0">Utile pour savoir quels tickets redemander au dispatch.</p>` : `<p class="muted">Renseignez la sous-zone à la saisie pour obtenir ce classement.</p>`}</section>`;
  const jours = `
    <section class="card t-violet"><div class="card-head"><h2>Jour par jour</h2></div>
      <div class="tbl-wrap"><table><thead><tr><th>Date</th><th class="n">OK</th><th class="n">KO</th><th class="n">Obj.</th><th class="n">Écart</th><th class="n">Durée moy.</th><th>État</th></tr></thead><tbody>
      ${[...days].reverse().map(r => `<tr class="day-${r.state}"><td><b>${fmtDShort(r.d)}</b><div class="small muted">${JOURS[dow(r.d)]}</div></td><td class="n">${r.ok}</td><td class="n">${r.ko}</td><td class="n">${r.obj}</td><td class="n">${r.obj ? (r.ok - r.obj > 0 ? "+" : "") + (r.ok - r.obj) : "—"}</td><td class="n mono">${fmtDur(r.avg)}</td><td class="small">${r.obj ? DAY_STATE[r.state] : esc(r.info.type)}</td></tr>`).join("")}
      </tbody></table></div></section>`;
  const body = k.sec === "cal" ? calendarBody(f, a, b) : ({prod, temps, zones: zon, jours}[k.sec] || prod);
  return `<div class="stack">${tabsHtml("dsec", DASH_SECS, k.sec || "prod")}${filters}${body}</div>`;
}
function teamSection(f){
  const ids = memberIds(), rows = ids.map(id => { const st = stats({a: f.a, b: f.b, zone: f.zone, tech: id}); const mine = data().filter(t => t.techId === id && t.date >= f.a && t.date <= f.b);
    return {id, ok: st.ok.length, ko: st.ko.length, avg: st.avgDur, nd: st.timed.length, last: Math.max(0, ...mine.map(t => t.updatedAt || t.createdAt || 0)), n: mine.length}; })
    .filter(r => r.n).sort((x, y) => y.ok - x.ok);
  const feed = data().filter(t => t.date >= f.a && t.date <= f.b && (!f.zone || t.zone === f.zone)).sort((x, y) => (y.updatedAt || y.createdAt || 0) - (x.updatedAt || x.createdAt || 0)).slice(0, 12);
  return `<section class="card t-rose"><div class="card-head"><h2>Actions de l'équipe</h2><span class="small muted">${esc(periodLabel(f.a, f.b))}</span></div>
    ${rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>Technicien</th><th class="n">OK</th><th class="n">KO</th><th class="n">Durée moy.</th><th>Dernière action</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${esc(techName(r.id))}</b></td><td class="n">${r.ok}</td><td class="n">${r.ko}</td><td class="n mono">${fmtDur(r.avg)}</td><td class="small">${r.last ? fmtTs(r.last) : "—"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Aucune action sur la période.</p>`}</section>
    ${feed.length ? `<section class="card t-blue"><div class="card-head"><h2>Activité récente</h2></div><div class="list">${feed.map(t => { const s = STATUTS[t.statut] || STATUTS.ATTENTE; return `<button class="row" type="button" data-act="open" data-id="${t.id}"><span class="dot ${s.c}"></span><span class="main"><span class="t1">${esc(techName(t.techId))} · <span class="mono">${esc(t.numero)}</span></span><span class="t2">${esc(szLabel(t.zone, t.sousZone))} · ${esc(s.s)} · ${fmtTs(t.updatedAt || t.createdAt)}</span></span><span class="side">${dur(t) != null ? `<span class="mono">${fmtDur(dur(t))}</span>` : ""}</span></button>`; }).join("")}</div></section>` : ""}`;
}
function viewZones(){
  const zl = zones(), [a, b] = periodRange("mois"), counted = countedOk();
  const month = data().filter(t => t.date >= a && t.date <= b);
  const bySec = {}; zl.forEach(z => { (bySec[z.secteur] = bySec[z.secteur] || []).push(z); });
  return `<div class="stack">
    <section class="card"><div class="card-head" style="margin:0"><div><button class="link" type="button" data-tab="menu" style="padding:0;min-height:32px">‹ Menu</button><h2>${zl.filter(z => z.actif !== false).length} zones actives</h2><p class="small muted" style="margin:4px 0 0">Touchez une zone pour voir et nommer ses sous-zones. Chiffres du mois de travail.</p></div>
      ${canZones() ? `<button class="btn btn-violet btn-sm" type="button" data-act="zone-new">+ Zone</button>` : ""}</div></section>
    <section class="card">${Object.entries(bySec).map(([sec, list]) => `<div class="sector"><h3>${esc(sec)}</h3>
      ${list.map(z => {
        const ts = month.filter(t => t.zone === z.code);
        const ok = ts.filter(t => t.statut === "OK" && counted.has(t.id)).length, ko = ts.filter(t => t.statut === "KO").length;
        const subs = subzonesOf(z.code), open = UI.openZone === z.id;
        return `<div class="zone"><button type="button" data-act="zone-toggle" data-id="${z.id}" aria-expanded="${open}">
          <span class="zcode">${esc(z.code)}</span>
          <span style="min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(z.quartiers || "")}</span><span class="small muted">${subs.length} sous-zone${subs.length > 1 ? "s" : ""}${z.actif === false ? " · désactivée" : ""}</span></span>
          <span class="small num" style="text-align:right"><span class="c-ok">${ok} OK</span><br><span class="c-ko">${ko} KO</span></span></button>
          ${open ? `<div class="sub">
            ${subs.length ? subs.map(s => `<div class="sz"><span><b class="mono">${esc(z.code)}/${esc(s.code)}</b> ${esc(s.nom || "")}</span><span class="small muted num">${month.filter(t => t.zone === z.code && t.sousZone === s.code).length} ce mois${isChef() && !VIEW.demo ? ` · <button class="link" type="button" data-act="sz-edit" data-id="${s.id}">Renommer</button>` : ""}</span></div>`).join("") : `<p class="small muted" style="margin:0">Aucune sous-zone. Ajoutez-en une ici ou depuis la saisie d'un ticket.</p>`}
            <div class="btn-row">${isMember() && !VIEW.demo ? `<button class="btn btn-ghost btn-sm" type="button" data-act="sz-new" data-zone="${esc(z.code)}">+ Sous-zone</button>` : ""}${canZones() ? `<button class="btn btn-ghost btn-sm" type="button" data-act="zone-edit" data-id="${z.id}">Modifier la zone</button>` : ""}</div>
          </div>` : ""}</div>`;
      }).join("")}</div>`).join("")}</section></div>`;
}
function viewMenu(){
  const p = S.profile || {}, reps = [...DB.reports].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)), st = settings();
  const theme = (() => { try { return localStorage.getItem("mct:theme") || "light"; } catch (e) { return "light"; } })();
  const row = (act, color, t1, t2) => `<button class="row" type="button" ${act}><span class="dot" style="background:${color}"></span><span class="main"><span class="t1">${t1}</span><span class="t2">${t2}</span></span><span class="side" aria-hidden="true">›</span></button>`;
  return `<div class="stack">
    <section class="card" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
      <div class="avatar" style="width:56px;height:56px;font-size:19px;display:grid;place-items:center">${esc(initials(p.nom || "?"))}</div>
      <div style="flex:1 1 160px;min-width:0"><b style="font-family:var(--font-d);font-size:18px">${esc(p.nom || "")}</b><div class="small muted" style="overflow-wrap:anywhere">${esc(ROLES[p.role] || "")}${S.user && S.user.email ? " · " + esc(S.user.email) : ""}</div></div>
      ${S.mode === "firebase" ? `<button class="btn btn-ghost btn-sm" type="button" data-act="logout">Se déconnecter</button>` : ""}
    </section>
    ${installCard()}
    <section class="card t-violet"><div class="card-head"><h2>Organisation</h2></div><div class="list">
      ${row('data-tab="zones"', "var(--violet)", "Zones et sous-zones", `${zones().filter(z => z.actif !== false).length} zones actives`)}
      ${row('data-act="set-general"', "var(--violet)", "Objectif et calendrier", `${st.objectifJour} par jour · mois du ${st.jourDebutMois} au ${st.jourDebutMois - 1} · samedis ${+st.rythmeSamedi === 1 ? "tous travaillés" : "1 sur " + st.rythmeSamedi}`)}
      ${row('data-act="set-durees"', "var(--gold-fill)", "Objectifs de durée", `${st.objectifsDuree.length} objectif${st.objectifsDuree.length > 1 ? "s" : ""} · par type de ticket et par zone`)}
      ${row('data-act="set-types"', "var(--wait)", "Types de ticket", esc(st.types.join(", ")))}
      ${row('data-act="set-exc"', "var(--warn)", "Jours fériés et congés", `${st.exceptions.length} jour${st.exceptions.length > 1 ? "s" : ""} déclaré${st.exceptions.length > 1 ? "s" : ""}`)}
    </div>${isAdmin() ? "" : `<p class="small muted" style="margin:8px 0 0">Les réglages sont en lecture seule : seul un administrateur les modifie.</p>`}</section>
    <section class="card t-gold"><div class="card-head"><h2>Rapport global PDF</h2></div>
      <div class="filters">${periodSelect("r-per", UI.rep.per)}${zoneSelect("r-zone", UI.rep.zone)}
      ${UI.rep.per === "perso" ? `<input type="date" id="r-a" data-bind="r-a" value="${UI.rep.a || today()}" aria-label="Du"><input type="date" id="r-b" data-bind="r-b" value="${UI.rep.b || today()}" aria-label="Au">` : ""}</div>
      <div class="btn-row" style="margin-top:12px"><button class="btn btn-primary" type="button" data-act="report-make">Générer le PDF</button></div>
      <p class="small muted" style="margin:10px 0 0">Chiffres clés, temps d'installation, difficultés, zones, sous-zones et détail jour par jour. Chaque rapport est archivé.</p>
      ${reps.length ? `<div class="sep" style="margin:14px 0 6px"></div><div class="list">${reps.slice(0, 20).map(r => `<button class="row" type="button" data-act="report-get" data-id="${r.id}"><span class="dot" style="background:var(--violet)"></span>
        <span class="main"><span class="t1">${esc(periodLabel(r.a, r.b))}${r.zone ? " · " + esc(r.zone) : ""}</span><span class="t2">Généré le ${new Date(r.createdAt).toLocaleDateString("fr-FR")} · ${esc(techName(r.authorId))}</span></span><span class="side"><span class="badge b-violet">PDF</span></span></button>`).join("")}</div>` : ""}
    </section>
    <section class="card t-blue"><div class="card-head"><h2>Export des tickets</h2></div>
      <div class="filters">${periodSelect("x-per", UI.xper, true)}</div>
      <div class="btn-row" style="margin-top:12px"><button class="btn btn-ghost" type="button" data-act="export-csv">Exporter en CSV (Excel)</button></div></section>
    <section class="card t-rose"><div class="card-head"><h2>Apparence</h2></div>
      <div class="seg" role="group" aria-label="Thème">${[["dark", "Sombre"], ["light", "Clair"], ["auto", "Automatique"]].map(([v, l]) => `<button type="button" data-act="theme" data-v="${v}" aria-pressed="${theme === v}">${l}</button>`).join("")}</div></section>
    <section class="card t-aqua"><div class="card-head"><h2>Données</h2></div>
      <p class="small muted" style="margin:0 0 12px">${S.mode === "firebase" ? "Les tickets sont enregistrés dans Firebase et partagés avec l'équipe. Sans réseau, la saisie est gardée sur le téléphone puis envoyée au retour de la connexion." : "Firebase n'est pas configuré : les tickets restent sur ce téléphone. Suivez le guide README pour activer le partage."}</p>
      <div class="btn-row">${VIEW.demo ? `<button class="btn btn-ghost" type="button" data-act="demo-off">Quitter le mode exemple</button>` : `<button class="btn btn-ghost" type="button" data-act="demo-on">Voir avec des exemples</button>`}</div></section>
    <p class="small muted" style="text-align:center;margin:0">Compteur Ticket · KBOWD Group · version 5.2</p>
  </div>`;
}


/* ================= Chronomètre en direct ================= */
const CHRONO_KEY = "mct:chrono";
const chrono = {
  get(){ try { const v = JSON.parse(localStorage.getItem(CHRONO_KEY) || "null"); return v && v.t0 ? v : null; } catch (e) { return null; } },
  start(){ try { localStorage.setItem(CHRONO_KEY, JSON.stringify({t0: Date.now()})); } catch (e) {} },
  stop(){ try { localStorage.removeItem(CHRONO_KEY); } catch (e) {} },
};
const hms = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; };
const clockOf = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
setInterval(() => { const c = chrono.get(); document.querySelectorAll("[data-chrono]").forEach(el => { el.textContent = c ? hms(Date.now() - c.t0) : "00:00:00"; }); }, 1000);
function chronoCard(){
  if (!VIEW.demo && !isMember()) return "";
  const c = chrono.get();
  if (!c) return `<section class="card chrono"><div class="chrono-row"><div style="flex:1 1 200px"><h2>Chronomètre</h2><p class="small muted" style="margin:4px 0 0">Lancez-le au début de l'intervention : les heures du ticket se remplissent toutes seules.</p></div><button class="btn btn-violet" type="button" data-act="chrono-start">Démarrer</button></div></section>`;
  return `<section class="card chrono live"><div class="eyebrow"><span class="rec"></span>Ticket en cours · début ${clockOf(c.t0)}</div>
    <div class="chrono-t mono" data-chrono>${hms(Date.now() - c.t0)}</div>
    <div class="btn-row two"><button class="btn btn-primary" type="button" data-act="chrono-end">Terminer le ticket</button><button class="btn btn-ghost" type="button" data-act="chrono-cancel">Annuler</button></div></section>`;
}

/* ================= Badges et séries ================= */
const _bm = new Map();
function badgeInfo(tech){
  const all = data(), key = all.length + "|" + all.reduce((m, t) => Math.max(m, t.updatedAt || 0), 0) + "|" + tech + "|" + today() + "|" + (VIEW.demo ? "d" : "r") + "|" + (DB.defis || []).length;
  if (_bm.has(key)) return _bm.get(key);
  const mine = all.filter(t => !tech || t.techId === tech);
  const first = mine.reduce((m, t) => (!m || t.date < m) ? t.date : m, "");
  const f = {a: first || today(), b: today(), zone: "", tech};
  const st = stats(f), rows = first ? byDay(f) : [];
  let run = 0, best = 0, cur = 0;
  rows.forEach(r => { if (!r.obj) return; if (r.state === "ok"){ run++; best = Math.max(best, run); } else if (r.state !== "run") run = 0; });
  for (let i = rows.length - 1; i >= 0; i--){ const r = rows[i]; if (!r.obj) continue; if (r.state === "ok") cur++; else if (r.state === "run") continue; else break; }
  const bestDay = rows.reduce((m, r) => Math.max(m, r.ok), 0);
  let months = 0;
  if (first){ for (let a = wmStart(first); a < wmStart(today()); a = addDays(wmEnd(a), 1)){ const s2 = stats({a, b: wmEnd(a), zone: "", tech}); if (s2.obj && s2.ok.length >= s2.obj) months++; } }
  // Défis relevés dans le passé : recalculés à partir des tickets, rien n'est stocké.
  let defiDone = 0, perfectDays = 0, perfectWeeks = 0;
  rows.forEach(r => {
    if (!r.obj || r.state === "run") return;
    const s1 = stats({a: r.d, b: r.d, zone: "", tech});
    const n3 = (r.state === "ok" ? 1 : 0) + (s1.tiers.excellent >= 1 ? 1 : 0) + (s1.ok.length >= 1 && !s1.ko.length ? 1 : 0);
    defiDone += n3; if (n3 === 3) perfectDays++;
  });
  if (first){ for (let w = weekStart(first); w <= weekStart(today()); w = addDays(w, 7)){
    const we = addDays(w, 5), sw = stats({a: w, b: we, zone: "", tech}), wobj = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + dayInfo(addDays(w, i)).obj, 0);
    if (!wobj) continue;
    const wd = byDay({a: w, b: we, zone: "", tech}).filter(r => r.obj && r.state === "ok").length;
    const n3 = (sw.ok.length >= wobj ? 1 : 0) + (sw.tiers.excellent >= 3 ? 1 : 0) + (wd >= 4 ? 1 : 0);
    defiDone += n3; if (n3 === 3) perfectWeeks++;
  } }
  let teamDone = 0, teamTop = 0;
  if (!VIEW.demo && tech) defisAll().forEach(d => { const b = defiBoard(d); const me = b.rows.find(r => r.id === tech);
    if (b.total >= d.cible && me && me.v > 0){ teamDone++; if (b.rows[0].id === tech) teamTop++; } });
  const n = st.ok.length, ex = st.tiers.excellent;
  const def = [
    ["first", "Première installation", "Réussir votre première installation", n, 1, "1"],
    ["ten", "Dix installations", "10 installations réussies", n, 10, "10"],
    ["fifty", "Cinquante installations", "50 installations réussies", n, 50, "50"],
    ["hundred", "Centurion", "100 installations réussies", n, 100, "100"],
    ["s3", "Trois jours de suite", "Objectif atteint 3 jours travaillés de suite", best, 3, "3j", "serie"],
    ["s7", "Semaine parfaite", "Objectif atteint 7 jours travaillés de suite", best, 7, "7j", "serie"],
    ["s14", "Deux semaines de rigueur", "Objectif atteint 14 jours travaillés de suite", best, 14, "14j", "serie"],
    ["day5", "Grosse journée", "5 installations en un seul jour", bestDay, 5, "5"],
    ["exc", "Maître du temps", "10 installations en temps « excellent »", ex, 10, "★"],
    ["month", "Mois complet", "Objectif d'un mois de travail atteint", months, 1, "M", "serie"],
    ["dfirst", "Premier défi", "Relever un premier défi", defiDone, 1, "✓", "defi"],
    ["d10", "Dix défis relevés", "10 défis du jour ou de la semaine relevés", defiDone, 10, "10", "defi"],
    ["d25", "Vingt-cinq défis", "25 défis du jour ou de la semaine relevés", defiDone, 25, "25", "defi"],
    ["pday", "Journée parfaite", "Les trois défis d'un jour relevés", perfectDays, 1, "J", "defi"],
    ["pday5", "Cinq journées parfaites", "5 journées avec les trois défis relevés", perfectDays, 5, "5J", "defi"],
    ["pweek", "Semaine d'or", "Les trois défis d'une semaine relevés", perfectWeeks, 1, "S", "defi"],
    ["team", "Esprit d'équipe", "Contribuer à un défi d'équipe relevé", teamDone, 1, "É", "defi"],
    ["teamtop", "Meilleur contributeur", "Premier du classement d'un défi d'équipe relevé", teamTop, 1, "1er", "defi"],
  ].map(([id, t, d, c, m, g, cat]) => ({id, t, d, cur: Math.min(c, m), max: m, done: c >= m, g, cat: cat || "inst"}));
  const out = {streak: cur, best, total: n, badges: def};
  if (_bm.size > 20) _bm.clear();
  _bm.set(key, out); return out;
}
function checkDefis(){
  if (VIEW.demo || !S.user || !data().length) return;
  const m = myDefis(), k = "mct:defis:" + myId(), day = today();
  let st = {}; try { st = JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) {}
  if (st.w !== m.wk){ st = {w: m.wk, d: day, seen: []}; } else if (st.d !== day){ st.d = day; st.seen = st.seen.filter(x => x.startsWith("w-")); }
  if (!st.t) st.t = null;
  const fresh = [...m.day, ...m.week].filter(x => x.cur >= x.max && !st.seen.includes(x.id));
  fresh.forEach(x => { st.seen.push(x.id); celebrate({kicker: x.id.startsWith("w-") ? "Défi de la semaine relevé" : "Défi du jour relevé", title: x.t, sub: "Bravo, continuez sur cette lancée.", glyph: "✓", link: "defis"}); });
  // défis d'équipe : première visite = on mémorise sans fêter l'existant
  const doneT = defisAll().filter(d => defiBoard(d).total >= d.cible).map(d => d.id);
  if (st.t === null){ st.t = doneT; }
  else doneT.filter(id => !st.t.includes(id)).forEach(id => { const d = defisAll().find(x => x.id === id), b = defiBoard(d); st.t.push(id);
    celebrate({kicker: "Défi d'équipe relevé", title: d.titre, sub: `L'équipe a atteint ${b.total} sur ${d.cible}. Merci à tous.`, glyph: "É", link: "defis"}); });
  try { localStorage.setItem(k, JSON.stringify(st)); } catch (e) {}
}
function checkBadges(){
  if (VIEW.demo || !S.user || !data().length) return;
  const info = badgeInfo(myId()), k = "mct:badges:" + myId(), done = info.badges.filter(b => b.done);
  let seen = null; try { seen = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) {}
  const ids = done.map(b => b.id);
  if (!seen){
    // Nouvel utilisateur : on fête ses premiers badges. Compte déjà bien rempli (autre téléphone) : on mémorise sans fêter.
    if (done.length > 1){ try { localStorage.setItem(k, JSON.stringify(ids)); } catch (e) {} return; }
    seen = [];
  }
  const fresh = done.filter(b => !seen.includes(b.id));
  if (!fresh.length) return;
  try { localStorage.setItem(k, JSON.stringify([...new Set([...seen, ...ids])])); } catch (e) {}
  if (fresh.length <= 3) fresh.forEach(b => celebrate({kicker: "Nouveau badge", title: b.t, sub: b.d, glyph: b.g, link: "badges"}));
}
const FLAME = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.4.8 2.2 1.6 2.6C10.2 8.6 10.6 5.8 12 3z"/></svg>`;
function streakChip(){
  const i = badgeInfo(myId()); if (i.streak < 1) return "";
  return `<button class="streak" type="button" data-act="badges">${FLAME}<span>Série de ${i.streak} jour${i.streak > 1 ? "s" : ""}</span></button>`;
}
function badgesBody(){
  const i = badgeInfo(myId()), got = i.badges.filter(b => b.done).length;
  return `<section class="card"><div class="streak-card"><div class="streak-n num" data-count="${i.streak}">${i.streak}</div>
      <div><h2>jour${i.streak > 1 ? "s" : ""} de suite</h2><p class="small muted" style="margin:4px 0 0">Objectif atteint chaque jour travaillé. Meilleure série : ${i.best} jour${i.best > 1 ? "s" : ""}. ${i.total} installation${i.total > 1 ? "s" : ""} au total.</p></div></div></section>
    <section class="card"><div class="card-head"><h2>Badges</h2><span class="small muted">${got} sur ${i.badges.length}</span></div>
      ${[["inst", "Installations"], ["serie", "Séries"], ["defi", "Défis et équipe"]].map(([cat, lab]) => `<h3 class="grp">${lab}</h3><div class="badges">${i.badges.filter(b => b.cat === cat).map((b, n) => `<div class="badge-t${b.done ? "" : " locked"}" style="--i:${n}"><span class="medal${b.done ? " on" : ""}" aria-hidden="true"><span>${esc(b.g)}</span></span>
        <b>${esc(b.t)}</b><small>${esc(b.d)}</small>
        ${b.done ? `<span class="badge b-ok">Obtenu</span>` : `<span class="mb" aria-hidden="true"><i style="width:${b.cur / b.max * 100}%;background:var(--violet-2)"></i></span><small class="num">${b.cur} / ${b.max}</small>`}</div>`).join("")}</div>`).join("")}</section>`;
}

/* ================= Calendrier du mois ================= */
function calendarBody(f, a, b){
  const rows = byDay(f), map = new Map(rows.map(r => [r.d, r])), t = today();
  const start = weekStart(a), end = addDays(weekStart(b), 6);
  let cells = "", n = 0;
  for (let d = start; d <= end; d = addDays(d, 1), n++){
    if (d < a || d > b){ cells += `<span class="cal-c out" aria-hidden="true"></span>`; continue; }
    const r = map.get(d), num = parseYmd(d).getDate();
    if (!r){ cells += `<span class="cal-c fut" style="--i:${n}"><i>${num}</i></span>`; continue; }
    cells += `<button type="button" class="cal-c ${r.state}${d === t ? " today" : ""}" data-act="day" data-d="${d}" style="--i:${n}" aria-label="${esc(fmtDShort(d))} : ${r.ok} installation${r.ok > 1 ? "s" : ""}${r.obj ? ", objectif " + r.obj : ""}"><i>${num}</i><b class="num">${r.obj || r.ok ? r.ok : ""}</b></button>`;
  }
  const worked = rows.filter(r => r.obj), okd = worked.filter(r => r.state === "ok").length, bestD = rows.reduce((m, r) => r.ok > (m ? m.ok : -1) ? r : m, null);
  return `<section class="card"><div class="card-head"><h2>Calendrier</h2><span class="small muted">${esc(periodLabel(a, b))}</span></div>
    <div class="cal" role="grid">${["L", "M", "M", "J", "V", "S", "D"].map(x => `<span class="cal-h" aria-hidden="true">${x}</span>`).join("")}${cells}</div>
    <div class="legend"><span><i style="background:var(--ok)"></i>Objectif atteint</span><span><i style="background:var(--orange)"></i>Sous l'objectif</span><span><i style="background:var(--ko)"></i>Aucune</span><span><i style="background:var(--wait)"></i>En cours</span></div></section>
    <section class="card"><div class="cells">
      <div class="cell"><span class="cv"><span class="num">${okd}</span><small> / ${worked.length}</small></span><span class="ck">Jours à l'objectif</span></div>
      <div class="cell"><span class="cv num">${bestD && bestD.ok ? bestD.ok : "—"}</span><span class="ck">${bestD && bestD.ok ? "Meilleur jour · " + esc(fmtDShort(bestD.d)) : "Meilleur jour"}</span></div></div>
      <p class="small muted" style="margin:12px 0 0">Touchez un jour pour voir ses tickets.</p></section>`;
}
function dayOpen(d){
  openSheet({title: `${JOURS[dow(d)][0].toUpperCase() + JOURS[dow(d)].slice(1)} ${fmtDShort(d)}`, refresh: true, body: () => {
    const f = {a: d, b: d, zone: UI.dash.zone, tech: UI.dash.tech}, st = stats(f), info = dayInfo(d);
    const list = st.list.slice().sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
    return `<div class="stack"><div class="cells">
      <div class="cell"><span class="cv"><span class="num">${st.ok.length}</span><small> / ${info.obj}</small></span><span class="ck">Installations</span></div>
      <div class="cell"><span class="cv ${st.ko.length ? "c-ko" : ""}">${st.ko.length}</span><span class="ck">KO</span></div>
      <div class="cell"><span class="cv sm mono">${fmtDur(st.avgDur)}</span><span class="ck">Temps moyen</span></div></div>
      ${list.length ? `<div class="list">${list.map(ticketRow).join("")}</div>` : `<p class="muted" style="margin:0">${info.obj ? "Aucun ticket ce jour-là." : esc(info.type)}</p>`}</div>`;
  }});
}


/* ================= Défis ================= */
const DEFI_M = {ok: "installations réussies", excellent: "installations en temps excellent", jours: "jours à l'objectif"};
const CHECK = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const defisAll = () => VIEW.demo ? [{id: "demo", titre: "Cap sur le mois", metrique: "ok", cible: 60, debut: wmStart(today()), fin: wmEnd(wmStart(today()))}] : (DB.defis || []);
function defiVal(m, a, b, tech){
  const f = {a, b, zone: "", tech}, st = stats(f);
  if (m === "excellent") return st.tiers.excellent;
  if (m === "jours") return byDay(f).filter(r => r.obj && r.state === "ok").length;
  return st.ok.length;
}
function defiBoard(d){
  const rows = memberIds().map(id => ({id, v: defiVal(d.metrique, d.debut, d.fin, id)})).sort((x, y) => y.v - x.v);
  return {rows, total: rows.reduce((s, r) => s + r.v, 0)};
}
// Défis personnels, calculés automatiquement à partir des tickets : rien à configurer.
function myDefis(){
  const t = today(), me = myId(), wk = weekStart(t), we = addDays(wk, 5), di = dayInfo(t);
  const d = stats({a: t, b: t, zone: "", tech: me}), w = stats({a: wk, b: we, zone: "", tech: me});
  const wobj = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + dayInfo(addDays(wk, i)).obj, 0);
  const wdays = byDay({a: wk, b: we, zone: "", tech: me}).filter(r => r.obj && r.state === "ok").length;
  const day = di.obj ? [
    {id: "d-obj", t: "Atteindre l'objectif du jour", cur: Math.min(d.ok.length, di.obj), max: di.obj},
    {id: "d-exc", t: "Une installation en temps excellent", cur: Math.min(d.tiers.excellent, 1), max: 1},
    {id: "d-ko", t: "Une journée sans KO", cur: d.ok.length >= 1 && !d.ko.length ? 1 : 0, max: 1},
  ] : [];
  const week = wobj ? [
    {id: "w-obj", t: "Objectif de la semaine", cur: Math.min(w.ok.length, wobj), max: wobj},
    {id: "w-exc", t: "Trois installations en temps excellent", cur: Math.min(w.tiers.excellent, 3), max: 3},
    {id: "w-days", t: "Quatre jours à l'objectif", cur: Math.min(wdays, 4), max: 4},
  ] : [];
  return {day, week, wk};
}
const defiRow = (x, i) => `<div class="defi${x.cur >= x.max ? " done" : ""}" style="--i:${i}"><span class="defi-ic">${CHECK}</span>
  <div class="defi-b"><b>${esc(x.t)}</b><span class="mb" aria-hidden="true"><i style="width:${x.max ? x.cur / x.max * 100 : 0}%;background:${x.cur >= x.max ? "var(--ok)" : "var(--violet-2)"}"></i></span></div><span class="defi-n num">${x.cur}/${x.max}</span></div>`;
function defiStrip(){
  if (!VIEW.demo && !isMember()) return "";
  const m = myDefis(); if (!m.day.length) return "";
  const done = m.day.filter(x => x.cur >= x.max).length;
  return `<button class="defi-strip" type="button" data-act="defis"><span class="segs" aria-hidden="true">${m.day.map(x => `<i class="${x.cur >= x.max ? "on" : ""}"></i>`).join("")}</span>
    <span class="main"><b>Défis du jour</b><span class="small muted" style="display:block">${done === m.day.length ? "Tous relevés, bravo" : `${done} sur ${m.day.length} relevé${done > 1 ? "s" : ""}`}</span></span><span aria-hidden="true">›</span></button>`;
}
function defiStatus(d){
  const t = today(), tot = defiBoard(d).total, done = tot >= d.cible;
  if (done) return {cls: "b-ok", txt: "Relevé"};
  if (d.fin < t) return {cls: "b-off", txt: "Terminé"};
  if (d.debut > t) return {cls: "b-wait", txt: "À venir"};
  const left = daysBetween(d.fin, t); return {cls: left <= 2 ? "b-warn" : "b-violet", txt: left === 0 ? "Dernier jour" : `J-${left}`};
}
function defisBody(){
  const m = myDefis(), list = defisAll().slice().sort((x, y) => (y.fin || "").localeCompare(x.fin || ""));
  const dd = m.day.filter(x => x.cur >= x.max).length, wd = m.week.filter(x => x.cur >= x.max).length, bi = badgeInfo(myId());
  return `${isChef() && !VIEW.demo ? `<button class="btn btn-primary btn-block" type="button" data-act="defi-new">Lancer un défi pour l'équipe</button>` : ""}
    <section class="card"><div class="card-head"><h2>Défis du jour</h2><span class="small muted">${m.day.length ? dd + " sur " + m.day.length : ""}</span></div>
      ${m.day.length ? m.day.map(defiRow).join("") : `<p class="muted" style="margin:0">Pas de défi aujourd'hui : ce n'est pas un jour travaillé.</p>`}</section>
    <section class="card"><div class="card-head"><h2>Défis de la semaine</h2><span class="small muted">${m.week.length ? wd + " sur " + m.week.length : ""}</span></div>
      ${m.week.map(defiRow).join("")}</section>
    <button class="defi-strip" type="button" data-act="badges"><span class="medal on mini" aria-hidden="true"><span>${bi.badges.filter(b => b.cat === "defi" && b.done).length}</span></span><span class="main"><b>Mes badges de défis</b><span class="small muted" style="display:block">${bi.badges.filter(b => b.cat === "defi" && b.done).length} sur ${bi.badges.filter(b => b.cat === "defi").length} obtenus</span></span><span aria-hidden="true">›</span></button>
    <section class="card"><div class="card-head"><h2>Défis de l'équipe</h2><span class="small muted">${list.length ? list.length : ""}</span></div>
      ${list.length ? `<div class="stack" style="gap:10px">${list.map(d => { const b = defiBoard(d), s = defiStatus(d), p = Math.min(100, b.total / d.cible * 100);
        return `<button class="defi-card" type="button" data-act="defi-open" data-id="${esc(d.id)}"><div class="defi-top"><b>${esc(d.titre)}</b><span class="badge ${s.cls}">${s.txt}</span></div>
          <div class="defi-big"><span class="num">${b.total}</span><small> / ${d.cible} ${esc(DEFI_M[d.metrique] || "")}</small></div>
          <span class="mb" aria-hidden="true"><i style="width:${p}%;background:${b.total >= d.cible ? "var(--ok)" : "var(--violet-2)"}"></i></span>
          <span class="small muted">Du ${esc(fmtDShort(d.debut))} au ${esc(fmtDShort(d.fin))}</span></button>`; }).join("")}</div>`
        : `<div class="empty"><h3>Aucun défi d'équipe</h3><p class="muted">${isChef() && !VIEW.demo ? "Lancez un objectif commun : par exemple 60 installations avant la fin du mois." : "Votre chef d'équipe peut en lancer un."}</p></div>`}</section>`;
}
function defiOpen(id){
  openSheet({title: "Défi", refresh: true, body: () => {
    const d = defisAll().find(x => x.id === id); if (!d) return `<p class="muted">Ce défi n'existe plus.</p>`;
    const b = defiBoard(d), s = defiStatus(d), p = Math.min(100, b.total / d.cible * 100);
    return `<div class="stack"><div><span class="badge ${s.cls}">${s.txt}</span><h2 style="margin:8px 0 2px">${esc(d.titre)}</h2><p class="small muted" style="margin:0">Du ${esc(fmtDShort(d.debut))} au ${esc(fmtDShort(d.fin))} · ${esc(DEFI_M[d.metrique] || "")}</p></div>
      <div class="defi-big"><span class="num">${b.total}</span><small> / ${d.cible}</small></div><span class="mb" aria-hidden="true"><i style="width:${p}%;background:${b.total >= d.cible ? "var(--ok)" : "var(--violet-2)"}"></i></span>
      <div class="list">${b.rows.map((r, i) => `<div class="row" style="cursor:default"><span class="rank${i < 3 && r.v ? " r" + (i + 1) : ""}">${i + 1}</span><span class="main"><span class="t1">${esc(techName(r.id))}</span></span><span class="side"><b class="num" style="font-family:var(--font-s);font-size:20px;color:var(--ink)">${r.v}</b></span></div>`).join("")}</div>
      ${isChef() && !VIEW.demo ? `<button class="btn btn-danger btn-block" type="button" data-act="defi-del" data-id="${esc(d.id)}">Supprimer ce défi</button>` : ""}</div>`;
  }});
}
function defiForm(){
  openSheet({title: "Nouveau défi", body: () => `<form id="dform" class="stack" novalidate>
    <label class="field"><span>Titre *</span><input type="text" id="df-titre" name="titre" placeholder="ex. Cap sur les 60 installations" autocomplete="off"></label>
    <div class="form-grid"><label class="field"><span>À mesurer</span><select id="df-m" name="m">${Object.entries(DEFI_M).map(([k, l]) => `<option value="${k}">${esc(l[0].toUpperCase() + l.slice(1))}</option>`).join("")}</select></label>
      <label class="field"><span>Objectif de l'équipe *</span><input type="number" id="df-cible" name="cible" min="1" step="1" inputmode="numeric" placeholder="ex. 60"></label>
      <label class="field"><span>Début</span><input type="date" id="df-a" name="a" value="${today()}"></label>
      <label class="field"><span>Fin</span><input type="date" id="df-b" name="b" value="${addDays(today(), 6)}"></label></div>
    <small class="muted">Chaque installation compte pour tout le monde : l'équipe vise le total, et le classement montre la part de chacun.</small>
    <div class="err" id="df-err" role="alert"></div><button class="btn btn-primary btn-block" type="submit">Lancer le défi</button></form>`,
    after: root => { const f = root.querySelector("#dform"); if (f && !f.dataset.b){ f.dataset.b = 1; f.addEventListener("submit", e => { e.preventDefault();
      const err = f.querySelector("#df-err"), cible = parseInt(f.cible.value, 10);
      if (!f.titre.value.trim()) return fail(err, "Donnez un titre au défi.", f.titre);
      if (!(cible >= 1)) return fail(err, "Saisissez l'objectif à atteindre (au moins 1).", f.cible);
      if (!f.a.value || !f.b.value || f.b.value < f.a.value) return fail(err, "La date de fin est avant la date de début.", f.b);
      if (put("defis", {id: uid("f"), titre: f.titre.value.trim(), metrique: f.m.value, cible, debut: f.a.value, fin: f.b.value, authorId: myId(), createdAt: Date.now()})){ toast("Défi lancé."); closeSheet(); } }); } }});
}


/* ================= Félicitations ================= */
const CELEB = {q: [], open: false};
function celebrate(c){ CELEB.q.push(c); if (!CELEB.open) nextCeleb(); }
function nextCeleb(){
  const root = $("#celebrate"); if (!root) return;
  const c = CELEB.q.shift();
  if (!c){ CELEB.open = false; root.innerHTML = ""; return; }
  CELEB.open = true;
  const cols = ["#E9B949", "#5B21B6", "#0E8F5A", "#2563EB", "#D6246E", "#EA6A0A"];
  const bits = REDUCE ? "" : Array.from({length: 30}, (_, i) => { const ang = (i / 30) * Math.PI * 2 + (i % 3) * .12, d = 110 + (i * 37) % 100;
    return `<i style="--x:${Math.round(Math.cos(ang) * d)}px;--y:${Math.round(Math.sin(ang) * d - 20)}px;--c:${cols[i % cols.length]};--r:${(i * 53) % 360}deg;animation-delay:${(i % 6) * 40}ms"></i>`; }).join("");
  root.innerHTML = `<div class="celeb" role="dialog" aria-modal="true" aria-label="Félicitations"><div class="celeb-card">
    <div class="burst" aria-hidden="true">${bits}</div>
    <span class="medal on big" aria-hidden="true"><span>${esc(c.glyph || "✓")}</span></span>
    <div class="eyebrow" style="margin-top:14px">${esc(c.kicker || "Félicitations")}</div>
    <h2>${esc(c.title)}</h2><p class="muted" style="margin:6px 0 0">${esc(c.sub || "")}</p>
    <div class="btn-row two" style="margin-top:20px"><button class="btn btn-primary" type="button" data-act="celeb-next" autofocus>Continuer</button>${c.link ? `<button class="btn btn-ghost" type="button" data-act="celeb-go" data-v="${esc(c.link)}">${c.link === "badges" ? "Mes badges" : "Mes défis"}</button>` : ""}</div></div></div>`;
  if (navigator.vibrate){ try { navigator.vibrate(30); } catch (e) {} }
  const b = root.querySelector("[data-act=celeb-next]"); if (b) b.focus();
}

/* ================= Équipe : consignes, classement, activité, accès ================= */
function viewTeam(){
  const tabs = [["consignes", "Consignes"], ["defis", "Défis"], ["badges", "Badges"], ["classement", "Classement"]];
  if (isChef()) tabs.push(["activite", "Activité"]);
  if (isAdmin()) tabs.push(["acces", "Accès"]);
  if (!tabs.some(x => x[0] === UI.team)) UI.team = "consignes";
  const badges = {consignes: VIEW.demo ? 0 : pendingConsignes().length, acces: isAdmin() && !VIEW.demo ? Object.values(DB.users).filter(u => u.role === "attente").length : 0};
  const [a, b] = periodRange("mois");
  const body = {consignes: consignesBody, defis: defisBody, badges: badgesBody, classement: classementBody, activite: () => teamSection({a, b, zone: "", tech: ""}), acces: accesBody}[UI.team]();
  return `<div class="stack">${tabsHtml("tsec", tabs, UI.team, badges)}${body}</div>`;
}
function consignesBody(){
  if (VIEW.demo) return `<section class="card"><p class="muted" style="margin:0">Quittez le mode exemple pour utiliser les consignes.</p></section>`;
  const all = [...DB.consignes].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
  const list = isChef() ? all : all.filter(forMe);
  return `${isChef() ? `<button class="btn btn-primary btn-block" type="button" data-act="consigne-new">Nouvelle consigne</button>` : ""}
    <section class="card">${list.length ? `<div class="list">${list.map(c => { const s = cState(c), rec = recipients(c), done = rec.filter(u => c.suivi && c.suivi[u] && c.suivi[u].fait).length, lu = rec.filter(u => c.suivi && c.suivi[u] && c.suivi[u].lu).length, mine = forMe(c), fait = mine && myState(c).fait;
      return `<button class="row" type="button" data-act="consigne-open" data-id="${c.id}"><span class="dot" style="background:${fait ? "var(--ok)" : s.late ? "var(--ko)" : "var(--gold-fill)"}"></span><span class="main"><span class="t1">${esc(c.titre)}</span><span class="t2">${isChef() ? `${done}/${rec.length} fait · ${lu}/${rec.length} lu · ` : ""}${fait ? "Fait" : esc(s.label)}</span></span><span class="side" aria-hidden="true">›</span></button>`; }).join("")}</div>`
      : `<div class="empty"><h3>Aucune consigne</h3><p class="muted">${isChef() ? "Donnez une consigne à un technicien ou à toute l'équipe." : "Rien à faire pour le moment."}</p></div>`}</section>`;
}
function classementBody(){
  const [a, b] = periodRange("mois"), rk = ranking();
  if (!rk.length) return `<section class="card"><div class="empty"><h3>Pas encore de données</h3><p class="muted">Le classement apparaît dès les premiers tickets du mois.</p></div></section>`;
  const top = rk.slice(0, 3), order = top.length === 3 ? [1, 0, 2] : top.length === 2 ? [1, 0] : [0], hts = [56, 44, 34];
  return `<section class="card t-gold"><div class="card-head"><h2>Classement du mois</h2><span class="small muted">${esc(periodLabel(a, b))}</span></div>
      <div class="podium" style="grid-template-columns:repeat(${order.length},minmax(0,1fr))">${order.map(i => { const r = top[i]; return `<div class="pd r${i + 1}"><span class="pd-av">${esc(initials(techName(r.uid)))}</span><span class="pd-n">${esc(techName(r.uid))}</span><div class="pd-bar" style="height:${hts[i]}%;--i:${i}"><b class="num" data-count="${Math.round(r.total)}">${Math.round(r.total)}</b></div></div>`; }).join("")}</div></section>
    <section class="card"><div class="list">${rk.map((r, i) => `<${isChef() ? "button" : "div"} class="row" ${isChef() ? `type="button" data-act="note-open" data-id="${esc(r.uid)}"` : `style="cursor:default"`}><span class="rank${i < 3 ? " r" + (i + 1) : ""}">${i + 1}</span><span class="main"><span class="t1">${esc(techName(r.uid))}</span>
      <span class="t2">${r.okn} OK · ${r.cible != null ? Math.round(r.cible) + " % cible" : "pas de durées"} · ${r.real != null ? Math.round(r.real) + " % objectif" : ""}${r.app != null ? " · appréciation " + r.app + "/10" : ""}</span>
      <span class="mb" style="margin-top:6px"><i style="width:${Math.min(100, r.total)}%;background:var(--violet-2)"></i></span></span><span class="side"><b class="num" style="font-family:var(--font-d);font-size:20px;color:var(--ink)">${Math.round(r.total)}</b></span></${isChef() ? "button" : "div"}>`).join("")}</div>
      <p class="small muted" style="margin:12px 0 0">Score = 70 % automatique (objectif tenu 50 %, durées dans la cible 30 %, taux de réussite 20 %) + 30 % appréciation du responsable${rk.some(r => r.app != null) ? "" : " (pas encore donnée : le score est alors 100 % automatique)"}.${isChef() ? " Touchez un technicien pour lui donner son appréciation." : ""}</p></section>`;
}
/* Accès : l'administrateur saisit les adresses Google autorisées. */
function accessData(){
  const byMail = new Map();
  Object.values(DB.users).forEach(u => { const m = String(u.email || "").toLowerCase(); byMail.set(m || u.uid, {u, mail: m, inv: null}); });
  (DB.invitations || []).forEach(v => { const m = String(v.email || v.id).toLowerCase(); const e = byMail.get(m); if (e) e.inv = v; else byMail.set(m, {u: null, mail: m, inv: v}); });
  const rows = [...byMail.values()];
  return {
    active: rows.filter(r => r.u && r.u.role !== "attente").sort((x, y) => String(x.u.nom).localeCompare(String(y.u.nom), "fr")),
    invited: rows.filter(r => !r.u && r.inv),
    requests: rows.filter(r => r.u && r.u.role === "attente"),
  };
}
const roleOptions = (cur, withWait) => Object.entries(ROLES).filter(([k]) => withWait || k !== "attente").map(([k, l]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("");
function accesBody(){
  if (VIEW.demo) return `<section class="card"><p class="muted" style="margin:0">Quittez le mode exemple pour gérer les accès.</p></section>`;
  const d = accessData();
  return `<section class="card t-violet"><div class="card-head"><h2>Autoriser des adresses</h2></div>
      <p class="small muted" style="margin:0 0 12px">Saisissez les adresses Google (Gmail ou autre compte Google) des personnes à autoriser. À leur première connexion, elles entrent directement avec le rôle choisi.</p>
      <div class="stack" style="gap:12px">
        <label class="field"><span>Adresses e-mail <small>(une par ligne ou séparées par une virgule)</small></span><textarea id="inv-mail" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="prenom.nom@gmail.com"></textarea></label>
        <label class="field"><span>Rôle</span><select id="inv-role"><option value="technicien">Technicien</option><option value="chef">Chef d'équipe</option><option value="admin">Administrateur</option></select></label>
        <div class="err" id="inv-err" role="alert"></div>
        <div class="btn-row"><button class="btn btn-primary" type="button" data-act="invite">Autoriser</button><button class="btn btn-ghost" type="button" data-act="share">Envoyer le lien</button></div>
      </div></section>
    ${d.requests.length ? `<section class="card t-orange"><div class="card-head"><h2>Demandes d'accès</h2><span class="badge b-gold">${d.requests.length}</span></div>
      <p class="small muted" style="margin:0 0 8px">Ces personnes se sont connectées sans être autorisées. Acceptez-les ou ignorez-les.</p>
      <div class="list">${d.requests.map(r => `<div class="row acc req"><span class="main"><span class="t1">${esc(r.u.nom || "Sans nom")}</span><span class="t2">${esc(r.u.email || "")}</span></span>
        <span class="acc-ctl"><select data-grant="${esc(r.u.uid)}" aria-label="Rôle de ${esc(r.u.nom || "")}">${roleOptions(r.inv ? r.inv.role : "technicien", false)}</select><button class="btn btn-primary btn-sm" type="button" data-act="grant" data-id="${esc(r.u.uid)}">Accepter</button></span></div>`).join("")}</div></section>` : ""}
    ${d.invited.length ? `<section class="card t-orange"><div class="card-head"><h2>Autorisées, pas encore connectées</h2><span class="badge b-off">${d.invited.length}</span></div>
      <div class="list">${d.invited.map(r => `<div class="row acc"><span class="dot" style="background:var(--warn)"></span><span class="main"><span class="t1">${esc(r.mail)}</span><span class="t2">N'a pas encore ouvert l'application</span></span>
        <span class="acc-ctl"><select data-act="inv-role" data-mail="${esc(r.mail)}" aria-label="Rôle de ${esc(r.mail)}">${roleOptions(r.inv.role, false)}</select><button class="link" type="button" data-act="revoke" data-id="" data-mail="${esc(r.mail)}" style="color:var(--ko)" aria-label="Retirer ${esc(r.mail)}">Retirer</button></span></div>`).join("")}</div></section>` : ""}
    <section class="card t-green"><div class="card-head"><h2>Comptes actifs</h2><span class="badge b-ok">${d.active.length}</span></div>
      <p class="small muted" style="margin:0 0 8px">Technicien : saisit ses tickets. Chef d'équipe : modifie tous les tickets, gère les zones, donne les consignes et les notes. Administrateur : tout, plus les réglages et les accès.</p>
      <div class="list">${d.active.length ? d.active.map(r => `<div class="row acc"><span class="dot ok"></span><span class="main"><span class="t1">${esc(r.u.nom || "Sans nom")}${r.u.uid === myId() ? " (vous)" : ""}</span><span class="t2">${esc(r.u.email || "")}</span></span>
        <span class="acc-ctl"><select data-act="user-role" data-id="${esc(r.u.uid)}" aria-label="Rôle de ${esc(r.u.nom || "")}" ${r.u.uid === myId() ? "disabled" : ""}>${roleOptions(r.u.role, false)}</select>${r.u.uid === myId() ? "" : `<button class="link" type="button" data-act="revoke" data-id="${esc(r.u.uid)}" data-mail="${esc(r.mail)}" style="color:var(--ko)" aria-label="Retirer l'accès de ${esc(r.u.nom || r.mail)}">Retirer</button>`}</span></div>`).join("") : `<p class="muted" style="margin:0">Aucun compte actif.</p>`}</div></section>`;
}

/* ================= Feuilles ================= */
function openSheet(s){ UI.sheet = s; UI.sheetNew = true; renderSheet(); }
let closeT = null;
// La sortie est plus rapide que l'entrée (140 ms contre 340 ms).
function closeSheet(){
  UI.sheet = null; document.body.style.overflow = "";
  const root = $("#sheetRoot"), bg = root.firstElementChild; if (!bg) return;
  bg.classList.add("out"); clearTimeout(closeT); closeT = setTimeout(() => { if (!UI.sheet) root.innerHTML = ""; }, 140);
}
function renderSheet(){
  const s = UI.sheet; if (!s) return; clearTimeout(closeT);
  const root = $("#sheetRoot"), keep = root.querySelector(".sheet")?.scrollTop || 0, anim = UI.sheetNew; UI.sheetNew = false;
  root.innerHTML = `<div class="sheet-bg${anim ? " anim" : ""}" data-act="sheet-bg"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(s.title)}">
    <div class="sheet-head"><h2>${esc(s.title)}</h2><button class="x" type="button" data-act="close" aria-label="Fermer">×</button></div>${s.body()}</div></div>`;
  document.body.style.overflow = "hidden";
  root.querySelector(".sheet").scrollTop = keep;
  if (s.after) s.after(root);
}
function confirmSheet(title, text, label, fn){
  const prev = UI.sheet;
  openSheet({title, prev, onYes: fn, body: () => `<p>${esc(text)}</p><div class="btn-row" style="margin-top:16px"><button class="btn btn-ghost" type="button" data-act="confirm-no">Annuler</button><button class="btn btn-danger" type="button" data-act="confirm-yes">${esc(label)}</button></div>`});
}
function fail(err, msg, el){ err.textContent = msg; if (el) el.focus(); return false; }

function perfBlock(t, d){
  const tg = targetFor(t.type, t.zone), max = tg.objectif * 1.3;
  const p1 = tg.excellent / max * 100, p2 = tg.objectif / max * 100, tier = tierOf(d, tg), pos = Math.min(d / max, 1) * 100;
  const gap = tier === "excellent" ? `${fmtDur(tg.excellent - d).replace(/^00h/, "")} sous le seuil excellent` : tier === "objectif" ? `${fmtDur(tg.objectif - d).replace(/^00h/, "")} sous l'objectif` : `Objectif dépassé de ${fmtDur(d - tg.objectif).replace(/^00h/, "")}`;
  return `<div class="perf-wrap">
    <div class="perf-head"><div><div class="eyebrow">Compteur de performance</div><div class="perf-time ${TIER[tier].c}">${fmtDur(d)}</div></div><span class="level ${tier}">${TIER[tier].l}</span></div>
    <div class="perf" role="img" aria-label="Durée comparée aux objectifs"><span class="z" style="width:${p1}%;background:var(--ok-soft)"></span><span class="z" style="width:${p2 - p1}%;background:var(--gold-soft)"></span><span class="z" style="flex:1;background:var(--warn-soft)"></span>
      <span class="tick" style="left:${p1}%"></span><span class="tick" style="left:${p2}%"></span><span class="needle" style="left:${pos}%;background:${TIER[tier].col};box-shadow:0 0 12px ${TIER[tier].col}"></span></div>
    <div class="perf-marks"><span class="m" style="left:${p1}%"><b>${fmtDur(tg.excellent)}</b>Excellent</span><span class="m" style="left:${p2}%"><b>${fmtDur(tg.objectif)}</b>Objectif</span></div>
    <div class="small muted">${gap}</div></div>`;
}
function openTicket(id){
  openSheet({title: "Ticket", refresh: true, body: () => {
    const t = data().find(x => x.id === id);
    if (!t) return `<p class="muted">Ce ticket n'existe plus.</p>`;
    const s = STATUTS[t.statut] || STATUTS.ATTENTE, d = dur(t), ed = canEditTicket(t);
    const counted = t.statut !== "OK" || countedOk().has(t.id), z = zoneByCode(t.zone);
    return `<div class="stack">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="badge b-${s.c}">${esc(s.l)}</span>${!counted ? `<span class="badge b-warn">Doublon non compté</span>` : ""}${(t.difficultes || []).map(k => `<span class="badge b-violet">${esc(DIFF_L[k] || k)}</span>`).join("")}</div>
      ${d != null ? `<div class="card" style="padding:16px">${perfBlock(t, d)}</div>` : t.statut === "OK" ? `<p class="small c-warn" style="margin:0">Heures non renseignées : la durée ne compte pas dans les moyennes.</p>` : ""}
      <dl class="kv">
        <dt>Numéro</dt><dd>${esc(t.numero)}</dd><dt>Date</dt><dd>${fmtD(t.date)}</dd><dt>Client</dt><dd>${esc(t.client || "—")}</dd>
        <dt>Type</dt><dd>${esc(t.type || "—")}</dd><dt>Zone</dt><dd>${esc(t.zone)}${z ? ` <span class="muted small">${esc(z.quartiers)}</span>` : ""}</dd>
        <dt>Sous-zone</dt><dd>${t.sousZone ? esc(szLabel(t.zone, t.sousZone)) : "—"}</dd>
        <dt>Début</dt><dd class="num">${fmtHeure(t.debut)}</dd><dt>Fin</dt><dd class="num">${fmtHeure(t.fin)}</dd>
        ${(t.difficultes || []).includes("POTEAUX") ? `<dt>Poteaux</dt><dd>${+t.poteaux || 0}</dd>` : ""}
        <dt>Technicien</dt><dd>${esc(techName(t.techId))}</dd>
        ${t.obs ? `<dt>Observation</dt><dd>${esc(t.obs)}</dd>` : ""}
      </dl>
      ${ed ? `<div class="btn-row"><button class="btn btn-violet" type="button" data-act="edit" data-id="${t.id}">Modifier</button><button class="btn btn-danger" type="button" data-act="delete" data-id="${t.id}">Supprimer</button></div>` : `<p class="small muted" style="margin:0">Seuls l'auteur du ticket et les chefs d'équipe peuvent le modifier.</p>`}
    </div>`;
  }});
}

/* ----- Saisie d'un ticket ----- */
function ticketForm(existing, pre){
  if (!VIEW.demo && !isMember()){ toast("Votre compte n'est pas encore validé."); return; }
  const st = settings();
  const t = existing ? clean(existing) : {numero: "", date: today(), client: "", type: st.types[0], zone: "", sousZone: "", statut: "OK", difficultes: [], poteaux: 0, obs: "", debut: "", fin: "", ...(pre ? {debut: pre.debut || "", fin: pre.fin || "", date: pre.date || today()} : {})};
  const isNew = !existing;
  openSheet({title: isNew ? "Nouveau ticket" : `Modifier ${t.numero}`, body: () => `
    <form id="tform" class="stack" novalidate data-fromchrono="${pre && pre.chrono ? 1 : 0}">
      <div class="form-grid">
        <label class="field"><span>Numéro du ticket *</span><input type="text" id="f-num" name="numero" value="${esc(t.numero)}" autocomplete="off" required></label>
        <label class="field"><span>Date de traitement *</span><input type="date" id="f-date" name="date" value="${esc(t.date)}" required></label>
        <label class="field"><span>Nom du client</span><input type="text" id="f-client" name="client" value="${esc(t.client)}"></label>
        <label class="field"><span>Type de ticket</span><select id="f-type" name="ttype">${st.types.map(x => `<option ${x === t.type ? "selected" : ""}>${esc(x)}</option>`).join("")}${t.type && !st.types.includes(t.type) ? `<option selected>${esc(t.type)}</option>` : ""}</select></label>
        <label class="field"><span>Zone *</span><select id="f-zone" name="zone" required><option value="">Choisir…</option>${[...new Set(zones().map(z => z.secteur))].map(sec => `<optgroup label="${esc(sec)}">${zones().filter(z => z.secteur === sec && (z.actif !== false || z.code === t.zone)).map(z => `<option value="${esc(z.code)}" ${z.code === t.zone ? "selected" : ""}>${esc(z.code)} · ${esc(z.quartiers)}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <label class="field"><span>Sous-zone</span><select id="f-sz" name="sousZone">${szOptions(t.zone, t.sousZone)}</select></label>
        <div class="full form-grid" id="f-newsz" hidden>
          <label class="field"><span>Code de la sous-zone *</span><input type="text" id="f-szcode" placeholder="ex. 2" autocomplete="off"></label>
          <label class="field"><span>Nom de la sous-zone</span><input type="text" id="f-sznom" placeholder="ex. Camp commando nord"></label>
        </div>
      </div>
      <div class="field"><span>Statut *</span><div class="statuts">${Object.entries(STATUTS).map(([k, s]) => `<label class="chip ${s.c}"><input type="radio" name="statut" value="${k}" ${t.statut === k ? "checked" : ""}><span>${esc(s.s)}</span></label>`).join("")}</div></div>
      <div class="form-grid">
        <div><label class="field"><span>Heure de début</span><input type="time" step="1" id="f-deb" name="debut" value="${esc(t.debut)}"></label><button class="link" type="button" data-act="now" data-t="f-deb">Maintenant</button></div>
        <div><label class="field"><span>Heure de fin</span><input type="time" step="1" id="f-fin" name="fin" value="${esc(t.fin)}"></label><button class="link" type="button" data-act="now" data-t="f-fin">Maintenant</button></div>
      </div>
      <div id="f-perf">${perfPreview(t.debut, t.fin, t.type, t.zone)}</div>
      <div class="field"><span>Difficultés <small>(une ou plusieurs)</small></span><div class="chips">${DIFFS.map(d => `<label class="chip" title="${esc(d.hint || "")}"><input type="checkbox" name="diff" value="${d.k}" ${(t.difficultes || []).includes(d.k) ? "checked" : ""}><span>${esc(d.l)}</span></label>`).join("")}</div>
        <small>ID affecté : client affecté à un autre OTB. Mauvaise adresse non traitée : rapport de mauvaise adresse, installation non faite.</small></div>
      <label class="field" id="f-potwrap" ${(t.difficultes || []).includes("POTEAUX") ? "" : "hidden"}><span>Nombre de poteaux nécessaires</span><input type="number" min="0" step="1" id="f-pot" name="poteaux" value="${+t.poteaux || 0}"></label>
      <label class="field"><span>Observation</span><textarea id="f-obs" name="obs">${esc(t.obs)}</textarea></label>
      <div class="err" id="f-err" role="alert"></div>
      <button class="btn btn-primary btn-block" type="submit">Enregistrer le ticket</button>
    </form>`,
    after: root => {
      const form = root.querySelector("#tform");
      const upd = e => {
        const id = e.target.id;
        if (id === "f-zone"){ form.sousZone.innerHTML = szOptions(form.zone.value, ""); form.querySelector("#f-newsz").hidden = true; }
        if (id === "f-sz") form.querySelector("#f-newsz").hidden = form.sousZone.value !== "__new";
        if (e.target.name === "diff") form.querySelector("#f-potwrap").hidden = !form.querySelector("input[name=diff][value=POTEAUX]").checked;
        form.querySelector("#f-perf").innerHTML = perfPreview(form.debut.value, form.fin.value, form.ttype.value, form.zone.value);
      };
      form.addEventListener("change", upd);
      form.addEventListener("input", e => { if (e.target.type === "time") upd(e); });
      form.addEventListener("submit", e => { e.preventDefault(); submitTicket(form, existing); });
    }});
}
function szOptions(zone, cur){
  if (!zone) return `<option value="">Choisissez d'abord la zone</option>`;
  const subs = subzonesOf(zone);
  return `<option value="">Aucune</option>${subs.map(s => `<option value="${esc(s.code)}" ${s.code === cur ? "selected" : ""}>${esc(zone)}/${esc(s.code)}${s.nom ? " · " + esc(s.nom) : ""}</option>`).join("")}
    ${cur && !subs.some(s => s.code === cur) ? `<option value="${esc(cur)}" selected>${esc(zone)}/${esc(cur)}</option>` : ""}<option value="__new">+ Nouvelle sous-zone…</option>`;
}
function perfPreview(deb, fin, type, zone){
  if (!deb || !fin) return `<p class="small muted" style="margin:0">Saisissez l'heure de début et l'heure de fin (secondes comprises) pour calculer la durée et le niveau de performance.</p>`;
  const a = parseHMS(deb), b = parseHMS(fin);
  if (b < a) return `<p class="err" style="margin:0">L'heure de fin est avant l'heure de début.</p>`;
  return `<div class="card" style="padding:14px;box-shadow:none">${perfBlock({type, zone}, b - a)}</div>`;
}
function submitTicket(form, existing){
  const err = form.querySelector("#f-err");
  const numero = form.numero.value.trim(), date = form.date.value, zone = form.zone.value;
  const statut = (form.querySelector("input[name=statut]:checked") || {}).value;
  const diffs = [...form.querySelectorAll("input[name=diff]:checked")].map(i => i.value);
  let sousZone = form.sousZone.value;
  if (!numero) return fail(err, "Saisissez le numéro du ticket.", form.numero);
  if (!date) return fail(err, "Saisissez la date de traitement.", form.date);
  if (!zone) return fail(err, "Choisissez la zone.", form.zone);
  if (!statut) return fail(err, "Choisissez le statut.");
  if (statut === "KO" && !diffs.length) return fail(err, "Un KO doit avoir au moins une difficulté.");
  if (diffs.includes("AUTRE") && !form.obs.value.trim()) return fail(err, "Décrivez l'« autre imprévu » dans l'observation.", form.obs);
  const deb = form.debut.value, fin = form.fin.value;
  if (deb && fin && parseHMS(fin) < parseHMS(deb)) return fail(err, "L'heure de fin est avant l'heure de début.", form.fin);
  let newSz = null;
  if (sousZone === "__new"){
    const code = form.querySelector("#f-szcode").value.trim();
    if (!code) return fail(err, "Saisissez le code de la nouvelle sous-zone.", form.querySelector("#f-szcode"));
    sousZone = code;
    if (!subzonesOf(zone).some(s => s.code === code)) newSz = {id: slug(zone) + "__" + slug(code), zone, code, nom: form.querySelector("#f-sznom").value.trim(), actif: true, createdAt: Date.now()};
  }
  const k = nkey(numero);
  const blocking = data().filter(x => nkey(x.numero) === k && (!existing || x.id !== existing.id) && (x.statut !== "KO" || statut !== "OK"));
  if (blocking.length){
    const o = blocking[0];
    err.innerHTML = `Le ticket ${esc(numero)} existe déjà (${esc(STATUTS[o.statut]?.l || o.statut)}, ${fmtD(o.date)}). <button class="link" type="button" data-act="open" data-id="${o.id}">Ouvrir ce ticket</button>`;
    return;
  }
  const now = Date.now();
  const t = Object.assign(existing ? clean(existing) : {id: uid("t"), createdAt: now, techId: myId()}, {
    numero, date, client: form.client.value.trim(), type: form.ttype.value, zone, sousZone, statut, difficultes: diffs,
    poteaux: diffs.includes("POTEAUX") ? Math.max(0, parseInt(form.poteaux.value || "0", 10) || 0) : 0,
    obs: form.obs.value.trim(), debut: deb, fin, updatedAt: now,
  });
  if (newSz && !VIEW.demo) put("subzones", newSz);
  if (!put("tickets", t)) return;
  if (form.dataset.fromchrono === "1"){ chrono.stop(); render(); }
  const d = dur(t);
  toast(d != null ? `Ticket enregistré · ${fmtDur(d)} · ${TIER[tierOf(d, targetFor(t.type, t.zone))].l}` : statut === "OK" ? "Enregistré. Heures manquantes : la durée ne comptera pas." : "Ticket enregistré.");
  closeSheet();
}

/* ----- Zones ----- */
function zoneForm(z){
  const secteurs = [...new Set(zones().map(x => x.secteur))];
  openSheet({title: z ? `Modifier ${z.code}` : "Nouvelle zone", body: () => `<form id="zform" class="stack" novalidate>
    <div class="form-grid">
      <label class="field"><span>Code de la zone *</span><input type="text" id="z-code" name="code" value="${esc(z ? z.code : "")}" ${z ? "readonly" : ""} placeholder="ex. YOP 20" autocomplete="off"></label>
      <label class="field"><span>Secteur *</span><input type="text" id="z-sec" name="secteur" list="z-secs" value="${esc(z ? z.secteur : "")}" placeholder="ex. YOP" autocomplete="off"><datalist id="z-secs">${secteurs.map(s => `<option value="${esc(s)}">`).join("")}</datalist></label>
      <label class="field full"><span>Quartiers couverts</span><input type="text" id="z-q" name="quartiers" value="${esc(z ? z.quartiers : "")}" placeholder="ex. Niangon sud, Lokoa"></label>
      ${z ? `<label class="chip full"><input type="checkbox" id="z-actif" name="actif" ${z.actif !== false ? "checked" : ""}><span>Zone active (proposée à la saisie)</span></label>` : ""}
    </div>
    ${z ? `<p class="small muted" style="margin:0">Le code ne change pas, pour garder l'historique. Désactivez la zone pour ne plus la proposer.</p>` : ""}
    <div class="err" id="z-err" role="alert"></div><button class="btn btn-primary" type="submit">Enregistrer la zone</button></form>`,
    after: root => root.querySelector("#zform").addEventListener("submit", e => {
      e.preventDefault(); const f = e.target, err = f.querySelector("#z-err");
      const code = f.code.value.trim().replace(/\s+/g, " ").toUpperCase(), secteur = f.secteur.value.trim().toUpperCase();
      if (!code) return fail(err, "Saisissez le code de la zone.", f.code);
      if (!secteur) return fail(err, "Saisissez le secteur.", f.secteur);
      if (!z && zones().some(x => x.code === code)) return fail(err, `La zone ${code} existe déjà.`, f.code);
      const item = Object.assign(z ? clean(z) : {id: slug(code), code, ordre: 1000 + zones().length, createdAt: Date.now()}, {secteur, quartiers: f.quartiers.value.trim(), actif: z ? f.actif.checked : true});
      if (put("zones", item)){ toast(z ? "Zone modifiée." : `Zone ${code} ajoutée.`); UI.openZone = item.id; closeSheet(); }
    })});
}
function subzoneForm(zone, s){
  openSheet({title: s ? `Renommer ${zone}/${s.code}` : `Nouvelle sous-zone · ${zone}`, body: () => `<form id="sform" class="stack" novalidate>
    <div class="form-grid">
      <label class="field"><span>Code *</span><input type="text" id="s-code" name="code" value="${esc(s ? s.code : "")}" ${s ? "readonly" : ""} placeholder="ex. 2" autocomplete="off"></label>
      <label class="field"><span>Nom</span><input type="text" id="s-nom" name="nom" value="${esc(s ? s.nom : "")}" placeholder="ex. Camp commando nord"></label>
    </div><div class="err" id="s-err" role="alert"></div><button class="btn btn-primary" type="submit">Enregistrer</button></form>`,
    after: root => root.querySelector("#sform").addEventListener("submit", e => {
      e.preventDefault(); const f = e.target, err = f.querySelector("#s-err"), code = f.code.value.trim();
      if (!code) return fail(err, "Saisissez le code de la sous-zone.", f.code);
      if (!s && subzonesOf(zone).some(x => x.code === code)) return fail(err, `La sous-zone ${zone}/${code} existe déjà.`, f.code);
      const item = Object.assign(s ? clean(s) : {id: slug(zone) + "__" + slug(code), zone, code, actif: true, createdAt: Date.now()}, {nom: f.nom.value.trim()});
      if (put("subzones", item)){ toast("Sous-zone enregistrée."); closeSheet(); }
    })});
}

/* ----- Consignes ----- */
const seenCons = new Set();
function consigneOpen(id){
  const sheet = {title: "Consigne", refresh: true, body: () => {
    const c = DB.consignes.find(x => x.id === id); if (!c) return `<p class="muted">Cette consigne n'existe plus.</p>`;
    const s = cState(c), mine = forMe(c), st = myState(c), rec = recipients(c);
    return `<div class="stack"><div style="display:flex;gap:8px;flex-wrap:wrap"><span class="badge ${s.late ? "b-ko" : "b-gold"}">${esc(s.label)}</span>${st.fait ? `<span class="badge b-ok">Fait</span>` : ""}</div>
      <h3 style="font-size:19px">${esc(c.titre)}</h3>${c.detail ? `<p style="margin:0;white-space:pre-wrap">${esc(c.detail)}</p>` : ""}
      <dl class="kv"><dt>Donnée par</dt><dd>${esc(techName(c.authorId))}</dd><dt>Pour</dt><dd>${c.pour === "all" ? "Toute l'équipe" : esc(techName(c.pour))}</dd><dt>Date</dt><dd>${fmtTs(c.createdAt)}</dd></dl>
      ${mine ? `<button class="btn ${st.fait ? "btn-ghost" : "btn-primary"} btn-block" type="button" data-act="consigne-done" data-id="${c.id}" data-v="${st.fait ? "0" : "1"}">${st.fait ? "Annuler « fait »" : "Marquer comme fait"}</button>` : ""}
      ${isChef() ? `<div><div class="eyebrow" style="margin-bottom:6px">Suivi</div><div class="list">${rec.map(u => { const x = (c.suivi && c.suivi[u]) || {}; return `<div class="row" style="grid-template-columns:1fr auto;cursor:default"><span class="main"><span class="t1">${esc(techName(u))}</span><span class="t2">${x.fait ? "Fait le " + fmtTs(x.fait) : x.lu ? "Lu le " + fmtTs(x.lu) : "Pas encore lu"}</span></span><span class="badge ${x.fait ? "b-ok" : x.lu ? "b-gold" : "b-off"}">${x.fait ? "Fait" : x.lu ? "Lu" : "Non lu"}</span></div>`; }).join("")}</div></div>
        <button class="btn btn-danger" type="button" data-act="consigne-del" data-id="${c.id}">Supprimer la consigne</button>` : ""}</div>`;
  }, after: () => {
    const c = DB.consignes.find(x => x.id === id);
    if (c && forMe(c) && !myState(c).lu && !seenCons.has(id)){ seenCons.add(id); S.store.patch("consignes", id, {["suivi." + myId() + ".lu"]: Date.now()}).catch(writeErr); }
  }};
  openSheet(sheet);
}
function consigneForm(){
  const people = Object.values(DB.users).filter(u => ["technicien", "chef", "admin"].includes(u.role) && u.uid !== myId());
  openSheet({title: "Nouvelle consigne", body: () => `<form id="cform" class="stack" novalidate>
    <label class="field"><span>Titre *</span><input type="text" id="c-titre" name="titre" placeholder="ex. Vérifier les ONT avant départ" autocomplete="off"></label>
    <label class="field"><span>Détail</span><textarea id="c-detail" name="detail"></textarea></label>
    <div class="form-grid"><label class="field"><span>Pour</span><select id="c-pour" name="pour"><option value="all">Toute l'équipe</option>${people.map(u => `<option value="${esc(u.uid)}">${esc(u.nom || u.email)}</option>`).join("")}</select></label>
    <label class="field"><span>Échéance</span><input type="date" id="c-ech" name="echeance" min="${today()}"></label></div>
    <div class="err" id="c-err" role="alert"></div><button class="btn btn-primary btn-block" type="submit">Envoyer la consigne</button></form>`,
    after: root => { const f = root.querySelector("#cform"); if (f && !f.dataset.b){ f.dataset.b = 1; f.addEventListener("submit", e => { e.preventDefault();
      const err = f.querySelector("#c-err"); if (!f.titre.value.trim()) return fail(err, "Saisissez un titre.", f.titre);
      const c = {id: uid("c"), titre: f.titre.value.trim(), detail: f.detail.value.trim(), pour: f.pour.value, echeance: f.echeance.value || "", authorId: myId(), createdAt: Date.now(), suivi: {}};
      if (put("consignes", c)){ toast("Consigne envoyée."); closeSheet(); } }); } }});
}

/* ----- Notes ----- */
function noteForm(uidT){
  const [a] = periodRange("mois"), cur = DB.notes.find(n => n.id === uidT + "_" + a) || {};
  openSheet({title: "Appréciation · " + techName(uidT), body: () => `<form id="nform" class="stack" novalidate>
    <label class="field"><span>Note sur 10</span><input type="number" id="n-app" name="app" min="0" max="10" step="0.5" value="${cur.appreciation ?? ""}" inputmode="decimal"><small>Comportement, rigueur, respect des consignes. Laissez vide pour retirer l'appréciation.</small></label>
    <label class="field"><span>Commentaire</span><textarea id="n-com" name="com">${esc(cur.commentaire || "")}</textarea></label>
    <div class="err" id="n-err" role="alert"></div><button class="btn btn-primary btn-block" type="submit">Enregistrer</button></form>`,
    after: root => { const f = root.querySelector("#nform"); if (f && !f.dataset.b){ f.dataset.b = 1; f.addEventListener("submit", e => { e.preventDefault();
      const v = f.app.value === "" ? null : +f.app.value, err = f.querySelector("#n-err");
      if (v != null && !(v >= 0 && v <= 10)) return fail(err, "La note doit être entre 0 et 10.", f.app);
      if (put("notes", {id: uidT + "_" + a, techId: uidT, mois: a, appreciation: v, commentaire: f.com.value.trim(), by: myId(), updatedAt: Date.now()})){ toast("Appréciation enregistrée."); closeSheet(); } }); } }});
}

/* ----- Réglages ----- */
function guard(err){ if (VIEW.demo){ err.textContent = "Quittez le mode exemple pour enregistrer."; return false; } if (!isAdmin()){ err.textContent = "Seuls les administrateurs modifient les réglages."; return false; } return true; }
function setGeneral(){
  const st = settings();
  openSheet({title: "Objectif et calendrier", body: () => `<form id="gform" class="stack" novalidate>
    <div class="form-grid">
      <label class="field"><span>Objectif journalier</span><input type="number" min="0" step="1" name="objectifJour" value="${st.objectifJour}"><small>Installations réussies par jour travaillé</small></label>
      <label class="field"><span>Début du mois de travail</span><input type="number" min="1" max="28" name="jourDebutMois" value="${st.jourDebutMois}"><small>17 = du 17 au 16 du mois suivant</small></label>
      <label class="field"><span>Premier samedi travaillé</span><input type="date" name="premierSamedi" value="${st.premierSamedi}"></label>
      <label class="field"><span>Samedis travaillés</span><select name="rythmeSamedi">${[1, 2, 3, 4].map(n => `<option value="${n}" ${+st.rythmeSamedi === n ? "selected" : ""}>${n === 1 ? "Tous les samedis" : "Un samedi sur " + n}</option>`).join("")}</select></label>
      <label class="field"><span>Alerte : KO par zone</span><input type="number" min="1" step="1" name="seuilKoZone" value="${st.seuilKoZone}"></label>
      <label class="field"><span>Début du suivi</span><input type="date" name="debutSuivi" value="${st.debutSuivi || ""}"><small>Avant cette date, pas d'objectif. Vide : date du premier ticket.</small></label>
    </div><p class="small muted" style="margin:0">Le dimanche n'est jamais travaillé. Les jours non travaillés ne comptent pas dans l'objectif.</p>
    <div class="err" id="g-err" role="alert"></div><button class="btn btn-primary" type="submit" ${isAdmin() ? "" : "disabled"}>Enregistrer</button></form>`,
    after: root => root.querySelector("#gform").addEventListener("submit", e => {
      e.preventDefault(); const f = e.target, err = f.querySelector("#g-err"); if (!guard(err)) return;
      const jd = parseInt(f.jourDebutMois.value, 10);
      if (!(jd >= 1 && jd <= 28)) return fail(err, "Le jour de début doit être entre 1 et 28.", f.jourDebutMois);
      if (!f.premierSamedi.value || dow(f.premierSamedi.value) !== 6) return fail(err, "Choisissez une date qui tombe un samedi.", f.premierSamedi);
      if (putSettings(Object.assign(clean(settings()), {objectifJour: Math.max(0, parseInt(f.objectifJour.value, 10) || 0), jourDebutMois: jd, premierSamedi: f.premierSamedi.value,
        rythmeSamedi: parseInt(f.rythmeSamedi.value, 10), seuilKoZone: Math.max(1, parseInt(f.seuilKoZone.value, 10) || 5), debutSuivi: f.debutSuivi.value || ""}))){ toast("Réglages enregistrés."); closeSheet(); }
    })});
}
function setTypes(){
  const draft = {types: [...settings().types]};
  openSheet({title: "Types de ticket", draft, body: () => `<div class="stack"><p class="small muted" style="margin:0">Chaque type peut avoir ses propres objectifs de durée.</p>
    <div class="list">${draft.types.map((x, i) => `<div class="row" style="grid-template-columns:1fr auto;cursor:default"><span class="t1">${esc(x)}</span>${draft.types.length > 1 ? `<button class="link" type="button" data-act="type-del" data-i="${i}" style="color:var(--ko)">Retirer</button>` : ""}</div>`).join("")}</div>
    <div class="inline-form"><label class="field"><span>Nouveau type</span><input type="text" id="ty-new" placeholder="ex. Installation MDU"></label><button class="btn btn-ghost btn-sm" type="button" data-act="type-add">Ajouter</button></div>
    <div class="err" id="ty-err" role="alert"></div><button class="btn btn-primary" type="button" data-act="types-save" ${isAdmin() ? "" : "disabled"}>Enregistrer</button></div>`});
}
function setDurees(){
  const draft = {list: clean(settings().objectifsDuree)};
  openSheet({title: "Objectifs de durée", draft, body: () => `<div class="stack">
    <p class="small muted" style="margin:0">L'objectif le plus précis s'applique : type et zone, puis type, puis zone, puis objectif général. Durées en heures:minutes:secondes.</p>
    ${draft.list.map((o, i) => { const gen = !o.type && !o.zone && i === 0; return `<div class="card" style="padding:14px;box-shadow:none"><div class="form-grid">
      <label class="field"><span>Type de ticket</span><select data-dur="${i}" data-f="type" ${gen ? "disabled" : ""}><option value="">Tous les types</option>${settings().types.map(x => `<option ${x === o.type ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      <label class="field"><span>Zone</span><select data-dur="${i}" data-f="zone" ${gen ? "disabled" : ""}><option value="">Toutes les zones</option>${zones().map(z => `<option value="${esc(z.code)}" ${z.code === o.zone ? "selected" : ""}>${esc(z.code)}</option>`).join("")}</select></label>
      <label class="field"><span>Excellent jusqu'à</span><input type="time" step="1" data-dur="${i}" data-f="excellent" value="${secToHMS(o.excellent)}"></label>
      <label class="field"><span>Objectif jusqu'à</span><input type="time" step="1" data-dur="${i}" data-f="objectif" value="${secToHMS(o.objectif)}"></label>
    </div>${gen ? `<p class="small muted" style="margin:8px 0 0">Objectif général, utilisé quand aucun autre ne correspond.</p>` : `<button class="link" type="button" data-act="dur-del" data-i="${i}" style="color:var(--ko);margin-top:6px">Retirer cet objectif</button>`}</div>`; }).join("")}
    <button class="btn btn-ghost" type="button" data-act="dur-add">+ Objectif par type ou par zone</button>
    <div class="err" id="du-err" role="alert"></div><button class="btn btn-primary" type="button" data-act="dur-save" ${isAdmin() ? "" : "disabled"}>Enregistrer</button></div>`,
    after: root => root.querySelectorAll("[data-dur]").forEach(el => el.addEventListener("change", () => {
      const o = draft.list[+el.dataset.dur], f = el.dataset.f; o[f] = f === "excellent" || f === "objectif" ? (parseHMS(el.value) ?? o[f]) : el.value;
    }))});
}
function setExceptions(){
  const draft = {list: clean(settings().exceptions).sort((a, b) => a.date.localeCompare(b.date))};
  openSheet({title: "Jours fériés et congés", draft, body: () => `<div class="stack">
    ${draft.list.length ? `<div class="list">${draft.list.map((e, i) => `<div class="row" style="grid-template-columns:1fr auto;cursor:default"><span class="main"><span class="t1">${fmtD(e.date)} · ${esc(EXC_TYPES[e.type] || e.type)}</span><span class="t2">${esc(e.motif || "")}</span></span><button class="link" type="button" data-act="exc-del" data-i="${i}" style="color:var(--ko)">Retirer</button></div>`).join("")}</div>` : `<p class="muted" style="margin:0">Aucun jour déclaré.</p>`}
    <div class="inline-form"><label class="field"><span>Date</span><input type="date" id="e-date"></label>
      <label class="field"><span>Type</span><select id="e-type">${Object.entries(EXC_TYPES).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
      <label class="field" style="grid-column:1/-1"><span>Motif</span><input type="text" id="e-motif" placeholder="ex. Fête de l'Indépendance"></label>
      <button class="btn btn-ghost btn-sm" type="button" data-act="exc-add">Ajouter</button></div>
    <div class="err" id="ex-err" role="alert"></div><button class="btn btn-primary" type="button" data-act="exc-save" ${isAdmin() ? "" : "disabled"}>Enregistrer</button></div>`});
}

/* ================= Rapport et export ================= */
function snapshot(a, b, zone){
  const f = {a, b, zone, tech: ""}, st = stats(f), byType = {};
  st.timed.forEach(t => { (byType[t.type || "—"] = byType[t.type || "—"] || []).push(t); });
  return {a, b, zone: zone || "", createdAt: Date.now(), authorId: myId(), objectifJour: settings().objectifJour,
    kpi: {ok: st.ok.length, obj: st.obj, ecart: st.ecart, realisation: st.realisation, worked: st.worked, ko: st.ko.length, attente: st.attente.length, annule: st.annule.length, reussite: st.reussite, poteaux: st.poteaux},
    temps: {avg: st.avgDur, timed: st.timed.length, tiers: st.tiers, noHours: st.noHours,
      byType: Object.entries(byType).map(([k, ts]) => { const g = {excellent: 0, objectif: 0, hors: 0}; ts.forEach(t => g[tierOf(dur(t), targetFor(t.type, t.zone))]++); return {type: k, n: ts.length, avg: ts.reduce((s, t) => s + dur(t), 0) / ts.length, ...g}; })},
    diffs: DIFFS.map(d => ({k: d.k, l: d.l, n: st.diffs[d.k].length})),
    days: byDay(f).map(r => ({d: r.d, ok: r.ok, ko: r.ko, obj: r.obj, state: r.state, type: r.info.type, avg: r.avg})),
    zones: zoneStats(f).filter(z => z.any && (!zone || z.z.code === zone)).sort((x, y) => y.ok - x.ok).map(z => ({code: z.z.code, quartiers: z.z.quartiers || "", ok: z.ok, ko: z.ko, avg: z.avg, nd: z.nd, hard: z.hard})),
    subzones: subzoneStats(f).slice(0, 40).map(s => ({label: s.label, ok: s.ok, avg: s.avg, horsPct: s.horsPct, timed: s.timed, ko: s.ko, nd: s.nd, hard: s.hard})),
    alerts: alerts(f).map(x => ({l: x.l, n: x.n}))};
}
async function reportPdf(r){
  try {
    const blob = await makePdf(r, techName(r.authorId).replace(" (vous)", ""));
    await deliverFile(blob, `rapport-compteur-ticket_${r.a}_${r.b}${r.zone ? "_" + slug(r.zone) : ""}.pdf`);
    toast("Rapport PDF prêt.");
  } catch (e) { console.warn(e); toast("Impossible de créer le PDF. Vérifiez la connexion internet (premier usage)."); }
}
async function makeReport(){
  const [a, b] = periodRange(UI.rep.per, UI.rep.a, UI.rep.b);
  const r = snapshot(a, b, UI.rep.zone);
  if (!VIEW.demo && isMember()){ r.id = uid("r"); put("reports", r); }
  await reportPdf(r);
}
async function exportCsv(){
  const [a, b] = periodRange(UI.xper);
  const list = data().filter(t => t.date >= a && t.date <= b).sort((x, y) => x.date.localeCompare(y.date));
  if (!list.length){ toast("Aucun ticket sur cette période."); return; }
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Date", "Numéro", "Client", "Type", "Zone", "Sous-zone", "Nom sous-zone", "Statut", "Difficultés", "Poteaux", "Heure début", "Heure fin", "Durée", "Durée (s)", "Performance", "Compté", "Technicien", "Observation"];
  const rows = list.map(t => { const d = dur(t), tier = t.statut === "OK" ? tierOf(d, targetFor(t.type, t.zone)) : null, sz = DB.subzones.find(s => s.zone === t.zone && s.code === t.sousZone);
    return [fmtD(t.date), t.numero, t.client, t.type, t.zone, t.sousZone, sz ? sz.nom : "", STATUTS[t.statut]?.l || t.statut, (t.difficultes || []).map(k => DIFF_L[k] || k).join(" + "), t.poteaux || "",
      t.debut ? fmtHeure(t.debut) : "", t.fin ? fmtHeure(t.fin) : "", d != null ? fmtDur(d) : "", d != null ? d : "", tier ? TIER[tier].l : "", t.statut === "OK" ? (countedOk().has(t.id) ? "oui" : "doublon") : "", techName(t.techId), t.obs]; });
  const csv = "﻿" + [head, ...rows].map(r => r.map(q).join(";")).join("\r\n");
  await deliverFile(new Blob([csv], {type: "text/csv;charset=utf-8"}), `tickets_${a}_${b}.csv`);
  toast(`${list.length} tickets exportés.`);
}

/* ================= Interactions ================= */
let toastT = null;
function toast(m){ const t = $("#toast"); t.textContent = m; t.hidden = false; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3800); }
function goTab(v){
  UI.tab = v; UI.enter = true; rememberUI(); closeSheet();
  const go = () => { render(); window.scrollTo(0, 0); };
  if (document.startViewTransition && !REDUCE){ try { document.startViewTransition(go); return; } catch (e) {} }
  go();
}
function setDemo(on){ VIEW.demo = on; if (on && !VIEW.demoTickets.length) VIEW.demoTickets = makeDemo(); invalidate(); closeSheet(); render(); }
function applyTheme(v){ try { localStorage.setItem("mct:theme", v); } catch (e) {} if (v === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", v); render(); }

document.addEventListener("click", async e => {
  const auth = e.target.closest("[data-auth]"); if (auth){ UI.authTab = auth.dataset.auth; showAuth(); return; }
  const tab = e.target.closest("[data-tab]"); if (tab){ goTab(tab.dataset.tab); return; }
  const el = e.target.closest("[data-act]"); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id, s = UI.sheet;
  switch (act){
    case "sheet-bg": if (e.target === el) closeSheet(); break;
    case "close": closeSheet(); break;
    case "tab": goTab(el.dataset.v); break;
    case "scope": UI.homeScope = el.dataset.v; UI.enter = true; rememberUI(); render(); break;
    case "tsec": UI.team = el.dataset.v; UI.enter = true; render(); break;
    case "dsec": UI.dash.sec = el.dataset.v; UI.enter = true; render(); break;
    case "new-ticket": ticketForm(null); break;
    case "chrono-start": chrono.start(); render(); toast("Chronomètre lancé."); break;
    case "chrono-end": { const c = chrono.get(); if (!c) { render(); break; } ticketForm(null, {debut: clockOf(c.t0), fin: clockOf(Date.now()), date: ymd(new Date(c.t0)), chrono: 1}); break; }
    case "chrono-cancel": confirmSheet("Annuler le chronomètre ?", "Le temps écoulé sera perdu. Aucun ticket ne sera créé.", "Annuler le chrono", () => { chrono.stop(); closeSheet(); render(); }); break;
    case "now": { const i = $("#" + el.dataset.t); if (i){ i.value = clockOf(Date.now()); i.dispatchEvent(new Event("change", {bubbles: true})); } break; }
    case "day": dayOpen(el.dataset.d); break;
    case "badges": UI.team = "badges"; goTab("team"); break;
    case "defis": UI.team = "defis"; goTab("team"); break;
    case "celeb-next": nextCeleb(); break;
    case "celeb-go": CELEB.q = []; nextCeleb(); UI.team = el.dataset.v === "badges" ? "badges" : "defis"; goTab("team"); break;
    case "defi-new": if (isChef() && !VIEW.demo) defiForm(); break;
    case "defi-open": defiOpen(id); break;
    case "defi-del": confirmSheet("Supprimer ce défi ?", "Il disparaîtra pour toute l'équipe.", "Supprimer", () => { del("defis", id); toast("Défi supprimé."); closeSheet(); }); break;
    case "open": openTicket(id); break;
    case "edit": { const t = data().find(x => x.id === id); if (t && canEditTicket(t)) ticketForm(t); break; }
    case "delete": { const t = data().find(x => x.id === id); if (!t) return;
      confirmSheet("Supprimer ce ticket ?", `Le ticket ${t.numero} sera supprimé pour toute l'équipe.`, "Supprimer", () => { del("tickets", id); toast("Ticket supprimé."); closeSheet(); }); break; }
    case "confirm-no": if (s && s.prev) openSheet(s.prev); else closeSheet(); break;
    case "confirm-yes": if (s && s.onYes) s.onYes(); break;
    case "diff-list": UI.tk = {q: "", per: el.dataset.per === "jour" ? "jour" : (PERIODS[el.dataset.per] ? el.dataset.per : "mois"), statut: "", zone: "", diff: el.dataset.k}; goTab("tickets"); break;
    case "zone-toggle": UI.openZone = UI.openZone === id ? null : id; render(); break;
    case "zone-new": if (canZones()) zoneForm(null); break;
    case "zone-edit": { const z = zones().find(x => x.id === id); if (z && canZones()) zoneForm(z); break; }
    case "sz-new": subzoneForm(el.dataset.zone, null); break;
    case "sz-edit": { const sz = DB.subzones.find(x => x.id === id); if (sz) subzoneForm(sz.zone, sz); break; }
    case "consignes": UI.team = "consignes"; goTab("team"); break;
    case "consigne-new": if (isChef()) consigneForm(); break;
    case "consigne-open": consigneOpen(id); break;
    case "consigne-done": S.store.patch("consignes", id, {["suivi." + myId() + ".fait"]: el.dataset.v === "1" ? Date.now() : null}).catch(writeErr); break;
    case "consigne-del": confirmSheet("Supprimer cette consigne ?", "Elle disparaîtra pour toute l'équipe.", "Supprimer", () => { del("consignes", id); toast("Consigne supprimée."); closeSheet(); }); break;
    case "classement": UI.team = "classement"; goTab("team"); break;
    case "note-open": if (isChef()) noteForm(id); break;
    case "invite": { const err = $("#inv-err"); if (!isAdmin()) return fail(err, "Seuls les administrateurs autorisent des adresses.");
      const r = $("#inv-role").value, raw = $("#inv-mail").value.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
      if (!raw.length) return fail(err, "Saisissez au moins une adresse e-mail.", $("#inv-mail"));
      const bad = raw.filter(m => !/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(m));
      if (bad.length) return fail(err, `Adresse non valide : ${bad.slice(0, 3).join(", ")}`, $("#inv-mail"));
      const mails = [...new Set(raw)], jobs = [];
      mails.forEach(m => {
        jobs.push(S.store.put("invitations", {id: m, email: m, role: r, createdAt: Date.now(), by: myId()}));
        const u = Object.values(DB.users).find(x => String(x.email || "").toLowerCase() === m && x.role === "attente");
        if (u) jobs.push(S.store.setUser(u.uid, {role: r}));
      });
      Promise.all(jobs).then(() => { toast(mails.length > 1 ? `${mails.length} adresses autorisées.` : "Adresse autorisée."); const t = $("#inv-mail"); if (t) t.value = ""; }).catch(writeErr); break; }
    case "grant": { if (!isAdmin()) return; const sel = document.querySelector(`select[data-grant="${CSS.escape(id)}"]`), u = DB.users[id]; if (!sel || !u) return;
      S.store.setUser(id, {role: sel.value}).then(() => toast(`${u.nom || "Compte"} : ${ROLES[sel.value]}.`)).catch(writeErr); break; }
    case "revoke": { if (!isAdmin()) return; const mail = el.dataset.mail || "", u = id ? DB.users[id] : null;
      confirmSheet("Retirer l'accès ?", `${(u && u.nom) || mail} ne pourra plus ouvrir l'application. Ses tickets sont conservés.`, "Retirer l'accès", () => {
        const jobs = []; if (id) jobs.push(S.store.setUser(id, {role: "attente"})); if (mail) jobs.push(S.store.del("invitations", mail));
        Promise.all(jobs).then(() => toast("Accès retiré.")).catch(writeErr); closeSheet(); }); break; }
    case "share": { const url = location.origin + location.pathname.replace(/index\.html$/, ""), text = "Ouvre Compteur Ticket (KBOWD Group) et connecte-toi avec ton compte Google : " + url;
      if (navigator.share){ try { await navigator.share({title: "Compteur Ticket", text, url}); } catch (x) {} }
      else { try { await navigator.clipboard.writeText(text); toast("Lien copié."); } catch (x) { toast(url); } } break; }
    case "copy-mail": { try { await navigator.clipboard.writeText((S.user && S.user.email) || ""); toast("Adresse copiée."); } catch (x) { toast((S.user && S.user.email) || ""); } break; }
    case "set-general": setGeneral(); break;
    case "set-types": setTypes(); break;
    case "set-durees": setDurees(); break;
    case "set-exc": setExceptions(); break;
    case "type-add": { const v = $("#ty-new").value.trim(); if (v && !s.draft.types.includes(v)) s.draft.types.push(v); renderSheet(); break; }
    case "type-del": s.draft.types.splice(+el.dataset.i, 1); renderSheet(); break;
    case "types-save": { const err = $("#ty-err"); if (!guard(err)) return; if (putSettings(Object.assign(clean(settings()), {types: s.draft.types}))){ toast("Types enregistrés."); closeSheet(); } break; }
    case "dur-add": s.draft.list.push({id: uid("o"), type: settings().types[0], zone: "", excellent: 7200, objectif: 10800}); renderSheet(); break;
    case "dur-del": s.draft.list.splice(+el.dataset.i, 1); renderSheet(); break;
    case "dur-save": { const err = $("#du-err"); if (!guard(err)) return;
      if (s.draft.list.some(o => !(o.excellent > 0 && o.objectif > 0 && o.excellent <= o.objectif))) return fail(err, "« Excellent » doit être inférieur ou égal à « Objectif ».");
      const keys = s.draft.list.map(o => (o.type || "") + "|" + (o.zone || "")); if (new Set(keys).size !== keys.length) return fail(err, "Deux objectifs portent sur le même type et la même zone.");
      if (putSettings(Object.assign(clean(settings()), {objectifsDuree: s.draft.list}))){ toast("Objectifs de durée enregistrés."); closeSheet(); } break; }
    case "exc-add": { const d = $("#e-date").value; if (!d) return fail($("#ex-err"), "Choisissez une date.");
      s.draft.list = s.draft.list.filter(x => x.date !== d); s.draft.list.push({date: d, type: $("#e-type").value, motif: $("#e-motif").value.trim()}); s.draft.list.sort((a, b) => a.date.localeCompare(b.date)); renderSheet(); break; }
    case "exc-del": s.draft.list.splice(+el.dataset.i, 1); renderSheet(); break;
    case "exc-save": { const err = $("#ex-err"); if (!guard(err)) return; if (putSettings(Object.assign(clean(settings()), {exceptions: s.draft.list}))){ toast("Calendrier enregistré."); closeSheet(); } break; }
    case "report-make": el.disabled = true; el.textContent = "Préparation…"; try { await makeReport(); } finally { el.disabled = false; el.textContent = "Générer le PDF"; } break;
    case "report-get": { const r = DB.reports.find(x => x.id === id); if (r) await reportPdf(r); break; }
    case "export-csv": await exportCsv(); break;
    case "demo-on": setDemo(true); break;
    case "demo-off": setDemo(false); break;
    case "theme": applyTheme(el.dataset.v); break;
    case "install": if (S.installEvt){ S.installEvt.prompt(); try { await S.installEvt.userChoice; } catch (x) {} S.installEvt = null; render(); } break;
    case "logout": VIEW.demo = false; S.subscribed = false; closeSheet(); await S.store.signOut(); break;
  }
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.act === "inv-role"){
    if (!isAdmin()) return; const m = el.dataset.mail, v = (DB.invitations || []).find(x => String(x.email || x.id).toLowerCase() === m); if (!v) return;
    S.store.put("invitations", Object.assign({}, v, {id: m, email: m, role: el.value})).then(() => toast("Rôle mis à jour.")).catch(writeErr);
    return;
  }
  if (el.dataset.act === "user-role"){
    const u = DB.users[el.dataset.id]; if (!u || !isAdmin()) return;
    S.store.setUser(u.uid, {role: el.value}).then(() => toast(`${u.nom || "Compte"} : ${ROLES[el.value]}.`)).catch(writeErr);
    return;
  }
  const b = el.dataset.bind; if (!b) return;
  const map = {"tk-per": ["tk", "per"], "tk-statut": ["tk", "statut"], "tk-zone": ["tk", "zone"], "tk-diff": ["tk", "diff"],
    "d-per": ["dash", "per"], "d-zone": ["dash", "zone"], "d-tech": ["dash", "tech"], "d-a": ["dash", "a"], "d-b": ["dash", "b"],
    "r-per": ["rep", "per"], "r-zone": ["rep", "zone"], "r-a": ["rep", "a"], "r-b": ["rep", "b"]};
  if (b === "x-per"){ UI.xper = el.value; return; }
  if (map[b]){ UI[map[b][0]][map[b][1]] = el.value; render(); }
});
let searchT = null;
document.addEventListener("input", e => {
  if (e.target.dataset.bind !== "tk-q") return;
  UI.tk.q = e.target.value; clearTimeout(searchT);
  searchT = setTimeout(() => { const pos = e.target.selectionStart; render(); const i = $("#tk-q"); if (i){ i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } }, 250);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && UI.sheet) closeSheet(); });
window.addEventListener("online", () => { S.online = true; paintSync(); });
window.addEventListener("offline", () => { S.online = false; paintSync(); });
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); S.installEvt = e; if (!$("#shell").hidden) render(); });
let lastDay = today();
setInterval(() => { if (today() !== lastDay){ lastDay = today(); invalidate(); if (!$("#shell").hidden) render(); } }, 60000);

// Accès pour les tests automatiques
window.__mct = {celebrate, chrono, badgeInfo, S, UI, DB, VIEW, render, setDemo, openTicket, ticketForm, setGeneral, setTypes, setDurees, setExceptions, zoneForm, subzoneForm, snapshot, goTab, showAuth, showPending};
boot();
