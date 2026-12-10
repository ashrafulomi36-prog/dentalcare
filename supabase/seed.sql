-- OPTIONAL sample schedule so the site is not empty on first run.
-- Everything here is editable from Dashboard → Chambers. Delete freely.
insert into public.chamber_schedules (chamber_id, weekday, start_time, end_time, slot_minutes, max_patients)
select c.id, d.weekday, v.start_time::time, v.end_time::time, v.slot_minutes, v.max_patients
  from public.chambers c
  join (values
    (1, 6, '10:00', '14:00', null::int, 40),   -- Chamber 1: Sat, walk-in queue
    (1, 0, '10:00', '14:00', null::int, 40),   -- Sun
    (2, 1, '16:00', '19:00', 20, null::int),   -- Chamber 2: Mon, 20-minute slots
    (2, 3, '16:00', '19:00', 20, null::int),   -- Wed
    (3, 2, '17:00', '20:00', null::int, 30),   -- Chamber 3: Tue, walk-in queue
    (3, 4, '17:00', '20:00', null::int, 30)    -- Thu
  ) as v(ordinal, weekday, start_time, end_time, slot_minutes, max_patients) on v.ordinal = c.ordinal
  join (select generate_series(0,6) as weekday) d on d.weekday = v.weekday
on conflict (chamber_id, weekday) do nothing;
