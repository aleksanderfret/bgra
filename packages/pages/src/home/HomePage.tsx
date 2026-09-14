import { EngineReadinessBanner } from '@bga/components/engine-readiness-banner';
import { RulesChat } from '@bga/components/rules-chat';
import { Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface HomePageProps {
  t: TFunction<'common'>;
}

export const HomePage: FC<HomePageProps> = ({ t }) => (
  <Stack gap="xl" maw={880} mx="auto" py="lg" px="md" w="100%">
    <EngineReadinessBanner />
    <Stack gap={4}>
      <Title order={1}>{t('home.title')}</Title>
      <Text c="dimmed">{t('home.subtitle')}</Text>
    </Stack>
    <RulesChat />
  </Stack>
);
