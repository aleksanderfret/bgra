'use client';

import { EvaluationPanel } from '@bga/components/evaluation-panel';
import { Stack } from '@mantine/core';
import type { FC } from 'react';

/** Thin page shell; access control lives in `EvalPageGate`. */
export const EvalPage: FC = () => (
  <Stack gap="xl" maw={960} mx="auto" py="lg" px="md" w="100%">
    <EvaluationPanel />
  </Stack>
);
