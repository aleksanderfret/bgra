'use client';

import type { EvalExpect, EvalGroup, EvalQuestion } from '@bga/api-contract';
import { Button, Group, NumberInput, Select, Stack, Textarea, TextInput } from '@mantine/core';
import type { ChangeEvent, FC } from 'react';
import { useTranslation } from 'react-i18next';

const GROUPS: EvalGroup[] = ['in_book', 'out_of_book', 'pl_en', 'cross_game', 'poison'];

const isEvalGroup = (value: string | null): value is EvalGroup => {
  return (
    value === 'in_book' ||
    value === 'out_of_book' ||
    value === 'pl_en' ||
    value === 'cross_game' ||
    value === 'poison'
  );
};

const isEvalExpect = (value: string | null): value is EvalExpect => {
  return value === 'answer' || value === 'refuse';
};

export interface EvaluationQuestionEditorProps {
  question: EvalQuestion;
  onChange: (patch: Partial<EvalQuestion>) => void;
  onRemove: () => void;
}

export const EvaluationQuestionEditor: FC<EvaluationQuestionEditorProps> = ({
  question,
  onChange,
  onRemove,
}) => {
  const { t } = useTranslation();

  const handleIdChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange({ id: event.currentTarget.value });
  };

  const handleGroupChange = (value: string | null): void => {
    onChange({ group: isEvalGroup(value) ? value : question.group });
  };

  const handleExpectChange = (value: string | null): void => {
    const expect = isEvalExpect(value) ? value : question.expect;
    if (expect === 'refuse') {
      onChange({ expect, pages: undefined, reference: undefined });
      return;
    }
    onChange({
      expect,
      pages: question.pages ?? [1],
      reference: question.reference ?? '',
    });
  };

  const handleQuestionChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    onChange({ question: event.currentTarget.value });
  };

  const handlePageChange = (value: string | number): void => {
    onChange({ pages: [typeof value === 'number' ? value : 1] });
  };

  const handleReferenceChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange({ reference: event.currentTarget.value });
  };

  const handleMustIncludeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange({
      mustInclude: event.currentTarget.value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
    });
  };

  const handleMustNotIncludeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange({
      mustNotInclude: event.currentTarget.value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
    });
  };

  return (
    <Stack
      gap="xs"
      p="md"
      style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 8 }}
    >
      <Group grow>
        <TextInput label={t('eval.fields.id')} value={question.id} onChange={handleIdChange} />
        <Select
          label={t('eval.fields.group')}
          data={GROUPS.map((group) => ({
            value: group,
            label: t(`eval.groups.${group}`),
          }))}
          value={question.group}
          onChange={handleGroupChange}
        />
        <Select
          label={t('eval.fields.expect')}
          data={[
            { value: 'answer', label: t('eval.expect.answer') },
            { value: 'refuse', label: t('eval.expect.refuse') },
          ]}
          value={question.expect}
          onChange={handleExpectChange}
        />
      </Group>
      <Textarea
        label={t('eval.fields.question')}
        value={question.question}
        onChange={handleQuestionChange}
        minRows={2}
      />
      {question.expect === 'answer' ? (
        <Group grow>
          <NumberInput
            label={t('eval.fields.page')}
            value={question.pages?.[0] ?? 1}
            min={1}
            onChange={handlePageChange}
          />
          <TextInput
            label={t('eval.fields.reference')}
            value={question.reference ?? ''}
            onChange={handleReferenceChange}
          />
          <TextInput
            label={t('eval.fields.mustInclude')}
            value={(question.mustInclude ?? []).join(', ')}
            onChange={handleMustIncludeChange}
          />
          <TextInput
            label={t('eval.fields.mustNotInclude')}
            value={(question.mustNotInclude ?? []).join(', ')}
            onChange={handleMustNotIncludeChange}
          />
        </Group>
      ) : null}
      <Button type="button" color="red" variant="subtle" onClick={onRemove}>
        {t('eval.removeQuestion')}
      </Button>
    </Stack>
  );
};
