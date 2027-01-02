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
