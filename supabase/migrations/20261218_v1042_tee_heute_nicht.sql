-- v1042 · Kannen-Bestätigung am Trainingstag (Charles 14.12.: „Haben die Familien, die eine Kanne haben, auch aktiv zugesagt, dass sie
-- die Kanne mitbringen? Vielleicht sind sie beim Training gar nicht da.“ Entwurf freigegeben 18.12.).
-- Bisher stand „Diesmal nicht“ nur auf dem Handy der Familie: niemand wusste, dass heute aus dieser Kanne kein Tee kommt.
-- Jetzt:
--   * tee_kanne_heute_nicht(nr, termin, an): die Familie mit der Kanne sagt „Heute nicht“ (gespeichert); die Kanne bleibt bei ihr.
--   * tee_kanne_heute(termin): Stand je Kanne für diesen Termin. Alle sehen „heute kein Tee“ (nicht = true); Trainer sehen dazu,
--     wer noch nicht geantwortet hat (status 'offen') und ob das Kind der Familie überhaupt kommt ('fehlt').
--   * tee_heute_erinnern(): für push-cron (nur service_role) – Familien mit Kanne, deren Kind zu einem Termin kommt, der in den
--     nächsten drei Stunden beginnt, und die weder „Ja“ noch „Heute nicht“ getippt haben. Jede Kanne je Termin nur einmal
--     (Protokoll in tee_heute_push).
-- „Ja, wir bringen Tee mit“ (tee_kanne_bringen) nimmt ein „Heute nicht“ für denselben Termin zurück.
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion (der Cron-Job steht danach, außerhalb).
-- Vorab gesichert: tee_kanne_bringen (Funktion) und tee_kanne (Zeilen) unter /root/adler-sicherung/.

begin;

create table if not exists public.tee_kanne_nicht (
  nr smallint not null,
  termin_id bigint not null references public.termine(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (nr, termin_id)
);
alter table public.tee_kanne_nicht enable row level security;
drop policy if exists tee_kanne_nicht_trainer_lesen on public.tee_kanne_nicht;
create policy tee_kanne_nicht_trainer_lesen on public.tee_kanne_nicht for select to authenticated using (public.is_trainer());
revoke all on public.tee_kanne_nicht from anon;

create table if not exists public.tee_heute_push (
  nr smallint not null,
  termin_id bigint not null references public.termine(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (nr, termin_id)
);
alter table public.tee_heute_push enable row level security;
revoke all on public.tee_heute_push from anon, authenticated;

-- Kommt ein Kind der Familie, die die Kanne hat, zu diesem Termin? Wie tee_kind_kommt, aber für die Kanne statt für das eigene Konto.
create or replace function public._tee_kanne_kind_kommt(k public.tee_kanne, p_termin_id bigint)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.termine t
      join (select k.kind_id as sid where k.kind_id is not null
            union
            select ek.spieler_id from public.eltern_kinder ek join auth.users u on lower(u.email) = lower(ek.email)
             where k.user_id is not null and u.id = k.user_id) f on true
      left join public.rueckmeldungen r on r.termin_id = t.id and r.spieler_id = f.sid
     where t.id = p_termin_id and (r.status = 'zugesagt' or (t.typ = 'training' and r.status is null)))
$$;
revoke all on function public._tee_kanne_kind_kommt(public.tee_kanne, bigint) from public, anon, authenticated;

-- „Heute nicht“ gilt nur, solange dieselbe Familie die Kanne hat (eingetragen nach „seit“).
create or replace function public._tee_kanne_ist_nicht(k public.tee_kanne, p_termin_id bigint)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.tee_kanne_nicht n where n.nr = k.nr and n.termin_id = p_termin_id
                   and n.created_at >= coalesce(k.seit, '-infinity'::timestamptz))
$$;
revoke all on function public._tee_kanne_ist_nicht(public.tee_kanne, bigint) from public, anon, authenticated;

create or replace function public.tee_kanne_heute_nicht(p_nr integer, p_termin_id bigint, p_an boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare k public.tee_kanne; t public.termine;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null or not public.tee_kanne_meine(k) or public.tee_kanne_ist_frei(k) then raise exception 'nicht eure Kanne'; end if;
  select * into t from public.termine where id = p_termin_id;
  if t.id is null or t.typ not in ('training', 'spiel', 'turnier') or coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'kein Tee-Termin'; end if;
  if public.tee_termin_beginn(t.id) <= now() then raise exception 'Termin hat schon begonnen'; end if;
  if p_an then
    if k.tee_termin_id = t.id then   -- hatte „Ja“ getippt: austragen wie tee_kanne_nicht_bringen
      delete from public.tee_staffel_log where nr = p_nr and termin_id = t.id;
      update public.tee_kanne set tee_termin_id = null, updated_at = now() where nr = p_nr;
    end if;
    insert into public.tee_kanne_nicht(nr, termin_id, user_id) values (p_nr, t.id, auth.uid())
      on conflict (nr, termin_id) do update set user_id = excluded.user_id, created_at = now();
  else
    delete from public.tee_kanne_nicht where nr = p_nr and termin_id = t.id;
  end if;
  return true;
end $$;
revoke all on function public.tee_kanne_heute_nicht(integer, bigint, boolean) from public, anon;
grant execute on function public.tee_kanne_heute_nicht(integer, bigint, boolean) to authenticated;

-- Stand je Kanne für einen Termin. status nur für Trainer und die eigene Kanne: 'kommt' | 'nicht' | 'offen' | 'fehlt'.
create or replace function public.tee_kanne_heute(p_termin_id bigint)
returns table(nr smallint, nicht boolean, status text) language sql stable security definer set search_path to 'public' as $$
  select k.nr,
         (not public.tee_kanne_ist_frei(k)) and public._tee_kanne_ist_nicht(k, p_termin_id),
         case when public.tee_kanne_ist_frei(k) then null
              when not (coalesce(public.is_trainer(), false) or coalesce(public.tee_kanne_meine(k), false)) then null
              when k.tee_termin_id = p_termin_id then 'kommt'
              when public._tee_kanne_ist_nicht(k, p_termin_id) then 'nicht'
              when public._tee_kanne_kind_kommt(k, p_termin_id) then 'offen'
              else 'fehlt' end
    from public.tee_kanne k
   where auth.uid() is not null
   order by k.nr
$$;
revoke all on function public.tee_kanne_heute(bigint) from public, anon;
grant execute on function public.tee_kanne_heute(bigint) to authenticated;

-- „Ja“ nimmt ein „Heute nicht“ für denselben Termin zurück (sonst unverändert wie v1028).
create or replace function public.tee_kanne_bringen(p_nr integer, p_termin_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare k public.tee_kanne; t public.termine;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null or not public.tee_kanne_meine(k) or public.tee_kanne_ist_frei(k) then raise exception 'nicht eure Kanne'; end if;
  select * into t from public.termine where id = p_termin_id;
  if t.id is null or t.typ not in ('training', 'spiel', 'turnier') or coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'kein Tee-Termin'; end if;
  if public.tee_termin_beginn(t.id) <= now() then raise exception 'Termin hat schon begonnen'; end if;
  if not public.tee_kind_kommt(t.id) then raise exception 'Kind hat nicht zugesagt'; end if;
  if k.tee_termin_id is not null and k.tee_termin_id <> t.id then
    delete from public.tee_staffel_log where nr = p_nr and termin_id = k.tee_termin_id;
  end if;
  delete from public.tee_kanne_nicht where nr = p_nr and termin_id = t.id;   -- v1042
  update public.tee_kanne set tee_termin_id = t.id, updated_at = now() where nr = p_nr;
  insert into public.tee_staffel_log(nr, termin_id, user_id, kind_id) values (p_nr, t.id, auth.uid(), k.kind_id)
    on conflict (nr, termin_id) do update set user_id = excluded.user_id, kind_id = excluded.kind_id, created_at = now();
  return true;
end $$;

-- Für push-cron (service_role): wen am Termintag erinnern? Trägt jede gelieferte Zeile ins Protokoll ein (einmal je Kanne und Termin).
create or replace function public.tee_heute_erinnern()
returns table(nr smallint, user_id uuid, termin_id bigint, typ text, uhrzeit text) language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
begin
  return query
  with kand as (
    select k.nr, k.user_id, t.id as tid, t.typ::text as typ, left(coalesce(t.uhrzeit::text, ''), 5) as uhrzeit
      from public.tee_kanne k
      join public.termine t on t.typ in ('training', 'spiel', 'turnier') and coalesce(t.platz_status, '') <> 'abgesagt'
                          and not coalesce(t.platzhalter, false) and t.uhrzeit is not null
                          and public.tee_termin_beginn(t.id) > now() and public.tee_termin_beginn(t.id) <= now() + interval '3 hours'
     where k.user_id is not null and not public.tee_kanne_ist_frei(k)
       and k.tee_termin_id is distinct from t.id
       and not public._tee_kanne_ist_nicht(k, t.id)
       and public._tee_kanne_kind_kommt(k, t.id)
       and not exists (select 1 from public.tee_heute_push p where p.nr = k.nr and p.termin_id = t.id)
  ), ins as (
    insert into public.tee_heute_push(nr, termin_id) select kand.nr, kand.tid from kand on conflict do nothing returning 1
  )
  select kand.nr, kand.user_id, kand.tid, kand.typ, kand.uhrzeit from kand;
end $$;
revoke all on function public.tee_heute_erinnern() from public, anon, authenticated;
grant execute on function public.tee_heute_erinnern() to service_role;

commit;
