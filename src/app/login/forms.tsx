"use client";

import { useActionState } from "react";
import { demoSignInAction, signInAction } from "./actions";

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  return (
    <form action={action} className="stack">
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="button" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}

export function DemoForm() {
  const [state, action, pending] = useActionState(demoSignInAction, {});
  return (
    <form action={action} className="stack">
      <h2>Try the demo</h2>
      <button className="button" name="role" value="client" disabled={pending} aria-describedby="as-client">Enter as client</button>
      <p id="as-client" className="hint">You’re Maya at a dental office. Report a problem and read the replies.</p>
      <button className="button" name="role" value="technician" disabled={pending} aria-describedby="as-technician">Enter as technician</button>
      <p id="as-technician" className="hint">You’re Sam at the IT company. Work through the queue and approve drafts.</p>
      <p className="caution">The companies and people are made up. Other visitors can see what you type here, so please don’t enter real details.</p>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}
