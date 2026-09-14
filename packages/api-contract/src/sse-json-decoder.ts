export interface SseJsonDecoder<T> {
  push(chunk: string): T[];
  hasPendingBytes(): boolean;
}

export type SseInvalidHandler<T> = (reason: 'malformed_frame' | 'unknown_event') => T | null;

/**
 * Incremental SSE decoder shared by assistant, ingest, and eval streams.
 * Normalizes CRLF; ignores keep-alives and non-`data` fields.
 */
export const createSseJsonDecoder = <T>(
  isEvent: (value: unknown) => value is T,
  onInvalid: SseInvalidHandler<T>,
): SseJsonDecoder<T> => {
  let buffer = '';

  const decodeFrame = (frame: string): T | null => {
    const dataLines: string[] = [];

    for (const rawLine of frame.split('\n')) {
      if (rawLine.length === 0 || rawLine.startsWith(':')) {
        continue;
      }
      const separatorIndex = rawLine.indexOf(':');
      const field = separatorIndex === -1 ? rawLine : rawLine.slice(0, separatorIndex);
      if (field !== 'data') {
        continue;
      }
      let value = separatorIndex === -1 ? '' : rawLine.slice(separatorIndex + 1);
      if (value.startsWith(' ')) {
        value = value.slice(1);
      }
      dataLines.push(value);
    }

    if (dataLines.length === 0) {
      return null;
    }

    const payload = dataLines.join('\n');
    if (payload === '[DONE]') {
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return onInvalid('malformed_frame');
    }

    if (!isEvent(parsed)) {
      return onInvalid('unknown_event');
    }

    return parsed;
  };

  return {
    push(chunk: string): T[] {
      buffer += chunk.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

      const events: T[] = [];
      let boundary = buffer.indexOf('\n\n');

      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = decodeFrame(frame);
        if (event !== null) {
          events.push(event);
        }
        boundary = buffer.indexOf('\n\n');
      }

      return events;
    },

    hasPendingBytes(): boolean {
      return buffer.length > 0;
    },
  };
};
