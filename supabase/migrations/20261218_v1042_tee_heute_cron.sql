-- v1042 · Stündlicher Lauf für die Kannen-Erinnerung am Termintag (push-cron mit {"teil":"tee_heute"}).
-- ERST EINSPIELEN, WENN push-cron in der Fassung v1042 ausgerollt ist: Eine ältere Fassung liest den Aufrufkörper nicht und
-- schickte sonst stündlich alle Tages-Erinnerungen (Zusage, Helfer, Tee am Vortag) – doppelte Mitteilungen an die Eltern.
-- Minute 5 jeder Stunde. Der Aufruf wird vom täglichen Job „push-reminders-daily“ übernommen (Adresse, Kopfzeilen, Cron-Schlüssel
-- aus dem Vault), nur der Körper wird ersetzt – so steht kein Schlüssel in dieser Datei.
do $$
declare c text;
begin
  select replace(command, $q$body := '{}'::jsonb$q$, $q$body := '{"teil":"tee_heute"}'::jsonb$q$) into c
    from cron.job where jobname = 'push-reminders-daily';
  if c is null or position('"teil":"tee_heute"' in c) = 0 or position('functions/v1/push-cron' in c) = 0 then
    raise exception 'push-reminders-daily nicht gefunden oder Körper nicht ersetzbar – nichts geändert';
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'adler-tee-heute';
  perform cron.schedule('adler-tee-heute', '5 * * * *', c);
end $$;
