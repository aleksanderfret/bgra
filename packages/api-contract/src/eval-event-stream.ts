import { createSseJsonDecoder, type SseJsonDecoder } from './sse-json-decoder';
import type { EvalEvent, EvalQuestionChecks, EvalRunSummary } from './types';

const KNOWN = new Set(['eval_progress', 'eval_question_done', 'eval_done', 'error']);

const isChecks = (value: unknown): value is EvalQuestionChecks => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return 'agreement' in value && typeof value.agreement === 'boolean';
};

const isSummary = (value: unknown): value is EvalRunSummary => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return (
    'retrieval' in value &&
    typeof value.retrieval === 'number' &&
    'agreement' in value &&
    typeof value.agreement === 'number' &&
    'refusals' in value &&
    typeof value.refusals === 'number' &&
    'total' in value &&
    typeof value.total === 'number'
  );
};

export const isEvalEvent = (value: unknown): value is EvalEvent => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('type' in value) || typeof value.type !== 'string' || !KNOWN.has(value.type)) {
    return false;
  }
  if (value.type === 'eval_progress') {
    return (
      'index' in value &&
      typeof value.index === 'number' &&
      'total' in value &&
      typeof value.total === 'number' &&
      'questionId' in value &&
      typeof value.questionId === 'string'
    );
  }
  if (value.type === 'eval_question_done') {
    return (
      'questionId' in value &&
      typeof value.questionId === 'string' &&
      'pass' in value &&
      typeof value.pass === 'boolean' &&
      'checks' in value &&
      isChecks(value.checks)
    );
  }
  if (value.type === 'eval_done') {
    return (
      'runId' in value &&
      typeof value.runId === 'string' &&
      'summary' in value &&
      isSummary(value.summary)
    );
  }
  return 'code' in value && typeof value.code === 'string' && 'message' in value;
};

export type EvalEventDecoder = SseJsonDecoder<EvalEvent>;

export const createEvalEventDecoder = (): EvalEventDecoder => {
  return createSseJsonDecoder(isEvalEvent, (reason) => ({
    type: 'error',
    code: reason,
    message:
      reason === 'malformed_frame'
        ? 'Received a stream frame that is not valid JSON.'
        : 'Received a stream frame that does not match the event contract.',
  }));
};
