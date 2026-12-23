-- HATI Living — Initial Reference Data (Levels, Commission Policy v1 & Display Defaults)
-- Admin account is created on empty DB only when BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD env vars are set.

insert into hati.commission_levels (id, role, code, name, sort_order, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'saler', 'SL-L1',  'Saler Level 1 (Tân binh)',   1, true),
  ('10000000-0000-4000-8000-000000000002', 'saler', 'SL-L2',  'Saler Level 2 (Chính thức)', 2, true),
  ('10000000-0000-4000-8000-000000000003', 'saler', 'SL-L3',  'Saler Level 3 (Senior)',     3, true),
  ('10000000-0000-4000-8000-000000000011', 'ctv',   'CTV-L1', 'CTV Level 1',                1, true),
  ('10000000-0000-4000-8000-000000000012', 'ctv',   'CTV-L2', 'CTV Level 2',                2, true),
  ('10000000-0000-4000-8000-000000000013', 'ctv',   'CTV-L3', 'CTV Level 3',                3, true)
on conflict (id) do nothing;

insert into hati.commission_policy_versions (id, name, effective_from, status, note, activated_at)
values (
  '20000000-0000-4000-8000-000000000001',
  'Chính sách hoa hồng chuẩn v1',
  '2026-12-01',
  'draft',
  'Chính sách khởi tạo theo Level và bậc số phòng chốt trong tháng',
  null
)
on conflict (id) do nothing;

insert into hati.commission_policy_rules (policy_version_id, level_id, min_closed_deals, max_closed_deals, commission_pct, per_deal_bonus) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 0, 2,    35.00, 0),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 3, null, 45.00, 100000),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 0, 3,    45.00, 0),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 4, null, 55.00, 150000),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 0, null, 60.00, 200000),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 0, 2,    20.00, 0),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 3, null, 25.00, 50000),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000012', 0, null, 30.00, 100000),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000013', 0, null, 35.00, 150000)
on conflict do nothing;

update hati.commission_policy_versions
   set status = 'active', activated_at = now()
 where id = '20000000-0000-4000-8000-000000000001'
   and status = 'draft'
   and not exists (select 1 from hati.commission_policy_versions where status = 'active');

insert into hati.display_settings (setting_key, setting_val, rev)
values ('display', '{"theme":"default","preset":"classic"}', 1)
on conflict (setting_key) do nothing;
