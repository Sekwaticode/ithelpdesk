import type { Role } from "./constants";

export type Answer = { topic: string; question: string; answer: string };

/** The help centre. Keep it in step with what the app really does. */
export const HELP: Record<Role, Answer[]> = {
  client: [
    { topic: "Reporting", question: "How do I report a problem?", answer: "Choose the plus button, describe what’s going wrong in your own words and tell us who it affects. You get a reference straight away." },
    { topic: "Reporting", question: "What should I write?", answer: "What you were doing, what happened and any message on the screen. If work or customers are held up, say so, because that helps us decide what to do first." },
    { topic: "Reporting", question: "Why can’t I send another ticket?", answer: "Each person can open ten tickets an hour. If you reach that, add a message to a ticket you already have open." },
    { topic: "Following up", question: "How do I know what’s happening?", answer: "Your ticket shows whether we’ve got it, are working on it, need a reply from you or have fixed it. The bell in the side bar shows recent replies." },
    { topic: "Following up", question: "The problem came back. What now?", answer: "Reply on the same ticket. That opens it again." },
    { topic: "Following up", question: "How fast will I get an answer?", answer: "Your dashboard shows how long replies have really been taking. We don’t promise a time, and urgent problems come first." },
    { topic: "Privacy", question: "Who can see my tickets?", answer: "People at your company and our technicians. Other companies can’t." },
    { topic: "Privacy", question: "Does AI answer me?", answer: "AI may draft a reply, but a technician reads and approves it before you see it." },
    { topic: "Privacy", question: "Should I ever send a password?", answer: "No. We’ll never ask for one." },
  ],
  technician: [
    { topic: "Working tickets", question: "What should I pick up first?", answer: "The queue is sorted by the priority a technician has confirmed, then by age. A label shows where the AI suggests something different." },
    { topic: "Working tickets", question: "What is the workspace for?", answer: "It shows the same tickets as a board. Drag a card, or use its menu, to change the status. Every change goes into the ticket’s history." },
    { topic: "Working tickets", question: "What happens when a client replies?", answer: "A ticket that was waiting or resolved goes back to In progress, and the reply shows under the bell." },
    { topic: "AI drafts", question: "Can the AI send anything by itself?", answer: "No. A draft stays hidden from the client until a technician approves it, and it is sent under that technician’s name." },
    { topic: "AI drafts", question: "What if triage is unavailable?", answer: "The ticket is safe. Press Retry on the ticket, up to 20 times an hour, or write your own reply." },
    { topic: "AI drafts", question: "What does low confidence mean?", answer: "The description was vague. The draft usually asks the client a question instead of offering a fix." },
    { topic: "Figures", question: "How is first reply worked out?", answer: "The time from a client’s ticket to the first message from a technician, averaged. Monitoring alerts are left out, because nobody is waiting for an answer." },
    { topic: "Figures", question: "What does “answered within 4 hours” count?", answer: "Tickets answered in time, out of all that were answered or have already waited longer than that. Nights and weekends count too." },
    { topic: "Figures", question: "How often do pages update?", answer: "Once a minute while you’re looking at them, and straight away after something you do." },
  ],
};
