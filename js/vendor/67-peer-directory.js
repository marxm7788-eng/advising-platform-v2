/* ============================================================
   دليل مرشدي الأقران — الجولة 10
   صفحة تعرض مرشدي الأقران (الاسم، المستوى الحالي، القسم/البرنامج، الصورة)
   مع زر واتساب (wa.me) وزر تيليجرام (t.me) بألوان العلامتين.
   الترتيب يديره مدير الوحدة / مدير إرشاد الأقران / مدير النظام (أزرار أعلى/أسفل
   محفوظة)، والطلاب يرون المفعَّلين فقط.
   التخزين: Supabase (جدول peer_advisors) في وضع الخادم، وlocalStorage احتياطياً.
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'fos_v2_peer_advisors';
  var MANAGERS = ['manager', 'admin', 'peer_director'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function me() { try { return (window.App && App.getCurrentUser && App.getCurrentUser()) || null; } catch (_) { return null; } }
  function isManager() { var u = me(); return !!u && MANAGERS.indexOf(u.role) !== -1; }
  function depts() { return (window.FOS_SEED && FOS_SEED.departments) || []; }
  function deptName(id) { var d = depts().find(function (x) { return x.id === id; }); return d ? d.nameAr : (id || '—'); }
  function serverMode() { return !!(window.DB && DB.isOnline && DB.isOnline()); }

  function seed() {
    /* بذرة تجريبية: مرشد واحد لكل قسم — بدون أرقام هواتف مخترعة؛ يملؤها المدير.
       الطالب التجريبي أحمد محمد علي (كيمياء، المستوى الثاني) هو المرشد التجريبي للكيمياء. */
    return [
      { id: 'peer-demo-chem', name: 'أحمد محمد علي', level: 'المستوى الثاني', program: 'برنامج الكيمياء', dept: 'chem', photo: '', whatsapp: '', telegram: '', active: true, order: 0, demo: true },
      { id: 'peer-demo-phys', name: 'مرشد تجريبي — الفيزياء', level: 'المستوى الثالث', program: 'برنامج الفيزياء', dept: 'phys', photo: '', whatsapp: '', telegram: '', active: true, order: 1, demo: true },
      { id: 'peer-demo-math', name: 'مرشد تجريبي — الرياضيات', level: 'المستوى الثاني', program: 'برنامج الرياضيات', dept: 'math', photo: '', whatsapp: '', telegram: '', active: true, order: 2, demo: true },
      { id: 'peer-demo-geo', name: 'مرشد تجريبي — الجيولوجيا', level: 'المستوى الرابع', program: 'برنامج الجيولوجيا', dept: 'geo', photo: '', whatsapp: '', telegram: '', active: true, order: 3, demo: true },
      { id: 'peer-demo-zoo', name: 'مرشد تجريبي — علم الحيوان', level: 'المستوى الثالث', program: 'برنامج علم الحيوان والكيمياء', dept: 'zoo', photo: '', whatsapp: '', telegram: '', active: true, order: 4, demo: true },
      { id: 'peer-demo-bot', name: 'مرشد تجريبي — النبات', level: 'المستوى الثاني', program: 'برنامج النبات والكيمياء', dept: 'bot', photo: '', whatsapp: '', telegram: '', active: true, order: 5, demo: true }
    ];
  }

  async function loadList() {
    if (serverMode() && window.DB.listPeerAdvisors) {
      try {
        var rows = await DB.listPeerAdvisors();
        if (rows && rows.length) return rows.map(function (r) { return { id: r.id, name: r.name, level: r.level, program: r.program, dept: r.dept, photo: r.photo || '', whatsapp: r.whatsapp || '', telegram: r.telegram || '', active: r.active !== false, order: r.order || 0, demo: !!r.demo }; });
      } catch (_) {}
    }
    var local = get(KEY, null);
    if (!local || !local.length) { local = seed(); save(KEY, local); }
    return local.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  }

  async function persist(list) {
    save(KEY, list);
    if (serverMode() && window.DB.savePeerAdvisor) {
      try { for (var i = 0; i < list.length; i++) await DB.savePeerAdvisor(list[i]); } catch (_) {}
    }
  }

  function waLink(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length === 11 && d.charAt(0) === '0') d = '20' + d.slice(1); /* رقم مصري 01… ← +20 */
    if (d.charAt(0) === '0') d = '20' + d.slice(1);
    return 'https://wa.me/' + d;
  }
  function tgLink(v) {
    var t = String(v || '').trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) return t;
    if (/^\d+$/.test(t)) return 'https://t.me/+' + t;
    return 'https://t.me/' + t.replace(/^@/, '');
  }
  function initials(name) {
    var parts = String(name || '؟').trim().split(/\s+/).filter(Boolean);
    return (parts[0] ? parts[0].charAt(0) : '؟') + (parts[1] ? parts[1].charAt(0) : '');
  }

  var state = { dept: 'all', list: [], editing: null };

  function cardHTML(p, idx) {
    var mgr = isManager();
    var wa = waLink(p.whatsapp), tg = tgLink(p.telegram);
    var avatar = p.photo
      ? `<img class="peer-avatar-img" src="${esc(p.photo)}" alt="${esc(p.name)}" onerror="this.outerHTML='<span class=\\'peer-avatar-fallback\\'>${esc(initials(p.name))}</span>'">`
      : `<span class="peer-avatar-fallback">${esc(initials(p.name))}</span>`;
    return `<article class="peer-card${p.active === false ? ' peer-inactive' : ''}">
      <div class="peer-card-head">${avatar}
        <div class="peer-card-id"><b>${esc(p.name)}</b><small>${esc(p.level || '—')}</small></div>
        ${p.demo ? '<span class="badge badge-amber">تجريبي</span>' : ''}
        ${p.active === false ? '<span class="badge badge-red">موقوف</span>' : ''}
      </div>
      <div class="peer-card-meta"><span><i class="fas fa-building-columns"></i> ${esc(deptName(p.dept))}</span><span><i class="fas fa-graduation-cap"></i> ${esc(p.program || '—')}</span></div>
      <div class="peer-card-actions">
        ${wa ? `<a class="peer-btn peer-btn-wa" href="${esc(wa)}" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> واتساب</a>` : '<span class="peer-btn peer-btn-off"><i class="fab fa-whatsapp"></i> واتساب غير مسجل</span>'}
        ${tg ? `<a class="peer-btn peer-btn-tg" href="${esc(tg)}" target="_blank" rel="noopener"><i class="fab fa-telegram-plane"></i> تيليجرام</a>` : '<span class="peer-btn peer-btn-off"><i class="fab fa-telegram-plane"></i> تيليجرام غير مسجل</span>'}
      </div>
      ${mgr ? `<div class="peer-card-admin">
        <button type="button" class="btn btn-sm btn-outline" ${idx === 0 ? 'disabled' : ''} onclick="PeerDirectory.move('${esc(p.id)}',-1)" title="أعلى"><i class="fas fa-arrow-up"></i></button>
        <button type="button" class="btn btn-sm btn-outline" ${idx === state.list.length - 1 ? 'disabled' : ''} onclick="PeerDirectory.move('${esc(p.id)}',1)" title="أسفل"><i class="fas fa-arrow-down"></i></button>
        <button type="button" class="btn btn-sm btn-outline" onclick="PeerDirectory.edit('${esc(p.id)}')"><i class="fas fa-pen"></i> تعديل</button>
        <button type="button" class="btn btn-sm ${p.active === false ? 'btn-primary' : 'btn-outline'}" onclick="PeerDirectory.toggle('${esc(p.id)}')">${p.active === false ? 'تفعيل' : 'إيقاف'}</button>
        <button type="button" class="btn btn-sm btn-danger-outline" onclick="PeerDirectory.remove('${esc(p.id)}')"><i class="fas fa-trash"></i></button>
      </div>` : ''}
    </article>`;
  }

  function editorHTML(p) {
    var d = p || { id: '', name: '', level: '', program: '', dept: '', photo: '', whatsapp: '', telegram: '', active: true };
    return `<form class="card peer-editor" id="peer-editor-form" onsubmit="return PeerDirectory.saveForm(event)">
      <div class="card-header"><div class="fw-extrabold">${d.id ? 'تعديل مرشد زميل' : 'إضافة مرشد زميل'}</div></div>
      <div class="card-body grid-2">
        <input type="hidden" id="pe-id" value="${esc(d.id)}">
        <div class="form-group"><label>الاسم *</label><input class="form-control" id="pe-name" required value="${esc(d.name)}"></div>
        <div class="form-group"><label>المستوى الحالي *</label><input class="form-control" id="pe-level" required placeholder="مثال: المستوى الثالث" value="${esc(d.level)}"></div>
        <div class="form-group"><label>القسم</label><select class="form-control" id="pe-dept">${depts().map(function (x) { return `<option value="${x.id}" ${x.id === d.dept ? 'selected' : ''}>${esc(x.nameAr)}</option>`; }).join('')}</select></div>
        <div class="form-group"><label>البرنامج</label><input class="form-control" id="pe-program" placeholder="مثال: برنامج الكيمياء" value="${esc(d.program)}"></div>
        <div class="form-group"><label>رابط الصورة (اختياري)</label><input class="form-control" id="pe-photo" dir="ltr" placeholder="https://…" value="${esc(d.photo)}"></div>
        <div class="form-group"><label>واتساب — الرقم بكود الدولة (مثال: 2010…)</label><input class="form-control" id="pe-whatsapp" dir="ltr" inputmode="tel" placeholder="2010xxxxxxxx" value="${esc(d.whatsapp)}"></div>
        <div class="form-group"><label>تيليجرام — اسم المستخدم أو الرقم (مثال: @username أو 2010…)</label><input class="form-control" id="pe-telegram" dir="ltr" placeholder="@username" value="${esc(d.telegram)}"></div>
        <label class="peer-active-check"><input type="checkbox" id="pe-active" ${d.active !== false ? 'checked' : ''}> ظاهر للطلاب</label>
      </div>
      <div class="card-footer"><button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> حفظ</button>
      <button type="button" class="btn btn-outline" onclick="PeerDirectory.cancelEdit()">إلغاء</button></div>
    </form>`;
  }

  async function render() {
    var v = document.getElementById('view-peer-directory');
    if (!v) return;
    v.innerHTML = '<div class="empty">جاري تحميل دليل مرشدي الأقران…</div>';
    if (window.DB && DB.readyTimed) { try { await DB.readyTimed(8000); } catch (_) {} }
    var list = await loadList();
    state.list = list;
    var mgr = isManager();
    var shown = mgr ? list : list.filter(function (p) { return p.active !== false; });
    var filtered = state.dept === 'all' ? shown : shown.filter(function (p) { return p.dept === state.dept; });
    var diag = serverMode() ? '<span class="badge badge-green">متصل بقاعدة البيانات</span>' : '<span class="badge badge-amber">وضع محلي</span>';
    v.innerHTML = `
      <div class="page-head"><div class="page-head-ico"><i class="fas fa-people-group"></i></div><div><div class="fw-extrabold">دليل مرشدي الأقران</div><div class="text-sm text-muted">زملاؤك المرشدون — تواصل معهم مباشرة عبر واتساب أو تيليجرام ${diag}</div></div></div>
      <div class="peer-toolbar">
        <select class="form-control" id="peer-dept-filter" onchange="PeerDirectory.setDept(this.value)">
          <option value="all">كل الأقسام</option>
          ${depts().map(function (d) { return `<option value="${d.id}" ${state.dept === d.id ? 'selected' : ''}>${esc(d.nameAr)}</option>`; }).join('')}
        </select>
        ${mgr ? '<button type="button" class="btn btn-primary" onclick="PeerDirectory.edit(\'\')"><i class="fas fa-plus"></i> إضافة مرشد زميل</button>' : ''}
      </div>
      ${mgr ? '<div class="alert alert-info"><i class="fas fa-circle-info"></i> كمدير يمكنك إضافة مرشد أو تعديل بياناته ووسائل التواصل، وتغيير ترتيب ظهوره بأزرار الأسهم — الترتيب محفوظ ويظهر للطلاب بنفس الترتيب.</div>' : ''}
      <div id="peer-editor-slot">${state.editing ? editorHTML(state.editing === 'new' ? null : list.find(function (p) { return p.id === state.editing; })) : ''}</div>
      ${filtered.length ? `<div class="peer-grid">${filtered.map(function (p, i) { return cardHTML(p, list.indexOf(p)); }).join('')}</div>`
        : '<div class="empty"><i class="fas fa-people-group"></i><p>لا يوجد مرشدون في هذا القسم بعد.</p></div>'}
      <div class="peer-chain card mt-3"><div class="card-header"><div class="fw-extrabold"><i class="fas fa-sitemap"></i> سلسلة إرشاد الأقران</div></div>
      <div class="card-body peer-chain-flow"><span>المرشد الزميل</span><i class="fas fa-arrow-left"></i><span>منسق إرشاد الأقران بالقسم</span><i class="fas fa-arrow-left"></i><span>رئيس القسم</span><i class="fas fa-arrow-left"></i><span>مدير إرشاد الأقران</span><i class="fas fa-arrow-left"></i><span>وكيل الكلية</span><i class="fas fa-arrow-left"></i><span>العميد</span></div></div>`;
  }

  function reindex(list) { list.forEach(function (p, i) { p.order = i; }); return list; }

  window.PeerDirectory = {
    render: render,
    setDept: function (d) { state.dept = d; render(); },
    edit: function (id) { state.editing = id || 'new'; render(); var f = document.getElementById('pe-name'); if (f) f.focus(); },
    cancelEdit: function () { state.editing = null; render(); },
    saveForm: function (ev) {
      if (ev) ev.preventDefault();
      var id = document.getElementById('pe-id').value || ('peer-' + Date.now().toString(36));
      var rec = {
        id: id,
        name: document.getElementById('pe-name').value.trim(),
        level: document.getElementById('pe-level').value.trim(),
        dept: document.getElementById('pe-dept').value,
        program: document.getElementById('pe-program').value.trim(),
        photo: document.getElementById('pe-photo').value.trim(),
        whatsapp: document.getElementById('pe-whatsapp').value.trim(),
        telegram: document.getElementById('pe-telegram').value.trim(),
        active: document.getElementById('pe-active').checked,
        demo: false
      };
      if (!rec.name || !rec.level) return false;
      var list = state.list.slice();
      var i = list.findIndex(function (p) { return p.id === id; });
      if (i >= 0) { rec.order = list[i].order; rec.demo = list[i].demo; list[i] = rec; }
      else { rec.order = list.length; list.push(rec); }
      state.editing = null;
      persist(list).then(function () { render(); });
      return false;
    },
    move: function (id, dir) {
      var list = state.list.slice();
      var i = list.findIndex(function (p) { return p.id === id; });
      var j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      var t = list[i]; list[i] = list[j]; list[j] = t;
      persist(reindex(list)).then(function () { render(); });
    },
    toggle: function (id) {
      var list = state.list.slice();
      var p = list.find(function (x) { return x.id === id; });
      if (!p) return;
      p.active = p.active === false;
      persist(list).then(function () { render(); });
    },
    remove: function (id) {
      if (!confirm('حذف هذا المرشد من الدليل؟')) return;
      var list = state.list.filter(function (p) { return p.id !== id; });
      if (serverMode() && window.DB.deletePeerAdvisor) { DB.deletePeerAdvisor(id).catch(function () {}); }
      persist(reindex(list)).then(function () { render(); });
    }
  };
})();
