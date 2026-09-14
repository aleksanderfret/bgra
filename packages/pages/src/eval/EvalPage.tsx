'use client';

import { AppNav } from '@bga/components/app-nav';
import { EvaluationPanel } from '@bga/components/evaluation-panel';
import { Container, Stack } from '@mantine/core';
import type { FC } from 'react';

/** Thin page shell; access control lives in `EvalPageGate`. */
export const EvalPage: FC = () => (
  <Container size="lg" py="xl">
    <Stack gap="xl">
      <AppNav />
      <EvaluationPanel />
    </Stack>
  </Container>
);
