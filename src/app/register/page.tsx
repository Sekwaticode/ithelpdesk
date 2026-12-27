import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { registerAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Logo } from "@/components/ticket-ui";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage() {
  if (await currentUser()) redirect("/");
  return (
    <main className="auth">
      <Logo />
      <h1>Create an account</h1>
      <ActionForm action={registerAction} submit="Create account" className="stack">
        <label>Name<input name="name" autoComplete="name" maxLength={80} required /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>
          Password
          <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required />
          <span className="hint">At least 10 characters.</span>
        </label>
      </ActionForm>
      <p>Already have an account? <Link href="/login">Sign in</Link></p>
    </main>
  );
}
