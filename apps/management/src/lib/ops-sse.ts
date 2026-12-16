import { useEffect, useRef, useState } from "react";

export interface OpsStreamEvent {
  event: string;
  data: Record<string, unknown>;
  receivedAt: string;
}

/**
 * Parse 1 khung SSE chuẩn (`event: ...` + `data: ...`) thành OpsStreamEvent.
 * Trả về null với heartbeat comment (`: keepalive`) hoặc khung rỗng.
 */
export function parseSseFrame(rawFrame: string): OpsStreamEvent | null {
  const lines = rawFrame
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith(":"));
  if (lines.length === 0) return null;

  let eventName = "message";
  const dataParts: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim() || "message";
    } else if (line.startsWith("data:")) {
      dataParts.push(line.slice("data:".length).trim());
    }
  }

  if (dataParts.length === 0) return null;
  const joined = dataParts.join("\n");
  let parsed: Record<string, unknown> = {};
  try {
    const val = JSON.parse(joined) as unknown;
    parsed = typeof val === "object" && val !== null ? (val as Record<string, unknown>) : { raw: val };
  } catch {
    parsed = { raw: joined };
  }

  return {
    event: eventName,
    data: parsed,
    receivedAt: new Date().toISOString(),
  };
}

interface UseOpsEventStreamOptions {
  enabled: boolean;
  streamUrl: string;
  accessToken: string | null;
  onEvent: (evt: OpsStreamEvent) => void;
}

export function useOpsEventStream({
  enabled,
  streamUrl,
  accessToken,
  onEvent,
}: UseOpsEventStreamOptions) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || !accessToken) {
      setConnected(false);
      return;
    }

    let cancelled = false;
    let controller: AbortController | null = null;
    let reconnectTimer: number | null = null;

    async function connect() {
      if (cancelled) return;
      controller = new AbortController();
      try {
        const res = await fetch(streamUrl, {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            Authorization: `Bearer ${accessToken}`,
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }
        setConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const parsed = parseSseFrame(frame);
            if (parsed) {
              onEventRef.current(parsed);
            }
          }
        }
      } catch {
        // Sẽ tự kết nối lại sau 5 giây
      } finally {
        setConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => {
            void connect();
          }, 5000);
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      controller?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, [enabled, streamUrl, accessToken]);

  return { connected };
}
