-- Phase 5: tickets from monitoring alerts, and a signal that tells open pages to fetch fresh data.

-- Saves the ticket and the receipt together, or neither. Only the web server may call it, after checking the signature.
create function public.receive_alert(alert_id text, company uuid, alert_title text, alert_description text)
returns table (ticket uuid, ticket_reference text, is_new boolean)
language plpgsql set search_path = '' as $$
begin
  -- One at a time per alert, so the same alert arriving twice at once cannot make two tickets.
  perform pg_advisory_xact_lock(hashtextextended('alert:' || alert_id, 0));
  return query select t.id, t.reference, false
    from public.alert_receipts r join public.tickets t on t.id = r.ticket_id where r.external_id = alert_id;
  if found then return; end if;
  insert into public.tickets as t (company_id, created_by, source, title, description)
    values (company, null, 'alert', alert_title, alert_description) returning t.id, t.reference into ticket, ticket_reference;
  insert into public.alert_receipts (external_id, ticket_id) values (alert_id, ticket);
  is_new := true;
  return next;
end $$;
revoke all on function public.receive_alert from public, anon, authenticated;
grant execute on function public.receive_alert to service_role;

-- "Something changed", with nothing about what. "Security definer" because nobody may send this signal themselves.
create function private.signal_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from changed) then
    perform realtime.send('{}'::jsonb, 'changed', 'tickets', true);
  end if;
  return null;
end $$;
revoke all on function private.signal_change() from public;
create trigger signal_new_tickets after insert on public.tickets
  referencing new table as changed for each statement execute function private.signal_change();
create trigger signal_ticket_changes after update on public.tickets
  referencing new table as changed for each statement execute function private.signal_change();
create trigger signal_triage after insert on public.ticket_triage
  referencing new table as changed for each statement execute function private.signal_change();

-- Page scripts cannot read the sign-in cookie, so the browser listens as an anonymous visitor. It can only hear the empty
-- signal. With no insert policy, nobody can send one.
create policy "Anyone may hear that tickets changed" on realtime.messages
  for select to anon
  using ((select realtime.topic()) = 'tickets' and extension = 'broadcast');
