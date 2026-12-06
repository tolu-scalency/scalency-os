// The feature pages at /features/<slug>. Plain facts about what Scalency does, no claimed results.

export type Feature = { slug: string; name: string; title: string; lead: string; points: [string, string][]; steps: string[] };

export const FEATURES: Feature[] = [
  {
    slug: "inbox",
    name: "Inbox",
    title: "Every conversation, one calm inbox",
    lead: "Emails, texts and calls in one thread per person, with their details beside the chat, so anyone on the team can pick it up.",
    points: [
      ["One thread per person", "Every email, text and call with a lead sits together, newest at the bottom."],
      ["Their details beside the chat", "Phone, email, source, tags and stage on the right, without leaving the conversation."],
      ["Reply by email or text", "Switch channel in the reply box. Texts go from your own number."],
      ["Test mode", "While it's on, messages to leads go to your test inbox instead, so nothing slips out by mistake."],
    ],
    steps: ["Connect your email sending and phone number", "Messages from forms, workflows and the AI setter land here", "Reply, call or hand over to a teammate"],
  },
  {
    slug: "ai-setter",
    name: "AI setter",
    title: "An AI that replies to every lead and books them in",
    lead: "Your AI setter answers new enquiries in seconds, in your words, and offers real times from your calendar. It hands over to a person the moment it should.",
    points: [
      ["Replies in seconds", "New leads get a reply straight away, day or night, within the hours you choose."],
      ["Trained on your business", "Your services, prices, policies and tone. You approve what it's allowed to say."],
      ["Books into your calendar", "Offers two real times, confirms the booking and sends the meeting link."],
      ["Hands over to people", "Asks for a person, sounds upset or goes off script? It stops and alerts your team."],
    ],
    steps: ["Add your business details and knowledge", "Test it in the chat with made-up leads", "Switch it on for new leads"],
  },
  {
    slug: "calendar",
    name: "Calendar",
    title: "Bookings that turn up",
    lead: "Team calendars, booking pages and reminders, with real Google Meet, Zoom or Teams links and sign-in with Google, Microsoft or Calendly.",
    points: [
      ["Booking pages", "Share a link or embed it on your site. People pick a time that's actually free."],
      ["Team calendars", "Round robin or a chosen person, each with their own meeting place."],
      ["Real meeting links", "Google Meet, Zoom, Teams, a phone call or an address, set per person."],
      ["Reminders", "Emails and texts before the booking, so fewer people forget."],
    ],
    steps: ["Sign in with your calendar", "Create a booking page", "Share the link or let the AI setter book"],
  },
  {
    slug: "phone",
    name: "Phone",
    title: "Call from the browser, keep every recording",
    lead: "Business numbers for each workspace, calls in the browser, recordings and notes saved on the contact.",
    points: [
      ["Your own numbers", "Pick a local, mobile or freephone number in the UK, US, Canada, Ireland or Australia."],
      ["Call from the browser", "Click Call on any contact. Mute, keypad and notes as you talk."],
      ["Recordings on the contact", "Every call is saved with its recording, outcome and notes."],
      ["Incoming calls", "Ring in the browser or forward to a mobile. Missed calls are logged."],
    ],
    steps: ["Pick a number", "Call a lead from their contact page", "Listen back and add notes"],
  },
  {
    slug: "pipeline",
    name: "Pipeline",
    title: "See every deal and what to do next",
    lead: "Contacts, companies and deals in one place, with a board for each pipeline and the next step on every card.",
    points: [
      ["Boards by stage", "Drag deals between stages. Values add up at the top."],
      ["Full contact record", "Answers, notes, tasks, calls and messages on one page."],
      ["Custom fields", "Track what matters to your business."],
      ["Tasks", "Follow-ups with due dates for you and your team."],
    ],
    steps: ["Set up your stages", "Add or import contacts", "Move deals as they progress"],
  },
  {
    slug: "workflows",
    name: "Workflows",
    title: "Follow-ups that run on their own",
    lead: "Texts, emails, tags and tasks that happen automatically when a lead does something, so nobody falls through the gap.",
    points: [
      ["Triggers", "New lead, form filled, stage changed, booking made, and more."],
      ["Actions", "Send a text or email, wait, add a tag, create a task, move a deal."],
      ["Describe it in plain English", "The AI drafts the steps. Nothing goes live until you test and approve it."],
      ["Safe testing", "Test mode sends everything to you first."],
    ],
    steps: ["Pick a trigger", "Add the steps", "Test, then switch on"],
  },
];

export function feature(slug: string) {
  return FEATURES.find((f) => f.slug === slug);
}
