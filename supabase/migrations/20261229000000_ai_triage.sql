-- Phase 3: AI triage. The AI only ever writes a row to ticket_triage. What the client sees changes when a technician
-- approves the draft, and that happens in approve_draft below, in one step, with a record of who did it.

-- One triage per ticket, and one decision about it. These also stop a double click from sending a reply twice.
drop index public.ticket_triage_ticket_id_idx;
create unique index ticket_triage_one_per_ticket on public.ticket_triage (ticket_id);
create unique index ticket_events_one_draft_decision on public.ticket_events (ticket_id)
  where event_type in ('draft_approved', 'draft_discarded');

-- The policy from phase 2 already limits updates to technicians.
grant update (priority, category) on public.tickets to authenticated;

-- The audit log. Nobody can write to it through the API, technicians included, so these functions run as its owner.
create function private.log_ticket_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.ticket_events (ticket_id, actor_id, event_type, details)
    values (new.id, auth.uid(), 'status_changed', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.priority is distinct from old.priority then
    insert into public.ticket_events (ticket_id, actor_id, event_type, details)
    values (new.id, auth.uid(), 'priority_changed', jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;
  if new.category is distinct from old.category then
    insert into public.ticket_events (ticket_id, actor_id, event_type, details)
    values (new.id, auth.uid(), 'category_changed', jsonb_build_object('from', old.category, 'to', new.category));
  end if;
  return null;
end $$;
create trigger log_ticket_changes after update on public.tickets
  for each row execute function private.log_ticket_changes();

create function private.log_triage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ticket_events (ticket_id, event_type, details)
  values (new.ticket_id, 'triage_ready', jsonb_build_object('mode', new.mode, 'confidence', new.confidence));
  return null;
end $$;
create trigger log_triage after insert on public.ticket_triage
  for each row execute function private.log_triage();

create function private.require_technician() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'technician' then
    raise exception 'Only technicians can do this' using errcode = '42501';
  end if;
end $$;

-- Sends the reply as the technician and applies the priority and category they settled on.
create function public.approve_draft(
  ticket uuid, reply text, new_priority public.ticket_priority, new_category public.ticket_category
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  draft text;
  sent uuid;
begin
  perform private.require_technician();
  select draft_reply into draft from public.ticket_triage where ticket_id = ticket;
  if not found then
    raise exception 'No draft for this ticket' using errcode = 'P0002';
  end if;
  insert into public.messages (ticket_id, author_id, body) values (ticket, auth.uid(), reply) returning id into sent;
  -- Fails if the draft was already approved or discarded, which also undoes the message above.
  insert into public.ticket_events (ticket_id, actor_id, event_type, details)
  values (ticket, auth.uid(), 'draft_approved', jsonb_build_object('message_id', sent, 'edited', reply <> draft));
  update public.tickets set priority = new_priority, category = new_category where id = ticket;
end $$;

create function public.discard_draft(ticket uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_technician();
  if not exists (select 1 from public.ticket_triage where ticket_id = ticket) then
    raise exception 'No draft for this ticket' using errcode = 'P0002';
  end if;
  insert into public.ticket_events (ticket_id, actor_id, event_type) values (ticket, auth.uid(), 'draft_discarded');
end $$;

-- Called before a technician's retry reaches the AI: at most 20 an hour each, and one at a time per ticket.
create function public.request_triage(ticket uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_technician();
  perform pg_advisory_xact_lock(hashtextextended('triage:' || auth.uid(), 0));
  perform 1 from public.tickets where id = ticket for update;
  if not found or exists (select 1 from public.ticket_triage where ticket_id = ticket) then
    raise exception 'Nothing to triage' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.ticket_events e where e.ticket_id = ticket and e.event_type = 'triage_requested'
      and e.created_at > now() - interval '1 minute'
      and not exists (select 1 from public.ticket_events f where f.ticket_id = ticket and f.event_type = 'triage_failed'
        and f.created_at >= e.created_at)) then
    raise exception 'Triage is already running' using errcode = 'PT409';
  end if;
  if (select count(*) from public.ticket_events where actor_id = auth.uid() and event_type = 'triage_requested'
      and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many triage requests' using errcode = 'PT429';
  end if;
  insert into public.ticket_events (ticket_id, actor_id, event_type) values (ticket, auth.uid(), 'triage_requested');
end $$;

revoke all on function private.log_ticket_changes(), private.log_triage(), private.require_technician() from public;
revoke all on function public.approve_draft, public.discard_draft, public.request_triage from public, anon;
grant execute on function public.approve_draft, public.discard_draft, public.request_triage to authenticated;
