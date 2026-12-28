import { Avatar, Time } from "@/components/ticket-ui";
import type { Profile } from "@/lib/session";
import type { Message, Ticket } from "@/lib/tickets";

/** The original request and every message. React shows the text as plain text, so any HTML in it stays inert. */
export function Conversation({ ticket, messages, viewer }: { ticket: Ticket; messages: Message[]; viewer: Profile }) {
  const alert = ticket.source === "alert";
  return (
    <>
      <Post name={alert ? "Monitoring alert" : ticket.author?.full_name ?? "Client"} at={ticket.created_at} body={ticket.description} />
      {messages.map((message) => (
        <Post key={message.id} name={message.author?.full_name ?? "Support team"} at={message.created_at} body={message.body}
          mine={message.author_id === viewer.id} />
      ))}
    </>
  );
}

function Post({ name, at, body, mine }: { name: string; at: string; body: string; mine?: boolean }) {
  return (
    <article className="post">
      <header><Avatar name={name} /><strong>{name}{mine && " (you)"}</strong><Time at={at} /></header>
      <p>{body}</p>
    </article>
  );
}
