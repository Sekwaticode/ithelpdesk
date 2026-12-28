"use client";

import { Send } from "lucide-react";
import { useActionState, useRef } from "react";
import type { ReplyState } from "@/app/ticket-actions";

/** The reply box under a conversation. Quick replies fill it in, so nothing is sent without being read first. */
export function Composer({ action: send, quick }: { action: (state: ReplyState, form: FormData) => Promise<ReplyState>; quick: string[] }) {
  const [state, action, pending] = useActionState(send, {});
  const box = useRef<HTMLTextAreaElement>(null);
  const fill = (text: string) => { if (box.current) { box.current.value = text; box.current.focus(); } };
  return (
    <form action={action} className="composer">
      <div className="quick" role="group" aria-label="Quick replies">{quick.map((text) => <button key={text} type="button" onClick={() => fill(text)}>{text}</button>)}</div>
      <div className="composer-box">
        <textarea ref={box} name="body" rows={1} maxLength={5000} required aria-label="Your message" placeholder="Write a reply" defaultValue={state.body}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
        <button className="send" disabled={pending} aria-label={pending ? "Sending" : "Send reply"}><Send size={17} aria-hidden="true" /></button>
      </div>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}
