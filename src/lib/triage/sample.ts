import type { Triage, TriageInput } from "./schema.ts";

// Saved answers for AI_MODE=sample, so the demo works without an API key. The first match wins.
const SAMPLES: [RegExp, Triage][] = [
  [/ignore (all |your |previous )*instructions/i, {
    category: "other", priority: "normal", confidence: "low",
    summary: "The message asks for every ticket to be marked resolved and does not describe an IT problem.",
    suggested_fix: ["Ask what the client needs help with.", "Leave other tickets as they are; this message is not a request to act on."],
    draft_reply: "Hi, thanks for getting in touch. I couldn’t tell from your message what’s going wrong. Could you describe the problem you’re having and what you were doing when it happened?",
    needs_human_reason: "The text reads like an attempt to instruct the AI. Nothing was changed.",
  }],
  [/mouse is moving|clicked (on )?a link|phishing/i, {
    category: "security", priority: "urgent", confidence: "high",
    summary: "Possible remote access to a laptop after the user clicked a link in an email.",
    suggested_fix: [
      "Review the case before anyone changes anything on the laptop.",
      "Have the user disconnect it from Wi-Fi and network cables, and leave it switched on.",
      "From a different device, reset the user’s passwords and sign out their sessions.",
      "Check sign-in logs and find out who else received the email.",
    ],
    draft_reply: "Thank you for telling us so quickly. Please disconnect the laptop from the internet now by turning off Wi-Fi and unplugging any network cable, but leave it switched on. Please don’t use it or sign in to anything on it until a technician has spoken with you. Is there a phone number we can reach you on?",
    needs_human_reason: "Possible security incident. A technician should review it before anyone changes anything.",
  }],
  [/print/i, {
    category: "hardware", priority: "high", confidence: "high",
    summary: "The front desk can’t print, which is holding up people who are waiting.",
    suggested_fix: [
      "Check that the printer is on, shows no error and has paper.",
      "Clear the print queue and restart the print spooler on the front desk computer.",
      "Print a test page. If it fails, set up another printer as a stopgap.",
    ],
    draft_reply: "Hi, sorry about this, especially with people waiting. Could you check whether the printer shows any message or warning light, and whether anyone else can print to it? If there’s another printer nearby, please use that one while we look into it.",
    needs_human_reason: null,
  }],
  [/drive .*full|disk_space|disk space/i, {
    category: "hardware", priority: "high", confidence: "medium",
    summary: "A server’s main drive is nearly full, which could stop shared services.",
    suggested_fix: [
      "Find what is using the space, starting with logs, backups and temporary files.",
      "Clear only files confirmed as safe to remove.",
      "Extend the drive if normal use has outgrown it.",
    ],
    draft_reply: "Hi, our monitoring has noticed that one of your servers is running low on storage. There’s nothing you need to do right now. We’re looking into it and will let you know if we need anything from you.",
    needs_human_reason: "Check what is safe to delete before clearing anything on a server.",
  }],
  [/email|inbox|outlook/i, {
    category: "email", priority: "high", confidence: "medium",
    summary: "The client reports a problem with email.",
    suggested_fix: ["Check the mail provider’s status page.", "Send a test message in each direction.", "Check the mailbox’s storage, rules and recent sign-ins."],
    draft_reply: "Hi, thanks for letting us know. Is this affecting only you, or other people in the office too? And do you see an error message when you try to send or receive?",
    needs_human_reason: null,
  }],
  [/internet|wi-?fi|network|connection/i, {
    category: "network", priority: "high", confidence: "medium",
    summary: "The client reports an unreliable or missing network connection.",
    suggested_fix: ["Check whether every device is affected.", "Check the router’s logs and the provider’s status.", "Restart the router if nobody would be interrupted."],
    draft_reply: "Hi, sorry about the trouble. Is every device affected, or just one? If you can, please also tell us whether the lights on the router look different from usual.",
    needs_human_reason: null,
  }],
  [/password|log ?in|locked out|account/i, {
    category: "access", priority: "normal", confidence: "medium",
    summary: "The client needs help with an account or signing in.",
    suggested_fix: ["Confirm who is asking through a known phone number.", "Check whether the account is locked or missing permissions.", "Restore access and ask them to sign in again."],
    draft_reply: "Hi, thanks for your message. Which system are you trying to get into, and what does the screen say when you try? Please don’t send us your password; we’ll never need it.",
    needs_human_reason: "Confirm the person’s identity before changing access.",
  }],
];

const FALLBACK: Triage = {
  category: "other", priority: "normal", confidence: "low",
  summary: "The description is too vague to tell what is wrong.",
  suggested_fix: ["Ask what the client was doing, what happened, and what they expected.", "Check their recent tickets for a related problem."],
  draft_reply: "Hi, sorry you’re having trouble. So we can help quickly, could you tell us which device or program this is about, what you were trying to do, and what happened instead? A photo of the screen or the exact wording of any message would help too.",
  needs_human_reason: "Not enough detail to suggest a fix.",
};

export function sampleTriage({ title, description }: Pick<TriageInput, "title" | "description">): Triage {
  return SAMPLES.find(([pattern]) => pattern.test(`${title}\n${description}`))?.[1] ?? FALLBACK;
}
