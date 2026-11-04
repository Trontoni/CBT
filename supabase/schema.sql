-- ============================================================================
-- APLIKASI CBT FORMAL INDONESIA — SKEMA SUPABASE
-- Jalankan seluruh file ini di Supabase SQL Editor (Project > SQL Editor).
-- Skrip bersifat idempotent: aman dijalankan ulang.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. ENUMS
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('admin', 'user');
  end if;
  if not exists (select 1 from pg_type where typname = 'question_type') then
    create type public.question_type as enum (
      'multiple_choice',        -- PG tunggal
      'complex_multiple_choice',-- PG kompleks (jawaban > 1)
      'true_false',             -- Benar / Salah
      'weighted_scale'          -- TKP dengan bobot 1-5
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'session_status') then
    create type public.session_status as enum ('ongoing', 'submitted', 'reset');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. TABEL
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  full_name text not null,
  role public.user_role not null default 'user',
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  is_free_tier boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.class_claim_codes (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  code text unique not null,
  max_uses integer not null default 0, -- 0 = tanpa batas
  used_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_classes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (user_id, class_id)
);

create table if not exists public.question_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  duration_minutes integer not null default 100,
  passing_grade_rules jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.question_packages(id) on delete cascade,
  category text not null,
  type public.question_type not null default 'multiple_choice',
  question_text text not null,
  image_url text,
  options jsonb not null default '[]'::jsonb,
  explanation text,
  score_weight numeric not null default 1,
  created_at timestamptz not null default now()
);

-- Kompatibilitas dengan database versi sebelumnya (v3).
alter table public.questions
  add column if not exists score_weight numeric not null default 1;

create table if not exists public.exam_assignments (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.question_packages(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null,
  start_time timestamptz,
  end_time timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.exam_assignments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status public.session_status not null default 'ongoing',
  answers jsonb not null default '{}'::jsonb,
  total_score numeric not null default 0,
  score_per_category jsonb not null default '{}'::jsonb,
  violation_count integer not null default 0
);

-- Pengaturan global situs (judul, deskripsi, logo, warna tema).
create table if not exists public.app_settings (
  id smallint primary key default 1 check (id = 1),
  app_name text not null default 'CBT Indonesia',
  app_description text not null default 'Platform tryout Computer Based Test untuk CPNS, PPPK, UTBK-SNBT, dan TKA.',
  logo_url text,
  primary_color text not null default '#1E40AF',
  accent_color text not null default '#0F766E',
  show_landing boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- Satu sesi berjalan per peserta per ujian (sesi berstatus 'reset' tidak dihitung).
create unique index if not exists exam_sessions_one_ongoing_idx
  on public.exam_sessions (assignment_id, user_id)
  where status = 'ongoing';

create index if not exists questions_package_idx on public.questions (package_id);
create index if not exists questions_category_idx on public.questions (package_id, category);
create index if not exists exam_sessions_user_idx on public.exam_sessions (user_id, status);
create index if not exists exam_sessions_assignment_idx on public.exam_sessions (assignment_id);
create index if not exists user_classes_user_idx on public.user_classes (user_id);
create index if not exists user_classes_class_idx on public.user_classes (class_id);
create index if not exists exam_assignments_class_idx on public.exam_assignments (class_id);

-- ---------------------------------------------------------------------------
-- 3. HELPER FUNCTIONS (SECURITY DEFINER agar tidak rekursif terhadap RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.has_class_access(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_classes
    where user_id = auth.uid() and class_id = p_class_id
  );
$$;

-- Peserta boleh membaca paket soal yang ditugaskan ke kelasnya (assignment aktif).
create or replace function public.has_package_access(p_package_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.exam_assignments a
    join public.user_classes uc on uc.class_id = a.class_id
    where a.package_id = p_package_id
      and uc.user_id = auth.uid()
      and a.is_active = true
  );
$$;

-- Peserta bisa membaca soal untuk sesi miliknya (mengerjakan maupun pembahasan),
-- termasuk jika admin menonaktifkan assignment di kemudian hari.
create or replace function public.has_session_for_package(p_package_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.exam_sessions s
    join public.exam_assignments a on a.id = s.assignment_id
    where s.user_id = auth.uid()
      and s.status in ('ongoing', 'submitted')
      and a.package_id = p_package_id
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. TRIGGER: USER BARU -> PROFILE + FREE TIER CLASS
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_free_class_id uuid;
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, v_full_name, 'user')
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name);

  select id into v_free_class_id
  from public.classes
  where is_free_tier = true
  order by created_at
  limit 1;

  if v_free_class_id is null then
    insert into public.classes (name, description, is_free_tier)
    values ('Free Tier', 'Kelas bawaan untuk pengguna baru', true)
    returning id into v_free_class_id;
  end if;

  insert into public.user_classes (user_id, class_id)
  values (new.id, v_free_class_id)
  on conflict (user_id, class_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Cegah peserta menaikkan role dirinya sendiri lewat UPDATE profiles.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() null berarti eksekusi langsung dari SQL Editor / service role.
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Perubahan role hanya dapat dilakukan oleh admin';
  end if;
  if new.id is distinct from old.id and auth.uid() is not null then
    raise exception 'ID profil tidak boleh diubah';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------------------------------------------------------------------------
-- 5. RPC: KLAIM KODE KELAS
-- ---------------------------------------------------------------------------
create or replace function public.claim_class_code(p_code text)
returns table (class_id uuid, class_name text, already_member boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code public.class_claim_codes%rowtype;
  v_class_name text;
  v_rows integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan. Silakan login ulang.';
  end if;

  if p_code is null or length(trim(p_code)) = 0 then
    raise exception 'Kode klaim wajib diisi.';
  end if;

  select * into v_code
  from public.class_claim_codes
  where upper(code) = upper(trim(p_code))
  for update;

  if not found then
    raise exception 'Kode klaim tidak valid.';
  end if;

  if not v_code.is_active then
    raise exception 'Kode klaim sudah tidak aktif.';
  end if;

  if v_code.max_uses > 0 and v_code.used_count >= v_code.max_uses then
    raise exception 'Kuota penggunaan kode ini sudah habis.';
  end if;

  select name into v_class_name from public.classes where id = v_code.class_id;

  insert into public.user_classes (user_id, class_id)
  values (auth.uid(), v_code.class_id)
  on conflict (user_id, class_id) do nothing;

  get diagnostics v_rows = row_count;

  if v_rows > 0 then
    update public.class_claim_codes
      set used_count = used_count + 1
      where id = v_code.id;
  end if;

  return query
    select v_code.class_id, v_class_name, v_rows = 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5b. RPC: ADMIN MENGUBAH ROLE PENGGUNA
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang dapat mengubah role pengguna.';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;

-- ---------------------------------------------------------------------------
-- 5c. RPC UJIAN (kunci jawaban tidak pernah dikirim ke browser peserta)
-- ---------------------------------------------------------------------------

-- Mulai atau lanjutkan sesi ujian; mengembalikan soal TANPA kunci/bobot.
create or replace function public.start_exam_session(p_assignment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_assignment public.exam_assignments%rowtype;
  v_package public.question_packages%rowtype;
  v_session public.exam_sessions%rowtype;
  v_deadline timestamptz;
  v_questions jsonb;
begin
  if v_user is null then
    raise exception 'Sesi login tidak ditemukan. Silakan login ulang.';
  end if;

  select * into v_assignment from public.exam_assignments where id = p_assignment_id;
  if not found then
    raise exception 'Ujian tidak ditemukan.';
  end if;
  if not v_assignment.is_active then
    raise exception 'Ujian sudah tidak aktif.';
  end if;
  if not public.has_class_access(v_assignment.class_id) then
    raise exception 'Anda tidak terdaftar pada kelas ujian ini.';
  end if;

  select * into v_package from public.question_packages where id = v_assignment.package_id;
  if not found then
    raise exception 'Paket soal tidak ditemukan.';
  end if;

  select * into v_session
  from public.exam_sessions
  where assignment_id = p_assignment_id
    and user_id = v_user
    and status in ('ongoing', 'submitted')
  order by started_at desc
  limit 1;

  if found and v_session.status = 'submitted' then
    return jsonb_build_object(
      'session_id', v_session.id,
      'status', v_session.status,
      'started_at', v_session.started_at,
      'deadline', coalesce(v_session.submitted_at, now()),
      'assignment_title', v_assignment.title,
      'package_title', v_package.title,
      'package_description', v_package.description,
      'duration_minutes', v_package.duration_minutes,
      'answers', coalesce(v_session.answers, '{}'::jsonb),
      'violation_count', v_session.violation_count,
      'questions', '[]'::jsonb
    );
  end if;

  if not found then
    -- Jadwal hanya membatasi sesi BARU; sesi berjalan tetap bisa dilanjutkan
    -- dan dikumpulkan (deadline tetap dibatasi end_time).
    if v_assignment.start_time is not null and now() < v_assignment.start_time then
      raise exception 'Ujian belum dibuka. Jadwal mulai %.',
        to_char(v_assignment.start_time at time zone 'Asia/Jakarta', 'DD Mon YYYY HH24:MI');
    end if;
    if v_assignment.end_time is not null and now() > v_assignment.end_time then
      raise exception 'Waktu ujian sudah berakhir.';
    end if;

    insert into public.exam_sessions (assignment_id, user_id)
    values (p_assignment_id, v_user)
    returning * into v_session;
  end if;

  v_deadline := v_session.started_at + make_interval(mins => greatest(v_package.duration_minutes, 1));
  if v_assignment.end_time is not null and v_assignment.end_time < v_deadline then
    v_deadline := v_assignment.end_time;
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', q.id,
               'category', q.category,
               'type', q.type,
               'question_text', q.question_text,
               'image_url', q.image_url,
               'options', coalesce((
                 select jsonb_agg(
                          jsonb_build_object(
                            'id', opt->>'id',
                            'text', coalesce(opt->>'text', ''),
                            'image_url', nullif(opt->>'image_url', '')
                          ) order by opt->>'id'
                        )
                 from jsonb_array_elements(coalesce(q.options, '[]'::jsonb)) opt
               ), '[]'::jsonb)
             ) order by q.created_at, q.id
           ),
           '[]'::jsonb
         )
  into v_questions
  from public.questions q
  where q.package_id = v_assignment.package_id;

  return jsonb_build_object(
    'session_id', v_session.id,
    'status', v_session.status,
    'started_at', v_session.started_at,
    'deadline', v_deadline,
    'assignment_title', v_assignment.title,
    'package_title', v_package.title,
    'package_description', v_package.description,
    'duration_minutes', v_package.duration_minutes,
    'answers', coalesce(v_session.answers, '{}'::jsonb),
    'violation_count', v_session.violation_count,
    'questions', v_questions
  );
end;
$$;

-- Penilaian dijalankan di database, bukan di browser.
create or replace function public.submit_exam_session(
  p_session_id uuid,
  p_answers jsonb,
  p_violation_count integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_package public.question_packages%rowtype;
  v_question record;
  v_option jsonb;
  v_selected jsonb;
  v_selected_ids text[] := '{}';
  v_correct_ids text[] := '{}';
  v_hits integer := 0;
  v_misses integer := 0;
  v_score numeric := 0;
  v_max numeric := 1;
  v_weight numeric := 1;
  v_total numeric := 0;
  v_max_total numeric := 0;
  v_correct_count integer := 0;
  v_category jsonb;
  v_categories jsonb := '{}'::jsonb;
  v_rules jsonb := '{}'::jsonb;
  v_total_questions integer := 0;
begin
  if v_user is null then
    raise exception 'Sesi login tidak ditemukan. Silakan login ulang.';
  end if;

  select * into v_session from public.exam_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;
  if v_session.user_id <> v_user then
    raise exception 'Sesi ujian ini bukan milik Anda.';
  end if;

  if v_session.status <> 'ongoing' then
    return jsonb_build_object(
      'already_submitted', true,
      'total_score', v_session.total_score,
      'max_score', 0,
      'correct_count', 0,
      'total_questions', 0,
      'score_per_category', v_session.score_per_category
    );
  end if;

  select p.* into v_package
  from public.question_packages p
  join public.exam_assignments a on a.package_id = p.id
  where a.id = v_session.assignment_id;

  if not found then
    raise exception 'Paket soal tidak ditemukan.';
  end if;

  v_rules := coalesce(v_package.passing_grade_rules, '{}'::jsonb);

  for v_question in
    select q.* from public.questions q
    where q.package_id = v_package.id
    order by q.created_at, q.id
  loop
    v_total_questions := v_total_questions + 1;
    v_selected := coalesce(p_answers -> v_question.id::text, '[]'::jsonb);
    if jsonb_typeof(v_selected) <> 'array' then
      v_selected := '[]'::jsonb;
    end if;

    select coalesce(array_agg(value), '{}')
      into v_selected_ids
      from jsonb_array_elements_text(v_selected) as value;

    select coalesce(array_agg(opt->>'id'), '{}')
      into v_correct_ids
      from jsonb_array_elements(coalesce(v_question.options, '[]'::jsonb)) opt
      where coalesce((opt->>'is_correct')::boolean, false);

    v_score := 0;
    v_max := 1;
    v_hits := 0;
    v_misses := 0;

    if v_question.type = 'weighted_scale' then
      v_max := 0;
      for v_option in select * from jsonb_array_elements(coalesce(v_question.options, '[]'::jsonb)) loop
        v_max := greatest(v_max, coalesce((v_option->>'weight')::numeric, 0));
      end loop;
      for v_option in select * from jsonb_array_elements(coalesce(v_question.options, '[]'::jsonb)) loop
        if (v_option->>'id') = any (v_selected_ids) then
          v_score := coalesce((v_option->>'weight')::numeric, 0);
          exit;
        end if;
      end loop;
    elsif v_question.type = 'complex_multiple_choice' then
      select count(*) into v_hits
      from unnest(v_selected_ids) as s
      where s = any (v_correct_ids);
      select count(*) into v_misses
      from unnest(v_selected_ids) as s
      where not (s = any (v_correct_ids));

      if coalesce(array_length(v_correct_ids, 1), 0) = 0 then
        v_score := 0;
      else
        v_score := greatest(0, least(1,
          (v_hits - v_misses)::numeric / array_length(v_correct_ids, 1)));
      end if;
      v_max := 1;
    else
      for v_option in select * from jsonb_array_elements(coalesce(v_question.options, '[]'::jsonb)) loop
        if (v_option->>'id') = any (v_selected_ids)
           and coalesce((v_option->>'is_correct')::boolean, false) then
          v_score := coalesce(nullif((v_option->>'weight')::numeric, 0), 1);
          exit;
        end if;
      end loop;
      v_max := 1;
    end if;

    v_weight := coalesce(nullif(v_question.score_weight, 0), 1);
    v_score := v_score * v_weight;
    v_max := v_max * v_weight;

    v_total := v_total + v_score;
    v_max_total := v_max_total + v_max;

    if v_max > 0 and v_score >= v_max then
      v_correct_count := v_correct_count + 1;
    end if;

    v_category := coalesce(
      v_categories -> v_question.category,
      jsonb_build_object(
        'score', 0,
        'max', 0,
        'passing', (v_rules ->> v_question.category)::numeric
      )
    );
    v_category := jsonb_set(
      v_category,
      '{score}',
      to_jsonb((v_category->>'score')::numeric + v_score)
    );
    v_category := jsonb_set(
      v_category,
      '{max}',
      to_jsonb((v_category->>'max')::numeric + v_max)
    );
    v_categories := jsonb_set(v_categories, array[v_question.category], v_category);
  end loop;

  update public.exam_sessions
  set status = 'submitted',
      submitted_at = now(),
      answers = coalesce(p_answers, '{}'::jsonb),
      violation_count = greatest(v_session.violation_count, coalesce(p_violation_count, 0)),
      total_score = round(v_total, 2),
      score_per_category = v_categories
  where id = p_session_id;

  return jsonb_build_object(
    'already_submitted', false,
    'total_score', round(v_total, 2),
    'max_score', round(v_max_total, 2),
    'correct_count', v_correct_count,
    'total_questions', v_total_questions,
    'score_per_category', v_categories
  );
end;
$$;

-- Pembahasan lengkap (kunci + bobot) hanya untuk sesi yang sudah dikumpulkan.
create or replace function public.get_session_review(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_package_id uuid;
  v_questions jsonb;
begin
  if v_user is null then
    raise exception 'Sesi login tidak ditemukan. Silakan login ulang.';
  end if;

  select * into v_session from public.exam_sessions where id = p_session_id;
  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;
  if v_session.user_id <> v_user and not public.is_admin() then
    raise exception 'Anda tidak berhak membuka sesi ini.';
  end if;
  if v_session.status <> 'submitted' then
    raise exception 'Pembahasan hanya tersedia setelah ujian dikumpulkan.';
  end if;

  select package_id into v_package_id
  from public.exam_assignments
  where id = v_session.assignment_id;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', q.id,
               'package_id', q.package_id,
               'category', q.category,
               'type', q.type,
               'question_text', q.question_text,
               'image_url', q.image_url,
               'explanation', q.explanation,
               'score_weight', q.score_weight,
               'options', coalesce(q.options, '[]'::jsonb)
             ) order by q.created_at, q.id
           ),
           '[]'::jsonb
         )
  into v_questions
  from public.questions q
  where q.package_id = v_package_id;

  return jsonb_build_object(
    'questions', v_questions,
    'answers', coalesce(v_session.answers, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.start_exam_session(uuid) to authenticated;
grant execute on function public.submit_exam_session(uuid, jsonb, integer) to authenticated;
grant execute on function public.get_session_review(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_claim_codes enable row level security;
alter table public.user_classes enable row level security;
alter table public.question_packages enable row level security;
alter table public.questions enable row level security;
alter table public.exam_assignments enable row level security;
alter table public.exam_sessions enable row level security;

-- profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- classes
drop policy if exists "classes_select_member_or_free" on public.classes;
create policy "classes_select_member_or_free" on public.classes
  for select to authenticated
  using (is_free_tier or public.is_admin() or public.has_class_access(id));

drop policy if exists "classes_admin_all" on public.classes;
create policy "classes_admin_all" on public.classes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- class_claim_codes (hanya admin; peserta memakai RPC claim_class_code)
drop policy if exists "claim_codes_admin_all" on public.class_claim_codes;
create policy "claim_codes_admin_all" on public.class_claim_codes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- user_classes
drop policy if exists "user_classes_select_own_or_admin" on public.user_classes;
create policy "user_classes_select_own_or_admin" on public.user_classes
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "user_classes_admin_all" on public.user_classes;
create policy "user_classes_admin_all" on public.user_classes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- question_packages
drop policy if exists "packages_select_assigned" on public.question_packages;
create policy "packages_select_assigned" on public.question_packages
  for select to authenticated
  using (
    public.is_admin()
    or public.has_package_access(id)
    or public.has_session_for_package(id)
  );

drop policy if exists "packages_admin_all" on public.question_packages;
create policy "packages_admin_all" on public.question_packages
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- questions: HANYA admin. Peserta menerima soal tanpa kunci lewat RPC
-- start_exam_session() dan pembahasan lewat get_session_review().
drop policy if exists "questions_select_assigned" on public.questions;
drop policy if exists "questions_select_admin" on public.questions;
create policy "questions_select_admin" on public.questions
  for select to authenticated
  using (public.is_admin());

drop policy if exists "questions_admin_all" on public.questions;
create policy "questions_admin_all" on public.questions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- exam_assignments
drop policy if exists "assignments_select_class" on public.exam_assignments;
create policy "assignments_select_class" on public.exam_assignments
  for select to authenticated
  using (public.is_admin() or public.has_class_access(class_id));

drop policy if exists "assignments_admin_all" on public.exam_assignments;
create policy "assignments_admin_all" on public.exam_assignments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- exam_sessions
drop policy if exists "sessions_select_own_or_admin" on public.exam_sessions;
create policy "sessions_select_own_or_admin" on public.exam_sessions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "sessions_insert_own" on public.exam_sessions;
create policy "sessions_insert_own" on public.exam_sessions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.exam_assignments a
      where a.id = assignment_id
        and public.has_class_access(a.class_id)
    )
  );

drop policy if exists "sessions_update_own_ongoing" on public.exam_sessions;
create policy "sessions_update_own_ongoing" on public.exam_sessions
  for update to authenticated
  using (user_id = auth.uid() and status = 'ongoing')
  with check (user_id = auth.uid() and status = 'ongoing');

-- app_settings: dapat dibaca semua pengunjung, hanya admin yang mengubah.
alter table public.app_settings enable row level security;

drop policy if exists "app_settings_public_read" on public.app_settings;
create policy "app_settings_public_read" on public.app_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "app_settings_admin_update" on public.app_settings;
create policy "app_settings_admin_update" on public.app_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke insert, delete on public.app_settings from authenticated;

drop policy if exists "sessions_admin_all" on public.exam_sessions;
create policy "sessions_admin_all" on public.exam_sessions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 7. HAK AKSES (GRANT)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on
  public.profiles,
  public.classes,
  public.class_claim_codes,
  public.user_classes,
  public.question_packages,
  public.questions,
  public.exam_assignments,
  public.exam_sessions
  to authenticated;

grant select on public.app_settings to anon, authenticated;
grant update on public.app_settings to authenticated;

grant insert, update, delete on
  public.classes,
  public.class_claim_codes,
  public.user_classes,
  public.question_packages,
  public.questions,
  public.exam_assignments,
  public.exam_sessions
  to authenticated;

grant insert, update, delete on public.profiles to authenticated;
-- Peserta hanya boleh memperbarui nama lengkapnya sendiri (bukan role/email).
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

grant execute on function public.claim_class_code(text) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_class_access(uuid) to authenticated;
grant execute on function public.has_package_access(uuid) to authenticated;
grant execute on function public.has_session_for_package(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. STORAGE UNTUK GAMBAR SOAL (bucket publik, unggah khusus admin)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('question-images', 'question-images', true)
on conflict (id) do nothing;

drop policy if exists "question_images_public_read" on storage.objects;
create policy "question_images_public_read" on storage.objects
  for select to public
  using (bucket_id = 'question-images');

drop policy if exists "question_images_admin_write" on storage.objects;
create policy "question_images_admin_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and public.is_admin());

drop policy if exists "question_images_admin_update" on storage.objects;
create policy "question_images_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'question-images' and public.is_admin());

drop policy if exists "question_images_admin_delete" on storage.objects;
create policy "question_images_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and public.is_admin());

-- ---------------------------------------------------------------------------
-- 9. LANGKAH MANUAL SETELAH SKRIP INI
-- ---------------------------------------------------------------------------
-- a) Daftar 1 akun lewat halaman /register.
-- b) Jadikan akun tersebut admin:
--      update public.profiles set role = 'admin' where email = 'admin@contoh.id';
-- c) (Opsional) Nonaktifkan konfirmasi email di Authentication > Providers > Email,
--    agar peserta bisa langsung login setelah mendaftar.
