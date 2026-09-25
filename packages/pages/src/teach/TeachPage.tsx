import { EngineReadinessBanner } from '@bga/components/engine-readiness-banner';
import { LessonPanel } from '@bga/components/lesson-panel';
import { Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface TeachPageProps {
  t: TFunction<'common'>;
}

export const TeachPage: FC<TeachPageProps> = ({ t }) => (
  <Stack gap="xl" maw={880} mx="auto" py="xl" px="lg" w="100%">
    <EngineReadinessBanner />
    <Stack gap={4}>
      <Title order={1}>{t('teach.title')}</Title>
      <Text c="dimmed">{t('teach.subtitle')}</Text>
    </Stack>
    <LessonPanel />
  </Stack>
);
