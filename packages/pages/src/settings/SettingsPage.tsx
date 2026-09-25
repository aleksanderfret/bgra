import { ColorSchemeSwitcher } from '@bga/components/color-scheme-switcher';
import { EvaluationEntryLink } from '@bga/components/evaluation-entry-link';
import { LanguageSwitcher } from '@bga/components/language-switcher';
import { UninstallEntryLink } from '@bga/components/uninstall-entry-link';
import { Paper, Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface SettingsPageProps {
  t: TFunction<'common'>;
}

export const SettingsPage: FC<SettingsPageProps> = ({ t }) => (
  <Stack gap="xl" maw={880} mx="auto" py="xl" px="lg" w="100%">
    <Stack gap={4}>
      <Title order={1}>{t('settings.title')}</Title>
      <Text c="dimmed">{t('settings.subtitle')}</Text>
    </Stack>
    <Stack gap="lg" maw={480}>
      <Paper p="xl">
        <LanguageSwitcher />
      </Paper>
      <Paper p="xl">
        <ColorSchemeSwitcher />
      </Paper>
      <Paper p="xl">
        <Stack gap="sm">
          <EvaluationEntryLink />
          <UninstallEntryLink />
        </Stack>
      </Paper>
    </Stack>
  </Stack>
);
