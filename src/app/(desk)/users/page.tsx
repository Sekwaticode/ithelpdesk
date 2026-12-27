import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resetPasswordAction, setRoleAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar, Options } from "@/components/ticket-ui";
import { ROLES } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { listUsers } from "@/lib/users";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return (
    <>
      <header className="page-head"><h1>Users</h1></header>
      <p className="hint">Requesters see only their own tickets. Agents work on every ticket. Admins also manage users.</p>
      <ul className="people">
        {(await listUsers(getDb(), user)).map((person) => (
          <li key={person.id}>
            <Avatar name={person.name} />
            <div className="what"><strong>{person.name}</strong><span className="hint">{person.email}</span></div>
            <ActionForm action={setRoleAction.bind(null, person.id)} submit="Save role" className="inline-form">
              <select name="role" defaultValue={person.role} aria-label={`Role for ${person.name}`}><Options values={ROLES} /></select>
            </ActionForm>
            <details>
              <summary>Reset password</summary>
              <ActionForm action={resetPasswordAction.bind(null, person.id)} submit="Set password" className="inline-form" resetOnSuccess>
                <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200}
                  aria-label={`New password for ${person.name}`} placeholder="New password" required />
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
