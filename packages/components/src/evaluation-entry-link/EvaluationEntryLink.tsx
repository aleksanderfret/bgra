'use client';

import { isEvalUiAllowed } from '@bga/utils/eval-access';
import { DEFAULT_LOCALE } from '@bga/utils/locale';
import { localeFromPathname } from '@bga/utils/locale-routing';
import { Anchor } from '@mantine/core';
import { usePathname, useRouter } from 'next/navigation';
import { type FC, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

const subscribe = (): (() => void) => () => undefined;
const getSnapshot = (): boolean => isEvalUiAllowed();
/** Match uninstall: hide on SSR until the client can see the desktop bridge. */
const getServerSnapshot = (): boolean => false;

export const EvaluationEntryLink: FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const locale = localeFromPathname(pathname) ?? DEFAULT_LOCALE;
  const allowed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const handleOpen = (): void => {
    router.push(`/${locale}/eval`);
  };

  if (!allowed) {
    return null;
  }

  return (
    <Anchor component="button" type="button" size="sm" onClick={handleOpen}>
      {t('settings.evalLink')}
    </Anchor>
  );
};
