import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Logo } from "@/components/ticket-ui";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <main className="auth">
      <Logo />
      <h1>IT Help Desk</h1>
      <p>Sign in to report a problem or check on a ticket.</p>
      <ActionForm action={loginAction} submit="Sign in" className="stack">
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      </ActionForm>
      <p>New here? <Link href="/register">Create an account</Link></p>
      <p className="hint">Forgot your password? Ask an IT admin to reset it.</p>
    </main>
  );
}
