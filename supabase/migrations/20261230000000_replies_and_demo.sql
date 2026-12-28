-- Phase 4: a client's reply puts a waiting or resolved ticket back to work, and demo sign-ins cannot be hijacked.

create or replace function private.touch_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets
  set updated_at = now(),
    status = case
      when status in ('waiting_on_client', 'resolved') and private.my_role() = 'client' then 'in_progress'
      else status
    end
  where id = new.ticket_id;
  return null;
end $$;

-- Anyone can enter the demo, and Supabase lets signed-in people change their own email and password. One visitor could
-- lock everyone else out, so the seeded example.com accounts keep the sign-in they were created with.
create function private.protect_demo_sign_in() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Demo accounts cannot change their sign-in details' using errcode = '42501';
end $$;
create trigger protect_demo_sign_in before update on auth.users
  for each row
  when (old.email like '%@example.com' and (
    new.email is distinct from old.email
    or new.email_change is distinct from old.email_change
    or new.encrypted_password is distinct from old.encrypted_password
  ))
  execute function private.protect_demo_sign_in();

revoke all on function private.touch_ticket(), private.protect_demo_sign_in() from public;
