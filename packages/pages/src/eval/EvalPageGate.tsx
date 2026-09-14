'use client';

import { isEvalUiAllowed } from '@bga/utils/eval-access';
import { notFound } from 'next/navigation';
import { type FC, useEffect, useState } from 'react';
import { EvalPage } from './EvalPage';

/**
 * Wait for the client before denying — SSR has no `window.bgaDesktop`, and
 * unpackaged desktop runs Next with `NODE_ENV=production`.
 */
export const EvalPageGate: FC = () => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return null;
  }

  if (!isEvalUiAllowed()) {
    notFound();
  }

  return <EvalPage />;
};
