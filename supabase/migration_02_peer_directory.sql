-- ============================================================================
-- ترحيل لمرة واحدة — الجولة 10 (2026-12-11): دليل مرشدي الأقران
-- نفّذ هذا الملف في SQL Editor بمشروع Supabase الحالي (advising-platform-v2)
-- مرة واحدة فقط. آمن عند إعادة التنفيذ (if not exists).
-- ============================================================================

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

alter table public.peer_advisors enable row level security;

drop trigger if exists peer_advisors_updated_at on public.peer_advisors;
create trigger peer_advisors_updated_at before update on public.peer_advisors
  for each row execute function public.set_updated_at();

-- قراءة للجميع (الدليل ظاهر للطلاب)، كتابة للمدير ومدير الأقران (بعد Supabase Auth)
drop policy if exists "peer_read_all" on public.peer_advisors;
create policy "peer_read_all" on public.peer_advisors for select to anon, authenticated using (true);
drop policy if exists "peer_write_admin" on public.peer_advisors;
create policy "peer_write_admin" on public.peer_advisors for all to authenticated
  using (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role in ('admin', 'manager', 'peer_director')
  ))
  with check (exists (
    select 1 from public.profiles me
    where me.auth_id = auth.uid() and me.role in ('admin', 'manager', 'peer_director')
  ));

-- سياسة تجريبية مؤقتة (التجربة فقط — تُحذف قبل أي بيانات حقيقية، انظر SECURITY-NEXT.md)
drop policy if exists "trial_anon_all_peer" on public.peer_advisors;
create policy "trial_anon_all_peer" on public.peer_advisors for all to anon using (true) with check (true);
