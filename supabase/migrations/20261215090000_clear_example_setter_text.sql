-- SQL-27: take the example med spa text (Glow Aesthetics) out of setters that still have it.
-- New setters already start blank; their boxes show examples only as grey hints.
-- Only setters still named "Glow Aesthetics" are touched, and only boxes that still hold the example text.
with demo(k, v) as (values
  ('assistantName', E'Sophie'),
  ('location', E'Austin, Texas'),
  ('consultName', E'free consultation'),
  ('consultLength', E'30 minutes'),
  ('consultPrice', E'free, no obligation'),
  ('offer', E'New patients: $99 HydraFacial, or $10 a unit Botox on your first visit. One per person.'),
  ('financing', E'Payment plans through Cherry and CareCredit, with 0% options and instant approval.'),
  ('whoTreats', E'Treatments are done by registered nurse injectors and a nurse practitioner, under our board-certified medical director.'),
  ('proof', E'Rated 4.9 stars from 300+ Google reviews. Over 5,000 treatments since 2019.'),
  ('faqs', E'Parking is free behind the building. Open Monday to Saturday.'),
  ('tone', E'Warm, calm and confident. No pressure and honest pricing: many people have had a pushy upsell elsewhere.'),
  ('services', E'Botox, Dysport or Xeomin: $12 a unit (most people need 20 to 50 units)\nLip and cheek filler: from $650 a syringe\nMorpheus8 skin tightening: from $1,800 a session\nHydraFacial: $199 ($99 for new patients)\nRF microneedling: from $450 a session, usually 3 sessions\nLaser hair removal: from $200 an area, packages available\nGlow membership: $99 a month, includes a monthly facial and 10% off injectables'),
  ('policies', E'Every new patient has a free consultation first.\nWe need 24 hours'' notice to cancel or move an appointment.\nAll treatments are 18 and over.\nNew-patient offers are for first visits only, one per person.')
),
target as (
  select s.id, a.name as workspace, s.business from public.setter_agents s join public.accounts a on a.id = s.account_id
  where s.business->>'clinicName' = 'Glow Aesthetics'
),
cleared as (
  select t.id,
    (select coalesce(jsonb_object_agg(e.key, case when exists (select 1 from demo d where d.k = e.key and d.v = e.value #>> '{}') then to_jsonb(''::text) else e.value end), '{}'::jsonb)
       from jsonb_each(t.business) e)
    || jsonb_build_object('clinicName', t.workspace, 'timezone', 'Europe/London', 'spelling', 'UK', 'businessType', 'other') as business
  from target t
)
update public.setter_agents s set business = c.business from cleared c where c.id = s.id;
