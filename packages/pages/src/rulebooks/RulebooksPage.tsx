import { EngineReadinessBanner } from '@bga/components/engine-readiness-banner';
import { PdfDropZone } from '@bga/components/pdf-drop-zone';
import { Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface RulebooksPageProps {
  t: TFunction<'common'>;
}

export const RulebooksPage: FC<RulebooksPageProps> = ({ t }) => (
  <Stack gap="xl" maw={960} mx="auto" py="xl" px="lg" w="100%">
    <EngineReadinessBanner />
    <Stack gap={4}>
      <Title order={1}>{t('rulebooks.title')}</Title>
      <Text c="dimmed">{t('rulebooks.subtitle')}</Text>
    </Stack>
    <PdfDropZone />
  </Stack>
);
