'use client';

import type { EvalRunRecord } from '@bga/api-contract';
import { Stack, Table, Text, Title } from '@mantine/core';
import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

export interface EvaluationHistoryTableProps {
  runs: EvalRunRecord[];
}

export const EvaluationHistoryTable: FC<EvaluationHistoryTableProps> = ({ runs }) => {
  const { t } = useTranslation();

  return (
    <Stack gap="sm">
      <Title order={2}>{t('eval.historyTitle')}</Title>
      <Text size="sm" c="dimmed">
        {t('eval.historyHint')}
      </Text>
      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t('eval.history.when')}</Table.Th>
            <Table.Th>{t('eval.history.passed')}</Table.Th>
            <Table.Th>{t('eval.history.retrieval')}</Table.Th>
            <Table.Th>{t('eval.history.agreement')}</Table.Th>
            <Table.Th>{t('eval.history.refusals')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {runs.map((run) => (
            <Table.Tr key={run.runId}>
              <Table.Td>{run.finishedAt}</Table.Td>
              <Table.Td>
                {run.summary.passed}/{run.summary.total}
              </Table.Td>
              <Table.Td>{(run.summary.retrieval * 100).toFixed(0)}%</Table.Td>
              <Table.Td>{(run.summary.agreement * 100).toFixed(0)}%</Table.Td>
              <Table.Td>{(run.summary.refusals * 100).toFixed(0)}%</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
};
