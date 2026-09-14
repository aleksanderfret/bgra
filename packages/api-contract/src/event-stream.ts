import { createSseJsonDecoder, type SseJsonDecoder } from './sse-json-decoder';
import type { AssistantEvent } from './types';

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set([
  'status',
  'transcript',
  'sources',
  'token',
  'figure',
  'audio',
  'notice',
  'done',
  'error',
]);

/** Shallow check: reject garbage, stay forward-compatible with extra fields. */
export function isAssistantEvent(value: unknown): value is AssistantEvent {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const type: unknown = (value as { type?: unknown }).type;
  if (typeof type !== 'string' || !KNOWN_EVENT_TYPES.has(type)) {
    return false;
  }
  if (type === 'token' || type === 'transcript') {
    return typeof (value as { text?: unknown }).text === 'string';
  }
  if (type === 'sources') {
    return Array.isArray((value as { sources?: unknown }).sources);
  }
  if (type === 'figure') {
    return typeof (value as { sourceId?: unknown }).sourceId === 'string';
  }
  if (type === 'audio') {
    const sequence = (value as { sequence?: unknown }).sequence;
    const mimeType = (value as { mimeType?: unknown }).mimeType;
    const dataBase64 = (value as { dataBase64?: unknown }).dataBase64;
    return (
      typeof sequence === 'number' &&
      Number.isFinite(sequence) &&
      typeof mimeType === 'string' &&
      typeof dataBase64 === 'string' &&
      dataBase64.length > 0
    );
  }
  return true;
}

export type AssistantEventDecoder = SseJsonDecoder<AssistantEvent>;

/**
 * Incremental SSE decoder. A naive `split('\n')` drops keep-alives, multi-line
 * `data:` fields, CRLF, and frames that straddle chunks.
 */
export function createAssistantEventDecoder(): AssistantEventDecoder {
  return createSseJsonDecoder(isAssistantEvent, (reason) => ({
    type: 'error',
    code: reason,
    message:
      reason === 'malformed_frame'
        ? 'Received a stream frame that is not valid JSON.'
        : 'Received a stream frame that does not match the event contract.',
  }));
}
