-- Allow renewed saler_direct / admin visits to return to pending_claim with saler_id IS NULL
do $$
declare
  rec record;
begin
  for rec in
    select conname
    from pg_constraint
    where conrelid = 'hati.visits'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%visit_source%'
  loop
    execute format('alter table hati.visits drop constraint %I', rec.conname);
  end loop;
end $$;

alter table hati.visits add constraint visits_source_actor_chk check (
  (visit_source = 'ctv_referral' and ctv_id is not null)
  or (visit_source = 'saler_direct' and ctv_id is null and (saler_id is not null or status in ('pending_claim', 'cancelled')))
);
