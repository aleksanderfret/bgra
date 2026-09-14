import { createSseJsonDecoder, type SseJsonDecoder } from './sse-json-decoder';
import type { IngestEvent, IngestStage } from './types';

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set(['ingest_progress', 'ingest_done', 'error']);

const INGEST_STAGES: ReadonlySet<string> = new Set([
  'saving',
  'reading',
  'drawing',
  'filing',
  'community',
  'indexing',
]);

const isIngestStage = (value: unknown): value is IngestStage => {
  return typeof value === 'string' && INGEST_STAGES.has(value);
};

export const isIngestEvent = (value: unknown): value is IngestEvent => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('type' in value) || typeof value.type !== 'string' || !KNOWN_EVENT_TYPES.has(value.type)) {
    return false;
  }
  if (value.type === 'ingest_progress') {
    return (
      'stage' in value &&
      isIngestStage(value.stage) &&
      'percent' in value &&
      typeof value.percent === 'number'
    );
  }
  if (value.type === 'ingest_done') {
    return 'game' in value && typeof value.game === 'object' && value.game !== null;
  }
  return 'code' in value && typeof value.code === 'string' && 'message' in value;
};

export type IngestEventDecoder = SseJsonDecoder<IngestEvent>;

export const createIngestEventDecoder = (): IngestEventDecoder => {
  return createSseJsonDecoder(isIngestEvent, (reason) => ({
    type: 'error',
    code: reason,
    message:
      reason === 'malformed_frame'
        ? 'Received a stream frame that is not valid JSON.'
        : 'Received a stream frame that does not match the event contract.',
  }));
};
