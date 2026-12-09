import type { Metadata } from "next";
import { ChatWindow } from "./chat-window";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

/** The website chat window, shown inside the frame the chat bubble opens. */
export default async function WebChat(props: PageProps<"/webchat/[key]">) {
  const { key } = await props.params;
  return <ChatWindow chatKey={key} />;
}
