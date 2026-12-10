-- Delivery coverage confirmed by the store on 10/12/2026 (Nicolas, WhatsApp).
-- IBGE codes checked against servicodados.ibge.gov.br on 10/12/2026.
-- "Moreira César" is a district of Pindamonhangaba (already enabled), not a municipality.
insert into public.logistics_areas (ibge_code, city_name, state_code, is_enabled, source)
values
  ('3538501', 'Piquete', 'SP', true, 'IBGE'),
  ('3513405', 'Cruzeiro', 'SP', true, 'IBGE'),
  ('3526605', 'Lavrinhas', 'SP', true, 'IBGE'),
  ('3518305', 'Guararema', 'SP', true, 'IBGE'),
  ('3555406', 'Ubatuba', 'SP', true, 'IBGE'),
  ('3510500', 'Caraguatatuba', 'SP', true, 'IBGE'),
  ('3509700', 'Campos do Jordão', 'SP', true, 'IBGE'),
  ('3548203', 'Santo Antônio do Pinhal', 'SP', true, 'IBGE')
on conflict (ibge_code) do update
  set is_enabled = true, updated_at = now();
