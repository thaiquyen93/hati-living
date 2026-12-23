-- HATI LIVING — Pure PostgreSQL 3NF Schema (Flyway V1)
-- Standalone PostgreSQL (compatible with Local Docker PostgreSQL & Supabase Cloud PostgreSQL).
-- Actors: admin | saler | ctv

create extension if not exists pgcrypto;

create schema if not exists hati;
create schema if not exists hati_ops;

-- ---------------------------------------------------------------------------
-- 1. Helper triggers & sequences
-- ---------------------------------------------------------------------------
create sequence if not exists hati.user_code_admin_seq start 10;
create sequence if not exists hati.user_code_saler_seq start 10;
create sequence if not exists hati.user_code_ctv_seq start 10;
create sequence if not exists hati.room_code_seq start 10;
create sequence if not exists hati.visit_code_seq start 10;
create sequence if not exists hati.deposit_code_seq start 10;
create sequence if not exists hati.policy_version_seq start 10;

create or replace function hati.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Users, Account Locks, Commission Levels, Policy History & Staff Profiles
-- ---------------------------------------------------------------------------
create table hati.users (
  id                   uuid primary key default gen_random_uuid(),
  user_code            text not null unique,
  email                text not null,
  password_hash        text not null,
  full_name            text not null check (char_length(btrim(full_name)) between 1 and 120 and full_name !~ '[[:cntrl:]]'),
  phone                text check (phone is null or (char_length(phone) between 6 and 24 and phone ~ '^[+0-9() .-]{6,24}$')),
  avatar_path          text,
  role                 text not null check (role in ('admin', 'saler', 'ctv')),
  is_active            boolean not null default true,
  must_change_password boolean not null default false,
  last_login_at        timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index users_email_lower_uq on hati.users (lower(email));
create index users_role_active_idx on hati.users (role, is_active);

create or replace function hati.users_before_write()
returns trigger
language plpgsql
as $$
declare
  seq_val bigint;
begin
  new.email := lower(btrim(new.email));
  new.full_name := btrim(regexp_replace(new.full_name, '\s+', ' ', 'g'));
  new.phone := nullif(btrim(coalesce(new.phone, '')), '');
  if tg_op = 'INSERT' and nullif(btrim(coalesce(new.user_code, '')), '') is null then
    if new.role = 'admin' then
      seq_val := nextval('hati.user_code_admin_seq');
      new.user_code := 'ADM-' || lpad(seq_val::text, 3, '0');
    elsif new.role = 'saler' then
      seq_val := nextval('hati.user_code_saler_seq');
      new.user_code := 'SL-' || lpad(seq_val::text, 4, '0');
    else
      seq_val := nextval('hati.user_code_ctv_seq');
      new.user_code := 'CTV-' || lpad(seq_val::text, 4, '0');
    end if;
  else
    new.user_code := upper(btrim(new.user_code));
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger users_before_write_trg
  before insert or update on hati.users
  for each row execute function hati.users_before_write();

create table hati.account_locks (
  user_id   uuid primary key references hati.users(id) on delete cascade,
  locked_by uuid references hati.users(id),
  locked_at timestamptz not null default now(),
  reason    text check (reason is null or char_length(reason) <= 500)
);

-- Commission levels per role (saler / ctv)
create table hati.commission_levels (
  id         uuid primary key default gen_random_uuid(),
  role       text not null check (role in ('saler', 'ctv')),
  code       text not null unique check (code ~ '^[A-Z0-9_-]{2,24}$'),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  sort_order integer not null check (sort_order >= 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (role, sort_order)
);

-- Immutable policy versions (history of commission rules)
create table hati.commission_policy_versions (
  id             uuid primary key default gen_random_uuid(),
  version_no     integer not null unique default nextval('hati.policy_version_seq'),
  name           text not null check (char_length(btrim(name)) between 1 and 160),
  effective_from date not null,
  effective_to   date null check (effective_to is null or effective_to >= effective_from),
  status         text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  note           text check (note is null or char_length(note) <= 2000),
  created_by     uuid references hati.users(id),
  activated_at   timestamptz,
  created_at     timestamptz not null default now()
);
create unique index policy_one_active_uq on hati.commission_policy_versions ((true)) where status = 'active';

create or replace function hati.policy_version_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'policy_immutable' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'retired' then
      raise exception 'policy_immutable' using errcode = '42501';
    end if;
    if old.status = 'active' then
      if new.status <> 'retired'
         or new.version_no <> old.version_no
         or new.effective_from <> old.effective_from
         or new.name <> old.name then
        raise exception 'policy_immutable' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end
$$;

create trigger policy_version_guard_trg
  before update or delete on hati.commission_policy_versions
  for each row execute function hati.policy_version_guard();

-- Commission rules: (policy_version_id, level_id, closed_deals range) -> commission_pct & per_deal_bonus
create table hati.commission_policy_rules (
  id                uuid primary key default gen_random_uuid(),
  policy_version_id uuid not null references hati.commission_policy_versions(id) on delete cascade,
  level_id          uuid not null references hati.commission_levels(id),
  min_closed_deals  integer not null check (min_closed_deals >= 0),
  max_closed_deals  integer null check (max_closed_deals is null or max_closed_deals >= min_closed_deals),
  commission_pct    numeric(5,2) not null check (commission_pct >= 0 and commission_pct <= 100),
  per_deal_bonus    bigint not null default 0 check (per_deal_bonus >= 0),
  unique (policy_version_id, level_id, min_closed_deals)
);

create or replace function hati.policy_rule_guard()
returns trigger
language plpgsql
as $$
declare
  p_status text;
  v_pid uuid;
  v_lid uuid;
  v_min int;
  v_max int;
  v_id uuid;
begin
  v_pid := coalesce(new.policy_version_id, old.policy_version_id);
  select status into p_status from hati.commission_policy_versions where id = v_pid;
  if p_status is distinct from 'draft' then
    raise exception 'policy_immutable' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  v_lid := new.level_id; v_min := new.min_closed_deals; v_max := new.max_closed_deals; v_id := new.id;
  if exists (
    select 1 from hati.commission_policy_rules r
    where r.policy_version_id = v_pid
      and r.level_id = v_lid
      and r.id <> v_id
      and int4range(r.min_closed_deals, coalesce(r.max_closed_deals + 1, 2147483647), '[)')
       && int4range(v_min, coalesce(v_max + 1, 2147483647), '[)')
  ) then
    raise exception 'overlapping_policy_tier' using errcode = '22023';
  end if;
  return new;
end
$$;

create trigger policy_rule_guard_trg
  before insert or update or delete on hati.commission_policy_rules
  for each row execute function hati.policy_rule_guard();

-- Staff/CTV level assignment + payout bank details (1-1 with saler & ctv)
create table hati.staff_profiles (
  user_id           uuid primary key references hati.users(id) on delete cascade,
  level_id          uuid not null references hati.commission_levels(id),
  bank_name         text check (bank_name is null or char_length(bank_name) <= 120),
  bank_account_no   text check (bank_account_no is null or char_length(bank_account_no) <= 40),
  bank_account_name text check (bank_account_name is null or char_length(bank_account_name) <= 120),
  updated_by        uuid references hati.users(id),
  change_reason     text,
  updated_at        timestamptz not null default now()
);

create table hati.user_level_history (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references hati.users(id) on delete cascade,
  old_level_id   uuid null references hati.commission_levels(id),
  new_level_id   uuid not null references hati.commission_levels(id),
  effective_from date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  changed_by     uuid references hati.users(id),
  reason         text,
  created_at     timestamptz not null default now()
);
create index user_level_history_user_idx on hati.user_level_history (user_id, created_at desc);

create or replace function hati.staff_profile_guard()
returns trigger
language plpgsql
as $$
declare
  u_role text;
  lvl_role text;
begin
  select role into u_role from hati.users where id = new.user_id;
  if u_role is null or u_role not in ('saler', 'ctv') then
    raise exception 'profile_role_invalid' using errcode = '22023';
  end if;
  select role into lvl_role from hati.commission_levels where id = new.level_id;
  if lvl_role is distinct from u_role then
    raise exception 'level_role_mismatch' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger staff_profile_guard_trg
  before insert or update on hati.staff_profiles
  for each row execute function hati.staff_profile_guard();

create or replace function hati.staff_profile_log_level()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' or old.level_id is distinct from new.level_id then
    insert into hati.user_level_history (user_id, old_level_id, new_level_id, changed_by, reason)
    values (
      new.user_id,
      case when tg_op = 'INSERT' then null else old.level_id end,
      new.level_id,
      new.updated_by,
      coalesce(nullif(btrim(new.change_reason), ''), case when tg_op = 'INSERT' then 'Khởi tạo cấp bậc' else 'Cập nhật cấp bậc' end)
    );
  end if;
  return new;
end
$$;

create trigger staff_profile_log_level_trg
  after insert or update on hati.staff_profiles
  for each row execute function hati.staff_profile_log_level();

-- ---------------------------------------------------------------------------
-- 3. Landlords, Buildings, Rooms, Private Details, Room Media (3NF)
-- ---------------------------------------------------------------------------
create table hati.landlords (
  id         uuid primary key default gen_random_uuid(),
  full_name  text check (full_name is null or char_length(btrim(full_name)) <= 120),
  phone      text not null unique check (phone ~ '^[+0-9() .-]{6,24}$'),
  zalo       text check (zalo is null or char_length(zalo) <= 50),
  note       text check (note is null or char_length(note) <= 2000),
  created_by uuid references hati.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger landlords_touch_trg before update on hati.landlords for each row execute function hati.touch_updated_at();

create table hati.buildings (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' and char_length(code) between 2 and 20),
  name           text not null check (char_length(btrim(name)) between 2 and 120),
  is_single_room boolean not null default false,
  city           text not null check (char_length(btrim(city)) between 1 and 80),
  district       text not null check (char_length(btrim(district)) between 1 and 80),
  ward           text not null check (char_length(btrim(ward)) between 1 and 80),
  street         text not null check (char_length(btrim(street)) between 1 and 120),
  real_address   text not null check (char_length(btrim(real_address)) between 2 and 250),
  landlord_id    uuid references hati.landlords(id),
  public_note    text check (public_note is null or char_length(public_note) <= 2000),
  private_note   text check (private_note is null or char_length(private_note) <= 2000),
  is_archived    boolean not null default false,
  rev            integer not null default 1 check (rev >= 1),
  created_by     uuid references hati.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index buildings_location_idx on hati.buildings (district, ward, is_archived);
create trigger buildings_touch_trg before update on hati.buildings for each row execute function hati.touch_updated_at();

create table hati.rooms (
  id                    uuid primary key default gen_random_uuid(),
  building_id           uuid not null references hati.buildings(id),
  room_code             text not null check (room_code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  floor                 integer check (floor is null or floor between -5 and 200),
  unit_label            text check (unit_label is null or char_length(btrim(unit_label)) <= 30),
  room_name             text not null check (char_length(btrim(room_name)) between 2 and 200),
  price                 bigint not null check (price > 0 and price <= 9999999999),
  discount_price        bigint null check (discount_price is null or (discount_price > 0 and discount_price < price)),
  area                  numeric(8,2) check (area is null or (area > 0 and area <= 999999.99)),
  design                text not null check (design in (
                          'studio','duplex','1pn','2pn','3pn','gac','loft',
                          'one_bedroom','mezzanine','serviced_apartment','normal_room','penthouse','officetel'
                        )),
  move_in_time          text check (move_in_time is null or char_length(move_in_time) <= 100),
  deposit_months        numeric(4,2) check (deposit_months is null or deposit_months >= 0),
  description           text check (description is null or char_length(description) <= 6000),
  status                text not null default 'available' check (status in ('available','reserved','rented','maintenance')),
  approval_status       text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  rejection_reason      text check (rejection_reason is null or char_length(rejection_reason) <= 1000),
  created_by            uuid not null references hati.users(id),
  approved_by           uuid references hati.users(id),
  approved_at           timestamptz,
  last_verified_by      uuid references hati.users(id),
  last_verified_at      timestamptz,
  reserved_at           timestamptz,
  rented_at             timestamptz,
  expected_available_at date,
  deleted_at            timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index rooms_code_active_uq on hati.rooms (upper(room_code)) where deleted_at is null;
create index rooms_catalog_idx on hati.rooms (status, approval_status, created_at desc) where deleted_at is null;
create index rooms_building_idx on hati.rooms (building_id) where deleted_at is null;

create or replace function hati.rooms_before_write()
returns trigger
language plpgsql
as $$
declare
  seq_val bigint;
  clean_code text;
begin
  new.room_name := btrim(new.room_name);
  clean_code := upper(nullif(btrim(coalesce(new.room_code, '')), ''));
  if tg_op = 'INSERT' and clean_code is null then
    seq_val := nextval('hati.room_code_seq');
    new.room_code := 'HT-' || lpad(seq_val::text, 6, '0');
  else
    new.room_code := clean_code;
  end if;
  if new.room_code !~ '^[A-Z0-9][A-Z0-9_-]{1,31}$' then
    raise exception 'invalid_room_code' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if new.status = 'reserved' and old.status <> 'reserved' then
      new.reserved_at := coalesce(new.reserved_at, now());
    elsif new.status = 'rented' and old.status <> 'rented' then
      new.rented_at := coalesce(new.rented_at, now());
    end if;
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger rooms_before_write_trg
  before insert or update on hati.rooms
  for each row execute function hati.rooms_before_write();

create table hati.room_private_details (
  room_id                  uuid primary key references hati.rooms(id) on delete cascade,
  landlord_override_id     uuid null references hati.landlords(id),
  commission_type          text check (commission_type is null or commission_type in ('percentage','fixed','months','negotiable')),
  commission_value         numeric(14,2) check (commission_value is null or commission_value >= 0),
  commission_payment_terms text check (commission_payment_terms is null or char_length(commission_payment_terms) <= 500),
  commission_policy        text check (commission_policy is null or char_length(commission_policy) <= 2000),
  minimum_lease_months     integer check (minimum_lease_months is null or minimum_lease_months >= 1),
  internal_note            text check (internal_note is null or char_length(internal_note) <= 2000),
  updated_at               timestamptz not null default now(),
  check (commission_type is distinct from 'percentage' or commission_value is null or commission_value <= 100)
);
create trigger room_private_touch_trg before update on hati.room_private_details for each row execute function hati.touch_updated_at();

create table hati.room_media (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references hati.rooms(id) on delete cascade,
  media_type   text not null check (media_type in ('image', 'video')),
  storage_path text not null unique check (
    storage_path ~ '^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*$' and storage_path !~ '(^|/)\.\.?(/|$)'
  ),
  mime_type    text not null check (mime_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
  file_size    bigint not null check (file_size > 0 and file_size <= 52428800),
  sort_order   integer not null default 0 check (sort_order >= 0),
  is_cover     boolean not null default false,
  uploaded_by  uuid not null references hati.users(id),
  created_at   timestamptz not null default now(),
  check (media_type = 'image' or is_cover = false),
  check ((media_type = 'image' and mime_type like 'image/%') or (media_type = 'video' and mime_type like 'video/%'))
);
create unique index room_media_one_cover_uq on hati.room_media (room_id) where is_cover = true;
create unique index room_media_one_video_uq on hati.room_media (room_id) where media_type = 'video';
create index room_media_order_idx on hati.room_media (room_id, media_type, sort_order, created_at);

create or replace function hati.room_media_limit_guard()
returns trigger
language plpgsql
as $$
declare
  img_cnt int;
begin
  if new.media_type = 'image' then
    select count(*) into img_cnt
    from hati.room_media
    where room_id = new.room_id and media_type = 'image' and id <> new.id;
    if img_cnt >= 10 then
      raise exception 'too_many_images' using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;

create trigger room_media_limit_trg
  before insert or update on hati.room_media
  for each row execute function hati.room_media_limit_guard();

create table hati.room_delete_requests (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references hati.rooms(id) on delete cascade,
  reason          text not null check (char_length(btrim(reason)) between 3 and 500),
  status          text not null default 'pending' check (status in ('pending','approved','rejected','restored')),
  requested_by    uuid not null references hati.users(id),
  requested_at    timestamptz not null default now(),
  decided_by      uuid references hati.users(id),
  decided_at      timestamptz,
  decision_reason text
);
create unique index room_delete_one_pending_uq on hati.room_delete_requests (room_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- 4. Customers, Visits & Deposits (3NF)
-- ---------------------------------------------------------------------------
create table hati.customers (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (char_length(btrim(full_name)) between 1 and 120),
  phone      text not null unique check (phone ~ '^(\+[1-9][0-9]{6,14}|0[0-9]{8,10})$'),
  created_by uuid references hati.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_touch_trg before update on hati.customers for each row execute function hati.touch_updated_at();

create table hati.visits (
  id               uuid primary key default gen_random_uuid(),
  visit_code       text not null unique,
  room_id          uuid not null references hati.rooms(id),
  customer_id      uuid not null references hati.customers(id),
  ctv_id           uuid null references hati.users(id),
  saler_id         uuid null references hati.users(id),
  visit_source     text not null check (visit_source in ('ctv_referral', 'saler_direct')),
  scheduled_at     timestamptz not null,
  claimed_at       timestamptz,
  visited_at       timestamptz,
  status           text not null default 'pending_claim' check (
                     status in ('pending_claim', 'claimed', 'visited_no_deal', 'closed', 'cancelled')
                   ),
  customer_note    text check (customer_note is null or char_length(customer_note) <= 500),
  outcome_note     text check (outcome_note is null or char_length(outcome_note) <= 1000),
  cancelled_by     uuid references hati.users(id),
  cancelled_reason text check (cancelled_reason is null or char_length(cancelled_reason) <= 500),
  rev              integer not null default 1 check (rev >= 1),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check ((visit_source = 'ctv_referral' and ctv_id is not null) or (visit_source = 'saler_direct' and ctv_id is null and saler_id is not null)),
  check ((status = 'pending_claim' and saler_id is null) or (status = 'cancelled') or (saler_id is not null))
);
create unique index visits_no_dup_active_uq on hati.visits (room_id, customer_id, scheduled_at) where status <> 'cancelled';
create index visits_ctv_idx on hati.visits (ctv_id, scheduled_at desc);
create index visits_saler_idx on hati.visits (saler_id, scheduled_at desc);
create index visits_status_idx on hati.visits (status, scheduled_at desc);

create or replace function hati.visits_before_write()
returns trigger
language plpgsql
as $$
declare
  seq_val bigint;
begin
  if tg_op = 'INSERT' and nullif(btrim(coalesce(new.visit_code, '')), '') is null then
    seq_val := nextval('hati.visit_code_seq');
    new.visit_code := 'LD-' || lpad(seq_val::text, 8, '0');
  end if;
  if new.ctv_id is not null then
    if not exists (select 1 from hati.users u where u.id = new.ctv_id and u.role = 'ctv') then
      raise exception 'invalid_ctv' using errcode = '22023';
    end if;
  end if;
  if new.saler_id is not null then
    if not exists (select 1 from hati.users u where u.id = new.saler_id and u.role in ('saler', 'admin')) then
      raise exception 'invalid_saler' using errcode = '22023';
    end if;
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger visits_before_write_trg
  before insert or update on hati.visits
  for each row execute function hati.visits_before_write();

create table hati.deposits (
  id                        uuid primary key default gen_random_uuid(),
  deposit_code              text not null unique,
  visit_id                  uuid not null unique references hati.visits(id),
  deal_date                 date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  lease_months              integer not null default 12 check (lease_months >= 1 and lease_months <= 120),
  rent_price                bigint not null check (rent_price > 0),
  deposit_amount            bigint not null check (deposit_amount >= 0),
  landlord_commission_gross bigint not null check (landlord_commission_gross >= 0),
  customer_support_cost     bigint not null default 0 check (customer_support_cost >= 0),
  payroll_eligible          boolean not null default true,
  admin_commission_override bigint null check (admin_commission_override is null or admin_commission_override >= 0),
  status                    text not null default 'submitted' check (status in ('submitted','approved','rejected','cancelled')),
  submitted_by              uuid not null references hati.users(id),
  reviewed_by               uuid references hati.users(id),
  reviewed_at               timestamptz,
  review_note               text check (review_note is null or char_length(review_note) <= 500),
  rev                       integer not null default 1 check (rev >= 1),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index deposits_date_status_idx on hati.deposits (deal_date desc, status);

create or replace function hati.deposits_before_write()
returns trigger
language plpgsql
as $$
declare
  seq_val bigint;
begin
  if tg_op = 'INSERT' and nullif(btrim(coalesce(new.deposit_code, '')), '') is null then
    seq_val := nextval('hati.deposit_code_seq');
    new.deposit_code := 'DC-' || to_char(new.deal_date, 'YYYYMM') || '-' || lpad(seq_val::text, 4, '0');
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger deposits_before_write_trg
  before insert or update on hati.deposits
  for each row execute function hati.deposits_before_write();

create or replace function hati.deposits_sync_state()
returns trigger
language plpgsql
as $$
declare
  v hati.visits;
begin
  select * into v from hati.visits where id = new.visit_id for update;
  if not found then raise exception 'visit_not_found'; end if;

  if tg_op = 'INSERT' then
    if new.status = 'submitted' then
      update hati.rooms set status = 'reserved'
      where id = v.room_id and status = 'available' and deleted_at is null;
    end if;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'approved' then
      update hati.visits set status = 'closed', visited_at = coalesce(visited_at, now()) where id = v.id;
      update hati.rooms set status = 'rented' where id = v.room_id and deleted_at is null;
    elsif new.status in ('rejected', 'cancelled') then
      if old.status = 'approved' then
        update hati.visits set status = 'visited_no_deal' where id = v.id and status = 'closed';
      end if;
      update hati.rooms set status = 'available'
      where id = v.room_id and status in ('reserved', 'rented') and deleted_at is null
        and not exists (
          select 1 from hati.deposits d2 join hati.visits v2 on v2.id = d2.visit_id
          where v2.room_id = v.room_id and d2.id <> new.id and d2.status in ('submitted', 'approved')
        );
    elsif new.status = 'submitted' then
      update hati.rooms set status = 'reserved'
      where id = v.room_id and status = 'available' and deleted_at is null;
    end if;
  end if;
  return new;
end
$$;

create trigger deposits_sync_state_trg
  after insert or update on hati.deposits
  for each row execute function hati.deposits_sync_state();

create table hati.deposit_ledger (
  id             uuid primary key default gen_random_uuid(),
  deposit_id     uuid not null references hati.deposits(id) on delete cascade,
  entry_type     text not null check (entry_type in ('landlord_in','support_out','refund_out')),
  amount         bigint not null check (amount > 0),
  paid_on        date not null,
  method         text not null check (method in ('bank','cash','other')),
  reference_code text check (reference_code is null or char_length(reference_code) <= 100),
  note           text check (note is null or char_length(note) <= 500),
  created_by     uuid not null references hati.users(id),
  voided_at      timestamptz,
  voided_by      uuid references hati.users(id),
  void_reason    text,
  created_at     timestamptz not null default now()
);
create index deposit_ledger_dep_idx on hati.deposit_ledger (deposit_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Monthly Payroll & Immutable Snapshots
-- ---------------------------------------------------------------------------
create table hati.payroll_periods (
  id                uuid primary key default gen_random_uuid(),
  period_month      date not null unique check (date_trunc('month', period_month)::date = period_month),
  policy_version_id uuid not null references hati.commission_policy_versions(id),
  status            text not null default 'open' check (status in ('open','reconciling','locked')),
  locked_by         uuid references hati.users(id),
  locked_at         timestamptz,
  note              text check (note is null or char_length(note) <= 500),
  created_by        uuid not null references hati.users(id),
  created_at        timestamptz not null default now()
);

create table hati.payroll_adjustments (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references hati.payroll_periods(id) on delete cascade,
  user_id     uuid not null references hati.users(id),
  kind        text not null check (kind in ('bonus','deduction')),
  amount      bigint not null check (amount > 0),
  reason      text not null check (char_length(btrim(reason)) between 3 and 500),
  created_by  uuid not null references hati.users(id),
  voided_at   timestamptz,
  voided_by   uuid references hati.users(id),
  void_reason text,
  created_at  timestamptz not null default now()
);
create index payroll_adj_period_user_idx on hati.payroll_adjustments (period_id, user_id);

create table hati.payroll_payments (
  id             uuid primary key default gen_random_uuid(),
  period_id      uuid not null references hati.payroll_periods(id) on delete cascade,
  user_id        uuid not null references hati.users(id),
  amount         bigint not null check (amount > 0),
  paid_on        date not null,
  method         text not null check (method in ('bank','cash','other')),
  reference_code text check (reference_code is null or char_length(reference_code) <= 100),
  note           text check (note is null or char_length(note) <= 500),
  created_by     uuid not null references hati.users(id),
  voided_at      timestamptz,
  voided_by      uuid references hati.users(id),
  void_reason    text,
  created_at     timestamptz not null default now()
);
create index payroll_pay_period_user_idx on hati.payroll_payments (period_id, user_id);

create table hati.payroll_snapshots (
  id                      uuid primary key default gen_random_uuid(),
  period_id               uuid not null references hati.payroll_periods(id) on delete cascade,
  user_id                 uuid not null references hati.users(id),
  level_id                uuid not null references hati.commission_levels(id),
  policy_rule_id          uuid null references hati.commission_policy_rules(id),
  successful_visits_count integer not null check (successful_visits_count >= 0),
  closed_deals_count      integer not null check (closed_deals_count >= 0),
  net_revenue             bigint not null check (net_revenue >= 0),
  applied_pct             numeric(5,2) not null check (applied_pct >= 0 and applied_pct <= 100),
  calculated_commission   bigint not null check (calculated_commission >= 0),
  adjustment_amount       bigint not null,
  total_payable           bigint not null check (total_payable >= 0),
  locked_at               timestamptz not null default now(),
  unique (period_id, user_id)
);

create or replace function hati.payroll_snapshot_guard()
returns trigger
language plpgsql
as $$
declare
  st text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    raise exception 'payroll_snapshot_immutable' using errcode = '42501';
  end if;
  select status into st from hati.payroll_periods where id = new.period_id;
  if st is distinct from 'locked' then
    raise exception 'payroll_period_not_locked' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger payroll_snapshot_guard_trg
  before insert or update or delete on hati.payroll_snapshots
  for each row execute function hati.payroll_snapshot_guard();

-- ---------------------------------------------------------------------------
-- 6. Audit Logs, Display Settings, News & Notifications
-- ---------------------------------------------------------------------------
create table hati.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id   uuid,
  action      text not null,
  actor_id    uuid references hati.users(id),
  reason      text,
  old_data    text,
  new_data    text,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on hati.audit_logs (entity_type, entity_id, created_at desc);

create table hati.display_settings (
  setting_key text primary key check (setting_key in ('display')),
  setting_val text not null,
  rev         integer not null default 1 check (rev >= 1),
  updated_by  uuid references hati.users(id),
  updated_at  timestamptz not null default now()
);

create table hati.news_posts (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null,
  kind        text not null default 'news' check (kind in ('news','honor')),
  layout      text not null default 'mixed' check (layout in ('mixed','image','text')),
  areas_json  text not null default '["workspace"]',
  roles_json  text not null default '["admin","saler","ctv"]',
  images_json text not null default '[]',
  pinned      boolean not null default false,
  priority    boolean not null default false,
  sort_order  integer not null default 0,
  is_enabled  boolean not null default true,
  starts_at   timestamptz,
  ends_at     timestamptz,
  version     integer not null default 1,
  created_by  uuid references hati.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table hati.news_acks (
  post_id  uuid not null references hati.news_posts(id) on delete cascade,
  user_id  uuid not null references hati.users(id) on delete cascade,
  is_popup boolean not null default false,
  acked_at timestamptz not null default now(),
  primary key (post_id, user_id, is_popup)
);

create table hati.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references hati.users(id) on delete cascade,
  event_key  text not null,
  title      text not null,
  body       text,
  href       text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);

-- ---------------------------------------------------------------------------
-- 7. Telegram Ops (hati_ops)
-- ---------------------------------------------------------------------------
create table hati_ops.bot_chats (
  chat_id        text primary key check (chat_id ~ '^-[0-9]+$'),
  title          text not null default '',
  chat_type      text not null default 'group',
  bot_status     text not null default 'member',
  migrated_to_id text,
  last_seen      timestamptz not null default now()
);

create table hati_ops.telegram_settings (
  setting_key text primary key check (setting_key in ('deposit_group')),
  chat_id     text references hati_ops.bot_chats(chat_id),
  state       text not null default 'off' check (state in ('off','chosen','testing','verified')),
  updated_by  uuid references hati.users(id),
  updated_at  timestamptz not null default now(),
  verified_by uuid references hati.users(id),
  verified_at timestamptz
);

create table hati_ops.telegram_outbox (
  id          bigserial primary key,
  kind        text not null check (kind in ('visit_ticket','visit_update','deposit_notice','deposit_test','system_alert')),
  visit_id    uuid null references hati.visits(id) on delete cascade,
  deposit_id  uuid null references hati.deposits(id) on delete cascade,
  chat_id     text null,
  notice      text not null,
  state       text not null default 'pending' check (state in ('pending','sending','sent','failed','uncertain','cancelled')),
  lease_id    uuid,
  due_at      timestamptz not null default now(),
  attempt     integer not null default 0,
  message_id  text,
  last_reason text,
  alerted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index telegram_outbox_due_idx on hati_ops.telegram_outbox (state, due_at) where state in ('pending','sending');
