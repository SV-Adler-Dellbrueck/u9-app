-- v1026 · Charles 11.12.2026 (Bildschirmfoto Turnier-Chat): „Die Rückmeldungen und wer dabei ist und wer nicht hat hier nichts
-- mehr zu suchen. Die nominierten Kinder sollen aufgelistet werden, damit jeder sieht, wer dabei ist.“
-- Vornamen der nominierten Kinder eines Turniers – nur für das Trainerteam und die Mitglieder des Turnierraums
-- (rufe_turnier_mitglied), nur nach dem Senden. Der Kader führt nur Vornamen (Beschluss 01.10.2026); es geht nichts nach außen.
create or replace function public.turnier_nominierte(p_termin bigint)
returns table(name text) language sql stable security definer set search_path to 'public' as $$
  select k.name
    from public.termine t
    join public.kader k on coalesce(k.aktiv, true)
    left join public.nominierungen n on n.datum = t.datum || '__nom'
   where t.id = p_termin and t.typ = 'turnier' and t.nominierung_gesendet_at is not null
     and (public.is_trainer() or public.rufe_turnier_mitglied(p_termin, (select auth.jwt())->>'email'))
     and (coalesce(n.data->>(k.id::text), n.data->>k.name) = 'dabei'
          or (t.wechsler is null
              and coalesce(n.data->>(k.id::text), n.data->>k.name, '') not in ('nicht','verletzt')
              and exists(select 1 from public.rueckmeldungen r where r.termin_id = t.id and r.spieler_id = k.id and r.status = 'zugesagt')))
   order by k.name;
$$;
revoke all on function public.turnier_nominierte(bigint) from public, anon;
grant execute on function public.turnier_nominierte(bigint) to authenticated;
