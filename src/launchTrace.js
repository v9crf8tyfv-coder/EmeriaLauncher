// ===== Traceur de lancement ("État du lancement") =====
// Chronomètre CHAQUE étape du lancement (Java, Fabric, mods, resourcepacks, MCLC…) et, après le
// spawn de la JVM, détecte des jalons dans la sortie du jeu (chargement, connexion serveur, WebGUI…).
// Produit : (1) un rapport texte lisible userData/logs/launch-report.txt, (2) des maj EN DIRECT vers
// l'UI (onglet Diagnostic), (3) tout est aussi recopié dans latest.log.
// But : comprendre POURQUOI un lancement prend 30 s chez l'un et 15 min chez l'autre (quelle étape).

const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

let cur = null; // trace du lancement en cours
let last = null; // dernière trace terminée (pour l'UI au repos)
let emit = null; // callback d'envoi live vers le renderer

function setEmitter(fn) { emit = fn; }
function now() { return Date.now(); }

// Démarre une nouvelle trace. meta = { ram, user, ... }
function start(meta) {
  cur = {
    startedAt: new Date().toISOString(),
    t0: now(),
    meta: meta || {},
    phases: [],       // { name, start(ms depuis t0), ms, detail, subs:{type:{...}} }
    events: [],       // jalons instantanés { name, at(ms), extra }
    open: null,       // phase en cours
    dlBytes: 0,
    done: false,
    ok: null,
  };
  logger.log('[trace] === début lancement', JSON.stringify(cur.meta));
  push();
  return cur;
}

// Ouvre une nouvelle étape nommée (ferme la précédente).
function phase(name) {
  if (!cur) return;
  endPhase();
  cur.open = { name, start: now() - cur.t0, t: now(), ms: 0, detail: '', subs: {} };
  logger.log('[trace] >> ' + name);
  push();
}
function endPhase() {
  if (cur && cur.open) {
    cur.open.ms = now() - cur.open.t;
    delete cur.open.t;
    cur.phases.push(cur.open);
    logger.log('[trace] << ' + cur.open.name + ' ' + cur.open.ms + 'ms ' + (cur.open.detail || ''));
    cur.open = null;
  }
}
// Précise le détail de l'étape en cours (ex: "42 mods, 180 Mo").
function detail(txt) { if (cur && cur.open) { cur.open.detail = txt; push(); } }

// Jalon instantané (ex: "Fenêtre Minecraft affichée").
function mark(name, extra) {
  if (!cur) return;
  cur.events.push({ name, at: now() - cur.t0, extra: extra || '' });
  logger.log('[trace] . ' + name + (extra ? (' ' + extra) : ''));
  push();
}

// Sous-progression de téléchargement MCLC (type = assets|libraries|natives|classes…).
function mclc(type) {
  if (!cur || !cur.open || !type) return;
  const s = cur.open.subs;
  if (!s[type]) s[type] = { type, first: now(), last: now(), count: 0 };
  s[type].last = now();
  s[type].count++;
}
function addBytes(n) { if (cur && n > 0) cur.dlBytes += n; }

// ---- Détection de jalons dans la sortie du jeu (après spawn JVM) ----
// Best-effort : on repère des lignes clés du client Fabric 1.21.1 pour voir où part le temps EN JEU
// (chargement des ressources avec tous les mods, connexion au serveur, moteur WebGUI ~200 Mo…).
const MILESTONES = [
  { re: /Loading Minecraft 1\.21\.1 with Fabric Loader/i, name: 'Démarrage de Fabric', once: true },
  { re: /Backend library: LWJGL|Created: \d+x\d+.*minecraft:textures/i, name: 'Moteur graphique prêt', once: true },
  { re: /Reloading ResourceManager/i, name: 'Chargement des ressources, mods et packs', once: true },
  { re: /Sound engine started|OpenAL initialized/i, name: 'Jeu chargé, menu principal', once: true },
  { re: /Connecting to /i, name: 'Connexion au serveur', once: true },
  { re: /WebGUI.*(download|Downloading|Chromium|jcef|runtime|CEF)|Extracting.*jcef/i, name: 'Téléchargement du moteur WebGUI, environ 200 Mo', once: true },
  { re: /WebGUI bridge ready|webgui: page server listening|WebGUI.*(ready|usable|initialized)/i, name: 'WebGUI prêt', once: true },
  { re: /Loaded \d+ advancements|Set the time for/i, name: 'Monde et session chargés', once: true, terminal: true },
  { re: /Game crashed|Exception in server tick loop|A fatal error|Failed to start/i, name: 'Erreur ou fermeture', once: false },
];
const seen = new Set();
function scan(line) {
  if (!cur || !line) return;
  for (const m of MILESTONES) {
    if (m.re.test(line)) {
      if (m.once && seen.has(m.name)) continue;
      seen.add(m.name);
      mark(m.name, '');
      // Jalon terminal (joueur en jeu) -> on clôt la trace du lancement.
      if (m.terminal && cur && !cur.done) end(true);
    }
  }
}

// Termine la trace et écrit le rapport.
function end(ok, err) {
  if (!cur) return;
  endPhase();
  cur.totalMs = now() - cur.t0;
  cur.ok = !!ok;
  if (err) cur.error = String(err && err.message ? err.message : err);
  cur.done = true;
  seen.clear();
  last = cur;
  try { writeReport(cur); } catch (e) { logger.log('[trace] writeReport err', e?.message || e); }
  push();
  const finished = cur;
  cur = null;
  return finished;
}

function report() { return cur || last; }

function push() { try { if (emit) emit(report()); } catch { /* ignore */ } }

// ---- Rapport texte lisible ----
function fmt(ms) {
  if (ms == null) return '-';
  if (ms < 1000) return ms + ' ms';
  const s = ms / 1000;
  if (s < 60) return (Math.round(s * 10) / 10) + ' s';
  const m = Math.floor(s / 60);
  return m + ' min ' + Math.round(s - m * 60) + ' s';
}
function mb(n) {
  if (!n) return '0 Mo';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' Ko';
  return (Math.round(n / (1024 * 1024) * 10) / 10) + ' Mo';
}
function pad(s, n) { s = String(s); return s + ' '.repeat(Math.max(0, n - s.length)); }

function writeReport(tr) {
  const L = [];
  L.push('===== ÉTAT DU LANCEMENT =====');
  L.push('Date       : ' + tr.startedAt);
  L.push('Joueur     : ' + (tr.meta.user || 'inconnu') + '   RAM : ' + (tr.meta.ram || '?') + ' Go');
  L.push('Résultat   : ' + (tr.ok ? 'OK' : 'ÉCHEC') + (tr.error ? (', ' + tr.error) : ''));
  L.push('TEMPS TOTAL: ' + fmt(tr.totalMs));
  if (tr.dlBytes) L.push('Téléchargé : ' + mb(tr.dlBytes) + ', via MCLC');
  L.push('');
  L.push('Étapes (triées de la plus longue à la plus courte) :');
  const sorted = [...tr.phases].sort((a, b) => b.ms - a.ms);
  for (const p of sorted) {
    const pct = tr.totalMs ? Math.round((p.ms / tr.totalMs) * 100) : 0;
    const bar = '#'.repeat(Math.round(pct / 4));
    L.push('  ' + pad(fmt(p.ms), 10) + pad(pct + '%', 5) + pad(bar, 26) + p.name + (p.detail ? (', ' + p.detail) : ''));
    for (const s of Object.values(p.subs || {})) {
      L.push('        · ' + pad(s.type, 12) + fmt(s.last - s.first) + ', ' + s.count + ' fichiers');
    }
  }
  L.push('');
  L.push('Chronologie (depuis le clic sur Jouer) :');
  const timeline = [
    ...tr.phases.map((p) => ({ at: p.start, label: '▶ ' + p.name })),
    ...tr.events.map((e) => ({ at: e.at, label: '• ' + e.name + (e.extra ? (', ' + e.extra) : '') })),
  ].sort((a, b) => a.at - b.at);
  for (const t of timeline) L.push('  +' + pad(fmt(t.at), 10) + t.label);
  L.push('');
  L.push('Après "JVM lancée", le reste se passe dans le jeu, voir latest.log du jeu pour le détail.');
  const txt = L.join('\n') + '\n';
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'launch-report.txt'), txt);
  logger.log('\n' + txt);
}

function reportFile() { return path.join(app.getPath('userData'), 'logs', 'launch-report.txt'); }

module.exports = {
  setEmitter, start, phase, endPhase, detail, mark, mclc, addBytes, scan, end,
  report, reportFile,
};
