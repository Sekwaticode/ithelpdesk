import type { Metadata } from "next";
import { Logo } from "@/components/ticket-ui";
import { redirectIfSignedIn } from "@/lib/session";
import { demoPassword } from "@/lib/sign-in";
import { DemoForm, SignInForm } from "./forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  await redirectIfSignedIn();
  return (
    <main className="auth">
      <Logo />
      <h1>TriageDesk</h1>
      <p>Sign in to report a problem or check on a ticket.</p>
      <SignInForm />
      {demoPassword(process.env) && <DemoForm />}
    </main>
  );
}
