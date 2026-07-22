/* ========================================================
   SMART PPKI DEMIT 2 — Application Logic
   ======================================================== */

// ---------- FIREBASE REALTIME SYNC (optional) ----------
// GANTIKAN null dengan config Firebase anda untuk aktifkan sync masa nyata.
// Contoh: const FIREBASE_CONFIG = { apiKey:"...", authDomain:"...", projectId:"...", ... };
const FIREBASE_CONFIG = null;

let fbDb = null;
function initFirebase(){
  if(!FIREBASE_CONFIG || typeof firebase === 'undefined') return; // mod tempatan sahaja
  try{
    firebase.initializeApp(FIREBASE_CONFIG);
    fbDb = firebase.firestore();
    firebase.auth().signInAnonymously().catch(()=>{});
    // Langgan perubahan status EMBPK dari semua peranti
    fbDb.collection('smartppki').doc('embpk').onSnapshot((doc)=>{
      const data = doc.data();
      if(data && data.statuses){
        state.embpk = data.statuses;
        if(state.page === 'embpk') render('embpk');
      }
    }, ()=>{});
  }catch(e){}
}
function syncEmbpkToCloud(){
  if(!fbDb) return;
  fbDb.collection('smartppki').doc('embpk').set({statuses: state.embpk}, {merge:true}).catch(()=>{});
}
window.addEventListener('load', initFirebase);


// ---------- DATA: MURID (from databaru.xlsx, 60 records) ----------
const STUDENTS = [];
const BASE_STUDENTS = JSON.parse(JSON.stringify(STUDENTS));

// Isi data selepas penyahsulitan (mod 'enc' sahaja)
function setDecryptedData(payload){
  STUDENTS.length = 0; payload.students.forEach(s => STUDENTS.push(s));
  BASE_STUDENTS.length = 0; JSON.parse(JSON.stringify(payload.students)).forEach(s => BASE_STUDENTS.push(s));
  TEACHERS.length = 0; payload.teachers.forEach(t => TEACHERS.push(t));
}

// ---------- PENYAHSULITAN AES-256-GCM (mod 'enc': kata laluan login = kunci data) ----------
function b64ToBytes(b64){
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
async function decryptWithRole(pass, roleKey){
  if(!(window.crypto && crypto.subtle)){
    if(window.showAppError) window.showAppError('Peranti ini tidak menyokong penyahsulitan. Sila buka melalui pautan rasmi (https).');
    return null;
  }
  try{
    const w = ENC.wraps[roleKey];
    if(!w) return null;
    const encoder = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', encoder.encode(pass), 'PBKDF2', false, ['deriveKey']);
    const kek = await crypto.subtle.deriveKey(
      { name:'PBKDF2', salt: b64ToBytes(w.salt), iterations: ENC.iter, hash:'SHA-256' },
      baseKey, { name:'AES-GCM', length:256 }, false, ['decrypt']);
    const dekRaw = await crypto.subtle.decrypt({ name:'AES-GCM', iv: b64ToBytes(w.iv) }, kek, b64ToBytes(w.wrapped));
    const dek = await crypto.subtle.importKey('raw', dekRaw, { name:'AES-GCM' }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv: b64ToBytes(ENC.data.iv) }, dek, b64ToBytes(ENC.data.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }catch(e){
    return null; // kata laluan salah atau data rosak
  }
}

// Bina semula STUDENTS dari data asal + lapisan suntingan (edits/adds/dels)
function applyMuridData(){
  const me = state.muridEdits || {edits:{}, adds:[], dels:[]};
  const rebuilt = BASE_STUDENTS
    .filter(s => !me.dels.includes(s.id))
    .map(s => Object.assign({}, s, me.edits[s.id] || {}));
  me.adds.forEach(a => { if(!me.dels.includes(a.id)) rebuilt.push(Object.assign({}, a, me.edits[a.id] || {})); });
  STUDENTS.length = 0;
  rebuilt.forEach(s => STUDENTS.push(s));
}

// ---------- DATA: GURU / STAF ----------
// ---------- MOD DATA: 'plain' (fail edaran) atau 'enc' (versi hosting, data disulitkan AES) ----------
const DATA_MODE = 'enc';
const ENC = {"iter":100000,"wraps":{"admin":{"salt":"Lv8/e3Ylvx0GaiYjH4RDNQ==","iv":"U0Ku8WeRaRiGmaCZ","wrapped":"CfmzUmWvBK31Akog9iFlQBTbp2jqcglMIfIJjAwFv27kq2r8VbtsVBpikVddhlf1"},"gb":{"salt":"VdYpQDH1fHCnEEs0sOIXTw==","iv":"N2up84qahysC0pav","wrapped":"U3UwQBhAa9PtOLb16mg4tiy37qPCpB1K9gjv/ZKViXm2+IzXLqbepCMnlmy/a4Ew"},"guru":{"salt":"KIzU43jkteKDIrV0GvbkMQ==","iv":"Vz1EA/VqAJYEadDd","wrapped":"cqpvzaA+kim07hVWeRsUwAMLE55LksW980XnT0TATkTHJ4Coc6l62lDIyW17SKkg"}},"data":{"iv":"LKkh3VL65Hc6BUUT","ct":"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"}};

const TEACHERS = [];
// Fadhliah Binti Mahmud teaches Ibnu Arabi per student records but has no separate login row supplied.

// ---------- SHA-256 (implementasi padat, untuk semakan kata laluan tanpa teks jelas) ----------
function sha256(ascii){
  function rightRotate(value, amount){ return (value>>>amount) | (value<<(32-amount)); }
  const mathPow = Math.pow; const maxWord = mathPow(2, 32);
  let result = '';
  const words = []; const asciiBitLength = ascii.length * 8;
  let hash = sha256.h = sha256.h || [];
  const k = sha256.k = sha256.k || [];
  let primeCounter = k.length;
  const isComposite = {};
  for(let candidate = 2; primeCounter < 64; candidate++){
    if(!isComposite[candidate]){
      for(let i = 0; i < 313; i += candidate){ isComposite[i] = candidate; }
      hash[primeCounter] = (mathPow(candidate, .5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1/3) * maxWord) | 0;
    }
  }
  ascii += '\x80';
  while(ascii.length % 64 - 56) ascii += '\x00';
  for(let i = 0; i < ascii.length; i++){
    const j = ascii.charCodeAt(i);
    if(j >> 8) return '';
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words.length] = ((asciiBitLength / maxWord) | 0);
  words[words.length] = (asciiBitLength);
  for(let j = 0; j < words.length;){
    const w = words.slice(j, j += 16);
    const oldHash = hash;
    hash = hash.slice(0, 8);
    for(let i = 0; i < 64; i++){
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }
    for(let i = 0; i < 8; i++){ hash[i] = (hash[i] + oldHash[i]) | 0; }
  }
  for(let i = 0; i < 8; i++){
    for(let j = 3; j + 1; j--){
      const b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
  }
  return result;
}

// ---------- VISIBLE ERROR REPORTING (for debugging on-device, since console isn't accessible on phones) ----------
(function(){
  const errors = [];
  function showErrorBanner(msg){
    errors.push(msg);
    const banner = document.getElementById('errorBanner');
    if(!banner) return;
    banner.innerHTML = `
      <div class="eb-head"><span>⚠ ${errors.length} Ralat Dikesan</span><button class="eb-close" onclick="document.getElementById('errorBanner').classList.remove('show')">✕</button></div>
      ${errors.map(e=>`<div class="eb-item">${e}</div>`).join('')}
    `;
    banner.classList.add('show');
  }
  window.showAppError = showErrorBanner;
  window.addEventListener('error', function(e){
    showErrorBanner(`${e.message} (baris ${e.lineno}:${e.colno})`);
  });
  window.addEventListener('unhandledrejection', function(e){
    showErrorBanner('Promise ditolak: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
  });
})();

// ---------- SERVICE WORKER REGISTRATION (fixes: app never installable/offline-capable) ----------
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('./service-worker.js').catch(()=>{
      // Silently ignore on file:// or unsupported contexts — app still works online.
    });
  });
}

// ---------- APP STATE ----------
let state = {
  role: 'Guru PPKI',
  userName: 'Admin',
  page: 'dashboard',
  theme: (function(){ try{ return localStorage.getItem('ppki-theme') || 'light'; }catch(e){ return 'light'; } })(),
  embpk: (function(){ try{ return JSON.parse(localStorage.getItem('ppki-embpk')) || {}; }catch(e){ return {}; } })(), // {studentId: 'belum'|'proses'|'lulus'|'tolak'}
  dokumen: (function(){ try{ return JSON.parse(localStorage.getItem('ppki-dokumen')) || {}; }catch(e){ return {}; } })(), // {studentId: {docIdx: true}}
  muridEdits: (function(){ try{ return JSON.parse(localStorage.getItem('ppki-murid')) || {edits:{}, adds:[], dels:[]}; }catch(e){ return {edits:{}, adds:[], dels:[]}; } })(), // lapisan suntingan atas data asal
  activityLog: (function(){ try{ return JSON.parse(localStorage.getItem('ppki-log')) || []; }catch(e){ return []; } })(),
};

function persistState(){
  try{
    localStorage.setItem('ppki-embpk', JSON.stringify(state.embpk));
    localStorage.setItem('ppki-dokumen', JSON.stringify(state.dokumen));
    localStorage.setItem('ppki-murid', JSON.stringify(state.muridEdits));
    localStorage.setItem('ppki-log', JSON.stringify(state.activityLog.slice(0, 50)));
  }catch(e){}
}

// Penapis teks input: buang aksara HTML (< >) supaya nama/medan tak boleh membawa kod
function cleanText(s, max){
  return String(s == null ? '' : s).replace(/[<>]/g, '').slice(0, max || 120);
}

const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];

function toast(msg){
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(()=>t.classList.remove('show'), 2200);
}

function initials(name){
  return name.split(' ').filter(w=>w.length>1 || /^[A-Za-z]$/.test(w)).slice(0,2).map(w=>w[0]).join('').toUpperCase();
}

// ---------- LOGIN ----------
$('#loginForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const role = $('#loginRole').value;
  const user = $('#loginUser').value.trim();
  const pass = $('#loginPass').value.trim();
  const err = $('#loginError');

  if(!user || !pass){
    err.textContent = 'Sila isi emel/username dan kata laluan.';
    err.classList.add('show');
    return;
  }

  let isAdmin = false, isGuruBesar = false, teacher = null;

  if(DATA_MODE === 'enc'){
    // Mod hosting: kata laluan = kunci penyahsulitan data
    const roleKey = user.toUpperCase() === 'ADMIN' ? 'admin' : (user.toUpperCase() === 'GB' ? 'gb' : 'guru');
    err.textContent = 'Membuka data...';
    err.classList.add('show');
    const payload = await decryptWithRole(pass, roleKey);
    if(!payload){
      err.textContent = 'Emel/username atau kata laluan salah.';
      return;
    }
    setDecryptedData(payload);
    if(roleKey === 'admin'){ isAdmin = true; }
    else if(roleKey === 'gb'){ isGuruBesar = true; }
    else {
      teacher = TEACHERS.find(t => t.login.toLowerCase() === user.toLowerCase());
      if(!teacher){
        err.textContent = 'Emel/username atau kata laluan salah.';
        return;
      }
    }
  } else {
    // Mod fail edaran: semakan hash
    const H_ADMIN = '6fa8502a9f55cd2f0ad3c5580e1d4f1956c4b6f9b8a071c4c5da4b72c43ec8b7';
    const H_GB    = '14c360e27d13018811146c5a5916716706158143d0e5334349be3bc318df9c58';
    const H_GURU  = 'a4c01a8676a245ad7c38f2f42fa7dd6bcd916c00376ceb33bfa53ebc340864b8';
    const hp = sha256(pass);
    isAdmin = user.toUpperCase() === 'ADMIN' && hp === H_ADMIN;
    isGuruBesar = user.toUpperCase() === 'GB' && hp === H_GB;
    teacher = TEACHERS.find(t => t.login.toLowerCase() === user.toLowerCase());
    const isTeacher = teacher && hp === H_GURU;
    if(!isAdmin && !isGuruBesar && !isTeacher){
      err.textContent = 'Emel/username atau kata laluan salah.';
      err.classList.add('show');
      return;
    }
    if(!isAdmin && !isGuruBesar && !isTeacher) teacher = null;
  }

  err.classList.remove('show');
  state.role = isAdmin ? 'Admin Sistem' : (isGuruBesar ? 'Guru Besar' : role);
  state.userName = isAdmin ? 'Admin' : (isGuruBesar ? 'Guru Besar' : teacher.nama);
  state.canEdit = isAdmin || isGuruBesar || role === 'Guru Besar' || role === 'PK Pendidikan Khas';
  state.isAdminUser = isAdmin;
  applyMuridData();
  const navK = document.getElementById('navKemaskini');
  if(navK) navK.style.display = isAdmin ? '' : 'none';

  $('#loginScreen').style.display = 'none';
  $('#app').style.display = 'block';
  $('#sbName').textContent = state.userName;
  $('#sbRole').textContent = state.role;
  $('#sbAvatar').textContent = initials(state.userName);
  state.loggedIn = true;
  state.lastActive = Date.now();
  navigate('dashboard');
});

function logoutApp(msg){
  state.loggedIn = false;
  $('#app').style.display = 'none';
  $('#loginScreen').style.display = 'flex';
  if(msg) toast(msg);
}

// ---------- LOG KELUAR AUTOMATIK (15 minit tidak aktif) ----------
['click','keydown','touchstart'].forEach(ev=>{
  document.addEventListener(ev, ()=>{ state.lastActive = Date.now(); }, {passive:true});
});
setInterval(()=>{
  if(state.loggedIn && Date.now() - (state.lastActive || 0) > 15 * 60 * 1000){
    logoutApp('Log keluar automatik selepas 15 minit tidak aktif');
  }
}, 60 * 1000);

$('#btnLogout').addEventListener('click', ()=>{
  logoutApp();
  $('#loginForm').reset();
  closeSidebar();
});

// ---------- THEME ----------
$('#themeToggle').addEventListener('click', ()=>{
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  document.body.setAttribute('data-theme', state.theme);
  $('#themeToggle i').className = state.theme === 'light' ? 'bi bi-moon-stars-fill' : 'bi bi-sun-fill';
  try{ localStorage.setItem('ppki-theme', state.theme); }catch(e){}
  if(state.page === 'dashboard') drawCharts();
});

// ---------- SIDEBAR / NAV ----------
function openSidebar(){ $('#sidebar').classList.add('open'); $('#overlay').classList.add('show'); }
function closeSidebar(){ $('#sidebar').classList.remove('open'); $('#overlay').classList.remove('show'); }
$('#menuToggle').addEventListener('click', openSidebar);
$('#overlay').addEventListener('click', closeSidebar);

const PAGE_META = {
  dashboard:   {title:'Dashboard', sub:'Selamat kembali'},
  database:    {title:'Database', sub:'Struktur data sistem'},
  murid:       {title:'Murid', sub:'Senarai & profil murid'},
  dokumen:     {title:'Dokumen', sub:'Fail & rekod murid'},
  embpk:       {title:'EMBPK', sub:'Elaun Murid Berkeperluan Khas'},
  guru:        {title:'Guru & Staf', sub:'Senarai staf PPKI'},
  backup:      {title:'Backup', sub:'Sandaran data sistem'},
  laporan:     {title:'Laporan', sub:'Jana laporan PDF'},
  kemaskini:   {title:'Kemaskini Data', sub:'Urus rekod murid — Admin sahaja'},
  info:        {title:'Info Sistem', sub:'Dokumentasi & memori projek'},
};

$$('.nav-item, .bn-item').forEach(el=>{
  el.addEventListener('click', ()=> navigate(el.dataset.page));
});

function navigate(page){
  state.page = page;
  $$('.nav-item').forEach(el=> el.classList.toggle('active', el.dataset.page===page));
  $$('.bn-item').forEach(el=> el.classList.toggle('active', el.dataset.page===page));
  $('#topbarTitle').innerHTML = `${PAGE_META[page].title}<small>${PAGE_META[page].sub}</small>`;
  render(page);
  closeSidebar();
  $('#mainContent').scrollTop = 0;
  window.scrollTo(0,0);
}

function render(page){
  destroyCharts();
  const main = $('#mainContent');
  const renderers = {
    dashboard: renderDashboard,
    database: renderDatabase,
    murid: renderMurid,
    dokumen: renderDokumen,
    embpk: renderEMBPK,
    guru: renderGuru,
    backup: renderBackup,
    laporan: renderLaporan,
    kemaskini: renderKemaskini,
    info: renderInfo,
  };
  try{
    main.innerHTML = renderers[page] ? renderers[page]() : '';
  }catch(err){
    if(window.showAppError) window.showAppError('Ralat halaman "' + page + '": ' + err.message);
    if(page !== 'dashboard'){
      try{ main.innerHTML = renderDashboard(); toast('Halaman bermasalah — kembali ke Dashboard'); }catch(e2){ main.innerHTML = ''; }
    }
  }
  afterRender(page);
}

// ---------- CHART LIFECYCLE (prevents orphaned Chart.js instances erroring after page navigation) ----------
let activeCharts = [];
function destroyCharts(){
  activeCharts.forEach(c=>{ try{ c.destroy(); }catch(e){} });
  activeCharts = [];
}

// ---------- MODAL ----------
function openModal(html){
  $('#modalBody').innerHTML = `<div class="modal-drag"></div>${html}`;
  $('#modalOverlay').classList.add('show');
  document.body.classList.add('modal-locked');
  bindModalSwipe();
}
function closeModal(){
  $('#modalOverlay').classList.remove('show');
  document.body.classList.remove('modal-locked');
}
$('#modalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='modalOverlay') closeModal(); });

function bindModalSwipe(){
  const modal = $('#modalBody');
  const handle = $('.modal-drag', modal);
  if(!handle) return;
  let startY = 0, currentY = 0, dragging = false;
  const onStart = (e)=>{ dragging = true; startY = (e.touches?e.touches[0].clientY:e.clientY); modal.style.transition='none'; };
  const onMove = (e)=>{
    if(!dragging) return;
    currentY = (e.touches?e.touches[0].clientY:e.clientY) - startY;
    if(currentY > 0) modal.style.transform = `translateY(${currentY}px)`;
  };
  const onEnd = ()=>{
    if(!dragging) return;
    dragging = false;
    modal.style.transition = '';
    if(currentY > 100){ closeModal(); }
    modal.style.transform = '';
    currentY = 0;
  };
  handle.addEventListener('touchstart', onStart, {passive:true});
  handle.addEventListener('touchmove', onMove, {passive:true});
  handle.addEventListener('touchend', onEnd);
  handle.addEventListener('mousedown', onStart);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onEnd);
}

// ---------- FAB ----------
$('#fabAdd').addEventListener('click', ()=>{
  if(state.isAdminUser && (state.page === 'murid' || state.page === 'kemaskini')){
    openMuridForm();
  } else if(state.page === 'murid'){
    toast('Hanya Admin boleh menambah murid');
  } else {
    toast('Tambah rekod baharu');
  }
});

// ---------- CARIAN PINTAR GLOBAL ----------
$('#globalSearchBtn').addEventListener('click', openGlobalSearch);

function openGlobalSearch(){
  openModal(`
    <button class="modal-close" onclick="closeModal()"><i class="bi bi-x-lg"></i></button>
    <div style="padding:22px 18px 6px"><h3 style="margin:0 0 2px">Carian Pintar</h3><p style="margin:0;font-size:12px;color:var(--text-dim)">Cari murid, guru, atau halaman</p></div>
    <div style="padding:12px 18px 24px">
      <div class="search-box" style="margin-bottom:14px"><i class="bi bi-search"></i><input type="text" id="gsInput" placeholder="Taip untuk cari..." autocomplete="off"></div>
      <div id="gsResults"><div class="empty-state" style="padding:20px"><i class="bi bi-search"></i>Mula taip untuk melihat hasil</div></div>
    </div>
  `);
  const inp = $('#gsInput');
  inp.addEventListener('input', paintGS);
  setTimeout(()=>inp.focus(), 150);
}

function paintGS(){
  const q = ($('#gsInput')?.value || '').trim().toLowerCase();
  const out = $('#gsResults');
  if(!out) return;
  if(q.length < 2){
    out.innerHTML = '<div class="empty-state" style="padding:20px"><i class="bi bi-search"></i>Taip sekurang-kurangnya 2 huruf</div>';
    return;
  }
  const murid = STUDENTS.filter(s => s.nama.toLowerCase().includes(q) || s.kelas.toLowerCase().includes(q) || s.kategori.toLowerCase().includes(q)).slice(0, 8);
  const guru = TEACHERS.filter(t => t.nama.toLowerCase().includes(q) || t.login.toLowerCase().includes(q)).slice(0, 5);
  const pages = Object.entries(PAGE_META).filter(([k,v]) => v.title.toLowerCase().includes(q)).slice(0, 4);

  let html = '';
  if(murid.length){
    html += '<div style="font-size:11px;font-weight:700;color:var(--text-dim);text-transform:uppercase;letter-spacing:.05em;margin:8px 0 6px">Murid</div>';
    html += murid.map(s => `<div class="student-row" style="margin-bottom:6px" onclick="gsOpenStudent(${s.id})"><div class="s-avatar">${initials(s.nama)}</div><div class="s-info"><div class="s-name">${s.nama}</div><div class="s-meta">${s.kelas} · ${s.kategori}</div></div></div>`).join('');
  }
  if(guru.length){
    html += '<div style="font-size:11px;font-weight:700;color:var(--text-dim);text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px">Guru & Staf</div>';
    html += guru.map(t => `<div class="student-row" style="margin-bottom:6px" onclick="gsGoPage('guru')"><div class="s-avatar">${initials(t.nama)}</div><div class="s-info"><div class="s-name">${t.nama}</div><div class="s-meta">${t.jawatan}</div></div></div>`).join('');
  }
  if(pages.length){
    html += '<div style="font-size:11px;font-weight:700;color:var(--text-dim);text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px">Halaman</div>';
    html += pages.map(([k,v]) => `<div class="student-row" style="margin-bottom:6px" onclick="gsGoPage('${k}')"><div class="s-avatar" style="background:linear-gradient(135deg,var(--blue-400),var(--blue-700))"><i class="bi bi-arrow-right"></i></div><div class="s-info"><div class="s-name">${v.title}</div><div class="s-meta">${v.sub}</div></div></div>`).join('');
  }
  out.innerHTML = html || '<div class="empty-state" style="padding:20px"><i class="bi bi-emoji-neutral"></i>Tiada hasil untuk "' + q + '"</div>';
}

function gsOpenStudent(id){ closeModal(); setTimeout(()=>openProfile(id), 120); }
function gsGoPage(page){ closeModal(); navigate(page); }

// ---------- LOG AKTIVITI & MAKLUMAN ----------
function logActivity(text){
  state.activityLog.unshift({ time: new Date().toLocaleString('ms-MY', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}), text, by: state.userName });
  state.activityLog = state.activityLog.slice(0, 50);
  persistState();
}

function draftEmbpkEmail(){
  const lines = state.activityLog.slice(0, 10).map(e => `- ${e.time} (${e.by}): ${e.text}`).join('\n');
  const subject = encodeURIComponent('Makluman Kemaskini EMBPK — SMART PPKI DEMIT 2');
  const body = encodeURIComponent('Assalamualaikum / Salam sejahtera,\n\nBerikut kemaskini terkini status EMBPK:\n\n' + lines + '\n\nDijana automatik oleh SMART PPKI DEMIT 2');
  location.href = 'mailto:?subject=' + subject + '&body=' + body;
}
/* ========================================================
   PAGE: DASHBOARD
   ======================================================== */
function agg(field){
  const m = {};
  STUDENTS.forEach(s=>{ m[s[field]] = (m[s[field]]||0)+1; });
  return m;
}

function renderDashboard(){
  const total = STUDENTS.length;
  const kelas = agg('kelas');
  const jantina = agg('jantina');
  const kaum = agg('kaum');
  const agama = agg('agama');
  const kategori = agg('kategori');
  const lelaki = jantina['Lelaki']||0, perempuan = jantina['Perempuan']||0;
  const kelasCount = Object.keys(kelas).length;
  const kategoriTertinggi = Object.entries(kategori).sort((a,b)=>b[1]-a[1])[0] || ['-', 0];

  return `
  <div class="page active">
    <div class="page-head"><h2>Selamat kembali, ${state.userName.split(' ')[0]}</h2><p>Ringkasan sistem PPKI SK Demit 2 — kemas kini terkini</p></div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--blue-100);color:var(--blue-700)"><i class="bi bi-mortarboard-fill"></i></div></div>
        <div class="kpi-value">${total}</div><div class="kpi-label">Jumlah Murid</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--green-100);color:var(--green)"><i class="bi bi-journal-check"></i></div></div>
        <div class="kpi-value">${total}</div><div class="kpi-label">RPI Berdaftar</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--amber-100);color:#946515"><i class="bi bi-door-open-fill"></i></div></div>
        <div class="kpi-value">${kelasCount}</div><div class="kpi-label">Jumlah Kelas</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--red-100);color:var(--red)"><i class="bi bi-people-fill"></i></div></div>
        <div class="kpi-value">${TEACHERS.length}</div><div class="kpi-label">Guru PPKI</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--blue-100);color:var(--blue-700)"><i class="bi bi-gender-male"></i></div></div>
        <div class="kpi-value">${lelaki}</div><div class="kpi-label">Murid Lelaki</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--red-100);color:var(--red)"><i class="bi bi-gender-female"></i></div></div>
        <div class="kpi-value">${perempuan}</div><div class="kpi-label">Murid Perempuan</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><div class="kpi-icon" style="background:var(--amber-100);color:#946515"><i class="bi bi-clipboard-data-fill"></i></div></div>
        <div class="kpi-value" style="font-size:15px;line-height:1.3">${kategoriTertinggi[0]}</div><div class="kpi-label">Kategori Tertinggi (${kategoriTertinggi[1]})</div>
      </div>
    </div>

    <div class="chart-grid">
      <div class="card"><div class="card-head"><h3>Murid Mengikut Kelas</h3></div><div class="chart-wrap"><canvas id="chKelas"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Jantina</h3></div><div class="chart-wrap"><canvas id="chJantina"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Kategori Ketidakupayaan</h3></div><div class="chart-wrap"><canvas id="chKategori"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Kaum</h3></div><div class="chart-wrap"><canvas id="chKaum"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Agama</h3></div><div class="chart-wrap"><canvas id="chAgama"></canvas></div></div>
    </div>

    <div class="card">
      <div class="card-head"><h3>Aktiviti Terkini</h3>${state.activityLog.length ? '<button class="p-btn" style="background:var(--blue-100);color:var(--blue-700);border:none;font-size:11px" onclick="draftEmbpkEmail()"><i class="bi bi-envelope"></i> Draf Makluman</button>' : ''}</div>
      ${state.activityLog.length
        ? state.activityLog.slice(0, 5).map(e => `<div class="info-row"><span class="k">${e.time}</span><span class="v" style="text-align:right;font-weight:600">${e.text}</span></div>`).join('')
        : '<div class="empty-state" style="padding:16px"><i class="bi bi-clock-history"></i>Belum ada aktiviti direkodkan</div>'}
    </div>

    <div class="card">
      <div class="card-head"><h3>Kapasiti Kelas</h3></div>
      <table class="login-table">
        <thead><tr><th>Kelas</th><th>Guru Kelas</th><th>Bil. Murid</th></tr></thead>
        <tbody>
          ${Object.entries(kelas).map(([k,v])=>{
            const guru = (STUDENTS.find(s=>s.kelas===k)||{}).guruKelas || '-';
            return `<tr><td>${k}</td><td>${guru}</td><td>${v}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

function drawCharts(){
  if(typeof Chart === 'undefined'){
    document.querySelectorAll('.chart-wrap').forEach(w=>{
      w.innerHTML = '<div class="empty-state" style="padding:24px"><i class="bi bi-bar-chart"></i>Carta tidak dapat dimuatkan.</div>';
    });
    return;
  }
  const isDark = state.theme === 'dark';
  const gridColor = isDark ? '#1D2E48' : '#E1E7F0';
  const textColor = isDark ? '#93A5C2' : '#5B6B84';
  Chart.defaults.color = textColor;
  Chart.defaults.font.family = 'Inter';
  const palette = ['#1565C0','#4C8DDA','#2E7D32','#E8A33D','#D64550','#8E44AD','#00897B'];

  const mk = (id, type, labels, data, opts={}) => {
    const el = document.getElementById(id);
    if(!el) return;
    const chart = new Chart(el, {
      type,
      data:{ labels, datasets:[{ data, backgroundColor:palette, borderWidth:type==='line'?2:0, borderColor:palette[0], borderRadius: type==='bar'?6:0, tension:.35, fill:type==='line' }]},
      options:{
        responsive:true, maintainAspectRatio:false,
        plugins:{ legend:{ display: type!=='bar', position:'bottom', labels:{boxWidth:10,padding:12,font:{size:11}} } },
        scales: type==='bar' || type==='line' ? {
          x:{ grid:{display:false}, ticks:{font:{size:10}} },
          y:{ grid:{color:gridColor}, beginAtZero:true, ticks:{font:{size:10}, precision:0} }
        } : {},
        ...opts
      }
    });
    activeCharts.push(chart);
  };

  const kelas = agg('kelas'), jantina = agg('jantina'), kategori = agg('kategori'), kaum = agg('kaum'), agama = agg('agama');
  mk('chKelas','bar', Object.keys(kelas), Object.values(kelas));
  mk('chJantina','doughnut', Object.keys(jantina), Object.values(jantina));
  mk('chKategori','bar', Object.keys(kategori).map(k=>k.length>14?k.slice(0,14)+'…':k), Object.values(kategori));
  mk('chKaum','doughnut', Object.keys(kaum), Object.values(kaum));
  mk('chAgama','doughnut', Object.keys(agama), Object.values(agama));
}

/* ========================================================
   PAGE: DATABASE
   ======================================================== */
function renderDatabase(){
  const tables = [
    {name:'Murid', icon:'bi-mortarboard-fill', count:STUDENTS.length, desc:'Rekod peribadi & akademik setiap murid PPKI'},
    {name:'Kelas', icon:'bi-door-open-fill', count:new Set(STUDENTS.map(s=>s.kelas)).size, desc:'Struktur kelas & guru kelas'},
    {name:'Ketidakupayaan', icon:'bi-clipboard2-pulse-fill', count:new Set(STUDENTS.map(s=>s.kategori)).size, desc:'Kategori & subkategori ketidakupayaan'},
    {name:'Penjaga', icon:'bi-people-fill', count:STUDENTS.length, desc:'Maklumat ibu bapa / penjaga murid'},
    {name:'Kesihatan', icon:'bi-heart-pulse-fill', count:STUDENTS.length, desc:'Rekod kesihatan & ubatan berkaitan'},
    {name:'Kehadiran', icon:'bi-calendar2-check-fill', count:'Harian', desc:'Log kehadiran harian setiap murid'},
    {name:'RPI', icon:'bi-journal-check', count:STUDENTS.length, desc:'Rancangan Pendidikan Individu'},
    {name:'Pentaksiran', icon:'bi-clipboard-data-fill', count:STUDENTS.length, desc:'PBD, Tahap Penguasaan, Alternatif'},
    {name:'EMBPK', icon:'bi-cash-coin', count:STUDENTS.length, desc:'Elaun Murid Berkeperluan Khas'},
    {name:'Dokumen', icon:'bi-folder-fill', count:STUDENTS.length*8, desc:'Kad OKU, MyKid, Sijil Lahir & lain-lain'},
  ];
  return `
  <div class="page active">
    <div class="page-head"><h2>Struktur Database</h2><p>10 jadual relational — asas sistem SMART PPKI</p></div>
    <div class="student-list">
      ${tables.map(t=>`
        <div class="student-row" style="cursor:default">
          <div class="s-avatar" style="background:linear-gradient(135deg,var(--blue-400),var(--blue-700))"><i class="bi ${t.icon}"></i></div>
          <div class="s-info"><div class="s-name">${t.name}</div><div class="s-meta">${t.desc}</div></div>
          <div class="s-badge badge-blue">${t.count}</div>
        </div>`).join('')}
    </div>
  </div>`;
}
/* ========================================================
   PAGE: MURID (list)
   ======================================================== */
let muridFilter = { search:'', kelas:'', kategori:'' };

function renderMurid(){
  const kelasList = [...new Set(STUDENTS.map(s=>s.kelas))].sort();
  const kategoriList = [...new Set(STUDENTS.map(s=>s.kategori))].sort();

  return `
  <div class="page active">
    <div class="page-head"><h2>Senarai Murid</h2><p>${STUDENTS.length} murid berdaftar dalam sistem PPKI</p></div>
    <div class="toolbar">
      <div class="search-box"><i class="bi bi-search"></i><input type="text" id="muridSearch" placeholder="Cari nama murid..."></div>
      <select class="select-filter" id="muridKelasFilter">
        <option value="">Semua Kelas</option>
        ${kelasList.map(k=>`<option value="${k}">${k}</option>`).join('')}
      </select>
      <select class="select-filter" id="muridKategoriFilter">
        <option value="">Semua Kategori</option>
        ${kategoriList.map(k=>`<option value="${k}">${k}</option>`).join('')}
      </select>
    </div>
    <div class="student-list" id="muridList"></div>
  </div>`;
}

function paintMuridList(){
  const list = $('#muridList');
  if(!list) return;
  const f = muridFilter;
  const filtered = STUDENTS.filter(s=>
    (!f.search || s.nama.toLowerCase().includes(f.search.toLowerCase())) &&
    (!f.kelas || s.kelas === f.kelas) &&
    (!f.kategori || s.kategori === f.kategori)
  );
  if(filtered.length === 0){
    list.innerHTML = `<div class="empty-state"><i class="bi bi-search"></i>Tiada murid dijumpai</div>`;
    return;
  }
  list.innerHTML = filtered.map(s=>`
    <div class="student-row" data-id="${s.id}">
      <div class="s-avatar">${initials(s.nama)}</div>
      <div class="s-info">
        <div class="s-name">${s.nama}</div>
        <div class="s-meta">${s.kelas} · ${s.jantina} · ${s.umur} tahun</div>
      </div>
      <div class="s-badge badge-blue">${s.kategori.length>16? s.kategori.slice(0,16)+'…' : s.kategori}</div>
    </div>`).join('');
  $$('.student-row', list).forEach(row=>{
    row.addEventListener('click', ()=> openProfile(+row.dataset.id));
  });
}

function bindMuridFilters(){
  const search = $('#muridSearch'), kelasF = $('#muridKelasFilter'), katF = $('#muridKategoriFilter');
  if(!search) return;
  search.addEventListener('input', ()=>{ muridFilter.search = search.value; paintMuridList(); });
  kelasF.addEventListener('change', ()=>{ muridFilter.kelas = kelasF.value; paintMuridList(); });
  katF.addEventListener('change', ()=>{ muridFilter.kategori = katF.value; paintMuridList(); });
  paintMuridList();
}

/* ========================================================
   STUDENT PROFILE MODAL
   ======================================================== */
function openProfile(id){
  const s = STUDENTS.find(x=>x.id===id);
  if(!s) return;
  const icDisplay = state.canEdit ? s.ic : s.icMasked;

  const html = `
    <button class="modal-close" onclick="closeModal()"><i class="bi bi-x-lg"></i></button>
    <div class="profile-hero">
      <div class="p-avatar">${initials(s.nama)}</div>
      <div class="p-name">${s.nama}</div>
      <div class="p-sub">${s.kelas} · ${s.kategori}</div>
      <div class="p-actions">
        <button class="p-btn" onclick="window.print()"><i class="bi bi-printer"></i> Cetak</button>
        <button class="p-btn" onclick="toast('Menjana QR Code murid...')"><i class="bi bi-qr-code"></i> QR</button>
        ${state.canEdit ? `<button class="p-btn" onclick="toast('Borang edit murid (demo)')"><i class="bi bi-pencil"></i> Edit</button>` : ''}
      </div>
    </div>
    <div class="p-body">
      ${accordion('Maklumat Peribadi','bi-person-vcard-fill', `
        <div class="info-row"><span class="k">Nama Penuh</span><span class="v">${s.nama}</span></div>
        <div class="info-row"><span class="k">No. Pengenalan</span><span class="v">${icDisplay}</span></div>
        <div class="info-row"><span class="k">Tarikh Lahir</span><span class="v">${s.tarikhLahir}</span></div>
        <div class="info-row"><span class="k">Umur</span><span class="v">${s.umur} tahun</span></div>
        <div class="info-row"><span class="k">Jantina</span><span class="v">${s.jantina}</span></div>
        <div class="info-row"><span class="k">Kaum</span><span class="v">${s.kaum}</span></div>
        <div class="info-row"><span class="k">Agama</span><span class="v">${s.agama}</span></div>
      `, true)}
      ${accordion('Kelas & Ketidakupayaan','bi-clipboard2-pulse-fill', `
        <div class="info-row"><span class="k">Kelas</span><span class="v">${s.kelas}</span></div>
        <div class="info-row"><span class="k">Guru Kelas</span><span class="v">${s.guruKelas}</span></div>
        <div class="info-row"><span class="k">Subkategori</span><span class="v">${s.kategori}</span></div>
        <div class="info-row"><span class="k">Status PPKI</span><span class="v">${s.status === 'Ya' ? '<span class="s-badge badge-green">Aktif</span>' : s.status}</span></div>
      `)}
      ${accordion('EMBPK','bi-cash-coin', `<div class="empty-state" style="padding:16px"><i class="bi bi-cash"></i>Rekod EMBPK belum dikemaskini.</div>`)}
      ${accordion('Dokumen','bi-folder-fill', `<div class="doc-grid" style="margin-top:2px">${DOC_TYPES.slice(0,4).map(d=>`<div class="doc-card"><i class="bi ${d.icon}"></i><div class="dname">${d.name}</div><span class="doc-status badge-amber" style="background:var(--amber-100);color:#946515">Belum Muat Naik</span></div>`).join('')}</div>`)}
    </div>
  `;
  openModal(html);
}

function accordion(title, icon, body, open=false){
  return `
    <div class="accordion-item ${open?'open':''}">
      <div class="accordion-head" onclick="this.parentElement.classList.toggle('open')">
        <i class="bi ${icon}"></i>${title}<i class="bi bi-chevron-down"></i>
      </div>
      <div class="accordion-body">${body}</div>
    </div>`;
}
/* ========================================================
   SHARED: DOCUMENT TYPES
   ======================================================== */
const DOC_TYPES = [
  {name:'Kad OKU', icon:'bi-person-badge-fill'},
  {name:'MyKid', icon:'bi-credit-card-2-front-fill'},
  {name:'Sijil Lahir', icon:'bi-file-earmark-text-fill'},
  {name:'RPI', icon:'bi-journal-check'},
  {name:'Laporan Perubatan', icon:'bi-file-medical-fill'},
  {name:'Surat Hospital', icon:'bi-hospital-fill'},
  {name:'Pentaksiran', icon:'bi-clipboard-data-fill'},
  {name:'Gambar', icon:'bi-image-fill'},
];

/* ========================================================
   PAGE: DOKUMEN
   ======================================================== */
function renderDokumen(){
  return `
  <div class="page active">
    <div class="page-head"><h2>Dokumen Murid</h2><p>Pilih murid untuk urus dokumen — disimpan ke Google Drive</p></div>
    <div class="toolbar">
      <div class="search-box"><i class="bi bi-search"></i><input type="text" id="dokSearch" placeholder="Cari nama murid..."></div>
    </div>
    <div class="student-list" id="dokList"></div>
  </div>`;
}
function paintDokList(){
  const list = $('#dokList');
  if(!list) return;
  const q = ($('#dokSearch')?.value || '').toLowerCase();
  const filtered = STUDENTS.filter(s=>s.nama.toLowerCase().includes(q));
  list.innerHTML = filtered.map(s=>{
    const n = Object.values(state.dokumen[s.id] || {}).filter(Boolean).length;
    const cls = n === DOC_TYPES.length ? 'badge-green' : (n > 0 ? 'badge-blue' : 'badge-amber');
    return `
    <div class="student-row" data-id="${s.id}">
      <div class="s-avatar">${initials(s.nama)}</div>
      <div class="s-info"><div class="s-name">${s.nama}</div><div class="s-meta">${s.kelas}</div></div>
      <div class="s-badge ${cls}">${n}/${DOC_TYPES.length} fail</div>
    </div>`;
  }).join('');
  $$('.student-row', list).forEach(row=>{
    row.addEventListener('click', ()=> openDocModal(+row.dataset.id));
  });
}
function openDocModal(id){
  const s = STUDENTS.find(x=>x.id===id);
  const docs = state.dokumen[id] || {};
  const canMark = state.isAdminUser;
  const html = `
    <button class="modal-close" onclick="closeModal()"><i class="bi bi-x-lg"></i></button>
    <div style="padding:22px 18px 6px"><h3 style="margin:0 0 2px">${s.nama}</h3><p style="margin:0;font-size:12px;color:var(--text-dim)">${s.kelas} · Senarai Semak Dokumen${canMark ? ' — tekan untuk tandakan' : ''}</p></div>
    <div style="padding:16px 18px 24px">
      <div class="doc-grid">
        ${DOC_TYPES.map((d, i)=>{
          const done = !!docs[i];
          const badge = done
            ? '<span class="doc-status badge-green">Lengkap ✓</span>'
            : '<span class="doc-status badge-amber" style="background:var(--amber-100);color:#946515">Belum Lengkap</span>';
          return `
          <div class="doc-card" ${canMark ? `style="cursor:pointer" onclick="toggleDoc(${id},${i})"` : ''}>
            <i class="bi ${d.icon}"></i>
            <div class="dname">${d.name}</div>
            ${badge}
          </div>`;
        }).join('')}
      </div>
    </div>`;
  openModal(html);
}
function toggleDoc(id, idx){
  if(!state.isAdminUser) return;
  if(!state.dokumen[id]) state.dokumen[id] = {};
  state.dokumen[id][idx] = !state.dokumen[id][idx];
  const s = STUDENTS.find(x=>x.id===id);
  const d = DOC_TYPES[idx];
  if(s && d) logActivity(`${s.nama}: Dokumen "${d.name}" → ${state.dokumen[id][idx] ? 'Lengkap' : 'Belum Lengkap'}`);
  persistState();
  openDocModal(id);
}

/* ========================================================
   PAGE: EMBPK
   ======================================================== */
const EMBPK_STATUSES = [
  {key:'belum', label:'Belum Dimohon', badge:'badge-amber', style:'background:var(--amber-100);color:#946515'},
  {key:'proses', label:'Dalam Proses', badge:'badge-blue', style:''},
  {key:'lulus', label:'Diluluskan', badge:'badge-green', style:''},
  {key:'tolak', label:'Ditolak', badge:'badge-red', style:''},
];
function embpkStatusOf(id){
  const key = state.embpk[id] || 'belum';
  return EMBPK_STATUSES.find(s=>s.key===key);
}
function renderEMBPK(){
  return `
  <div class="page active">
    <div class="page-head"><h2>EMBPK</h2><p>Elaun Murid Berkeperluan Khas — status permohonan${state.isAdminUser ? ' (tekan status untuk kemas kini)' : ''}</p></div>
    <div class="card">
      <table class="login-table">
        <thead><tr><th>Nama Murid</th><th>Kelas</th><th>Status</th></tr></thead>
        <tbody>
          ${STUDENTS.map(s=>{
            const st = embpkStatusOf(s.id);
            const cell = state.isAdminUser
              ? `<span class="s-badge ${st.badge}" style="${st.style};cursor:pointer" onclick="openEmbpkEditor(${s.id})">${st.label} <i class="bi bi-pencil-fill" style="font-size:9px;margin-left:3px"></i></span>`
              : `<span class="s-badge ${st.badge}" style="${st.style}">${st.label}</span>`;
            return `<tr><td>${s.nama}</td><td>${s.kelas}</td><td>${cell}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}
function openEmbpkEditor(id){
  const s = STUDENTS.find(x=>x.id===id);
  const current = state.embpk[id] || 'belum';
  const html = `
    <button class="modal-close" onclick="closeModal()"><i class="bi bi-x-lg"></i></button>
    <div style="padding:22px 18px 6px"><h3 style="margin:0 0 2px">${s.nama}</h3><p style="margin:0;font-size:12px;color:var(--text-dim)">Kemas kini status EMBPK</p></div>
    <div style="padding:16px 18px 24px">
      ${EMBPK_STATUSES.map(st=>`
        <div class="student-row" style="margin-bottom:8px;${st.key===current?'border-color:var(--blue-600);border-width:2px':''}" onclick="setEmbpkStatus(${id},'${st.key}')">
          <div class="s-info"><div class="s-name">${st.label}</div></div>
          ${st.key===current ? '<div class="s-badge badge-blue"><i class="bi bi-check-lg"></i> Semasa</div>' : ''}
        </div>`).join('')}
    </div>`;
  openModal(html);
}
function setEmbpkStatus(id, key){
  state.embpk[id] = key;
  const s = STUDENTS.find(x=>x.id===id);
  const st = EMBPK_STATUSES.find(x=>x.key===key);
  if(s && st) logActivity(`${s.nama}: EMBPK → ${st.label}`);
  persistState();
  syncEmbpkToCloud();
  closeModal();
  render('embpk');
  toast('Status EMBPK dikemas kini');
}

/* ========================================================
   PAGE: GURU & STAF
   ======================================================== */
function renderGuru(){
  return `
  <div class="page active">
    <div class="page-head"><h2>Guru & Staf PPKI</h2><p>${TEACHERS.length} guru berdaftar · 4 PPM</p></div>
    <div class="student-list">
      ${TEACHERS.map(t=>`
        <div class="student-row" style="cursor:default">
          <div class="s-avatar">${initials(t.nama)}</div>
          <div class="s-info"><div class="s-name">${t.nama}</div><div class="s-meta">${t.kelas!=='-' ? 'Guru Kelas '+t.kelas : t.jawatan}</div></div>
          <div class="s-badge ${t.jawatan==='PKPK'?'badge-amber':'badge-blue'}" ${t.jawatan==='PKPK'?'style="background:var(--amber-100);color:#946515"':''}>${t.jawatan}</div>
        </div>`).join('')}
    </div>
  </div>`;
}

/* ========================================================
   PAGE: BACKUP
   ======================================================== */
function renderBackup(){
  const now = new Date().toLocaleString('ms-MY');
  return `
  <div class="page active">
    <div class="page-head"><h2>Backup Data</h2><p>Sandaran data sistem SMART PPKI</p></div>
    <div class="card">
      <div class="card-head"><h3>Sandaran Terakhir</h3></div>
      <div class="info-row"><span class="k">Tarikh</span><span class="v">${now}</span></div>
      <div class="info-row"><span class="k">Jumlah Rekod</span><span class="v">${STUDENTS.length} murid</span></div>
      <div class="info-row"><span class="k">Lokasi</span><span class="v">Google Drive</span></div>
      <div style="margin-top:14px"><button class="p-btn" style="background:var(--blue-600);color:#fff;border:none;width:100%;justify-content:center;padding:11px" onclick="toast('Backup dimulakan (demo)')"><i class="bi bi-cloud-arrow-up-fill"></i> Buat Backup Sekarang</button></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Backup Data Peranti</h3></div>
      <p style="margin:0 0 10px;font-size:12px;color:var(--text-dim);line-height:1.6">Status EMBPK, senarai semak dokumen & log aktiviti disimpan dalam peranti ini sahaja. Eksport fail sandaran sebelum tukar telefon/komputer, kemudian import semula di peranti baharu.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="p-btn" style="background:var(--blue-600);color:#fff;border:none" onclick="exportBackupJSON()"><i class="bi bi-download"></i> Eksport Sandaran</button>
        <button class="p-btn" style="background:var(--blue-100);color:var(--blue-700);border:none" onclick="$('#importFile').click()"><i class="bi bi-upload"></i> Import Sandaran</button>
        <input type="file" id="importFile" accept=".json" style="display:none" onchange="importBackupJSON(event)">
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Muat Turun Data</h3></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="p-btn" style="background:var(--green-100);color:var(--green);border:none" onclick="exportCSV()"><i class="bi bi-filetype-csv"></i> Excel/CSV</button>
      </div>
    </div>
  </div>`;
}
function exportBackupJSON(){
  const data = { versi: 2, tarikh: new Date().toISOString(), embpk: state.embpk, dokumen: state.dokumen, murid: state.muridEdits, log: state.activityLog };
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'sandaran_smart_ppki_' + new Date().toISOString().slice(0,10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  toast('Sandaran dieksport');
}
function importBackupJSON(ev){
  const file = ev.target.files && ev.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    try{
      const data = JSON.parse(reader.result);
      if(!data || typeof data !== 'object' || (!data.embpk && !data.dokumen)) throw new Error('format');
      const clean = sanitizeBackup(data);
      state.embpk = clean.embpk;
      state.dokumen = clean.dokumen;
      if(clean.murid) state.muridEdits = clean.murid;
      if(clean.log.length) state.activityLog = clean.log;
      applyMuridData();
      persistState();
      syncEmbpkToCloud();
      render('backup');
      toast('Sandaran berjaya diimport');
    }catch(e){
      toast('Fail sandaran tidak sah');
    }
  };
  reader.readAsText(file);
}
function sanitizeBackup(data){
  const VALID = ['belum','proses','lulus','tolak'];
  const NUMKEY = /^\d+$/;
  const out = {embpk:{}, dokumen:{}, murid:null, log:[]};
  if(data.embpk && typeof data.embpk === 'object'){
    for(const id in data.embpk){ if(NUMKEY.test(id) && VALID.includes(data.embpk[id])) out.embpk[id] = data.embpk[id]; }
  }
  if(data.dokumen && typeof data.dokumen === 'object'){
    for(const id in data.dokumen){
      if(!NUMKEY.test(id)) continue;
      const docs = data.dokumen[id];
      if(docs && typeof docs === 'object'){
        out.dokumen[id] = {};
        for(const k in docs){ if(NUMKEY.test(k)) out.dokumen[id][k] = !!docs[k]; }
      }
    }
  }
  if(data.murid && typeof data.murid === 'object'){
    const MFIELDS = ['nama','kelas','jantina','umur','kategori','status','icMasked','tarikhLahir','guruKelas','kaum','agama','id'];
    const cleanRec = (r) => {
      const o = {};
      for(const k of MFIELDS){ if(k in r) o[k] = (k==='id'||k==='umur') ? r[k] : cleanText(r[k]); }
      return o;
    };
    const m = {edits:{}, adds:[], dels:[]};
    if(data.murid.edits && typeof data.murid.edits === 'object'){
      for(const id in data.murid.edits){
        if(!NUMKEY.test(id)) continue;
        const r = data.murid.edits[id];
        if(r && typeof r === 'object') m.edits[id] = cleanRec(r);
      }
    }
    if(Array.isArray(data.murid.adds)){
      m.adds = data.murid.adds
        .filter(r => r && typeof r === 'object' && typeof r.id === 'number' && typeof r.nama === 'string')
        .slice(0, 500)
        .map(cleanRec);
    }
    if(Array.isArray(data.murid.dels)){
      m.dels = data.murid.dels.filter(x => typeof x === 'number').slice(0, 1000);
    }
    out.murid = m;
  }
  if(Array.isArray(data.log)){
    out.log = data.log
      .filter(e => e && typeof e.text === 'string')
      .slice(0, 50)
      .map(e => ({ time: cleanText(e.time, 40), text: cleanText(e.text, 200), by: cleanText(e.by, 60) }));
  }
  return out;
}
function exportCSV(){
  const headers = ['Nama','No. Pengenalan','Umur','Tarikh Lahir','Kelas','Guru Kelas','Jantina','Kaum','Agama','Kategori','Status'];
  const rows = STUDENTS.map(s=>[s.nama,s.icMasked,s.umur,s.tarikhLahir,s.kelas,s.guruKelas,s.jantina,s.kaum,s.agama,s.kategori,s.status]);
  const csv = [headers, ...rows].map(r=>r.map(v=>`"${v}"`).join(',')).join('\n');
  const blob = new Blob(['\ufeff'+csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'data_murid_ppki_demit2.csv';
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV dimuat turun');
}

/* ========================================================
   PAGE: LAPORAN
   ======================================================== */
function renderLaporan(){
  const reports = [
    {key:'murid', name:'Laporan Keseluruhan Murid', icon:'bi-people-fill', desc:'Senarai penuh murid dengan maklumat asas'},
    {key:'kelas', name:'Laporan Mengikut Kelas', icon:'bi-door-open-fill', desc:'Pecahan murid bagi setiap kelas'},
    {key:'embpk', name:'Laporan EMBPK', icon:'bi-cash-coin', desc:'Status permohonan elaun setiap murid'},
    {key:'dokumen', name:'Laporan Senarai Semak Dokumen', icon:'bi-folder-fill', desc:'Kelengkapan dokumen setiap murid'},
    {key:'statistik', name:'Laporan Statistik Ketidakupayaan', icon:'bi-clipboard-data-fill', desc:'Analisis kategori ketidakupayaan'},
  ];
  return `
  <div class="page active">
    <div class="page-head"><h2>Jana Laporan</h2><p>Pilih laporan — buka paparan cetak (boleh simpan sebagai PDF)</p></div>
    <div class="student-list">
      ${reports.map(r=>`
        <div class="student-row" onclick="printLaporan('${r.key}')">
          <div class="s-avatar" style="background:linear-gradient(135deg,var(--blue-400),var(--blue-700))"><i class="bi ${r.icon}"></i></div>
          <div class="s-info"><div class="s-name">${r.name}</div><div class="s-meta">${r.desc}</div></div>
          <div class="s-badge badge-blue"><i class="bi bi-printer"></i></div>
        </div>`).join('')}
    </div>
  </div>`;
}

function printLaporan(key){
  const today = new Date().toLocaleDateString('ms-MY', {day:'numeric', month:'long', year:'numeric'});
  let title = '', body = '';
  const th = 'style="text-align:left;padding:6px 8px;border-bottom:2px solid #333;font-size:12px"';
  const td = 'style="padding:5px 8px;border-bottom:1px solid #ddd;font-size:11.5px"';

  if(key === 'murid'){
    title = 'Laporan Keseluruhan Murid';
    body = `<table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>#</th><th ${th}>Nama</th><th ${th}>Kelas</th><th ${th}>Jantina</th><th ${th}>Umur</th><th ${th}>Kategori</th></tr></thead><tbody>
      ${STUDENTS.map((s,i)=>`<tr><td ${td}>${i+1}</td><td ${td}>${s.nama}</td><td ${td}>${s.kelas}</td><td ${td}>${s.jantina}</td><td ${td}>${s.umur}</td><td ${td}>${s.kategori}</td></tr>`).join('')}
    </tbody></table>`;
  } else if(key === 'kelas'){
    title = 'Laporan Mengikut Kelas';
    const byKelas = {};
    STUDENTS.forEach(s=>{ (byKelas[s.kelas] = byKelas[s.kelas] || []).push(s); });
    body = Object.entries(byKelas).map(([k, list])=>`
      <h3 style="margin:16px 0 6px;font-size:14px">${k} — ${list[0].guruKelas} (${list.length} murid)</h3>
      <table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>#</th><th ${th}>Nama</th><th ${th}>Jantina</th><th ${th}>Kategori</th></tr></thead><tbody>
      ${list.map((s,i)=>`<tr><td ${td}>${i+1}</td><td ${td}>${s.nama}</td><td ${td}>${s.jantina}</td><td ${td}>${s.kategori}</td></tr>`).join('')}
      </tbody></table>`).join('');
  } else if(key === 'embpk'){
    title = 'Laporan Status EMBPK';
    body = `<table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>#</th><th ${th}>Nama</th><th ${th}>Kelas</th><th ${th}>Status EMBPK</th></tr></thead><tbody>
      ${STUDENTS.map((s,i)=>{ const st = embpkStatusOf(s.id); return `<tr><td ${td}>${i+1}</td><td ${td}>${s.nama}</td><td ${td}>${s.kelas}</td><td ${td}>${st.label}</td></tr>`; }).join('')}
    </tbody></table>`;
  } else if(key === 'dokumen'){
    title = 'Laporan Senarai Semak Dokumen';
    body = `<table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>#</th><th ${th}>Nama</th><th ${th}>Kelas</th><th ${th}>Dokumen Lengkap</th></tr></thead><tbody>
      ${STUDENTS.map((s,i)=>{ const n = Object.values(state.dokumen[s.id] || {}).filter(Boolean).length; return `<tr><td ${td}>${i+1}</td><td ${td}>${s.nama}</td><td ${td}>${s.kelas}</td><td ${td}>${n}/${DOC_TYPES.length}</td></tr>`; }).join('')}
    </tbody></table>`;
  } else if(key === 'statistik'){
    title = 'Laporan Statistik Ketidakupayaan';
    const agg = {};
    STUDENTS.forEach(s=>{ agg[s.kategori] = (agg[s.kategori] || 0) + 1; });
    body = `<table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>Kategori</th><th ${th}>Bilangan</th><th ${th}>Peratus</th></tr></thead><tbody>
      ${Object.entries(agg).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<tr><td ${td}>${k}</td><td ${td}>${n}</td><td ${td}>${Math.round(n/(STUDENTS.length||1)*100)}%</td></tr>`).join('')}
    </tbody></table>`;
  }

  const area = document.getElementById('printArea');
  area.innerHTML = `
    <div style="text-align:center;margin-bottom:14px">
      <h2 style="margin:0 0 2px;font-size:17px">SMART PPKI DEMIT 2</h2>
      <h3 style="margin:0 0 2px;font-size:14px">${title}</h3>
      <p style="margin:0;font-size:11px;color:#555">Dijana pada ${today}</p>
    </div>
    ${body}
    <p style="margin-top:16px;font-size:10px;color:#777">Dijana automatik oleh SMART PPKI DEMIT 2</p>`;
  document.body.classList.add('printing');
  window.print();
  setTimeout(()=>{ document.body.classList.remove('printing'); area.innerHTML=''; }, 500);
}

/* ========================================================
   PAGE: KEMASKINI DATA (Admin sahaja)
   ======================================================== */
function renderKemaskini(){
  if(!state.isAdminUser){
    return `
    <div class="page active">
      <div class="page-head"><h2>Kemaskini Data</h2><p>Akses terhad</p></div>
      <div class="card"><div class="empty-state" style="padding:24px"><i class="bi bi-shield-lock-fill"></i>Halaman ini untuk Admin sahaja.</div></div>
    </div>`;
  }
  const me = state.muridEdits;
  const nEdit = Object.keys(me.edits).length, nAdd = me.adds.length, nDel = me.dels.length;
  return `
  <div class="page active">
    <div class="page-head"><h2>Kemaskini Data</h2><p>Tambah, edit, atau padam rekod murid</p></div>

    <div class="card">
      <div class="card-head"><h3>Ringkasan Suntingan Peranti Ini</h3></div>
      <div class="info-row"><span class="k">Murid aktif</span><span class="v">${STUDENTS.length}</span></div>
      <div class="info-row"><span class="k">Rekod diedit</span><span class="v">${nEdit}</span></div>
      <div class="info-row"><span class="k">Murid ditambah</span><span class="v">${nAdd}</span></div>
      <div class="info-row"><span class="k">Murid dipadam</span><span class="v">${nDel}</span></div>
      ${(nEdit+nAdd+nDel) ? `<div style="margin-top:10px"><button class="p-btn" style="background:var(--amber-100);color:#946515;border:none" onclick="resetMuridEdits()"><i class="bi bi-arrow-counterclockwise"></i> Kembalikan Data Asal</button></div>` : ''}
    </div>

    <div class="card">
      <div class="card-head"><h3>Rekod Murid</h3><button class="p-btn" style="background:var(--blue-600);color:#fff;border:none" onclick="openMuridForm()"><i class="bi bi-plus-lg"></i> Tambah Murid</button></div>
      <div class="toolbar" style="margin:0 0 10px">
        <div class="search-box"><i class="bi bi-search"></i><input type="text" id="kmSearch" placeholder="Cari nama murid..."></div>
      </div>
      <div class="student-list" id="kmList"></div>
    </div>
  </div>`;
}

function paintKmList(){
  const list = $('#kmList');
  if(!list) return;
  const q = ($('#kmSearch')?.value || '').toLowerCase();
  const filtered = STUDENTS.filter(s=>s.nama.toLowerCase().includes(q));
  list.innerHTML = filtered.map(s=>`
    <div class="student-row">
      <div class="s-avatar">${initials(s.nama)}</div>
      <div class="s-info"><div class="s-name">${s.nama}</div><div class="s-meta">${s.kelas} · ${s.kategori}</div></div>
      <button class="p-btn" style="background:var(--blue-100);color:var(--blue-700);border:none;padding:8px 10px" onclick="openMuridForm(${s.id})"><i class="bi bi-pencil-fill"></i></button>
    </div>`).join('');
}

const KELAS_LIST = ['Ibnu Batutta','Ibnu Abbas','Ibnu Khaldun','Ibnu Arabi','Ibnu Qayyim'];
const KATEGORI_LIST = ['Autisme','Intelektual','Pembelajaran','ADHD','Sindrom Down','Fizikal','Pertuturan','Pendengaran','Penglihatan','Lain-lain'];

function openMuridForm(id){
  const isEdit = id !== undefined;
  const s = isEdit ? STUDENTS.find(x=>x.id===id) : {nama:'', umur:'', kelas:KELAS_LIST[0], jantina:'Lelaki', kategori:KATEGORI_LIST[0], status:'Ya'};
  if(isEdit && !s) return;
  const inputCss = 'width:100%;padding:11px 12px;border:1.5px solid var(--border);border-radius:10px;background:var(--bg);color:var(--text);font-family:inherit;font-size:13.5px';
  const labelCss = 'display:block;font-size:11.5px;font-weight:700;color:var(--text-dim);margin:12px 0 5px;text-transform:uppercase;letter-spacing:.04em';
  const sel = (name, list, cur) => `<select id="mf_${name}" style="${inputCss}">${list.map(v=>`<option ${v===cur?'selected':''}>${v}</option>`).join('')}</select>`;
  openModal(`
    <button class="modal-close" onclick="closeModal()"><i class="bi bi-x-lg"></i></button>
    <div style="padding:22px 18px 6px"><h3 style="margin:0 0 2px">${isEdit ? 'Edit Murid' : 'Tambah Murid Baharu'}</h3><p style="margin:0;font-size:12px;color:var(--text-dim)">${isEdit ? s.nama : 'Isi maklumat asas murid'}</p></div>
    <div style="padding:8px 18px 22px">
      <label style="${labelCss}">Nama Penuh</label>
      <input type="text" id="mf_nama" value="${(s.nama||'').replace(/"/g,'&quot;')}" style="${inputCss}" placeholder="Nama seperti dalam MyKid">
      <label style="${labelCss}">Kelas</label>
      ${sel('kelas', KELAS_LIST, s.kelas)}
      <label style="${labelCss}">Jantina</label>
      ${sel('jantina', ['Lelaki','Perempuan'], s.jantina)}
      <label style="${labelCss}">Umur</label>
      <input type="number" id="mf_umur" value="${s.umur || ''}" style="${inputCss}" step="0.1" min="4" max="20" placeholder="cth: 10.5">
      <label style="${labelCss}">Kategori Ketidakupayaan</label>
      ${sel('kategori', KATEGORI_LIST.includes(s.kategori) ? KATEGORI_LIST : [s.kategori].concat(KATEGORI_LIST), s.kategori)}
      <label style="${labelCss}">Status OKU</label>
      ${sel('status', ['Ya','Dalam Proses','Tidak'], s.status)}
      <div style="display:flex;gap:8px;margin-top:18px">
        <button class="p-btn" style="flex:1;background:var(--blue-600);color:#fff;border:none;justify-content:center;padding:12px" onclick="saveMurid(${isEdit ? id : 'undefined'})"><i class="bi bi-check-lg"></i> Simpan</button>
        ${isEdit ? `<button class="p-btn" style="background:#fee2e2;color:#b91c1c;border:none;padding:12px" onclick="deleteMurid(${id})"><i class="bi bi-trash-fill"></i></button>` : ''}
      </div>
    </div>
  `);
}

function saveMurid(id){
  const nama = ($('#mf_nama')?.value || '').trim();
  if(nama.length < 3){ toast('Sila isi nama penuh murid'); return; }
  const umurRaw = parseFloat($('#mf_umur')?.value);
  const rec = {
    nama: cleanText(nama),
    kelas: cleanText($('#mf_kelas').value),
    jantina: cleanText($('#mf_jantina').value),
    umur: isNaN(umurRaw) ? '' : umurRaw,
    kategori: cleanText($('#mf_kategori').value),
    status: cleanText($('#mf_status').value),
  };
  const me = state.muridEdits;
  if(id !== undefined){
    me.edits[id] = Object.assign({}, me.edits[id] || {}, rec);
    logActivity(`${nama}: rekod murid dikemas kini`);
  } else {
    const usedIds = BASE_STUDENTS.map(s=>s.id).concat(me.adds.map(a=>a.id));
    const newId = Math.max(1000, ...usedIds.filter(x=>x>=1000).concat([999])) + 1;
    const guru = (typeof TEACHERS !== 'undefined' && TEACHERS.find(t=>t.kelas===rec.kelas)) || null;
    me.adds.push(Object.assign({ id:newId, icMasked:'(belum diisi)', tarikhLahir:'', guruKelas: guru ? guru.nama : '-', kaum:'', agama:'' }, rec));
    logActivity(`${nama}: murid baharu didaftarkan (${rec.kelas})`);
  }
  applyMuridData();
  persistState();
  closeModal();
  render(state.page);
  toast(id !== undefined ? 'Rekod dikemas kini' : 'Murid baharu ditambah');
}

function deleteMurid(id){
  const s = STUDENTS.find(x=>x.id===id);
  if(!s) return;
  if(!confirm(`Padam rekod ${s.nama}?\n\nRekod akan dikeluarkan dari semua senarai, carta dan laporan. Boleh dikembalikan melalui "Kembalikan Data Asal".`)) return;
  state.muridEdits.dels.push(id);
  logActivity(`${s.nama}: rekod murid dipadam`);
  applyMuridData();
  persistState();
  closeModal();
  render(state.page);
  toast('Rekod dipadam');
}

function resetMuridEdits(){
  if(!confirm('Buang SEMUA suntingan pada peranti ini dan kembali kepada data asal 60 murid?\n\nStatus EMBPK, dokumen dan log TIDAK terjejas.')) return;
  state.muridEdits = {edits:{}, adds:[], dels:[]};
  logActivity('Semua suntingan murid dikembalikan kepada data asal');
  applyMuridData();
  persistState();
  render('kemaskini');
  toast('Data asal dikembalikan');
}

/* ========================================================
   PAGE: INFO SISTEM (memori projek / knowledge base)
   ======================================================== */
function renderInfo(){
  return `
  <div class="page active">
    <div class="page-head"><h2>Info Sistem</h2><p>Dokumentasi projek — untuk rujukan & serah tugas</p></div>

    ${accordion('Gambaran Projek','bi-mortarboard-fill', `
      <div class="info-row"><span class="k">Nama Sistem</span><span class="v">SMART PPKI DEMIT 2</span></div>
      <div class="info-row"><span class="k">Sekolah</span><span class="v">SK Demit 2</span></div>
      <div class="info-row"><span class="k">Bil. Murid</span><span class="v">${STUDENTS.length} murid · ${new Set(STUDENTS.map(s=>s.kelas)).size} kelas</span></div>
      <div class="info-row"><span class="k">Bil. Guru</span><span class="v">${TEACHERS.length} guru · 4 PPM</span></div>
      <div class="info-row"><span class="k">Modul</span><span class="v">Dashboard, Database, Murid, Dokumen, EMBPK, Guru & Staf, Backup, Laporan</span></div>
    `, true)}

    ${accordion('Seni Bina (Ringkas)','bi-diagram-3-fill', `
      <p style="margin:0 0 8px;line-height:1.7">Sistem ini ialah <b>satu fail HTML tunggal</b> — kod app, data murid, dan pustaka carta semuanya tertanam di dalamnya. Tiada server diperlukan; boleh dibuka terus dalam pelayar mana-mana peranti.</p>
      <div class="info-row"><span class="k">Data murid</span><span class="v">Tertanam dalam fail (statik)</span></div>
      <div class="info-row"><span class="k">Status EMBPK & log</span><span class="v">Disimpan pada peranti (kekal)</span></div>
      <div class="info-row"><span class="k">No. Pengenalan murid</span><span class="v">Dipapar bertopeng (masked)</span></div>
      <div class="info-row"><span class="k">Sync masa nyata</span><span class="v">Sedia untuk Firebase (belum aktif)</span></div>
      <div class="info-row"><span class="k">APK Android</span><span class="v">Boleh dijana via PWABuilder selepas hosting</span></div>
    `)}

    ${accordion('Peta Fail (File Map)','bi-folder-fill', `
      <div class="info-row"><span class="k">smart-ppki-demit2.html</span><span class="v">Segala-galanya dalam satu — fail yang diedar ke guru</span></div>
      <div class="info-row"><span class="k">index.html</span><span class="v">Paparan & susun atur (UI)</span></div>
      <div class="info-row"><span class="k">app.final.js</span><span class="v">Logik + data murid & guru</span></div>
      <div class="info-row"><span class="k">chart.umd.min.js</span><span class="v">Pustaka carta</span></div>
      <div class="info-row"><span class="k">manifest.json + ikon</span><span class="v">Identiti app (nama, logo)</span></div>
      <div class="info-row"><span class="k">service-worker.js</span><span class="v">Enjin offline</span></div>
    `)}

    ${accordion('Aliran Data','bi-arrow-left-right', `
      <p style="margin:0 0 8px;line-height:1.7"><b>EMBPK:</b> Admin tekan status → tukar dalam ingatan app → simpan ke peranti (kekal) → rekod Log Aktiviti → <i>(Firebase aktif nanti: hantar ke cloud → semua peranti terima)</i> → skrin dikemas kini.</p>
      <p style="margin:0;line-height:1.7"><b>Login:</b> taip → semak 3 jenis kredensial → tetapkan peranan & kuasa.</p>
    `)}

    ${accordion('Panduan Edit Selamat','bi-exclamation-triangle-fill', `
      <p style="margin:0 0 8px;line-height:1.7"><b>🔴 Berisiko — jangan edit sendiri:</b></p>
      <div class="info-row"><span class="k">Login & kata laluan</span><span class="v">Silap edit, semua tak boleh masuk</span></div>
      <div class="info-row"><span class="k">Data murid (STUDENTS)</span><span class="v">Maklumat peribadi / No. Pengenalan</span></div>
      <div class="info-row"><span class="k">FIREBASE_CONFIG</span><span class="v">Kunci sambungan cloud</span></div>
      <div class="info-row"><span class="k">service-worker.js</span><span class="v">Silap edit, guru terlekat pada versi lama</span></div>
      <p style="margin:8px 0 0;line-height:1.7"><b>🟢 Selamat diedit:</b> teks label, warna (CSS dalam index.html), senarai jenis dokumen. <b>Amalan tetap:</b> minta change guide (fail · sebab · risiko · cara uji) sebelum sebarang perubahan.</p>
    `)}

    ${accordion('Log Keputusan & Perubahan','bi-clock-history', `
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Sistem dibina: 60 murid, login berperanan, carta statistik</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Logo rasmi sekolah dimasukkan (login, sidebar, ikon app)</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Modul Kehadiran, RPI & Pentaksiran dibuang (keputusan pentadbir)</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Login Guru Besar ditambah; kata laluan guru dikemas kini</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Pustaka carta ditanam — app berfungsi offline sepenuhnya</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Carian Pintar, Log Aktiviti & simpanan peranti ditambah</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Kemaskini EMBPK dihadkan kepada Admin sahaja</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Pengukuhan kestabilan: render selamat, penapisan sandaran, cache v2</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Modul Kemaskini Data: Admin boleh tambah/edit/padam rekod murid</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Keselamatan data: IC penuh dibuang dari fail, kata laluan disimpan sebagai hash, log keluar automatik 15 minit</span></div>
      <div class="info-row"><span class="k">Jul 2026</span><span class="v">Versi hosting: data murid & guru disulitkan AES-256 — kata laluan login ialah kunci pembuka</span></div>
    `)}

    ${accordion('Status Semasa & Langkah Seterusnya','bi-signpost-2-fill', `
      <p style="margin:0 0 8px;line-height:1.7"><b>Status:</b> App stabil, lulus semua semakan ralat, dan sedia diedarkan kepada guru.</p>
      <div class="info-row"><span class="k">Tertunggak 1</span><span class="v">Config Firebase — untuk sync data antara semua peranti</span></div>
      <div class="info-row"><span class="k">Tertunggak 2</span><span class="v">Hosting GitHub Pages — untuk URL kongsi & jana APK</span></div>
    `)}

    ${accordion('Peranan & Akses','bi-shield-lock-fill', `
      <div class="info-row"><span class="k">Admin</span><span class="v">Akses penuh + kemaskini EMBPK, dokumen & rekod murid</span></div>
      <div class="info-row"><span class="k">Guru Besar</span><span class="v">Akses penuh (lihat semua)</span></div>
      <div class="info-row"><span class="k">Guru PPKI / PKPK</span><span class="v">Lihat sahaja (emel MOE masing-masing)</span></div>
      <p style="margin:8px 0 0;font-size:11.5px;color:var(--text-dim)">Kata laluan tidak didokumenkan di sini atas sebab keselamatan — hubungi pentadbir sistem.</p>
    `)}

    <div class="card" style="text-align:center;color:var(--text-dim);font-size:11.5px">
      SMART PPKI DEMIT 2 · Versi Julai 2026<br>Dibangunkan bersama Claude (Anthropic)
    </div>
  </div>`;
}

/* ========================================================
   AFTER-RENDER HOOKS
   ======================================================== */
function afterRender(page){
  if(page === 'dashboard') drawCharts();
  if(page === 'murid') bindMuridFilters();
  if(page === 'dokumen'){
    paintDokList();
    $('#dokSearch')?.addEventListener('input', paintDokList);
  }
  if(page === 'kemaskini'){
    paintKmList();
    $('#kmSearch')?.addEventListener('input', paintKmList);
  }
}
