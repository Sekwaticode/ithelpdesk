"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  className?: string;
  resetOnSuccess?: boolean;
  children: ReactNode;
};

export function ActionForm({ action, submit, className, resetOnSuccess, children }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      action={dispatch}
      className={className}
      // Dispatching by hand stops React clearing what was typed when there is an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <button className="button" disabled={pending}>{pending ? "Working…" : submit}</button>
      <p className={state.error ? "message error" : "message"} role="status">{state.error ?? state.ok}</p>
    </form>
  );
}
