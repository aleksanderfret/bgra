import { UninstallPanel } from '@bga/components/uninstall-panel';
import { Paper, Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface UninstallPageProps {
  t: TFunction<'common'>;
}

export const UninstallPage: FC<UninstallPageProps> = ({ t }) => (
  <Stack gap="xl" py="xl" px={0} w="100%">
    <Stack gap={4}>
      <Title order={1}>{t('uninstall.title')}</Title>
      <Text c="dimmed">{t('uninstall.subtitle')}</Text>
    </Stack>
    <Paper p="xl">
      <UninstallPanel />
    </Paper>
  </Stack>
);
