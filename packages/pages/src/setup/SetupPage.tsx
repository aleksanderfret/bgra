import { SettingsEntryLink } from '@bga/components/settings-entry-link';
import { SetupPanel } from '@bga/components/setup-panel';
import { Group, Stack } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface SetupPageProps {
  t: TFunction<'common'>;
}

export const SetupPage: FC<SetupPageProps> = ({ t }) => (
  <Stack gap="xl" maw={640} mx="auto" py="lg" px="md" w="100%">
    <Group justify="flex-end" wrap="wrap" component="nav" aria-label={t('appChrome.tools')}>
      <SettingsEntryLink />
    </Group>
    <SetupPanel />
  </Stack>
);
