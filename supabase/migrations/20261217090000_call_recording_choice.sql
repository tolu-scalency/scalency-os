-- SQL-29: record choice per call. The dialler has a "Record this call" switch, and a call can be
-- recorded or stopped mid-call. record_requested is the choice made when dialling (null = use the
-- number's own setting); recording_on is whether it's recording right now.
alter table public.calls add column if not exists record_requested boolean;
alter table public.calls add column if not exists recording_on boolean not null default false;
notify pgrst, 'reload schema';
