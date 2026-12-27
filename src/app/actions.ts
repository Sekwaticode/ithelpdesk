"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLES, oneOf } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireUser, signIn, signOut } from "@/lib/session";
import { addComment, createTicket, updateTicket } from "@/lib/tickets";
import { authenticate, registerUser, resetPassword, setRole } from "@/lib/users";

export type FormState = { error?: string; ok?: string };

/** Turns expected errors into a form message; anything else still surfaces as a crash. */
async function attempt(ok: string, fn: () => Promise<unknown>): Promise<FormState> {
  try {
    await fn();
    return { ok };
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };
    throw error;
  }
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await attempt("", async () => {
    await signIn((await authenticate(getDb(), form.get("email"), form.get("password"))).id);
  });
  if (state.error) return state;
  redirect("/");
}

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await attempt("", async () => {
    const input = { name: form.get("name"), email: form.get("email"), password: form.get("password") };
    await signIn((await registerUser(getDb(), input)).id);
  });
  if (state.error) return state;
  redirect("/");
}

export async function logoutAction() {
  await signOut();
  redirect("/login");
}

export async function createTicketAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  let id = 0;
  const state = await attempt("", async () => {
    id = await createTicket(getDb(), user, {
      title: form.get("title"),
      description: form.get("description"),
      category: form.get("category"),
      priority: form.get("priority"),
    });
  });
  if (state.error) return state;
  redirect(`/tickets/${id}`);
}

export async function updateTicketAction(id: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const assignee = form.get("assignee");
  const state = await attempt("Ticket updated.", () =>
    updateTicket(getDb(), user, id, {
      status: form.get("status"),
      priority: form.get("priority"),
      category: form.get("category"),
      assigneeId: assignee ? Number(assignee) : null,
    }),
  );
  revalidatePath("/", "layout");
  return state;
}

export async function commentAction(id: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const internal = form.get("internal") === "on";
  const state = await attempt(internal ? "Note added." : "Reply sent.", () =>
    addComment(getDb(), user, id, { body: form.get("body"), internal }),
  );
  revalidatePath("/", "layout");
  return state;
}

export async function setRoleAction(userId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const state = await attempt("Role saved.", async () => {
    const role = oneOf(ROLES, form.get("role"));
    if (!role) throw new AppError("Choose a valid role.");
    await setRole(getDb(), user, userId, role);
  });
  revalidatePath("/", "layout");
  return state;
}

export async function resetPasswordAction(userId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  return attempt("Password changed. The user has been signed out.", () =>
    resetPassword(getDb(), user, userId, form.get("password")),
  );
}
