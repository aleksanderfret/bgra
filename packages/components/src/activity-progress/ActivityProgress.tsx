'use client';

import type { ActivityCode, ActivityView } from '@bga/utils/activity-progress';
import { Stack, Text } from '@mantine/core';
import type { FC, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import classes from './ActivityProgress.module.css';

export type ActivityMessagePlacement = 'beside' | 'below';

export interface ActivityProgressProps {
  view: ActivityView;
  /** page = fullscreen overlay; embed = inside AppChrome stage; inline = compact row. */
  layout: 'page' | 'embed' | 'inline';
  /** Where the label sits relative to the ring. Defaults: page/embed → below, inline → beside. */
  messagePlacement?: ActivityMessagePlacement;
}

const RING_RADIUS = 36;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Boot stages with an optional secondary catalogue line (`activity.*Detail`). */
const ACTIVITY_DETAIL_KEYS = {
  starting_assistant: 'activity.starting_assistantDetail',
} as const satisfies Partial<Record<ActivityCode, `activity.${string}Detail`>>;

export const ActivityProgress: FC<ActivityProgressProps> = ({ view, layout, messagePlacement }) => {
  const { t } = useTranslation();
  const code = view.activity;

  const inlineLabel =
    code === null
      ? t('activity.unknown')
      : t(`activity.${code}`, { defaultValue: t('activity.unknown') });
  // Shell title stays fixed; the live stage is the helper line under it.
  // findingRulesTips rotate only on the native splash, not in Next/Install.
  const pageTitle =
    code === 'checking_computer' ? t('startup.bootingTitle') : t('activity.starting_assistant');
  let pageStatus = t('activity.unknown');
  if (code === 'checking_computer') {
    pageStatus = t('activity.checking_computer');
  } else if (code === 'starting_assistant') {
    pageStatus = t(ACTIVITY_DETAIL_KEYS.starting_assistant);
  } else if (code !== null) {
    pageStatus = t(`activity.${code}`, { defaultValue: t('activity.unknown') });
  }
  const percent = view.percent;
  const determinate = percent !== null;
  const displayPercent = percent === null ? null : Math.round(percent);
  const dashOffset =
    percent === null ? RING_CIRCUMFERENCE : RING_CIRCUMFERENCE * (1 - percent / 100);
  const placement = messagePlacement ?? (layout === 'inline' ? 'beside' : 'below');
  let layoutClass = classes.inline;
  if (layout === 'page') {
    layoutClass = classes.page;
  } else if (layout === 'embed') {
    layoutClass = classes.embed;
  }
  const shellClass = [layoutClass, placement === 'below' ? classes.below : classes.beside].join(
    ' ',
  );
  const ariaLabel = layout === 'inline' ? inlineLabel : pageTitle;

  const mark = (
    <div className={classes.mark}>
      <svg className={classes.markSvg} viewBox="0 0 88 88" aria-hidden="true">
        <circle className={`${classes.ring} ${classes.track}`} cx="44" cy="44" r={RING_RADIUS} />
        {!determinate ? (
          <circle className={`${classes.ring} ${classes.inner}`} cx="44" cy="44" r="26" />
        ) : null}
        {determinate ? (
          <circle
            className={`${classes.ring} ${classes.outerDeterminate}`}
            cx="44"
            cy="44"
            r={RING_RADIUS}
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        ) : (
          <circle
            className={`${classes.ring} ${classes.outerSpin}`}
            cx="44"
            cy="44"
            r={RING_RADIUS}
          />
        )}
      </svg>
      {displayPercent !== null ? (
        <Text className={classes.markPercent} aria-hidden="true">
          {t('activity.detail', { percent: displayPercent })}
        </Text>
      ) : null}
    </div>
  );

  const pageSecondary: ReactNode = (
    <Text className={classes.pageSecondary} key={code ?? 'unknown'}>
      {pageStatus}
    </Text>
  );

  const copy =
    layout === 'inline' ? (
      <Stack gap={4} className={classes.label} key={code ?? 'unknown'}>
        <Text>{inlineLabel}</Text>
      </Stack>
    ) : (
      <Stack gap="0.35rem" className={classes.label}>
        <Text className={classes.pageTitle}>{pageTitle}</Text>
        {pageSecondary}
      </Stack>
    );

  if (percent !== null) {
    return (
      <div
        className={shellClass}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-label={ariaLabel}
        data-message-placement={placement}
      >
        {mark}
        {copy}
      </div>
    );
  }

  return (
    <div
      className={shellClass}
      role="status"
      aria-busy="true"
      aria-live="polite"
      data-message-placement={placement}
    >
      {mark}
      {copy}
    </div>
  );
};
