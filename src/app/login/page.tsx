import type { Metadata } from "next";
import { Logo } from "@/components/ticket-ui";
import { redirectIfSignedIn } from "@/lib/session";
import { demoPassword } from "@/lib/sign-in";
import { DemoForm, SignInForm } from "./forms";

export const metadata: Metadata = { title: { absolute: "TriageDesk: IT support for small businesses" } };

export default async function LoginPage() {
  await redirectIfSignedIn();
  const demo = Boolean(demoPassword(process.env));
  return (
    <main className={demo ? "auth welcome" : "auth"}>
      <section>
        <Logo />
        <h1>TriageDesk</h1>
        <p>IT support for small businesses. Describe a problem in your own words, and a technician will get back to you.</p>
        {demo && (
          <>
            <h2>How it works</h2>
            <ol>
              <li>A client reports a problem in plain English.</li>
              <li>AI suggests a priority, a likely fix and a reply. Only technicians see this.</li>
              <li>A technician checks it, edits it and sends it. Nothing reaches the client without that.</li>
            </ol>
          </>
        )}
      </section>
      <section>
        {demo ? (
          <>
            <DemoForm />
            <details><summary>Sign in with an email address</summary><SignInForm /></details>
          </>
        ) : <SignInForm />}
      </section>
    </main>
  );
}
