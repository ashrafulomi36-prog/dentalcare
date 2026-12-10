-- =====================================================================
-- 0005_bootstrap.sql — Required structural rows + realtime
-- (Sample schedules are in supabase/seed.sql and are optional.)
-- =====================================================================
insert into public.doctor_settings (singleton) values (true) on conflict do nothing;

insert into public.chambers (ordinal, name, address) values
  (1, 'Chamber 1', 'Edit this address in Dashboard → Chambers'),
  (2, 'Chamber 2', 'Edit this address in Dashboard → Chambers'),
  (3, 'Chamber 3', 'Edit this address in Dashboard → Chambers')
on conflict (ordinal) do nothing;

-- Realtime for the live queue (Realtime respects RLS: only the doctor receives other patients' rows)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.appointments;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
