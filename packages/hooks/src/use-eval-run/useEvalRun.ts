'use client';

import { createEvalEventDecoder, type EvalEvent, type EvalRunSummary } from '@bga/api-contract';
import { useCallback, useEffect, useRef, useState } from 'react';

type EvalQuestionDoneEvent = Extract<EvalEvent, { type: 'eval_question_done' }>;

export interface EvalRunProgress {
  index: number;
  total: number;
  questionId: string;
}

export interface UseEvalRun {
  running: boolean;
  progress: EvalRunProgress | null;
  summary: EvalRunSummary | null;
  lastQuestion: EvalQuestionDoneEvent | null;
  errorCode: string | null;
  run: (gameId: string, judge: boolean) => Promise<void>;
  cancel: () => void;
  clearError: () => void;
}

export const useEvalRun = (): UseEvalRun => {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<EvalRunProgress | null>(null);
  const [summary, setSummary] = useState<EvalRunSummary | null>(null);
  const [lastQuestion, setLastQuestion] = useState<EvalQuestionDoneEvent | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => () => cancel(), [cancel]);

  const clearError = useCallback((): void => {
    setErrorCode(null);
  }, []);

  const applyEvent = useCallback((event: EvalEvent): void => {
    if (event.type === 'eval_progress') {
      setProgress({
        index: event.index,
        total: event.total,
        questionId: event.questionId,
      });
      return;
    }
    if (event.type === 'eval_question_done') {
      setLastQuestion(event);
      return;
    }
    if (event.type === 'eval_done') {
      setSummary(event.summary);
      return;
    }
    setErrorCode(event.code);
  }, []);

  const run = useCallback(
    async (gameId: string, judge: boolean): Promise<void> => {
      cancel();
      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(true);
      setErrorCode(null);
      setProgress(null);
      setSummary(null);
      setLastQuestion(null);

      const decoder = createEvalEventDecoder();
      try {
        const response = await fetch('/api/engine/eval/run', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ gameId, judge }),
          signal: controller.signal,
        });
        if (!response.ok || response.body === null) {
          setErrorCode(response.status === 409 ? 'eval_busy' : 'run');
          return;
        }
        const reader = response.body.getReader();
        const textDecoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          const chunk = textDecoder.decode(value, { stream: true });
          for (const event of decoder.push(chunk)) {
            applyEvent(event);
          }
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          setErrorCode('eval_aborted');
          return;
        }
        setErrorCode('run');
      } finally {
        setRunning(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [applyEvent, cancel],
  );

  return {
    running,
    progress,
    summary,
    lastQuestion,
    errorCode,
    run,
    cancel,
    clearError,
  };
};
