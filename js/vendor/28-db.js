/**
 * طبقة البيانات — Supabase
 * تستبدل localStorage عند توفر الاتصال
 */
(function () {
  'use strict';

  let client = null;
  let online = false;
  let readyPromise = null;
  /* Round 7: أخطاء القراءة تُسجَّل حسب المصدر (لا تُبتلع بصمت) حتى تظهر
     في الواجهة، وأي طلب لقاعدة البيانات له مهلة فلا يعلّق الواجهة أبداً. */
  let readErrors = {};
  const DB_TIMEOUT_MS = 15000;
  function withTimeout(promise, label, ms) {
    let timer = null;
    const timeoutMs = (typeof ms === 'number' && ms > 0) ? ms : DB_TIMEOUT_MS;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('انتهت مهلة الاتصال بقاعدة البيانات (' + label + ')')), timeoutMs);
    });
    return Promise.race([Promise.resolve(promise).finally(() => { if (timer) clearTimeout(timer); }), timeout]);
  }
  /* Round 11: قراءات القوائم تُعاد مرة واحدة عند انتهاء المهلة — أول استعلام
     بعد خمول المشروع التجريبي قد يتجاوز المهلة فينجح في المحاولة الثانية
     دون أن يضطر المستخدم لإعادة الدخول. يُبنى الاستعلام من جديد في كل محاولة. */
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  async function queryWithRetry(buildQuery, label) {
    try {
      return await withTimeout(buildQuery(), label);
    } catch (e) {
      if (!/انتهت مهلة/.test((e && e.message) || '')) throw e;
      await sleep(1200);
      return await withTimeout(buildQuery(), label);
    }
  }
  function noteReadError(label, err) { readErrors[label] = err ? (err.message || String(err)) : 'خطأ غير معروف'; }
  function clearReadError(label) { delete readErrors[label]; }

  /* Round 5: الوضع السحابي يُفعَّل من runtime-config.js (SUPABASE_URL + SUPABASE_ANON_KEY).
     بدون القيمتين يبقى الوضع المحلي كما كان. لا تُكتب هنا أي مفاتيح حقيقية. */
  /* Round 8: مكتبة Supabase مضمّنة محلياً في المستودع (js/vendor/54-supabase.min.js)
     وتُحمَّل من نفس المصدر قبل هذا الملف، فلا يعتمد الإقلاع على CDN خارجي.
     يبقى CDN احتياطاً فقط وبمهلة 8 ثوانٍ — لا يعلّق تحميل المكتبة الواجهة أبداً.
     sdkSource: 'local' (من المستودع) أو 'cdn' (احتياطي) أو 'failed'. */
  let sdkSource = 'pending';
  let sdkError = '';
  const SDK_TIMEOUT_MS = 8000;
  function loadSdk() {
    if (window.supabase && window.supabase.createClient) { sdkSource = 'local'; return Promise.resolve(true); }
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok, src, errMsg) => {
        if (done) return; done = true;
        sdkSource = ok ? src : 'failed';
        if (!ok && errMsg) sdkError = errMsg;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false, 'cdn', 'انتهت مهلة تحميل مكتبة Supabase (8 ثوانٍ)'), SDK_TIMEOUT_MS);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      sc.async = true;
      sc.onload = () => { clearTimeout(timer); finish(!!(window.supabase && window.supabase.createClient), 'cdn', 'تحمّلت مكتبة CDN لكنها لم تُعرّف window.supabase'); };
      sc.onerror = () => { clearTimeout(timer); finish(false, 'cdn', 'تعذّر تحميل مكتبة Supabase من CDN'); };
      document.head.appendChild(sc);
    });
  }

  function init() {
    /* مسار سيرفر الكلية (REST) يملك window.DB من 27-backend-db.js — لا نتدخل. */
    if (window.FOS_BACKEND_URL) { client = null; online = false; return Promise.resolve(false); }
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
      console.info('Supabase غير مهيأ — الوضع المحلي');
      client = null; online = false;
      return Promise.resolve(false);
    }
    if (readyPromise) return readyPromise;
    readyPromise = loadSdk().then(ok => {
      if (!ok) { noteReadError('sdk', new Error(sdkError || 'تعذر تحميل مكتبة Supabase')); console.warn('تعذر تحميل مكتبة Supabase — الوضع المحلي'); client = null; online = false; return false; }
      try {
        client = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
        online = true;
        clearReadError('sdk');
        return true;
      } catch (e) { noteReadError('sdk', e); console.warn('Supabase init failed', e); client = null; online = false; return false; }
    });
    return readyPromise;
  }

  /* كلمات المرور: تشفير PBKDF2 من Round 4 عند توفره (الصيغة pbkdf2-sha256$...).
     ملاحظة: هذا تحسين مؤقت لمسار Supabase التجريبي؛ المصادقة الصحيحة هي
     Supabase Auth (الخطوة التالية بعد إنشاء المشروع) وستحل محل هذا المسار. */
  async function hashPw(pw) {
    try { if (window.FOSAuth && FOSAuth.hashPassword) { const h = await FOSAuth.hashPassword(pw); if (h) return h; } } catch (_) {}
    return String(pw);
  }
  async function checkPw(pw, stored) {
    try { if (window.FOSAuth && FOSAuth.verifyPassword) return await FOSAuth.verifyPassword(pw, stored); } catch (_) {}
    return String(stored) === String(pw);
  }

  async function login(username, password) {
    if (!online) return null;
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .or(`username.eq.${username},student_code.eq.${username}`)
      .eq('is_active', true)
      .maybeSingle();
    if (error) { console.error(error); return null; }
    if (!data) return null;
    /* كلمة المرور لا تُرجع أبداً إلى الواجهة — mapProfile لا يشملها أصلاً. */
    if (!(await checkPw(password, data.password_hash))) return null;
    return mapProfile(data);
  }

  async function registerStudent(payload) {
    if (!online) return { ok: false, error: 'offline' };
    const row = {
      username: payload.code,
      password_hash: await hashPw(payload.password),
      full_name: payload.name,
      role: 'student',
      student_code: payload.code,
      level: payload.level,
      program_id: payload.program,
      dept_id: payload.dept || null,
      phone: payload.phone || null,
      completed_hours: payload.completedHours || 0,
      is_active: true
    };
    const { data, error } = await client.from('profiles').insert(row).select().single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, user: mapProfile(data) };
  }

  function mapProfile(p) {
    /* لا نُرجع كلمة المرور أبداً إلى الواجهة */
    return {
      username: p.username,
      name: p.full_name,
      role: p.role,
      code: p.student_code,
      level: p.level,
      program: p.program_id,
      dept: p.dept_id,
      phone: p.phone,
      email: p.email,
      advisor: p.advisor_username || null,
      gpa: p.gpa == null || p.gpa === '' ? null : Number(p.gpa),
      is_active: p.is_active !== false,
      completedHours: p.completed_hours || 0,
      totalHours: p.total_hours || 140,
      grades: []
    };
  }

  /** التحقق من كلمة المرور دون إرجاعها */
  async function verifyPassword(username, password) {
    if (!online || !client) return false;
    try {
      const { data, error } = await client
        .from('profiles')
        .select('password_hash')
        .or(`username.eq.${username},student_code.eq.${username}`)
        .eq('is_active', true)
        .maybeSingle();
      if (error || !data) return false;
      return await checkPw(password, data.password_hash);
    } catch (e) {
      return false;
    }
  }

  async function createUser(payload) {
    if (!online) return { ok: false, error: 'offline' };
    const row = {
      username: payload.username,
      password_hash: await hashPw(payload.password),
      full_name: payload.name,
      role: payload.role || 'student',
      student_code: payload.code || (payload.role === 'student' ? payload.username : null),
      level: payload.level || null,
      program_id: payload.program || null,
      dept_id: payload.dept || null,
      phone: payload.phone || null,
      is_active: true
    };
    const { data, error } = await client.from('profiles').insert(row).select().single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, user: mapProfile(data) };
  }

  async function loadGrades(studentCode) {
    if (!online || !studentCode) return [];
    const { data } = await client.from('student_grades').select('*').eq('student_code', studentCode);
    return (data || []).map(g => ({ code: g.course_code, grade: g.grade, hours: g.hours }));
  }

  async function listApplications(filters = {}) {
    if (!online) return [];
    const buildQuery = () => {
      let q = client.from('applications').select('*').order('created_at', { ascending: false });
      if (filters.studentCode) q = q.eq('student_code', filters.studentCode);
      if (filters.advisor) q = q.eq('advisor_username', filters.advisor);
      if (filters.status) q = q.eq('status', filters.status);
      if (filters.dept) q = q.eq('dept_id', filters.dept);
      return q;
    };
    let data, error;
    try { ({ data, error } = await queryWithRetry(buildQuery, 'listApplications')); }
    catch (e) { noteReadError('applications', e); console.error(e); return []; }
    if (error) { noteReadError('applications', error); console.error(error); return []; }
    clearReadError('applications');
    return (data || []).map(mapApp);
  }

  function mapApp(r) {
    return {
      id: r.id,
      type: r.form_type,
      formTitle: r.form_title,
      studentName: r.student_name,
      studentCode: r.student_code,
      level: r.level,
      program: r.program,
      dept: r.dept_id || null,
      deptName: r.dept_name || null,
      year: r.academic_year,
      semester: r.semester,
      courses: r.courses || [],
      studentNotes: r.student_notes,
      academicRequest: (r.request_metadata && r.request_metadata.academicRequest) || null,
      declarationAccepted: !!(r.request_metadata && r.request_metadata.declarationAccepted),
      transcript: r.transcript_path ? { name: r.transcript_name, data: r.transcript_path, type: 'remote' } : null,
      status: r.status,
      currentStep: r.current_step,
      advisorUsername: r.advisor_username,
      createdAt: r.created_at,
      updatedAt: r.updated_at || r.created_at,
      history: [],
      talent: (r.request_metadata && r.request_metadata.talent) || null,
      /* Round 6: خطوات تم تجاوزها بموافقة جهة أعلى (محفوظة في request_metadata) */
      skipped: (r.request_metadata && r.request_metadata.skipped) || [],
      requestMetadata: r.request_metadata || null
    };
  }

  async function loadHistory(appId) {
    if (!online) return [];
    let data;
    try {
      ({ data } = await withTimeout(client
        .from('application_history')
        .select('*')
        .eq('application_id', appId)
        .order('created_at', { ascending: true }), 'loadHistory'));
    } catch (e) { noteReadError('history', e); console.error(e); return []; }
    clearReadError('history');
    return (data || []).map(h => ({
      step: h.step_key,
      by: h.actor_name,
      role: h.actor_role,
      action: h.action,
      note: h.note,
      at: h.created_at
    }));
  }

  async function createApplication(req) {
    if (!online) return { ok: false };
    const row = {
      id: req.id,
      form_type: req.type,
      form_title: req.formTitle,
      student_name: req.studentName,
      student_code: req.studentCode,
      level: req.level,
      program: req.program,
      dept_id: req.dept || null,
      dept_name: req.deptName || null,
      academic_year: req.year,
      semester: req.semester,
      courses: req.courses || [],
      student_notes: req.studentNotes || '',
      phone: req.phone || null,
      completed_hours: Number.isFinite(Number(req.completedHours)) ? Number(req.completedHours) : null,
      registered_hours: Number.isFinite(Number(req.registeredHours)) ? Number(req.registeredHours) : null,
      request_metadata: {
        declarationAccepted: !!req.declarationAccepted,
        dropCourses: req.dropCourses || [],
        addCourses: req.addCourses || [],
        academicRequest: req.academicRequest || null,
        talent: req.talent || null,
        skipped: req.skipped || []
      },
      transcript_path: req.transcript?.data || null,
      transcript_name: req.transcript?.name || null,
      status: req.status || 'pending_advisor',
      current_step: req.currentStep || 0,
      advisor_username: req.advisorUsername
    };
    let error;
    try { ({ error } = await withTimeout(client.from('applications').insert(row), 'createApplication')); }
    catch (e) { noteReadError('applications', e); return { ok: false, error: e.message }; }
    if (error) { noteReadError('applications', error); return { ok: false, error: error.message }; }
    clearReadError('applications');
    /* سجل الإرسال ثانوي — لا يُعطّل تأكيد الطلب إن تعذّر أو تأخّر */
    withTimeout(client.from('application_history').insert({
      application_id: req.id,
      step_key: 'submit',
      actor_name: req.studentName,
      actor_role: 'student',
      action: 'submit',
      note: req.studentNotes || ''
    }), 'application_history').catch(() => {});
    return { ok: true };
  }

  async function updateApplication(id, patch, historyEntry, extraHistory) {
    if (!online) return { ok: false };
    const row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.currentStep !== undefined) row.current_step = patch.currentStep;
    if (patch.requestMetadata !== undefined) row.request_metadata = patch.requestMetadata;
    row.updated_at = new Date().toISOString();
    const { error } = await client.from('applications').update(row).eq('id', id);
    if (error) return { ok: false, error: error.message };
    const entries = [];
    if (historyEntry) entries.push(historyEntry);
    if (Array.isArray(extraHistory)) entries.push(...extraHistory);
    for (const h of entries) {
      await client.from('application_history').insert({
        application_id: id,
        step_key: h.step,
        actor_name: h.by,
        actor_role: h.role,
        action: h.action,
        note: h.note || ''
      });
    }
    return { ok: true };
  }

  /* Round 6: قراءة طلب واحد من Supabase (للمتابعة الموحدة) — مطابقة غير حساسة لحالة الأحرف */
  async function getApplication(id) {
    if (!online) return null;
    const want = String(id || '').trim();
    if (!want) return null;
    try {
      let { data } = await withTimeout(client.from('applications').select('*').eq('id', want).maybeSingle(), 'getApplication');
      if (!data) {
        const escLike = want.replace(/[%_\\]/g, m => '\\' + m);
        const r = await withTimeout(client.from('applications').select('*').ilike('id', escLike).maybeSingle(), 'getApplication');
        data = r.data || null;
      }
      clearReadError('application');
      return data ? mapApp(data) : null;
    } catch (e) { noteReadError('application', e); console.error(e); return null; }
  }

  /* Round 6: إضافة صفوف سجل إضافية (مثل خطوات تم تجاوزها بموافقة جهة أعلى) */
  async function addHistory(applicationId, entries) {
    if (!online || !Array.isArray(entries) || !entries.length) return { ok: false };
    for (const h of entries) {
      await client.from('application_history').insert({
        application_id: applicationId,
        step_key: h.step,
        actor_name: h.by,
        actor_role: h.role,
        action: h.action,
        note: h.note || ''
      });
    }
    return { ok: true };
  }

  /* Round 6: مزامنة ملف المستخدم الحالي في جدول profiles حتى ترتبط طلباته
     بصف حقيقي في قاعدة البيانات. لا يلمس كلمة المرور إطلاقاً (تبقى كما هي
     عند التحديث، وتبقى فارغة عند إنشاء حساب تجريبي بلا كلمة مرور).
     عند تعارض مفتاح أجنبي (قسم/برنامج غير موجود في جداول المرجع) يعيد
     المحاولة من غير قسم/برنامج بدلاً من الفشل. */
  async function syncProfile(u) {
    if (!online || !u || !u.username) return { ok: false, error: 'offline' };
    const isStudent = u.role === 'student';
    const row = {
      username: u.username,
      full_name: u.name || u.full_name || u.username,
      role: u.role,
      student_code: isStudent ? (u.code || u.username) : null,
      level: u.level || null,
      program_id: u.program || null,
      dept_id: u.dept || null,
      phone: u.phone || null,
      email: u.email || null,
      advisor_username: u.advisor || null,
      gpa: (u.gpa === null || u.gpa === undefined || u.gpa === '') ? null : Number(u.gpa),
      completed_hours: Number.isFinite(Number(u.completedHours)) ? Number(u.completedHours) : 0,
      is_active: u.is_active !== false
    };
    let data, error;
    try {
      ({ data, error } = await withTimeout(client.from('profiles').upsert(row, { onConflict: 'username' }).select().single(), 'syncProfile'));
    } catch (e) { error = e; }
    if (error) {
      /* أي فشل في المزامنة (مفتاح أجنبي أو غيره) يُعاد من غير قسم/برنامج بدلاً من ضياع الملف */
      row.program_id = null; row.dept_id = null;
      try {
        const r2 = await withTimeout(client.from('profiles').upsert(row, { onConflict: 'username' }).select().single(), 'syncProfile');
        data = r2.data; error = r2.error;
      } catch (e) { error = e; }
    }
    if (error) { noteReadError('profiles', error); console.warn('syncProfile failed', error); return { ok: false, error: error.message }; }
    clearReadError('profiles');
    return { ok: true, user: data ? mapProfile(data) : null };
  }


  /* ===== طلبات شؤون الطلاب والخريجين (جدول service_requests) =====
     ملاحظة: واجهة شؤون الطلاب (63-student-services.js) ما زالت محلية فقط؛
     هذه الدوال جاهزة لربطها بعد تفعيل المشروع التجريبي. */
  function mapServiceRequest(r) {
    return {
      id: r.id, code: r.code, kind: r.kind, level: r.level, hours: r.hours,
      name: r.name, program: r.program, dept: r.dept, deptName: r.dept_name,
      no: r.no, phone: r.phone, email: r.email, year: r.year,
      services: r.services || [], details: r.details || '',
      status: r.status, reply: r.reply || '',
      createdAt: r.created_at, updatedAt: r.updated_at || r.created_at,
      createdBy: r.created_by || '',
      survey: r.survey || null
    };
  }
  async function listServiceRequests(filters = {}) {
    if (!online) return [];
    const buildQuery = () => {
      let q = client.from('service_requests').select('*').order('created_at', { ascending: false });
      if (filters.status) q = q.eq('status', filters.status);
      if (filters.dept) q = q.eq('dept', filters.dept);
      if (filters.createdBy) q = q.eq('created_by', filters.createdBy);
      return q;
    };
    let data, error;
    try { ({ data, error } = await queryWithRetry(buildQuery, 'listServiceRequests')); }
    catch (e) { noteReadError('service_requests', e); console.error(e); return []; }
    if (error) { noteReadError('service_requests', error); console.error(error); return []; }
    clearReadError('service_requests');
    return (data || []).map(mapServiceRequest);
  }
  async function createServiceRequest(r) {
    if (!online) return { ok: false };
    const row = {
      id: r.id, code: r.code, kind: r.kind, level: r.level, hours: r.hours,
      name: r.name, program: r.program, dept: r.dept || null, dept_name: r.deptName || null,
      no: r.no || null, phone: r.phone || null, email: r.email || null, year: r.year || null,
      services: r.services || [], details: r.details || '',
      status: r.status || 'new', reply: r.reply || '',
      created_by: r.createdBy || null,
      survey: r.survey || null
    };
    let { error } = await client.from('service_requests').insert(row);
    if (error && /survey/i.test(error.message || '')) {
      /* عمود survey غير موجود بعد في قاعدة البيانات الحية — أعد المحاولة من دونه */
      delete row.survey;
      const r2 = await client.from('service_requests').insert(row);
      error = r2.error;
    }
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  async function updateServiceRequest(id, patch) {
    if (!online) return { ok: false };
    const row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.reply !== undefined) row.reply = patch.reply;
    row.updated_at = new Date().toISOString();
    const { error } = await client.from('service_requests').update(row).eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  async function getPeriods() {
    if (!online) return null;
    const { data } = await client.from('periods').select('*');
    if (!data) return null;
    const o = {};
    data.forEach(p => { o[p.form_id] = p.is_open; });
    return o;
  }

  async function setPeriod(formId, isOpen) {
    if (!online) return;
    await client.from('periods').upsert({ form_id: formId, is_open: isOpen, updated_at: new Date().toISOString() });
  }

  async function getAssignments() {
    if (!online) return {};
    const { data } = await client.from('advisor_assignments').select('*');
    const o = {};
    (data || []).forEach(a => { o[a.student_code] = a.advisor_username; });
    return o;
  }

  async function setAssignment(studentCode, advisorUsername) {
    if (!online) return { ok: false, error: 'قاعدة البيانات غير متصلة.' };
    const code = String(studentCode), advisor = String(advisorUsername);
    const { data: student, error: studentError } = await client.from('profiles').select('student_code,advisor_username')
      .eq('student_code', code).eq('role', 'student').maybeSingle();
    if (studentError) return { ok: false, error: studentError.message };
    if (!student) return { ok: false, error: 'لم يُعثر على ملف الطالب لتحديث الإسناد.' };
    const { data: advisorProfile, error: advisorError } = await client.from('profiles').select('username')
      .eq('username', advisor).eq('role', 'advisor').eq('is_active', true).maybeSingle();
    if (advisorError) return { ok: false, error: advisorError.message };
    if (!advisorProfile) return { ok: false, error: 'حساب المرشد غير موجود أو غير مفعّل.' };
    const { data: oldAssignment, error: readAssignmentError } = await client.from('advisor_assignments')
      .select('student_code,advisor_username').eq('student_code', code).maybeSingle();
    if (readAssignmentError) return { ok: false, error: readAssignmentError.message };
    const { error: assignError } = await client.from('advisor_assignments').upsert(
      { student_code: code, advisor_username: advisor }, { onConflict: 'student_code' }
    );
    if (assignError) return { ok: false, error: assignError.message };
    const { data, error } = await client.from('profiles').update({ advisor_username: advisor })
      .eq('student_code', code).eq('role', 'student').select('student_code').maybeSingle();
    if (!error && data) return { ok: true };
    let rollbackError = null;
    if (oldAssignment) {
      const rollback = await client.from('advisor_assignments').upsert(oldAssignment, { onConflict: 'student_code' });
      rollbackError = rollback.error;
    } else {
      const rollback = await client.from('advisor_assignments').delete().eq('student_code', code);
      rollbackError = rollback.error;
    }
    const message = error ? error.message : 'لم يُعثر على ملف الطالب لتحديث الإسناد.';
    return { ok: false, error: rollbackError ? message + ' كما تعذر التراجع عن التحديث الجزئي: ' + rollbackError.message : message };
  }
  async function updateStudentAcademic(studentCode, patch) {
    if (!online) return { ok: false, error: 'قاعدة البيانات غير متصلة.' };
    const row = { gpa: patch.gpa == null ? null : Number(patch.gpa) };
    if (patch.program !== undefined) row.program_id = patch.program || null;
    if (patch.dept !== undefined) row.dept_id = patch.dept || null;
    const { data, error } = await client.from('profiles').update(row).eq('student_code', String(studentCode))
      .eq('role', 'student').select('student_code').maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: 'لم يُعثر على ملف الطالب لتحديثه.' };
    return { ok: true };
  }
  async function updateStudentImport(studentCode, data) {
    if (!online) return { ok: false, error: 'قاعدة البيانات غير متصلة.' };
    const row = {};
    const map = {
      name: 'full_name', level: 'level', program: 'program_id', dept: 'dept_id',
      phone: 'phone', gpa: 'gpa', completedHours: 'completed_hours',
      advisor: 'advisor_username'
    };
    Object.keys(map).forEach(key => {
      if (data[key] !== undefined && String(data[key]).trim() !== '') row[map[key]] = data[key];
    });
    const { data: updated, error } = await client.from('profiles').update(row)
      .eq('student_code', String(studentCode)).eq('role', 'student').select('student_code').maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!updated) return { ok: false, error: 'لم يُعثر على ملف الطالب لتحديثه.' };
    return { ok: true };
  }

  async function listStudents() {
    if (!online) return [];
    try {
      const { data, error } = await queryWithRetry(
        () => client.from('profiles').select('*').eq('role', 'student').order('full_name'), 'listStudents');
      if (error) { noteReadError('students', error); return []; }
      clearReadError('students');
      return (data || []).map(mapProfile);
    } catch (e) { noteReadError('students', e); console.error(e); return []; }
  }

  /* Round 10 — دليل مرشدي الأقران (جدول peer_advisors) */
  function mapPeerAdvisor(r) {
    return { id: r.id, name: r.name, level: r.level, program: r.program, dept: r.dept_id, photo: r.photo_url || '', whatsapp: r.whatsapp || '', telegram: r.telegram || '', active: r.is_active !== false, order: r.sort_order || 0, demo: false };
  }
  async function listPeerAdvisors() {
    if (!online) return [];
    const { data } = await client.from('peer_advisors').select('*').order('sort_order', { ascending: true });
    return (data || []).map(mapPeerAdvisor);
  }
  async function savePeerAdvisor(p) {
    if (!online) return { ok: false };
    const row = { id: p.id, name: p.name, level: p.level, program: p.program || null, dept_id: p.dept || null, dept_name: null, photo_url: p.photo || null, whatsapp: p.whatsapp || null, telegram: p.telegram || null, sort_order: p.order || 0, is_active: p.active !== false, updated_at: new Date().toISOString() };
    const { error } = await client.from('peer_advisors').upsert(row, { onConflict: 'id' });
    if (error) throw error;
    return { ok: true };
  }
  async function deletePeerAdvisor(id) {
    if (!online) return { ok: false };
    await client.from('peer_advisors').delete().eq('id', id);
    return { ok: true };
  }

  async function listUsers() {
    if (!online) return [];
    const { data } = await client.from('profiles').select('*').order('role');
    return (data || []).map(mapProfile);
  }

  async function pushNotification(to, message) {
    if (!online || !to) return;
    try { await withTimeout(client.from('notifications').insert({ to_username: to, message }), 'pushNotification'); } catch (_) {}
  }

  async function listNotifications(username) {
    if (!online) return [];
    const { data } = await client
      .from('notifications')
      .select('*')
      .eq('to_username', username)
      .order('created_at', { ascending: false })
      .limit(50);
    return (data || []).map(n => ({
      id: n.id, to: n.to_username, text: n.message, read: n.is_read, at: n.created_at
    }));
  }

  async function markNotificationsRead(username) {
    if (!online) return;
    await client.from('notifications').update({ is_read: true }).eq('to_username', username).eq('is_read', false);
  }

  async function getSiteContent() {
    if (!online) return null;
    const { data } = await client.from('site_content').select('*');
    if (!data) return null;
    const o = {};
    data.forEach(r => { o[r.key] = r.value; });
    return o;
  }

  async function saveSiteContent(obj) {
    if (!online) return;
    const rows = Object.entries(obj).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() }));
    await client.from('site_content').upsert(rows);
  }

  async function changePassword(username, newPass) {
    if (!online) return { ok: false };
    const { error } = await client.from('profiles').update({ password_hash: await hashPw(newPass) }).eq('username', username);
    return { ok: !error, error: error?.message };
  }

  /* Round 10 — نقل منصب: تغيير دور مستخدم (المنصب ينتقل لشخص آخر). التوجيه
     في التطبيق يتم حسب الدور، فالطلبات المعلقة تتبع الدور تلقائياً. */
  async function updateUserRole(username, role) {
    if (!online) return { ok: false };
    const { error } = await client.from('profiles').update({ role, updated_at: new Date().toISOString() }).eq('username', username);
    return { ok: !error, error: error?.message };
  }

  window.DB = {
    init, isOnline: () => online,
    ready: () => readyPromise || Promise.resolve(online),
    /* Round 8: انتظار جاهزية قاعدة البيانات بمهلة — لا يعلّق المتصل أبداً.
       يُرجع {ok, timedOut} حتى يعرف المتصل أن الاتصال لم يكتمل. */
    readyTimed: (ms) => {
      const p = readyPromise || Promise.resolve(online);
      const timeoutMs = (typeof ms === 'number' && ms > 0) ? ms : 8000;
      return Promise.race([
        Promise.resolve(p).then(ok => ({ ok: !!ok, timedOut: false })),
        new Promise(res => setTimeout(() => res({ ok: false, timedOut: true }), timeoutMs))
      ]);
    },
    getSdkInfo: () => ({ source: sdkSource, loaded: !!(window.supabase && window.supabase.createClient), error: sdkError }),
    /* Round 8: تشخيص مرئي لحالة الاتصال (الوضع، مصدر المكتبة، آخر خطأ). */
    getDiag: () => {
      const configured = !!(window.SUPABASE_URL || window.FOS_BACKEND_URL);
      return {
        configured,
        online,
        sdkSource,
        sdkLoaded: !!(window.supabase && window.supabase.createClient),
        sdkError,
        lastError: (() => { const v = Object.values(readErrors); return v.length ? v.join('؛ ') : ''; })(),
        readErrors: Object.assign({}, readErrors)
      };
    },
    getReadErrors: () => Object.assign({}, readErrors),
    getLastError: () => { const v = Object.values(readErrors); return v.length ? v.join('؛ ') : ''; },
    login, registerStudent, loadGrades, verifyPassword, createUser,
    listApplications, loadHistory, createApplication, updateApplication,
    getApplication, addHistory, syncProfile,
    listServiceRequests, createServiceRequest, updateServiceRequest,
    getPeriods, setPeriod, getAssignments, setAssignment, updateStudentAcademic, updateStudentImport,
    listStudents, listUsers,
    listPeerAdvisors, savePeerAdvisor, deletePeerAdvisor,
    pushNotification, listNotifications, markNotificationsRead,
    getSiteContent, saveSiteContent, changePassword, updateUserRole
  };
})();
