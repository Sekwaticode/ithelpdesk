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
      <p className="hint">Just looking? Try it with made-up data.</p>
      <button className="button secondary" name="role" value="client" disabled={pending}>Enter as client</button>
      <button className="button secondary" name="role" value="technician" disabled={pending}>Enter as technician</button>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}
