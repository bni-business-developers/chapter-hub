-- 016 (Jose 27/12/2026): first roster block of 2027 – 03/02, 10/02, 17/02, 24/02 (chapter returns 03/02; no January meetings).
-- Rules: standing Edmund (Set-up), Andrew (Front desk), Jose (Orientation); nobody repeats a role from block 2 (Nov) or block 3 (Dec);
-- last block's fill-ins (Dianne, Edward, Mik, Pat, Ray) get roles first; Hamid front desk or coffee only; leftovers do mic duty in pairs,
-- and the two not on mic that week are the fill-ins.
insert into meetings (meeting_date, venue) values ('2027-02-10','The Mitcham Hotel'), ('2027-02-17','The Mitcham Hotel'), ('2027-02-24','The Mitcham Hotel')
on conflict (meeting_date) do nothing;
with wk(d) as (values ('2027-02-03'::date), ('2027-02-10'), ('2027-02-17'), ('2027-02-24')),
block(role, member_name) as (values
  ('Set-up','Edmund Tyminski'), ('Set-up','Edward Lau'), ('Set-up','Pat Dyson'),
  ('Front desk visitor host','Andrew Ottewill'), ('Front desk visitor host','Hamid Fazli'), ('Front desk visitor host','Mik Becker'), ('Front desk visitor host','Chris James'),
  ('Coffee','Ray Wang'), ('Coffee','Damien Di Martino'),
  ('Visitor orientation','Jose Chavez'), ('Visitor orientation','Dianne Grace'), ('Visitor orientation','Raghib Boctor'),
  ('Pack-up','Aaron Dalm'), ('Pack-up','Amanda Morton'), ('Pack-up','Justin Gray'))
insert into roster (meeting_date, role, member_name) select d, role, member_name from wk, block on conflict do nothing;
insert into roster (meeting_date, role, member_name) values
  ('2027-02-03','Mic duty','Bill Jackson'), ('2027-02-03','Mic duty','Zhi Goh'),
  ('2027-02-10','Mic duty','Flora Jamareh'), ('2027-02-10','Mic duty','Mehdi Soodi'),
  ('2027-02-17','Mic duty','Bill Jackson'), ('2027-02-17','Mic duty','Flora Jamareh'),
  ('2027-02-24','Mic duty','Zhi Goh'), ('2027-02-24','Mic duty','Mehdi Soodi')
on conflict do nothing;
insert into roster_spares (meeting_date, position, member_name) values
  ('2027-02-03',1,'Flora Jamareh'), ('2027-02-03',2,'Mehdi Soodi'),
  ('2027-02-10',1,'Bill Jackson'), ('2027-02-10',2,'Zhi Goh'),
  ('2027-02-17',1,'Zhi Goh'), ('2027-02-17',2,'Mehdi Soodi'),
  ('2027-02-24',1,'Bill Jackson'), ('2027-02-24',2,'Flora Jamareh')
on conflict do nothing;
