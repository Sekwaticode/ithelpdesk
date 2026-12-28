-- Phase 2: technicians change a ticket's status, tickets keep their own timestamps, and ticket creation is rate limited.

-- Only the status column, and only for technicians. A client's attempt matches no rows, so it changes nothing.
grant update (status) on public.tickets to authenticated;
create policy "Technicians update tickets" on public.tickets
  for update to authenticated
  using ((select private.my_role()) = 'technician')
  with check ((select private.my_role()) = 'technician');

create function private.stamp_ticket() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.resolved_at := case when new.status = 'resolved' then now() end;
  end if;
  return new;
end $$;
create trigger stamp_ticket before update on public.tickets
  for each row execute function private.stamp_ticket();

-- "Security definer" because a client may add a message but may not update the ticket it belongs to.
create function private.touch_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets set updated_at = now() where id = new.ticket_id;
  return null;
end $$;
-- Only for signed-in users: the seed script sets its own times.
create trigger touch_ticket after insert on public.messages
  for each row when (auth.uid() is not null) execute function private.touch_ticket();

-- Checked here rather than in the web app, so calling the API directly does not get around it.
create function private.limit_new_tickets() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time per person, so parallel requests cannot all pass the count together.
  perform pg_advisory_xact_lock(hashtextextended('new-ticket:' || auth.uid(), 0));
  if (select count(*) from public.tickets
      where created_by = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    -- The API turns a "PT" code into that HTTP status: 429 Too Many Requests.
    raise exception 'Too many new tickets' using errcode = 'PT429';
  end if;
  return new;
end $$;
create trigger limit_new_tickets before insert on public.tickets
  for each row when (auth.uid() is not null) execute function private.limit_new_tickets();

revoke all on function private.stamp_ticket(), private.touch_ticket(), private.limit_new_tickets() from public;
