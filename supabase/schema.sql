-- Clinic Token: run this whole file once in Supabase > SQL Editor. It is safe to run again.
-- Row level security is ON for every table and there are no policies, so the browser can never read the data.
-- Only the server (service role / secret key) can, and the server decides who sees what.

-- ===== Login =====
create table if not exists users (
  mobile text primary key,
  name text,
  created_at timestamptz not null default now()
);
create table if not exists otps (
  mobile text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0
);

-- ===== Clinics (created by the super admin) =====
create table if not exists clinics (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  address text,
  district text,
  state text,
  pincode text,
  phone2 text,
  landline text,
  landline2 text,
  phone text,                       -- the clinic's own number, shown to patients
  hours_text text,                  -- for example "Mon-Sat 9-1, 5-9"
  owner_mobile text not null,
  status text not null default 'active' check (status in ('pending', 'active', 'suspended')),
  max_doctors int not null default 1 check (max_doctors between 0 and 100),
  max_nurses int not null default 1 check (max_nurses between 0 and 100),
  patient_login boolean not null default true,   -- false = the clinic page shows only guest booking (no patient login)
  advance_days int not null default 14 check (advance_days between 0 and 60),   -- how many days ahead patients may pre-book. The owner sets it.
  valid_till date,                  -- null = no end date. After this day no new tokens are issued.
  valid_from date,                  -- null = already started. Before this day the clinic does not take tokens (a demo or a plan that starts later).
  plan text not null default 'paid' check (plan in ('demo', 'paid')),   -- demo = a trial with from and to dates
  deleted_at timestamptz,           -- set by the super admin: the clinic disappears for everybody but can be restored
  logo text,                        -- small image as a data URL (png / jpeg / webp), served by /api/public/clinic/<code>/logo
  logo_version int not null default 0,   -- 0 = no logo; goes up on every upload so browsers reload it
  created_at timestamptz not null default now()
);

-- role: owner (runs the clinic), nurse (front desk) or doctor (sees only their own queue; doctor_id says which one).
-- Nurses beyond the plan limit get active = false.
alter table clinics add column if not exists state text;
alter table clinics add column if not exists pincode text;
alter table clinics add column if not exists phone2 text;       -- second mobile (optional)
alter table clinics add column if not exists landline text;     -- landline 1 (optional), digits with the STD code
alter table clinics add column if not exists landline2 text;
alter table clinics add column if not exists billing_type text check (billing_type in ('standard', 'per_token'));
alter table clinics add column if not exists billing_rate numeric(12,2) check (billing_rate >= 0);
alter table clinics add column if not exists valid_from date;
alter table clinics add column if not exists plan text not null default 'paid' check (plan in ('demo', 'paid'));
alter table clinics add column if not exists deleted_at timestamptz;
alter table clinics add column if not exists advance_days int not null default 14 check (advance_days between 0 and 60);

create table if not exists clinic_staff (
  clinic_id bigint not null references clinics(id) on delete cascade,
  mobile text not null,
  name text,
  role text not null default 'nurse' check (role in ('owner', 'nurse', 'doctor')),
  doctor_id bigint,
  doctor_ids bigint[],   -- nurses only: the doctors this nurse handles; null = all doctors of the clinic
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (clinic_id, mobile)
);
alter table clinic_staff add column if not exists doctor_ids bigint[];
create index if not exists clinic_staff_mobile_idx on clinic_staff (mobile);

-- ===== Doctors and their calendar =====
create table if not exists doctors (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  name text not null,
  speciality text,
  qualification text,                         -- for example "MBBS, MD"
  experience_years int check (experience_years between 0 and 70),
  fee int check (fee between 0 and 100000),   -- consultation fee in rupees, shown to patients
  languages text,                             -- for example "Tamil, English"
  about text,
  mobile text,                                -- the doctor's own login number (optional)
  consult_minutes int not null default 10 check (consult_minutes between 3 and 120), -- time given to one patient = slot length
  max_per_day int not null default 40 check (max_per_day between 1 and 500),
  advance_days int not null default 14 check (advance_days between 0 and 60),         -- no longer used: the clinic-wide clinics.advance_days decides
  break_from timestamptz,                     -- a short break today (phone call, emergency patient). Null = none.
  break_until timestamptz,
  break_reason text,
  photo_version int not null default 0,       -- 0 = no profile picture (the image is in doctor_photos)
  queue_state text not null default 'open' check (queue_state in ('open', 'break', 'closed')),
  active boolean not null default true,       -- false when the clinic is over its doctor limit
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table doctors add column if not exists break_from timestamptz;
alter table doctors add column if not exists break_until timestamptz;
alter table doctors add column if not exists break_reason text;
alter table doctors add column if not exists photo_version int not null default 0;
create index if not exists doctors_clinic_idx on doctors (clinic_id);

-- Weekly timetable. weekday: 0 = Sunday ... 6 = Saturday. Several rows per day make a break (e.g. 9-13 and 17-21).
create table if not exists doctor_hours (
  id bigint generated always as identity primary key,
  doctor_id bigint not null references doctors(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (start_time < end_time)
);
create index if not exists doctor_hours_idx on doctor_hours (doctor_id, weekday);

-- Changes for one date: a leave (whole day off) or custom hours that replace the weekly timetable for that date.
create table if not exists doctor_days (
  id bigint generated always as identity primary key,
  doctor_id bigint not null references doctors(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('leave', 'custom')),
  start_time time,
  end_time time,
  note text,
  check ((kind = 'leave') or (start_time is not null and end_time is not null and start_time < end_time))
);
create index if not exists doctor_days_idx on doctor_days (doctor_id, day);

-- Doctor profile pictures live in their own table so the doctor list stays light.
create table if not exists doctor_photos (
  doctor_id bigint primary key references doctors(id) on delete cascade,
  photo text not null
);
alter table doctor_photos enable row level security;

-- Days the whole clinic is closed (holiday, function). Set by the owner.
create table if not exists clinic_closed_days (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  day date not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (clinic_id, day)
);
alter table clinic_closed_days enable row level security;

-- ===== Leave requests =====
-- A doctor or nurse picks dates and gives a reason. The owner approves or rejects. Approving a doctor's request puts a leave
-- on those dates and cancels the open tokens of that doctor on them.
create table if not exists leave_requests (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  mobile text not null,                       -- who asks (their login number)
  role text not null check (role in ('doctor', 'nurse')),
  doctor_id bigint references doctors(id) on delete cascade,   -- set for a doctor's request
  name text not null,
  days date[] not null check (cardinality(days) between 1 and 31),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by text,
  decided_at timestamptz,
  decision_note text,
  cancelled_tokens int not null default 0,    -- how many patient tokens the approval cancelled
  created_at timestamptz not null default now()
);
create index if not exists leave_requests_clinic_idx on leave_requests (clinic_id, status, created_at desc);
create index if not exists leave_requests_mobile_idx on leave_requests (clinic_id, mobile);
alter table leave_requests enable row level security;

-- ===== Tokens / appointments =====
create table if not exists tokens (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  doctor_id bigint not null references doctors(id),
  day date not null,                -- the Indian calendar day of the visit. Numbers restart every day, per doctor.
  number int not null,
  slot_at timestamptz,              -- the booked time. null for a walk-in token.
  code text not null unique,        -- the secret in the patient's link
  name text not null,
  mobile text,                      -- optional for walk-ins
  status text not null default 'waiting' check (status in ('waiting', 'serving', 'done', 'skipped', 'cancelled')),
  source text not null default 'online' check (source in ('online', 'guest', 'nurse', 'walkin')),  -- online = logged-in patient, guest = no login
  postponed int not null default 0,   -- how many times the patient moved their turn back
  ip_hash text,
  queue_ts timestamptz not null default now(),   -- the line is ordered by this. For a booking it is the slot time.
  created_at timestamptz not null default now(),
  called_at timestamptz,
  finished_at timestamptz,
  issued_sent_at timestamptz,
  n5_sent_at timestamptz,           -- the "5 before you / 3 before you / you are next" alerts
  n3_sent_at timestamptz,
  n1_sent_at timestamptz,
  called_sent_at timestamptz,
  unique (doctor_id, day, number)
);
create index if not exists tokens_line_idx on tokens (doctor_id, day, status, queue_ts, id);
create index if not exists tokens_mobile_idx on tokens (mobile, day);
create index if not exists tokens_clinic_day_idx on tokens (clinic_id, day);
-- Two people can never hold the same slot.
create unique index if not exists tokens_slot_uniq on tokens (doctor_id, slot_at) where slot_at is not null and status <> 'cancelled';

-- In-app notifications = the patient's notification history (push is only one way to deliver them).
create table if not exists notifications (
  id bigint generated always as identity primary key,
  mobile text not null,
  token_id bigint references tokens(id) on delete set null,
  kind text not null,
  title text not null,
  body text not null,
  url text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_mobile_idx on notifications (mobile, created_at desc);

create table if not exists push_subs (
  endpoint text primary key,
  mobile text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subs_mobile_idx on push_subs (mobile);

-- Every SMS attempt, so you can see usage per clinic and per month.
create table if not exists sms_log (
  id bigint generated always as identity primary key,
  clinic_id bigint references clinics(id) on delete set null,
  mobile text not null,
  kind text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists sms_log_month_idx on sms_log (created_at, clinic_id);

alter table users enable row level security;
alter table otps enable row level security;
alter table clinics enable row level security;
alter table clinic_staff enable row level security;
alter table doctors enable row level security;
alter table doctor_hours enable row level security;
alter table doctor_days enable row level security;
alter table tokens enable row level security;
alter table notifications enable row level security;
alter table push_subs enable row level security;
alter table sms_log enable row level security;

-- ===== Plan limits =====
-- The first N doctors (and nurses) by the time they were added stay active; anyone added after that becomes inactive.
-- Raise the limit and they become active again. Call this whenever a limit changes.
create or replace function enforce_limits(p_clinic bigint) returns jsonb language plpgsql as $$
declare
  c clinics%rowtype;
  d_off int;
  n_off int;
begin
  select * into c from clinics where id = p_clinic for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;

  update doctors d set active = (r.rn <= c.max_doctors)
    from (select id, row_number() over (order by created_at, id) rn from doctors where clinic_id = p_clinic and deleted_at is null) r
    where d.id = r.id and d.active is distinct from (r.rn <= c.max_doctors);

  update clinic_staff s set active = (r.rn <= c.max_nurses)
    from (select mobile, row_number() over (order by created_at, mobile) rn from clinic_staff where clinic_id = p_clinic and role = 'nurse') r
    where s.clinic_id = p_clinic and s.mobile = r.mobile and s.active is distinct from (r.rn <= c.max_nurses);

  select count(*) into d_off from doctors where clinic_id = p_clinic and deleted_at is null and not active;
  select count(*) into n_off from clinic_staff where clinic_id = p_clinic and role = 'nurse' and not active;
  return jsonb_build_object('ok', true, 'inactiveDoctors', d_off, 'inactiveNurses', n_off);
end $$;

-- ===== Atomic queue operations =====
-- Each function locks the doctor row first, so two people pressing buttons at the same moment can never get the same
-- token number or call two patients at once.

-- p_force: the desk adds an extra token when the day is full or the queue is closed (the doctor is staying longer).
drop function if exists issue_token(bigint, bigint, date, text, text, text, text, text, timestamptz);
create or replace function issue_token(
  p_clinic bigint, p_doctor bigint, p_day date, p_name text, p_mobile text, p_source text, p_ip text, p_code text,
  p_slot timestamptz default null, p_force boolean default false
) returns jsonb language plpgsql as $$
declare
  c clinics%rowtype;
  d doctors%rowtype;
  issued int;
  last_no int;
  ip_count int;
  t tokens%rowtype;
begin
  select * into d from doctors where id = p_doctor and clinic_id = p_clinic and deleted_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select * into c from clinics where id = p_clinic;
  if c.status <> 'active' or c.deleted_at is not null then return jsonb_build_object('ok', false, 'error', 'NOT_ACTIVE'); end if;
  if c.valid_from is not null and c.valid_from > p_day then return jsonb_build_object('ok', false, 'error', 'NOT_STARTED'); end if;
  if c.valid_till is not null and c.valid_till < p_day then return jsonb_build_object('ok', false, 'error', 'EXPIRED'); end if;
  if not d.active then return jsonb_build_object('ok', false, 'error', 'DOCTOR_INACTIVE'); end if;
  -- Only a walk-in token (no booked time) depends on the doctor being open right now.
  if p_slot is null and not p_force and d.queue_state <> 'open' then return jsonb_build_object('ok', false, 'error', 'CLOSED'); end if;

  if p_mobile is not null and exists (
    select 1 from tokens where doctor_id = p_doctor and day = p_day and mobile = p_mobile and status in ('waiting', 'serving')
      -- a guest booking never proved the number, so it must not block the real owner of that number
      and (p_source = 'guest' or source <> 'guest')
  ) then
    -- Do not reveal the existing token: its link is a secret.
    return jsonb_build_object('ok', false, 'error', 'ALREADY');
  end if;

  if p_source in ('online', 'guest') and p_ip is not null then
    select count(*) into ip_count from tokens
      where clinic_id = p_clinic and day = p_day and source in ('online', 'guest') and ip_hash = p_ip;
    if ip_count >= 8 then return jsonb_build_object('ok', false, 'error', 'TOO_MANY'); end if;
  end if;

  select count(*) filter (where status <> 'cancelled'), coalesce(max(number), 0)
    into issued, last_no from tokens where doctor_id = p_doctor and day = p_day;
  if issued >= d.max_per_day and not p_force then return jsonb_build_object('ok', false, 'error', 'FULL'); end if;

  begin
    insert into tokens (clinic_id, doctor_id, day, number, slot_at, queue_ts, code, name, mobile, source, ip_hash)
      values (p_clinic, p_doctor, p_day, last_no + 1, p_slot, coalesce(p_slot, now()), p_code, p_name, p_mobile, p_source, p_ip)
      returning * into t;
  exception when unique_violation then
    if exists (select 1 from tokens where doctor_id = p_doctor and slot_at = p_slot and status <> 'cancelled') then
      return jsonb_build_object('ok', false, 'error', 'SLOT_TAKEN');
    end if;
    raise;
  end;
  return jsonb_build_object('ok', true, 'token', to_jsonb(t) - 'ip_hash');
end $$;

-- Finish whoever is being served, then call a patient: the given token, or the next one in line.
create or replace function call_token(p_clinic bigint, p_doctor bigint, p_day date, p_token bigint default null)
returns jsonb language plpgsql as $$
declare
  nid bigint;
  t tokens%rowtype;
begin
  perform 1 from doctors where id = p_doctor and clinic_id = p_clinic and deleted_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;

  if p_token is null then
    select id into nid from tokens
      where doctor_id = p_doctor and day = p_day and status = 'waiting'
      order by queue_ts, id limit 1;
  else
    select id into nid from tokens
      where id = p_token and doctor_id = p_doctor and day = p_day and status in ('waiting', 'skipped');
    if nid is null then return jsonb_build_object('ok', false, 'error', 'BAD_STATE'); end if;
  end if;

  update tokens set status = 'done', finished_at = now()
    where doctor_id = p_doctor and day = p_day and status = 'serving';

  if nid is null then return jsonb_build_object('ok', true, 'serving', null); end if;
  update tokens set status = 'serving', called_at = now(), finished_at = null where id = nid returning * into t;
  return jsonb_build_object('ok', true, 'serving', to_jsonb(t) - 'ip_hash');
end $$;

-- done | skip | cancel | requeue
create or replace function token_action(p_clinic bigint, p_token bigint, p_action text)
returns jsonb language plpgsql as $$
declare
  t tokens%rowtype;
  did bigint;
begin
  select doctor_id into did from tokens where id = p_token and clinic_id = p_clinic;
  if did is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  perform 1 from doctors where id = did for update;
  select * into t from tokens where id = p_token and clinic_id = p_clinic for update;

  if p_action = 'done' and t.status = 'serving' then
    update tokens set status = 'done', finished_at = now() where id = t.id returning * into t;
  elsif p_action = 'skip' and t.status in ('waiting', 'serving') then
    update tokens set status = 'skipped', finished_at = case when t.status = 'serving' then now() else finished_at end
      where id = t.id returning * into t;
  elsif p_action = 'cancel' and t.status in ('waiting', 'skipped') then
    update tokens set status = 'cancelled', finished_at = now() where id = t.id returning * into t;
  elsif p_action = 'requeue' and t.status = 'skipped' then
    update tokens set status = 'waiting', queue_ts = now(), n5_sent_at = null, n3_sent_at = null, n1_sent_at = null,
      called_sent_at = null, called_at = null, finished_at = null where id = t.id returning * into t;
  else
    return jsonb_build_object('ok', false, 'error', 'BAD_STATE');
  end if;
  return jsonb_build_object('ok', true, 'token', to_jsonb(t) - 'ip_hash');
end $$;

-- The patient lets `p_skip` more patients go before them. Only a waiting token of today, at most twice, and only when somebody is behind.
create or replace function token_postpone(p_clinic bigint, p_token bigint, p_day date, p_skip int)
returns jsonb language plpgsql as $$
declare
  t tokens%rowtype;
  did bigint;
  ahead_now int;
  behind int;
  pivot timestamptz;
begin
  select doctor_id into did from tokens where id = p_token and clinic_id = p_clinic;
  if did is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  perform 1 from doctors where id = did for update;
  select * into t from tokens where id = p_token for update;
  if t.status <> 'waiting' or t.day <> p_day or p_skip < 1 or p_skip > 500 then
    return jsonb_build_object('ok', false, 'error', 'BAD_STATE');
  end if;
  if t.postponed >= 2 then return jsonb_build_object('ok', false, 'error', 'LIMIT_REACHED'); end if;

  select count(*) into ahead_now from tokens
    where doctor_id = did and day = p_day and status = 'waiting' and (queue_ts, id) < (t.queue_ts, t.id);
  select count(*) into behind from tokens
    where doctor_id = did and day = p_day and status = 'waiting' and (queue_ts, id) > (t.queue_ts, t.id);
  if behind = 0 then return jsonb_build_object('ok', false, 'error', 'NOBODY_BEHIND'); end if;

  -- the (ahead_now + p_skip)-th other waiting patient; if there are fewer, the last one
  select queue_ts into pivot from tokens
    where doctor_id = did and day = p_day and status = 'waiting' and id <> t.id
    order by queue_ts, id offset least(ahead_now + p_skip, ahead_now + behind) - 1 limit 1;

  update tokens set queue_ts = pivot + interval '1 microsecond', postponed = postponed + 1,
      n5_sent_at = null, n3_sent_at = null, n1_sent_at = null
    where id = t.id returning * into t;
  return jsonb_build_object('ok', true, 'token', to_jsonb(t) - 'ip_hash');
end $$;

-- ===== Access =====
-- Only the server may use the functions.
revoke all on function enforce_limits(bigint) from public;
revoke all on function issue_token(bigint, bigint, date, text, text, text, text, text, timestamptz, boolean) from public;
revoke all on function call_token(bigint, bigint, date, bigint) from public;
revoke all on function token_action(bigint, bigint, text) from public;
revoke all on function token_postpone(bigint, bigint, date, int) from public;

-- Newer Supabase projects do not give the server role access to tables made in the SQL editor, so grant it here.
-- The browser roles (anon, authenticated) get nothing at all.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function enforce_limits(bigint) to service_role;
grant execute on function issue_token(bigint, bigint, date, text, text, text, text, text, timestamptz, boolean) to service_role;
grant execute on function call_token(bigint, bigint, date, bigint) to service_role;
grant execute on function token_action(bigint, bigint, text) to service_role;
grant execute on function token_postpone(bigint, bigint, date, int) to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ---------- billing (v2.12): what each clinic pays, recorded by the super admin ----------
create table if not exists clinic_payments (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),   -- the subscription month, 1st to last day
  billing_type text not null check (billing_type in ('standard', 'per_token')),
  rate numeric(12,2) not null,                -- monthly amount (standard) or amount per token (per_token) at that time
  tokens_counted int not null default 0,      -- served tokens that month (skipped and cancelled are not counted)
  amount_due numeric(12,2) not null,          -- worked out by the server when the payment was recorded
  discount numeric(12,2) not null default 0 check (discount >= 0),
  amount_paid numeric(12,2) not null check (amount_paid >= 0),
  mode text not null check (mode in ('upi', 'cash', 'bank', 'card', 'cheque', 'other')),
  reference text,                             -- UPI / transaction / cheque number
  note text,
  paid_on date not null,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists clinic_payments_clinic_idx on clinic_payments (clinic_id, month);
alter table clinic_payments enable row level security;

-- Tokens of a clinic between two days, by status (the billing page counts every status except skipped and cancelled).
create or replace function token_counts(p_clinic bigint, p_from date, p_to date)
returns table (status text, n bigint) language sql stable as $$
  select t.status, count(*) from tokens t where t.clinic_id = p_clinic and t.day >= p_from and t.day < p_to group by t.status
$$;
revoke all on function token_counts(bigint, date, date) from public;
grant execute on function token_counts(bigint, date, date) to service_role;

-- ---------- v2.17: built for millions of rows ----------
-- 1) Indexes for every foreign key and every hot query (a missing one makes deletes and counts scan the whole table).
create index if not exists notifications_token_idx on notifications (token_id) where token_id is not null;
create index if not exists sms_log_clinic_idx on sms_log (clinic_id, created_at);
create index if not exists tokens_day_idx on tokens (day, clinic_id, status);                 -- the super admin's "tokens today per clinic"
create index if not exists tokens_ip_idx on tokens (clinic_id, day, ip_hash) where ip_hash is not null;   -- the 8-per-day guest limit
create index if not exists tokens_history_idx on tokens (mobile, day desc, queue_ts desc) where mobile is not null and source <> 'guest';   -- a patient's own history
create index if not exists clinics_list_idx on clinics (created_at desc);

-- 2) The logo moves out of the clinics row, like doctor photos, so the clinics table stays light.
create table if not exists clinic_logos (
  clinic_id bigint primary key references clinics(id) on delete cascade,
  logo text not null
);
alter table clinic_logos enable row level security;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clinics' and column_name = 'logo') then
    insert into clinic_logos (clinic_id, logo) select id, logo from clinics where logo is not null on conflict do nothing;
    alter table clinics drop column logo;
  end if;
end $$;

-- 3) Counting is done by the database, never by downloading rows. One call gives everything the super admin's list needs for one page of clinics.
create or replace function admin_page_counts(p_ids bigint[], p_day date, p_since timestamptz)
returns table (clinic_id bigint, tokens_today int, sms_month int, doctors int, inactive_doctors int, nurses int, inactive_nurses int)
language sql stable as $$
  select c.id,
    (select count(*)::int from tokens t where t.clinic_id = c.id and t.day = p_day and t.status <> 'cancelled'),
    (select count(*)::int from sms_log s where s.clinic_id = c.id and s.created_at >= p_since and s.ok),
    (select count(*)::int from doctors d where d.clinic_id = c.id and d.deleted_at is null),
    (select count(*)::int from doctors d where d.clinic_id = c.id and d.deleted_at is null and not d.active),
    (select count(*)::int from clinic_staff m where m.clinic_id = c.id and m.role = 'nurse'),
    (select count(*)::int from clinic_staff m where m.clinic_id = c.id and m.role = 'nurse' and not m.active)
  from clinics c where c.id = any(p_ids)
$$;
revoke all on function admin_page_counts(bigint[], date, timestamptz) from public;
grant execute on function admin_page_counts(bigint[], date, timestamptz) to service_role;

-- The owner's stats: one row per day, doctor, status and source (never one row per token).
create or replace function stats_rows(p_clinic bigint, p_from date, p_to date)
returns table (doctor_id bigint, day date, status text, source text, n int, consult_n int, consult_min numeric)
language sql stable as $$
  select t.doctor_id, t.day, t.status, t.source, count(*)::int,
    count(*) filter (where t.called_at is not null and t.finished_at is not null and t.finished_at - t.called_at between interval '0' and interval '3 hours')::int,
    coalesce(sum(extract(epoch from (t.finished_at - t.called_at)) / 60) filter (where t.called_at is not null and t.finished_at is not null and t.finished_at - t.called_at between interval '0' and interval '3 hours'), 0)
  from tokens t where t.clinic_id = p_clinic and t.day >= p_from and t.day <= p_to
  group by t.doctor_id, t.day, t.status, t.source
$$;
revoke all on function stats_rows(bigint, date, date) from public;
grant execute on function stats_rows(bigint, date, date) to service_role;

-- 4) Old rows that nobody needs are removed so the small tables stay small. Run it once a day (see the README).
create or replace function purge_old_rows() returns jsonb language plpgsql as $$
declare a int; b int; c int;
begin
  delete from notifications where created_at < now() - interval '90 days'; get diagnostics a = row_count;
  delete from sms_log where created_at < now() - interval '400 days'; get diagnostics b = row_count;
  delete from otps where expires_at < now() - interval '1 day'; get diagnostics c = row_count;
  return jsonb_build_object('notifications', a, 'sms_log', b, 'otps', c);
end $$;
revoke all on function purge_old_rows() from public;
grant execute on function purge_old_rows() to service_role;

-- v2.20: gender of doctors and nurses; why the clinic cancelled a token (null = not cancelled by the clinic)
alter table doctors add column if not exists gender text;
alter table clinic_staff add column if not exists gender text;
alter table tokens add column if not exists cancel_reason text;

-- the desk's waiting list: an extra patient with no time, called after everybody in the line
alter table tokens add column if not exists waitlist boolean not null default false;

-- true: the patient picked no time, the system gave the slot (their page shows the live time)
alter table tokens add column if not exists auto_time boolean not null default false;
-- set once, so the "1 hour before your time" reminder is never sent twice
alter table tokens add column if not exists reminder_sent_at timestamptz;

-- v2.21: doctors and nurses can switch off the "new booking" push
alter table clinic_staff add column if not exists notify boolean not null default true;

-- v2.22: next visits
-- "Next visit": when a patient should come again, set by the clinic or by the patient. Safe to run again.
create table if not exists next_visits (
  id bigint generated always as identity primary key,
  clinic_id bigint not null references clinics(id) on delete cascade,
  doctor_id bigint not null references doctors(id) on delete cascade,
  mobile text,                                   -- null: a desk token without a number (on the clinic's list, no reminder)
  name text not null,
  due_on date not null,
  reason text,
  created_by text not null check (created_by in ('staff', 'patient')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  reminded_before_at timestamptz,                -- the reminder two days ahead, sent once
  reminded_day_at timestamptz                    -- the reminder on the day, sent once
);
create index if not exists next_visits_mobile_idx on next_visits (mobile, due_on) where cancelled_at is null;
create index if not exists next_visits_clinic_idx on next_visits (clinic_id, due_on) where cancelled_at is null;
create index if not exists next_visits_due_idx on next_visits (due_on) where cancelled_at is null;
create index if not exists next_visits_doctor_idx on next_visits (doctor_id);
alter table next_visits enable row level security;
