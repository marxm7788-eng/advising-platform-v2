-- ============================================================================
-- schema.sql — قاعدة بيانات منصة الإرشاد الأكاديمي والخدمات الطلابية
-- كلية العلوم — جامعة سوهاج (منصة advising-platform-v2)
-- ============================================================================
-- التنفيذ: في مشروع Supabase الجديد ← SQL Editor ← لصق هذا الملف كاملاً ← Run.
-- بعده (اختياري): نفّذ seed_faculty.sql لاستيراد أعضاء هيئة التدريس (386 عضواً).
-- الحقول مطابقة لحقول المنصة الحالية (FOS_SEED + طبقة 28-db.js):
--   profiles ← users / mapProfile | applications ← requests / mapApp
--   service_requests ← شؤون الطلاب (63-student-services.js)
--   application_history | student_grades | periods | advisor_assignments
--   notifications | site_content | faculty_members
-- ============================================================================

create extension if not exists "pgcrypto";

-- --------------------------------------------------------------------------
-- بيانات مرجعية: الأقسام العلمية والبرامج (من FOS_SEED)
-- --------------------------------------------------------------------------
create table if not exists public.departments (
  id text primary key,
  name_ar text not null,
  name_en text,
  section text
);

create table if not exists public.programs (
  id text primary key,
  dept_id text references public.departments (id),
  name_ar text not null,
  type text check (type in ('general', 'special')),
  section text
);

insert into public.departments (id, name_ar, name_en, section) values
  ('math', 'الرياضيات', 'Mathematics', 'physical'),
  ('phys', 'الفيزياء', 'Physics', 'physical'),
  ('chem', 'الكيمياء', 'Chemistry', 'physical'),
  ('zoo', 'علم الحيوان', 'Zoology', 'biological'),
  ('bot', 'النبات والميكروبيولوجي', 'Botany & Microbiology', 'biological'),
  ('geo', 'الجيولوجيا', 'Geology', 'geological')
on conflict (id) do nothing;

insert into public.programs (id, dept_id, name_ar, type, section) values
  ('برنامج الرياضيات', 'math', 'برنامج الرياضيات', 'general', 'physical'),
  ('برنامج الفيزياء', 'phys', 'برنامج الفيزياء', 'general', 'physical'),
  ('برنامج الكيمياء', 'chem', 'برنامج الكيمياء', 'general', 'physical'),
  ('برنامج الميكروبيولوجي والكيمياء', 'bot', 'برنامج الميكروبيولوجي والكيمياء', 'general', 'biological'),
  ('برنامج النبات والكيمياء', 'bot', 'برنامج النبات والكيمياء', 'general', 'biological'),
  ('برنامج علم الحيوان والكيمياء', 'zoo', 'برنامج علم الحيوان والكيمياء', 'general', 'biological'),
  ('برنامج الجيولوجيا', 'geo', 'برنامج الجيولوجيا', 'general', 'geological'),
  ('برنامج الجيولوجيا والكيمياء', 'geo', 'برنامج الجيولوجيا والكيمياء', 'general', 'geological'),
  ('برنامج الجيوفيزياء', 'geo', 'برنامج الجيوفيزياء', 'general', 'geological'),
  ('برنامج الكيمياء الحيوية', 'chem', 'برنامج الكيمياء الحيوية', 'special', 'special'),
  ('برنامج الجيولوجيا الهندسية ومواد البناء', 'geo', 'برنامج الجيولوجيا الهندسية ومواد البناء', 'special', 'special'),
  ('برنامج الفيزياء الحيوية الطبية', 'phys', 'برنامج الفيزياء الحيوية الطبية', 'special', 'special'),
  ('برنامج البيولوجيا الجزيئية والطفيليات', 'zoo', 'برنامج البيولوجيا الجزيئية والطفيليات', 'special', 'special'),
  ('برنامج التكنولوجيا الحيوية الجزيئية', 'bot', 'برنامج التكنولوجيا الحيوية الجزيئية', 'special', 'special'),
  ('برنامج الإحصاء الرياضي والبرمجة', 'math', 'برنامج الإحصاء الرياضي والبرمجة', 'special', 'special')
on conflict (id) do nothing;

-- --------------------------------------------------------------------------
-- المستخدمون (طلاب، مرشدون، منسقون، مدير وحدة، وكيل، عميد، شؤون طلاب، مدير نظام)
-- password_hash: بصيغة pbkdf2-sha256$... (تشفير Round 4) أو نص صريح للصفوف القديمة
--   التي تُرحَّل عند أول دخول. عند تفعيل Supabase Auth يصبح هذا العمود غير مستخدم
--   ويُربط الحساب عبر auth_id.
-- --------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_id uuid unique,
  username text unique not null,
  student_code text unique,
  password_hash text,
  full_name text not null,
  role text not null check (role in ('student','advisor','coordinator','manager','vice','dean','affairs','admin')),
  level text,
  program_id text references public.programs (id),
  dept_id text references public.departments (id),
  phone text,
  email text,
  gpa numeric(4,2),
  completed_hours integer not null default 0,
  total_hours integer not null default 140,
  advisor_username text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_username_idx on public.profiles (username);
create index if not exists profiles_student_code_idx on public.profiles (student_code);
create index if not exists profiles_role_dept_idx on public.profiles (role, dept_id);

-- --------------------------------------------------------------------------
-- أعضاء هيئة التدريس (يُستوردون من seed_faculty.sql — 386 عضواً)
-- --------------------------------------------------------------------------
create table if not exists public.faculty_members (
  id text primary key,
  name text not null,
  department text,
  dept_id text references public.departments (id),
  source text,
  created_at timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- طلبات الإرشاد الأكاديمي (بما فيها إرشاد الأقران form_type='peer')
-- id نصي مثل REQ-173... كما تنشئه المنصة. courses و request_metadata بصيغة JSON.
-- --------------------------------------------------------------------------
create table if not exists public.applications (
  id text primary key,
  form_type text not null,
  form_title text,
  student_name text not null,
  student_code text not null,
  level text,
  program text,
  dept_id text references public.departments (id),
  dept_name text,
  academic_year text,
  semester text,
  courses jsonb not null default '[]'::jsonb,
  student_notes text not null default '',
  phone text,
  completed_hours integer,
  registered_hours integer,
  request_metadata jsonb not null default '{}'::jsonb,
  transcript_path text,
  transcript_name text,
  status text not null default 'pending_advisor',
  current_step integer not null default 0,
  advisor_username text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applications_student_idx on public.applications (student_code);
create index if not exists applications_status_idx on public.applications (status);
create index if not exists applications_advisor_idx on public.applications (advisor_username);
create index if not exists applications_dept_idx on public.applications (dept_id);

-- --------------------------------------------------------------------------
-- سجل مسار الطلب (التدقيق): كل خطوة اعتماد/رفض/تنفيذ
-- --------------------------------------------------------------------------
create table if not exists public.application_history (
  id uuid primary key default gen_random_uuid(),
  application_id text not null references public.applications (id) on delete cascade,
  step_key text,
  actor_name text,
  actor_role text,
  action text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists application_history_app_idx on public.application_history (application_id);

-- --------------------------------------------------------------------------
-- طلبات شؤون الطلاب والخريجين (id مثل SCI-2026-000001، وكود متابعة 6 أرقام)
-- --------------------------------------------------------------------------
create table if not exists public.service_requests (
  id text primary key,
  code text,
  kind text not null check (kind in ('student','graduate')),
  level text,
  hours text,
  name text not null,
  program text,
  dept text,
  dept_name text,
  no text,
  phone text,
  email text,
  year text,
  services jsonb not null default '[]'::jsonb,
  survey jsonb default null,
  details text not null default '',
  status text not null default 'new',
  reply text not null default '',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_requests_status_idx on public.service_requests (status);
create index if not exists service_requests_dept_idx on public.service_requests (dept);
create index if not exists service_requests_creator_idx on public.service_requests (created_by);

-- --------------------------------------------------------------------------
-- درجات الطلاب
-- --------------------------------------------------------------------------
create table if not exists public.student_grades (
  id uuid primary key default gen_random_uuid(),
  student_code text not null,
  course_code text,
  grade text,
  hours integer,
  created_at timestamptz not null default now()
);
create index if not exists student_grades_code_idx on public.student_grades (student_code);

-- --------------------------------------------------------------------------
-- فترات فتح/إغلاق النماذج + إسناد المرشدين + الإشعارات + محتوى الموقع
-- --------------------------------------------------------------------------
create table if not exists public.periods (
  form_id text primary key,
  is_open boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.advisor_assignments (
  student_code text primary key,
  advisor_username text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  to_username text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_to_idx on public.notifications (to_username);

create table if not exists public.site_content (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

-- الجولة 10: دليل مرشدي الأقران
create table if not exists public.peer_advisors (
  id text primary key,
  name text not null,
  level text not null,
  program text,
  dept_id text references public.departments (id),
  dept_name text,
  photo_url text,
  whatsapp text,
  telegram text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists peer_advisors_order_idx on public.peer_advisors (sort_order);
create index if not exists peer_advisors_dept_idx on public.peer_advisors (dept_id);

-- --------------------------------------------------------------------------
-- تحديث updated_at تلقائياً
-- --------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists applications_updated_at on public.applications;
create trigger applications_updated_at before update on public.applications
  for each row execute function public.set_updated_at();
drop trigger if exists service_requests_updated_at on public.service_requests;
create trigger service_requests_updated_at before update on public.service_requests
  for each row execute function public.set_updated_at();
drop trigger if exists peer_advisors_updated_at on public.peer_advisors;
create trigger peer_advisors_updated_at before update on public.peer_advisors
  for each row execute function public.set_updated_at();

-- ============================================================================
-- الصلاحيات (Grants)
-- ============================================================================
grant select, insert, update, delete on public.departments, public.programs,
  public.profiles, public.faculty_members, public.applications,
  public.application_history, public.service_requests, public.student_grades,
  public.periods, public.advisor_assignments, public.notifications,
  public.site_content to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ============================================================================
-- أمان الصفوف RLS — القاعدة الذهبية: لا وصول إلا بسياسة صريحة
-- ============================================================================
alter table public.departments enable row level security;
alter table public.programs enable row level security;
alter table public.profiles enable row level security;
alter table public.faculty_members enable row level security;
alter table public.applications enable row level security;
alter table public.application_history enable row level security;
alter table public.service_requests enable row level security;
alter table public.student_grades enable row level security;
alter table public.periods enable row level security;
alter table public.advisor_assignments enable row level security;
alter table public.notifications enable row level security;
alter table public.site_content enable row level security;
alter table public.peer_advisors enable row level security;

-- بيانات مرجعية: قراءة عامة للجميع (الأقسام والبرامج وأعضاء هيئة التدريس)
create policy "ref_read_all" on public.departments for select to anon, authenticated using (true);
create policy "ref_read_all" on public.programs for select to anon, authenticated using (true);
create policy "faculty_read_all" on public.faculty_members for select to anon, authenticated using (true);

-- --------------------------------------------------------------------------
-- سياسات Supabase Auth (تُفعَّل تلقائياً عند ربط الحسابات بـ Supabase Auth
-- عبر profiles.auth_id — وهي الخطوة التالية بعد إنشاء المشروع).
-- القواعد: الطالب يرى طلباته فقط؛ موظف القسم يرى طلبات قسمه؛ المدير يرى الكل.
-- --------------------------------------------------------------------------

-- profiles: كل مستخدم يقرأ صفه، وموظفو قسمه يقرؤون صفوف طلاب قسمهم، والمدير يكتب الكل
create policy "profiles_read_own" on public.profiles for select to authenticated
  using (auth.uid() = auth_id);
create policy "profiles_read_dept_staff" on public.profiles for select to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or me.dept_id = profiles.dept_id)
  ));
create policy "profiles_admin_write" on public.profiles for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ));

-- applications: الطالب يرى طلباته؛ موظف القسم يرى طلبات قسمه؛ المدير يرى الكل
create policy "apps_read_student" on public.applications for select to authenticated
  using (student_code = (select student_code from public.profiles where auth_id = auth.uid()));
create policy "apps_read_dept_staff" on public.applications for select to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or me.dept_id = applications.dept_id)
  ));
create policy "apps_insert_student" on public.applications for insert to authenticated
  with check (student_code = (select student_code from public.profiles where auth_id = auth.uid()));
create policy "apps_update_staff" on public.applications for update to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or me.dept_id = applications.dept_id)
  ));

-- application_history: من يستطيع قراءة الطلب يستطيع قراءة سجله
create policy "history_read_via_app" on public.application_history for select to authenticated
  using (exists (
    select 1 from public.applications a
    where a.id = application_history.application_id
      and (
        a.student_code = (select student_code from public.profiles where auth_id = auth.uid())
        or exists (
          select 1 from public.profiles me
          where me.auth_id = auth.uid()
            and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
            and (me.role = 'admin' or me.dept_id = a.dept_id)
        )
      )
  ));
create policy "history_insert_staff" on public.application_history for insert to authenticated
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin','student')
  ));

-- service_requests: الطالب يرى طلباته (created_by = اسم المستخدم)؛ موظف القسم يرى طلبات قسمه
create policy "svc_read_own" on public.service_requests for select to authenticated
  using (created_by = (select username from public.profiles where auth_id = auth.uid()));
create policy "svc_read_dept_staff" on public.service_requests for select to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or me.dept_id = service_requests.dept)
  ));
create policy "svc_insert_own" on public.service_requests for insert to authenticated
  with check (created_by = (select username from public.profiles where auth_id = auth.uid()));
create policy "svc_update_staff" on public.service_requests for update to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or me.dept_id = service_requests.dept)
  ));

-- student_grades: الطالب يرى درجاته؛ موظف القسم يرى درجات طلاب قسمه
create policy "grades_read_own" on public.student_grades for select to authenticated
  using (student_code = (select student_code from public.profiles where auth_id = auth.uid()));
create policy "grades_read_dept_staff" on public.student_grades for select to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
      and (me.role = 'admin' or exists (
        select 1 from public.profiles st
        where st.student_code = student_grades.student_code and st.dept_id = me.dept_id
      ))
  ));

-- notifications: كل مستخدم يرى إشعاراته فقط
create policy "notif_read_own" on public.notifications for select to authenticated
  using (to_username = (select username from public.profiles where auth_id = auth.uid()));
create policy "notif_update_own" on public.notifications for update to authenticated
  using (to_username = (select username from public.profiles where auth_id = auth.uid()));

-- advisor_assignments: قراءة للموظفين، كتابة للمدير
create policy "assign_read_staff" on public.advisor_assignments for select to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid()
      and me.role in ('advisor','coordinator','manager','vice','dean','affairs','admin')
  ));
create policy "assign_write_admin" on public.advisor_assignments for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ));

-- periods / site_content: قراءة للجميع، كتابة للمدير
create policy "periods_read_all" on public.periods for select to anon, authenticated using (true);
create policy "periods_write_admin" on public.periods for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ));
create policy "content_read_all" on public.site_content for select to anon, authenticated using (true);
create policy "content_write_admin" on public.site_content for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role = 'admin'
  ));

-- peer_advisors: قراءة للجميع (الدليل ظاهر للطلاب)، كتابة للمدير ومدير الأقران
create policy "peer_read_all" on public.peer_advisors for select to anon, authenticated using (true);
create policy "peer_write_admin" on public.peer_advisors for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role in ('admin', 'manager', 'peer_director')
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role in ('admin', 'manager', 'peer_director')
  ));

-- ============================================================================
-- سياسات تجريبية مؤقتة لدور anon (التجربة فقط — تُحذف قبل أي بيانات حقيقية)
-- ============================================================================
-- لماذا توجد؟ المنصة حالياً تسجّل الدخول بنظامها الخاص (كلمة مرور محلية)،
-- وليس بـ Supabase Auth، فلا يوجد JWT يعرّف المستخدم لـ RLS. بدون هذه
-- السياسات سيرفض Supabase كل قراءة/كتابة أثناء التجربة.
-- القاعدة: هذه السياسات للتجربة ببيانات تجريبية فقط. قبل إدخال أي بيانات
-- حقيقية للطلاب: فعّل Supabase Auth، اربط profiles.auth_id، ثم احذف
-- كل سياسات trial_anon_* بالأمر في نهاية هذا الملف (مذكور في README).
-- ============================================================================
create policy "trial_anon_all_profiles" on public.profiles for all to anon using (true) with check (true);
create policy "trial_anon_all_applications" on public.applications for all to anon using (true) with check (true);
create policy "trial_anon_all_history" on public.application_history for all to anon using (true) with check (true);
create policy "trial_anon_all_service" on public.service_requests for all to anon using (true) with check (true);
create policy "trial_anon_all_grades" on public.student_grades for all to anon using (true) with check (true);
create policy "trial_anon_all_notif" on public.notifications for all to anon using (true) with check (true);
create policy "trial_anon_all_assign" on public.advisor_assignments for all to anon using (true) with check (true);
create policy "trial_anon_all_periods" on public.periods for all to anon using (true) with check (true);
create policy "trial_anon_all_content" on public.site_content for all to anon using (true) with check (true);
create policy "trial_anon_all_peer" on public.peer_advisors for all to anon using (true) with check (true);

-- أمر حذف السياسات التجريبية قبل الإنتاج (نفّذه بعد تفعيل Supabase Auth):
-- drop policy if exists "trial_anon_all_profiles" on public.profiles;
-- drop policy if exists "trial_anon_all_applications" on public.applications;
-- drop policy if exists "trial_anon_all_history" on public.application_history;
-- drop policy if exists "trial_anon_all_service" on public.service_requests;
-- drop policy if exists "trial_anon_all_grades" on public.student_grades;
-- drop policy if exists "trial_anon_all_notif" on public.notifications;
-- drop policy if exists "trial_anon_all_assign" on public.advisor_assignments;
-- drop policy if exists "trial_anon_all_periods" on public.periods;
-- drop policy if exists "trial_anon_all_peer" on public.peer_advisors;
-- drop policy if exists "trial_anon_all_content" on public.site_content;
