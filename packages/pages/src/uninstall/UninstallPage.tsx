import { UninstallPanel } from '@bga/components/uninstall-panel';
import { Stack, Text, Title } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { FC } from 'react';

export interface UninstallPageProps {
  t: TFunction<'common'>;
}

export const UninstallPage: FC<UninstallPageProps> = ({ t }) => (
  <Stack gap="xl" maw={640} mx="auto" py="lg" px="md" w="100%">
    <Stack gap={4}>
      <Title order={1}>{t('uninstall.title')}</Title>
      <Text c="dimmed">{t('uninstall.subtitle')}</Text>
    </Stack>
    <UninstallPanel />
  </Stack>
);
