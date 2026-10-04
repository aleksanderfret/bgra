'use client';

import { ActivityProgress } from '@bga/components/activity-progress';
import { useEngineReadiness } from '@bga/hooks/use-engine-readiness';
import { bootReadinessToActivity } from '@bga/utils/activity-progress';
import { usePathname } from 'next/navigation';
import type { FC, ReactNode } from 'react';

export interface AssistantReadyGateProps {
  children: ReactNode;
}

export const AssistantReadyGate: FC<AssistantReadyGateProps> = ({ children }) => {
  const pathname = usePathname();
  const readiness = useEngineReadiness();
  const { phase, everReady, layoutIngest, libraryCatchUp, hasPolled } = readiness;
  // Mounted under AppChrome in (main); /init is outside that tree.
  const onInit = pathname.includes('/init');

  if (onInit || phase === 'search_unavailable' || phase === 'offline') {
    return children;
  }

  // Wait for the first /health poll so a post-splash paint does not flash the
  // generic "starting" loader over a shell that already waited for shellReady.
  const holdForBoot =
    hasPolled &&
    !everReady &&
    (phase === 'starting' ||
      phase === 'reading_layout' ||
      layoutIngest ||
      libraryCatchUp ||
      phase === 'ready');

  if (holdForBoot) {
    // embed — stay inside the stage; page layout is fixed and covered the nav.
    return <ActivityProgress layout="embed" view={bootReadinessToActivity(readiness)} />;
  }

  return children;
};
