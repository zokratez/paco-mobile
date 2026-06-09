import { getSupabase } from "./supabase";

export type CoachRole = "user" | "assistant";
export type CoachMessage = {
  role: CoachRole;
  content: string;
};

type CoachEvent =
  | { type: "meta"; threadId: string }
  | { type: "text"; content: string }
  | { type: "error"; key: string }
  | { type: "done" };

const DEFAULT_WEB_BASE_URL = "https://www.pacopeptide.com";

function parseSsePayload(raw: string): CoachEvent[] {
  const events: CoachEvent[] = [];
  for (const block of raw.split("\n\n")) {
    const line = block
      .split("\n")
      .find((item) => item.trim().startsWith("data:"));
    if (!line) continue;
    const json = line.replace(/^data:\s*/, "");
    try {
      events.push(JSON.parse(json) as CoachEvent);
    } catch {
      // Ignore malformed event chunks; the caller handles empty output.
    }
  }
  return events;
}

export async function sendCoachMessage({
  messages,
  threadId,
  locale = "es",
}: {
  messages: CoachMessage[];
  threadId: string | null;
  locale?: "es" | "en";
}) {
  const {
    data: { session },
  } = await getSupabase().auth.getSession();
  if (!session?.access_token) throw new Error("Not signed in");

  const baseUrl =
    process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, "") ??
    DEFAULT_WEB_BASE_URL;
  const response = await fetch(`${baseUrl}/api/coach`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages, threadId, locale }),
  });

  if (response.status === 429) {
    throw new Error("Free coach limit reached for today.");
  }
  if (!response.ok) {
    throw new Error(`Coach unavailable (${response.status}).`);
  }

  const text = await response.text();
  const events = parseSsePayload(text);
  const nextThreadId =
    events.find((event): event is Extract<CoachEvent, { type: "meta" }> => event.type === "meta")
      ?.threadId ?? threadId;
  const errorEvent = events.find(
    (event): event is Extract<CoachEvent, { type: "error" }> =>
      event.type === "error",
  );
  if (errorEvent) throw new Error(errorEvent.key);

  const content = events
    .filter((event): event is Extract<CoachEvent, { type: "text" }> => event.type === "text")
    .map((event) => event.content)
    .join("");

  if (!content.trim()) throw new Error("Coach returned an empty response.");

  return { content, threadId: nextThreadId };
}
