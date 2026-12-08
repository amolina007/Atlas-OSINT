-- This job calls the dev edition API at 09:00 and 21:00 in Santiago.
-- pg_cron runs in UTC. Keep both seasonal UTC hours and apply Chile time below.
-- The second request allows a brief outage at the cutoff without duplicating the issue.
select cron.schedule(
  'atlas-dev-editorial-editions',
  '0,2 0,1,12,13 * * *',
  $job$
  select net.http_get(
    url := 'https://dev.atlas.convergenciaaura.cl/.netlify/functions/daily-edition',
    params := jsonb_build_object(
      'date', to_char(santiago, 'YYYY-MM-DD'),
      'slot', case when extract(hour from santiago) = 9 then 'manana' else 'noche' end,
      'trigger', 'cron'
    ),
    timeout_milliseconds := 15000
  )
  from (select statement_timestamp() at time zone 'America/Santiago' as santiago) as clock
  where extract(hour from santiago) in (9, 21)
  $job$
);
