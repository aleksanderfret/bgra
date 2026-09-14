'use client';

import type { EvalQuestion, EvalRunRecord, EvalSet, EvalSetSummary } from '@bga/api-contract';
import { EvaluationHistoryTable } from '@bga/components/evaluation-history-table';
import { EvaluationQuestionEditor } from '@bga/components/evaluation-question-editor';
import { useEvalRun } from '@bga/hooks/use-eval-run';
import { Alert, Autocomplete, Button, Checkbox, Group, Stack, Text, Title } from '@mantine/core';
import { type ChangeEvent, type FC, type FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const setOptionLabel = (item: EvalSetSummary): string => `${item.title} (${item.gameId})`;

const emptyQuestion = (): EvalQuestion => ({
  id: crypto.randomUUID().replaceAll('-', '').slice(0, 12),
  group: 'in_book',
  question: '',
  expect: 'answer',
  pages: [1],
  reference: '',
  mustInclude: [],
  mustNotInclude: [],
  expansionIds: [],
});

const isEvalSet = (value: unknown): value is EvalSet => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'gameId' in value &&
    typeof value.gameId === 'string' &&
    'questions' in value &&
    Array.isArray(value.questions)
  );
};

const isEvalSetSummary = (value: unknown): value is EvalSetSummary => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'gameId' in value &&
    typeof value.gameId === 'string' &&
    'title' in value &&
    typeof value.title === 'string'
  );
};

const isEvalSetSummaries = (value: unknown): value is EvalSetSummary[] => {
  return Array.isArray(value) && value.every(isEvalSetSummary);
};

const isEvalRunRecord = (value: unknown): value is EvalRunRecord => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'runId' in value &&
    typeof value.runId === 'string' &&
    'summary' in value
  );
};

const isEvalRunRecords = (value: unknown): value is EvalRunRecord[] => {
  return Array.isArray(value) && value.every(isEvalRunRecord);
};

interface QuestionRowProps {
  index: number;
  question: EvalQuestion;
  onPatch: (index: number, patch: Partial<EvalQuestion>) => void;
  onRemove: (index: number) => void;
}

const QuestionRow: FC<QuestionRowProps> = ({ index, question, onPatch, onRemove }) => {
  const handleChange = (patch: Partial<EvalQuestion>): void => {
    onPatch(index, patch);
  };
  const handleRemove = (): void => {
    onRemove(index);
  };
  return (
    <EvaluationQuestionEditor question={question} onChange={handleChange} onRemove={handleRemove} />
  );
};

export const EvaluationPanel: FC = () => {
  const { t } = useTranslation();
  const evalRun = useEvalRun();
  const [summaries, setSummaries] = useState<EvalSetSummary[]>([]);
  const [gameId, setGameId] = useState<string | null>(null);
  const [gameQuery, setGameQuery] = useState('');
  const [evalSet, setEvalSet] = useState<EvalSet | null>(null);
  const [history, setHistory] = useState<EvalRunRecord[]>([]);
  const [judge, setJudge] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);

  const errorMessage =
    panelError ??
    (evalRun.errorCode !== null
      ? t(`eval.errors.${evalRun.errorCode}`, { defaultValue: t('eval.errors.unknown') })
      : null);

  const loadSummaries = useCallback(async (): Promise<void> => {
    const response = await fetch('/api/engine/eval/sets');
    if (!response.ok) {
      setPanelError(t('eval.errors.loadSets'));
      return;
    }
    const data: unknown = await response.json();
    if (!isEvalSetSummaries(data)) {
      setPanelError(t('eval.errors.loadSets'));
      return;
    }
    setSummaries(data);
    setGameId((current) => current ?? data[0]?.gameId ?? null);
  }, [t]);

  const loadSet = useCallback(
    async (id: string): Promise<void> => {
      const response = await fetch(`/api/engine/eval/sets/${encodeURIComponent(id)}`);
      if (!response.ok) {
        setPanelError(t('eval.errors.loadSet'));
        return;
      }
      const data: unknown = await response.json();
      if (!isEvalSet(data)) {
        setPanelError(t('eval.errors.loadSet'));
        return;
      }
      setEvalSet(data);
    },
    [t],
  );

  const loadHistory = useCallback(async (id: string): Promise<void> => {
    const response = await fetch(`/api/engine/eval/results?gameId=${encodeURIComponent(id)}`);
    if (!response.ok) {
      setHistory([]);
      return;
    }
    const data: unknown = await response.json();
    setHistory(isEvalRunRecords(data) ? data : []);
  }, []);

  useEffect(() => {
    void loadSummaries();
  }, [loadSummaries]);

  useEffect(() => {
    if (gameId === null) {
      return;
    }
    void loadSet(gameId);
    void loadHistory(gameId);
  }, [gameId, loadHistory, loadSet]);

  useEffect(() => {
    if (gameId === null) {
      return;
    }
    const match = summaries.find((item) => item.gameId === gameId);
    if (match !== undefined) {
      setGameQuery(setOptionLabel(match));
    }
  }, [gameId, summaries]);

  const handleGameQueryChange = (value: string): void => {
    setGameQuery(value);
    const match = summaries.find(
      (item) => setOptionLabel(item) === value || item.gameId === value || item.title === value,
    );
    if (match === undefined) {
      return;
    }
    setGameId(match.gameId);
    setPanelError(null);
    evalRun.clearError();
  };

  const handleJudgeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setJudge(event.currentTarget.checked);
  };

  const handleAddQuestion = (): void => {
    if (evalSet === null) {
      return;
    }
    setEvalSet({ ...evalSet, questions: [...evalSet.questions, emptyQuestion()] });
  };

  const handleQuestionPatch = (index: number, patch: Partial<EvalQuestion>): void => {
    if (evalSet === null) {
      return;
    }
    const questions = evalSet.questions.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...patch } : item,
    );
    setEvalSet({ ...evalSet, questions });
  };

  const handleRemoveQuestion = (index: number): void => {
    if (evalSet === null) {
      return;
    }
    setEvalSet({
      ...evalSet,
      questions: evalSet.questions.filter((_, itemIndex) => itemIndex !== index),
    });
  };

  const handleSave = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (evalSet === null) {
      return;
    }
    setSaveBusy(true);
    setPanelError(null);
    evalRun.clearError();
    try {
      const response = await fetch(`/api/engine/eval/sets/${encodeURIComponent(evalSet.gameId)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(evalSet),
      });
      if (!response.ok) {
        setPanelError(t('eval.errors.save'));
        return;
      }
      await loadSummaries();
      await loadSet(evalSet.gameId);
    } finally {
      setSaveBusy(false);
    }
  };

  const handleRun = async (): Promise<void> => {
    if (gameId === null) {
      return;
    }
    setPanelError(null);
    await evalRun.run(gameId, judge);
    await loadHistory(gameId);
  };

  const setOptions = summaries.map(setOptionLabel);

  const comparableHistory = history.filter((item) => item.judge === judge);

  let progressText: string | null = null;
  if (evalRun.summary !== null) {
    progressText = t('eval.done', {
      passed: evalRun.summary.passed,
      total: evalRun.summary.total,
    });
  } else if (evalRun.progress !== null) {
    progressText = t('eval.progress', {
      index: evalRun.progress.index + 1,
      total: evalRun.progress.total,
      id: evalRun.progress.questionId,
    });
  } else if (evalRun.running) {
    progressText = t('eval.running');
  }

  return (
    <Stack gap="xl" component="form" onSubmit={handleSave}>
      <Stack gap={4}>
        <Title order={1}>{t('eval.title')}</Title>
        <Text c="dimmed">{t('eval.subtitle')}</Text>
      </Stack>

      {errorMessage !== null ? (
        <Alert color="red" title={t('eval.errorTitle')}>
          {errorMessage}
        </Alert>
      ) : null}

      <Group align="flex-end" wrap="wrap">
        <Autocomplete
          label={t('eval.setLabel')}
          placeholder={t('eval.setPlaceholder')}
          data={setOptions}
          value={gameQuery}
          onChange={handleGameQueryChange}
          w={320}
        />
        <Checkbox label={t('eval.judge')} checked={judge} onChange={handleJudgeChange} />
        <Button
          type="button"
          onClick={handleRun}
          loading={evalRun.running}
          disabled={gameId === null}
        >
          {t('eval.run')}
        </Button>
        <Button type="submit" variant="light" loading={saveBusy} disabled={evalSet === null}>
          {t('eval.save')}
        </Button>
      </Group>

      {progressText !== null ? <Text size="sm">{progressText}</Text> : null}

      {evalSet !== null ? (
        <Stack gap="md">
          <Group justify="space-between">
            <Title order={2}>{t('eval.questionsTitle')}</Title>
            <Button type="button" variant="default" onClick={handleAddQuestion}>
              {t('eval.addQuestion')}
            </Button>
          </Group>
          {evalSet.questions.map((question, index) => (
            <QuestionRow
              key={question.id}
              index={index}
              question={question}
              onPatch={handleQuestionPatch}
              onRemove={handleRemoveQuestion}
            />
          ))}
        </Stack>
      ) : null}

      <EvaluationHistoryTable runs={comparableHistory} />
    </Stack>
  );
};
