-- Settings that belong to the whole app, set only by the App owner: which AI service and models
-- the assistant uses, its voices, the app-wide pause, and what every household may have unless
-- the App owner sets that household apart. No household's money is kept here.
create table if not exists app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Start from what the founding household had chosen, so nothing changes for it on the day this arrives.
insert into app_settings (key, value)
select 'assistant', coalesce(
  (select jsonb_object_agg(e.key, e.value)
   from household_settings hs, jsonb_each(hs.value) e
   where hs.household_id = 'home-1' and hs.key = 'assistant_policy' and jsonb_typeof(hs.value) = 'object'
     and e.key in ('chatProvider', 'chatFallbackEnabled', 'chatLlmModel', 'chatClaudeModel', 'voiceSttModel',
                   'voiceTtsVoiceId', 'voiceRealtimeModel', 'incidentMode', 'incidentMessage', 'maintenanceMode', 'maintenanceMessage')),
  '{}'::jsonb)
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'barakah_app') then
    grant select, insert, update on app_settings to barakah_app;
  end if;
exception when insufficient_privilege then
  raise notice 'app_settings grants skipped';
end;
$$;
