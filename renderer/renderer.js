/* --- Repli PREVIEW navigateur ---
   Dans Electron, window.api existe TOUJOURS (fourni par preload) : ce bloc est ignoré.
   Il ne sert qu'à ouvrir index.html dans un navigateur pour prévisualiser la DA. */
if (!window.api) {
  const S = {
    ram: 6, maxRam: 16, totalRam: 16, ramAuto: true, autoRam: 6,
    shaderEnabled: true, canUseCom: true, comEnabled: true, canUseBuild: true,
    startup: false, keepBackground: true, platform: 'darwin',
    gameDir: '/Users/toi/Library/Application Support/.emeria',
    mods: [{ name: 'Sodium' }, { name: 'EmeriaCore' }, { name: 'Xaero Minimap' }, { name: 'Iris' }],
    shaders: [{ name: 'Complementary Shaders' }, { name: 'BSL Shaders' }],
    optionalMods: [
      { id: 'b2', name: 'Axiom', category: 'build', enabled: false },
      { id: 'c1', name: 'Caméra Studio', category: 'com', enabled: false },
    ],
  };
  const noop = () => {};
  window.api = {
    getSettings: async () => S, setRam: noop, setRamAuto: async () => S.autoRam,
    setShader: noop, setCom: noop, setOptional: noop, setStartup: noop, setBackground: noop,
    openGameFolder: noop, openLogs: noop, openLink: noop, sendLogs: async () => 'reveal',
    getProfile: async () => ({
      name: 'Xtazzking',
      uuid: '853c80ef3c3749fdaa49938b674adae6',
      skinUrl: null, variant: 'classic', head: null, body: null,
      capes: [
        { id: 'migrator', alias: 'Migrator', active: true, img: null },
        { id: 'cherry', alias: 'Cherry Blossom', active: false, img: null },
      ],
    }),
    setCape: async () => true, setSkin: async () => true,
    getStatus: async () => ({ online: true, players: 3, max: 100, maintenance: false, list: [] }),
    getVersion: async () => '0.3.4', login: async () => ({ name: 'Xtazzking' }), logout: async () => {},
    launch: async () => {}, downloadUpdate: noop,
    onSession: noop, onUpdateButton: noop, onStatus: noop, onProgress: noop,
    onClosed: noop, onUpdate: noop, onUpdateInfo: noop, onLaunchTrace: noop,
    getLaunchReport: async () => null, openLaunchReport: async () => 'none',
  };
  window.__PREVIEW__ = true;
}

const loginBtn = document.getElementById('login');
const loginLabel = document.getElementById('login-label');
const headImg = document.getElementById('head');
const playBtn = document.getElementById('play');
const playImg = document.getElementById('play-img');
const updateImg = document.getElementById('update-img');
function setPlay(name) { if (playImg) playImg.src = 'btn-' + name + '.png'; }
const statusEl = document.getElementById('status');

const settingsBtn = document.getElementById('settings-btn');
const settingsOverlay = document.getElementById('settings');
const settingsClose = document.getElementById('reglages-fermer');
const ramInput = document.getElementById('ram');
const ramVal = document.getElementById('ram-val');
const ramAuto = document.getElementById('ram-auto');
const modsList = document.getElementById('mods-list');
const shadersList = document.getElementById('shaders-list');
const sendLogsBtn = document.getElementById('send-logs');
const shaderToggle = document.getElementById('shader-toggle');
const accountMenu = document.getElementById('account-menu');
const logoutBtn = document.getElementById('logout-btn');
const updateBtn = document.getElementById('update-btn');
const comToggle = document.getElementById('com-toggle');
const buildMods = document.getElementById('build-mods');
const comMods = document.getElementById('com-mods');
const catStaff = document.getElementById('cat-staff');
const staffBuildCard = document.getElementById('staff-build-card');
const staffComCard = document.getElementById('staff-com-card');
const startupToggle = document.getElementById('startup-toggle');
const dockToggle = document.getElementById('dock-toggle');
const dockLabel = document.getElementById('dock-label');
const dockDesc = document.getElementById('dock-desc');
const openGameBtn = document.getElementById('open-game');
const openLogsBtn = document.getElementById('open-logs');
const gameDirEl = document.getElementById('game-dir');
const aboutVersion = document.getElementById('about-version');
// Compte
const compteGuest = document.getElementById('compte-guest');
const compteBody = document.getElementById('compte-body');
const compteHead = document.getElementById('compte-head');
const compteSkin = document.getElementById('compte-skin');
const compteName = document.getElementById('compte-name');
const compteCapes = document.getElementById('compte-capes');
const compteSkinBtn = document.getElementById('compte-skin-btn');
const compteSkinFile = document.getElementById('compte-skin-file');
const skinMsg = document.getElementById('skin-msg');
const capeMsg = document.getElementById('cape-msg');
// Statut
const statutBadge = document.getElementById('statut-badge');
const statutDot = document.getElementById('statut-dot');
const statutDesc = document.getElementById('statut-desc');
const statutPlayers = document.getElementById('statut-players');
const statutRefresh = document.getElementById('statut-refresh');

let connected = false;
let currentName = '';      // pseudo MC connecté (pour vérifier le bypass staff en maintenance)
let maintActive = false;   // /maintenance ON (lu depuis le site)
let maintBypass = false;   // Super-Modo et + (via carte staff) OU fonda : peut lancer en maintenance
let playing = false;       // une partie est en cours

// Bloque le lancement pendant la maintenance (sauf staff). Met à jour le bouton + le statut.
function applyMaint() {
  const blocked = maintActive && !maintBypass;
  if (blocked) {
    playBtn.disabled = true;
    if (!playing) statusEl.textContent = 'Maintenance en cours — réessaie plus tard.';
  } else if (!playing) {
    // Fin de maintenance (ou staff) : on réautorise si connecté.
    playBtn.disabled = !connected;
    if (connected) statusEl.textContent = 'Prêt à jouer';
  }
}

function setConnected(name, head) {
  connected = true;
  currentName = name || '';
  loginBtn.classList.add('connected');
  loginLabel.textContent = name;
  if (head) {
    headImg.src = head;
    headImg.hidden = false;
  }
  playBtn.disabled = false;
  statusEl.textContent = 'Prêt à jouer';
  checkMaintenance(); // re-vérifie la maintenance + le bypass pour ce pseudo
}

function setDisconnected() {
  currentName = '';
  connected = false;
  loginBtn.classList.remove('connected');
  loginLabel.textContent = 'Se connecter';
  headImg.hidden = true;
  headImg.removeAttribute('src');
  playBtn.disabled = true;
  statusEl.textContent = 'Connecte-toi pour jouer';
}

// Reconnexion automatique au démarrage
window.api.onSession((s) => {
  if (s && s.name) setConnected(s.name, s.head);
});

// Clic sur la bulle : connecté → menu déconnexion, sinon → connexion
loginBtn.addEventListener('click', async (e) => {
  if (connected) {
    e.stopPropagation();
    accountMenu.hidden = !accountMenu.hidden;
    return;
  }
  loginLabel.textContent = 'Connexion…';
  try {
    const { name, head } = await window.api.login();
    setConnected(name, head);
  } catch (err) {
    loginLabel.textContent = 'Se connecter';
    statusEl.textContent = 'Échec de la connexion : ' + (err?.message || err);
  }
});

// Déconnexion
logoutBtn.addEventListener('click', async () => {
  try {
    await window.api.logout();
    accountMenu.hidden = true;
    setDisconnected();
  } catch (e) {
    // Ex: partie en cours -> déconnexion refusée
    accountMenu.hidden = true;
    statusEl.textContent = e?.message?.replace(/^Error:\s*/, '') || 'Déconnexion impossible.';
  }
});

// Fermer le menu si on clique ailleurs
document.addEventListener('click', (e) => {
  if (!accountMenu.hidden && !loginBtn.contains(e.target) && !accountMenu.contains(e.target)) {
    accountMenu.hidden = true;
  }
});

// Lancer -> JEU EN COURS
playBtn.addEventListener('click', async () => {
  if (maintActive && !maintBypass) { statusEl.textContent = 'Serveur en maintenance — réessaie plus tard.'; return; }
  playBtn.disabled = true;
  logoutBtn.disabled = true; // interdit la déconnexion tant qu'une partie tourne
  playing = true;
  setPlay('jeu-en-cours');
  statusEl.textContent = 'Démarrage…';
  try {
    await window.api.launch();
    statusEl.textContent = 'Jeu en cours 🎮';
  } catch (e) {
    statusEl.textContent = 'Erreur : ' + (e?.message || e);
    setPlay('jouer');
    playing = false;
    playBtn.disabled = false;
    logoutBtn.disabled = false; // échec du lancement -> on réautorise la déconnexion
    applyMaint();
  }
});

// Le jeu se ferme -> LANCER revient
window.api.onClosed(() => {
  statusEl.textContent = connected ? 'Prêt à jouer' : 'Connecte-toi pour jouer';
  setPlay('jouer');
  playing = false;
  playBtn.disabled = !connected;
  logoutBtn.disabled = false; // partie finie -> on peut se déconnecter à nouveau
  applyMaint();
});

// Statut / progression / maj
window.api.onStatus((s) => (statusEl.textContent = s));
// Info de maj (Mac / dispo) : on affiche mais on NE bloque PAS le lancement
window.api.onUpdateInfo((msg) => {
  statusEl.textContent = msg;
});
// Bouton "Mettre à jour" (Mac) : une maj est dispo -> on l'affiche ET on BLOQUE Jouer
// (on ne joue pas sur une version périmée, même principe que Windows/Linux).
window.api.onUpdateButton(() => {
  if (updateBtn) updateBtn.hidden = false;
  playBtn.disabled = true;
  setPlay('mise-a-jour');
  statusEl.textContent = 'Mise à jour requise avant de jouer.';
});
if (updateBtn) {
  updateBtn.addEventListener('click', () => {
    window.api.downloadUpdate();
    if (updateImg) updateImg.src = 'btn-mise-a-jour.png';
    statusEl.textContent = 'Mise à jour en cours…';
  });
}
// Vraie maj en cours (Windows/Linux qui se télécharge) : on bloque le lancement
window.api.onUpdate((msg) => {
  statusEl.textContent = msg;
  playBtn.disabled = true;
  setPlay('mise-a-jour');
});
window.api.onProgress((p) => {
  if (p && p.total) {
    const pct = Math.min(100, Math.round((p.task / p.total) * 100));
    statusEl.textContent = `${p.type || 'Téléchargement'} — ${pct}%`;
  }
});

// ---- Réglages ----
async function loadSettings() {
  const s = await window.api.getSettings();
  ramInput.max = s.maxRam; // max = RAM du PC détectée
  ramInput.value = s.ram;
  ramVal.textContent = s.ram;
  if (ramAuto) {
    ramAuto.checked = !!s.ramAuto;
    ramInput.disabled = !!s.ramAuto; // en mode auto, le curseur est grisé
  }
  const hint = document.getElementById('ram-max-hint');
  if (hint) {
    hint.textContent = s.ramAuto
      ? `Auto : ${s.autoRam} Go alloués au jeu · RAM du PC : ${s.totalRam} Go (max allouable ${s.maxRam} Go)`
      : `RAM de ton PC : ${s.totalRam} Go · max allouable au jeu : ${s.maxRam} Go`;
  }
  shaderToggle.checked = s.shaderEnabled;
  // Démarrage au lancement
  if (startupToggle) startupToggle.checked = !!s.startup;
  // Garder en arrière-plan : la description nomme l'endroit selon l'OS.
  // (L'épinglage auto au Dock/barre des tâches est interdit par macOS/Windows ;
  //  on réduit dans le Dock/tray au lieu de quitter — ça marche sur les 3 OS.)
  if (dockLabel && dockDesc) {
    const plat = s.platform || 'darwin';
    dockLabel.textContent = 'Garder en arrière-plan';
    if (plat === 'win32') dockDesc.textContent = 'Réduit le launcher dans la zone de notification au lieu de le fermer.';
    else if (plat === 'linux') dockDesc.textContent = 'Réduit le launcher dans la barre système au lieu de le fermer.';
    else dockDesc.textContent = 'Réduit le launcher dans le Dock au lieu de le fermer, prêt à rouvrir.';
  }
  if (dockToggle) dockToggle.checked = !!s.keepBackground;
  // Dossier de jeu
  if (gameDirEl && s.gameDir) gameDirEl.textContent = s.gameDir;
  // Staff : l'onglet n'apparaît QUE si l'utilisateur a au moins une équipe (Build ou Com),
  // même principe qu'avant (droits vérifiés via le XO panel).
  if (comToggle) comToggle.checked = !!s.comEnabled;
  if (staffBuildCard) staffBuildCard.hidden = !s.canUseBuild;
  if (staffComCard) staffComCard.hidden = !s.canUseCom;
  if (catStaff) catStaff.hidden = !(s.canUseBuild || s.canUseCom);
  // Mods optionnels togglables (une case par mod), répartis par catégorie.
  const opt = Array.isArray(s.optionalMods) ? s.optionalMods : [];
  if (buildMods) renderOptional(buildMods, opt.filter((m) => m.category === 'build'), 'Aucun mod Équipe Build.');
  if (comMods) renderOptional(comMods, opt.filter((m) => m.category === 'com'), 'Aucun mod Com.');
  renderList(modsList, s.mods, 'Aucun mod pour l’instant.');
  renderList(shadersList, s.shaders, 'Aucun shader pour l’instant.');
  refreshFades();
  loadProfile();
}
shaderToggle.addEventListener('change', () => window.api.setShader(shaderToggle.checked));
if (comToggle) comToggle.addEventListener('change', () => window.api.setCom(comToggle.checked));
function renderList(el, items, emptyMsg) {
  el.innerHTML = '';
  if (!items || items.length === 0) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = emptyMsg;
    el.appendChild(d);
    return;
  }
  for (const it of items) {
    const d = document.createElement('div');
    d.className = 'item';
    d.textContent = it.name;
    el.appendChild(d);
  }
}
/** Rend une case à cocher par mod optionnel ; change -> window.api.setOptional(id, coché). */
function renderOptional(el, items, emptyMsg) {
  el.innerHTML = '';
  if (!items || items.length === 0) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = emptyMsg;
    el.appendChild(d);
    return;
  }
  for (const it of items) {
    const row = document.createElement('label');
    row.className = 'opt-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = it.enabled !== false;
    cb.addEventListener('change', () => window.api.setOptional(it.id, cb.checked));
    const span = document.createElement('span');
    span.textContent = it.name;
    row.appendChild(cb);
    row.appendChild(span);
    el.appendChild(row);
  }
}
settingsBtn.addEventListener('click', async () => {
  await loadSettings();
  settingsOverlay.classList.add('open');
});
settingsClose.addEventListener('click', () => settingsOverlay.classList.remove('open'));
// Fondu haut/bas d'une liste scrollable : masque qui apparaît selon la position de scroll.
function attachScrollFade(el) {
  if (!el || el._fadeBound) return;
  el._fadeBound = true;
  const upd = () => {
    el.classList.toggle('faded-top', el.scrollTop > 2);
    el.classList.toggle('faded-bottom', el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };
  el.addEventListener('scroll', upd);
  el._fadeUpd = upd;
}
function refreshFades() {
  [modsList, shadersList, buildMods, comMods].forEach((el) => {
    if (!el) return;
    attachScrollFade(el);
    if (el._fadeUpd) el._fadeUpd();
  });
}
settingsOverlay.addEventListener('click', (e) => {
  if (e.target === settingsOverlay) settingsOverlay.classList.remove('open'); // clic sur le fond
});
// Catégories des réglages (nav à gauche)
document.querySelectorAll('.sp-cat').forEach((cat) => {
  cat.addEventListener('click', () => {
    document.querySelectorAll('.sp-cat').forEach((c) => c.classList.remove('active'));
    cat.classList.add('active');
    document.querySelectorAll('.sp-tab').forEach((c) => (c.hidden = true));
    const tab = document.getElementById('tab-' + cat.dataset.tab);
    if (tab) tab.hidden = false;
    if (cat.dataset.tab === 'compte') loadProfile();
    if (cat.dataset.tab === 'statut') checkMaintenance();
  });
});

// Démarrage au lancement
if (startupToggle) startupToggle.addEventListener('change', () => window.api.setStartup(startupToggle.checked));
// Garder en arrière-plan (réduire au lieu de quitter)
if (dockToggle) dockToggle.addEventListener('change', () => window.api.setBackground && window.api.setBackground(dockToggle.checked));
// Diagnostique : ouvrir le dossier de jeu / voir les logs
if (openGameBtn) openGameBtn.addEventListener('click', () => window.api.openGameFolder());
if (openLogsBtn) openLogsBtn.addEventListener('click', () => window.api.openLogs());

// ---- État du lancement (timeline chronométrée) ----
const lsBox = document.getElementById('launch-state');
const openReportBtn = document.getElementById('open-launch-report');
let lastTrace = null;
function lsEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function lsFmt(ms) {
  if (ms == null || isNaN(ms)) return '—';
  if (ms < 1000) return Math.round(ms) + ' ms';
  const s = ms / 1000;
  if (s < 60) return (Math.round(s * 10) / 10) + ' s';
  const m = Math.floor(s / 60);
  return m + ' min ' + Math.round(s - m * 60) + ' s';
}
function renderLaunchState(r) {
  if (!lsBox) return;
  lastTrace = r || null;
  if (!r || (!r.phases && !r.open)) {
    lsBox.innerHTML = '';
    lsBox.style.display = 'none';
    return;
  }
  lsBox.style.display = '';
  const phases = (r.phases || []).map((p) => ({ name: p.name, ms: p.ms, detail: p.detail }));
  if (r.open) phases.push({ name: r.open.name, ms: Date.now() - r.open.t, detail: r.open.detail, running: true });
  const totalMs = r.done ? r.totalMs : (Date.now() - r.t0);
  const maxMs = Math.max(1, ...phases.map((p) => p.ms || 0));
  const state = r.done ? (r.ok ? 'ok' : 'ko') : 'run';
  const stateTxt = r.done ? (r.ok ? 'OK' : 'ÉCHEC') : 'en cours…';
  let h = '';
  h += `<div class="ls-head"><span class="ls-total">${r.done ? 'Temps total' : 'En cours'} : <b>${lsFmt(totalMs)}</b></span>`;
  h += `<span class="ls-res ${state}">${stateTxt}</span></div>`;
  if (r.error) h += `<div class="ls-err">${lsEsc(r.error)}</div>`;
  const rows = phases.slice().sort((a, b) => (b.ms || 0) - (a.ms || 0));
  for (const p of rows) {
    const w = Math.max(2, Math.round(((p.ms || 0) / maxMs) * 100));
    const share = totalMs ? Math.round(((p.ms || 0) / totalMs) * 100) : 0;
    h += `<div class="ls-row${p.running ? ' run' : ''}">`
      + `<div class="ls-top"><span class="ls-lbl">${lsEsc(p.name)}</span>`
      + `<span class="ls-ms">${lsFmt(p.ms)}${share ? ` · ${share}%` : ''}</span></div>`
      + `<div class="ls-bar"><span style="width:${w}%"></span></div></div>`;
  }
  lsBox.innerHTML = h;
}
if (openReportBtn) openReportBtn.addEventListener('click', async () => {
  const res = await window.api.openLaunchReport();
  if (res === 'none') openReportBtn.textContent = 'Aucun rapport';
  setTimeout(() => { openReportBtn.textContent = 'Voir le rapport'; }, 2500);
});
window.api.onLaunchTrace((r) => renderLaunchState(r));
// Rafraîchit le temps écoulé de l'étape en cours (sans spammer l'IPC).
setInterval(() => { if (lastTrace && !lastTrace.done) renderLaunchState(lastTrace); }, 1000);
// État au chargement (dernier lancement connu).
window.api.getLaunchReport().then((r) => renderLaunchState(r)).catch(() => {});
// À propos : liens externes (navigateur système)
document.querySelectorAll('.set-btn[data-link]').forEach((b) => {
  b.addEventListener('click', () => window.api.openLink && window.api.openLink(b.dataset.link));
});

// ---- Compte : profil Minecraft (skin + capes via API officielle) ----
function compteMsg(el, text, kind) {
  if (!el) return;
  el.hidden = !text;
  el.textContent = text || '';
  el.className = 'compte-msg' + (kind ? ' ' + kind : '');
}
let profileLoaded = false;
let currentVariant = 'classic';
// Construit tête (face) + corps (vue de face) à partir du VRAI skin Mojang (data URL), au canvas.
// Garantit un aperçu exact et INSTANTANÉ après un changement de skin (les proxies crafthead/mc-heads
// cachent l'ancien). Renvoie { head, body } en data: URL, ou null si skin absent/format legacy 64x32.
function buildSkinPreviews(skinDataUrl, variant) {
  return new Promise((resolve) => {
    if (!skinDataUrl) { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      try {
        if (img.width < 64 || img.height < 64) { resolve(null); return; } // legacy/inattendu -> repli
        const aw = variant === 'slim' ? 3 : 4; // largeur de bras
        // Tête : face (8,8) + calque chapeau (40,8), agrandie.
        const hs = 8, hc = document.createElement('canvas');
        hc.width = 8 * hs; hc.height = 8 * hs;
        const hx = hc.getContext('2d'); hx.imageSmoothingEnabled = false;
        hx.drawImage(img, 8, 8, 8, 8, 0, 0, 8 * hs, 8 * hs);
        hx.drawImage(img, 40, 8, 8, 8, 0, 0, 8 * hs, 8 * hs);
        // Corps de face : base + calques (chapeau/veste/manches/pantalon).
        const S = 12, W = 16, H = 32;
        const bc = document.createElement('canvas');
        bc.width = W * S; bc.height = H * S;
        const bx = bc.getContext('2d'); bx.imageSmoothingEnabled = false;
        const d = (sx, sy, sw, sh, dx, dy) => bx.drawImage(img, sx, sy, sw, sh, dx * S, dy * S, sw * S, sh * S);
        // Base
        d(8, 8, 8, 8, 4, 0);          // tête
        d(20, 20, 8, 12, 4, 8);       // torse
        d(44, 20, aw, 12, 4 - aw, 8); // bras droit (gauche de l'image)
        d(36, 52, aw, 12, 12, 8);     // bras gauche
        d(4, 20, 4, 12, 4, 20);       // jambe droite
        d(20, 52, 4, 12, 8, 20);      // jambe gauche
        // Calques (2e couche)
        d(40, 8, 8, 8, 4, 0);         // chapeau
        d(20, 36, 8, 12, 4, 8);       // veste
        d(44, 36, aw, 12, 4 - aw, 8); // manche droite
        d(52, 52, aw, 12, 12, 8);     // manche gauche
        d(4, 36, 4, 12, 4, 20);       // pantalon droit
        d(4, 52, 4, 12, 8, 20);       // pantalon gauche
        resolve({ head: hc.toDataURL('image/png'), body: bc.toDataURL('image/png') });
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = skinDataUrl;
  });
}

async function loadProfile(force) {
  const show = connected || !!window.__PREVIEW__;
  if (compteGuest) compteGuest.hidden = show;
  if (compteBody) compteBody.hidden = !show;
  if (!show) { profileLoaded = false; return; }
  if (profileLoaded && !force) return;
  try {
    const p = await window.api.getProfile();
    profileLoaded = true;
    if (compteName) compteName.textContent = p.name || currentName || '—';
    // Images en data: URL (fournies par main.js) pour respecter la CSP (pas d'URL externe).
    // On rend tête/corps depuis le VRAI skin Mojang (à jour instantanément) ; repli proxy sinon.
    const previews = await buildSkinPreviews(p.skin, p.variant);
    const head = (previews && previews.head) || p.head || (headImg && headImg.src) || '';
    const body = (previews && previews.body) || p.body || '';
    if (compteHead) { if (head) compteHead.src = head; else compteHead.removeAttribute('src'); }
    if (compteSkin) { if (body) compteSkin.src = body; else compteSkin.removeAttribute('src'); }
    // Pastille du compte (en haut) : on la rafraîchit aussi, sinon elle garde l'ancienne tête.
    if (headImg && head) { headImg.src = head; headImg.hidden = false; }
    currentVariant = p.variant === 'slim' ? 'slim' : 'classic'; // conservé pour l'upload
    renderCapes(Array.isArray(p.capes) ? p.capes : []);
    compteMsg(skinMsg, '', '');
    renderSkinHistory();
  } catch (e) {
    compteMsg(skinMsg, 'Profil indisponible : ' + (e && e.message ? e.message : e), 'err');
  }
}
function renderCapes(capes) {
  if (!compteCapes) return;
  compteCapes.innerHTML = '';
  const anyActive = capes.some((c) => c.active);
  // Fabrique une tuile : aperçu (devant de la cape rogné) OU case "Aucune", + nom.
  const tile = (id, label, active, img) => {
    const t = document.createElement('button');
    t.className = 'cape-tile' + (active ? ' active' : '');
    const prev = document.createElement('div');
    prev.className = 'cape-prev' + (img ? '' : ' none');
    if (img) {
      const im = document.createElement('img');
      im.src = img;
      im.alt = '';
      prev.appendChild(im);
    } else {
      // "Aucune cape" : petite croix
      prev.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    }
    const name = document.createElement('div');
    name.className = 'cape-name';
    name.textContent = label;
    t.appendChild(prev);
    t.appendChild(name);
    t.addEventListener('click', () => applyCape(id, t));
    compteCapes.appendChild(t);
  };
  tile('', 'Aucune', !anyActive, null);
  for (const c of capes) tile(c.id, c.alias || 'Cape', c.active, c.img);
}
async function applyCape(id, tileEl) {
  compteMsg(capeMsg, 'Application…', '');
  try {
    await window.api.setCape(id);
    // Marque la tuile cliquée comme active (et retire l'état des autres).
    if (tileEl && compteCapes) {
      compteCapes.querySelectorAll('.cape-tile').forEach((t) => t.classList.remove('active'));
      tileEl.classList.add('active');
    }
    compteMsg(capeMsg, id ? 'Cape équipée.' : 'Cape masquée.', 'ok');
  } catch (e) {
    compteMsg(capeMsg, (e && e.message) ? e.message : String(e), 'err');
  }
}
// --- Historique des anciens skins (stocké en local, par compte) ---
const SKIN_HISTORY_SLOTS = 6;  // cases affichées
const SKIN_HISTORY_KEEP = 8;   // skins mémorisés max
const skinHistoryEl = document.getElementById('skin-history');
const skinHistoryGrid = document.getElementById('skin-history-grid');

function skinHistKey() { return 'emeria_skin_history_' + (currentName || 'default'); }
function loadSkinHistory() {
  try { const l = JSON.parse(localStorage.getItem(skinHistKey()) || '[]'); return Array.isArray(l) ? l : []; }
  catch { return []; }
}
function saveSkinHistory(list) {
  try { localStorage.setItem(skinHistKey(), JSON.stringify(list.slice(0, SKIN_HISTORY_KEEP))); } catch {}
}
// Ajoute (ou remonte en tête) un skin dans l'historique, avec sa tête pré-calculée.
async function addSkinToHistory(skinDataUrl, variant) {
  if (!skinDataUrl) return;
  let list = loadSkinHistory().filter((e) => e && e.skin !== skinDataUrl);
  let head = '';
  try { const p = await buildSkinPreviews(skinDataUrl, variant); head = (p && p.head) || ''; } catch {}
  list.unshift({ skin: skinDataUrl, variant: variant === 'slim' ? 'slim' : 'classic', head, ts: Date.now() });
  saveSkinHistory(list);
  renderSkinHistory();
}
function renderSkinHistory() {
  if (!skinHistoryGrid) return;
  if (skinHistoryEl) skinHistoryEl.hidden = false; // toujours visible (cases "?")
  const list = loadSkinHistory();
  skinHistoryGrid.innerHTML = '';
  for (let i = 0; i < SKIN_HISTORY_SLOTS; i++) {
    const e = list[i];
    if (e) {
      const b = document.createElement('button');
      b.className = 'skin-slot';
      b.title = 'Remettre ce skin';
      const im = document.createElement('img');
      im.src = e.head || e.skin; im.alt = '';
      b.appendChild(im);
      b.addEventListener('click', () => reapplySkin(e));
      skinHistoryGrid.appendChild(b);
    } else {
      const d = document.createElement('div');
      d.className = 'skin-slot empty'; d.title = 'Vide';
      d.innerHTML = '<span>?</span>';
      skinHistoryGrid.appendChild(d);
    }
  }
}
// Clic sur une tête : remet ce skin directement (pas de confirmation).
async function reapplySkin(entry) {
  if (!entry || !entry.skin) return;
  compteMsg(skinMsg, 'Envoi du skin…', '');
  try {
    await window.api.setSkin(entry.skin, entry.variant || 'classic');
    await addSkinToHistory(entry.skin, entry.variant || 'classic'); // remonte en tête
    compteMsg(skinMsg, 'Skin remis. Relance le jeu pour le voir.', 'ok');
    profileLoaded = false;
    loadProfile(true);
  } catch (e) {
    compteMsg(skinMsg, (e && e.message) ? e.message : String(e), 'err');
  }
}

if (compteSkinBtn) compteSkinBtn.addEventListener('click', () => compteSkinFile && compteSkinFile.click());
if (compteSkinFile) compteSkinFile.addEventListener('change', async () => {
  const f = compteSkinFile.files && compteSkinFile.files[0];
  if (!f) return;
  const variant = currentVariant || 'classic';
  compteMsg(skinMsg, 'Envoi du skin…', '');
  try {
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(new Error('Lecture du fichier impossible'));
      fr.readAsDataURL(f);
    });
    await window.api.setSkin(dataUrl, variant);
    await addSkinToHistory(dataUrl, variant);
    compteMsg(skinMsg, 'Skin changé. Relance le jeu pour le voir.', 'ok');
    profileLoaded = false;
    loadProfile(true);
  } catch (e) {
    compteMsg(skinMsg, (e && e.message) ? e.message : String(e), 'err');
  } finally {
    compteSkinFile.value = '';
  }
});

ramInput.addEventListener('input', () => (ramVal.textContent = ramInput.value));
ramInput.addEventListener('change', () => {
  window.api.setRam(Number(ramInput.value)); // régler à la main -> quitte le mode auto
  if (ramAuto) ramAuto.checked = false;
});
if (ramAuto) {
  ramAuto.addEventListener('change', async () => {
    const v = await window.api.setRamAuto(ramAuto.checked);
    ramInput.disabled = ramAuto.checked;
    if (ramAuto.checked) {
      ramInput.value = v;
      ramVal.textContent = v;
      const hint = document.getElementById('ram-max-hint');
      if (hint) hint.textContent = `Auto : ${v} Go alloués`;
    }
  });
}
if (sendLogsBtn) sendLogsBtn.addEventListener('click', async () => {
  const base = sendLogsBtn.textContent;
  sendLogsBtn.textContent = 'Envoi…';
  const r = await window.api.sendLogs();
  sendLogsBtn.textContent = r === 'sent' ? 'Logs envoyés' : 'Dossier des logs ouvert';
  setTimeout(() => (sendLogsBtn.textContent = base), 2500);
});

// Version (en bas à droite + carte "À propos")
window.api.getVersion().then((v) => {
  const el = document.getElementById('app-version');
  if (el && v) el.textContent = 'v' + v;
  if (aboutVersion && v) aboutVersion.textContent = v;
}).catch(() => {});

loadSettings();

/* Statut serveur + maintenance : fetch côté main (getStatus) pour éviter le CORS.
   Met à jour le blocage maintenance + la catégorie Statut. Au lancement + toutes les 2 min. */
function checkMaintenance() {
  window.api.getStatus()
    .then(function (d) {
      if (!d) { renderStatut(null); return; }
      maintActive = !!d.maintenance;
      maintBypass = !!d.staffBypass; // Super-Modo et + (carte staff) ou fonda
      applyMaint();
      renderStatut(d);
    })
    .catch(function () { renderStatut(null); });
}
// Catégorie Statut : badge Ouvert / Fermé / Maintenance + nombre de joueurs.
function renderStatut(d) {
  if (!statutBadge) return;
  var label, kind, desc;
  if (d && d.maintenance) { label = 'En maintenance'; kind = 'maint'; desc = 'Le serveur est en maintenance.'; }
  else if (d && d.online) { label = 'Ouvert'; kind = 'open'; desc = 'Le serveur est en ligne, tu peux jouer.'; }
  else if (d) { label = 'Fermé'; kind = 'closed'; desc = 'Le serveur est hors ligne.'; }
  else { label = 'Indisponible'; kind = 'closed'; desc = 'Impossible de joindre le serveur.'; }
  statutBadge.textContent = label;
  statutBadge.className = 'statut-badge ' + kind;
  if (statutDot) statutDot.className = 'statut-dot ' + kind;
  if (statutDesc) statutDesc.textContent = desc;
  if (statutPlayers) {
    statutPlayers.textContent = (d && d.online && d.players != null)
      ? (d.players + ' / ' + (d.max != null ? d.max : '?'))
      : '—';
  }
}
if (statutRefresh) statutRefresh.addEventListener('click', checkMaintenance);
checkMaintenance();
setInterval(checkMaintenance, 120000);
