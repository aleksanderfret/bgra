import en from '@bga-web-i18n/locales/en/common.json';
import pl from '@bga-web-i18n/locales/pl/common.json';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '../test-utils';
import { ActivityProgress } from './ActivityProgress';

afterEach(() => {
  cleanup();
});

describe('ActivityProgress', () => {
  it('uses shell titles on the page layout with a status line', () => {
    render(
      <ActivityProgress layout="page" view={{ activity: 'checking_computer', percent: null }} />,
      'en',
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(en.startup.bootingTitle);
    expect(status).toHaveTextContent(en.activity.checking_computer);
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('keeps the fixed shell title and the single finding-rules stage line', () => {
    render(
      <ActivityProgress layout="page" view={{ activity: 'finding_rules', percent: null }} />,
      'en',
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(en.activity.starting_assistant);
    expect(status).toHaveTextContent(en.activity.finding_rules);
    expect(status).not.toHaveTextContent(en.activity.findingRulesTips.tip2);
  });

  it('exposes a real percent as a progressbar with the value in the ring', () => {
    render(
      <ActivityProgress
        layout="inline"
        view={{ activity: 'drawing', percent: 58, current: 4, total: 10 }}
      />,
      'en',
    );

    const bar = screen.getByRole('progressbar', { name: en.activity.drawing });
    expect(bar).toHaveAttribute('aria-valuenow', '58');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveTextContent(en.activity.drawing);
    expect(bar).toHaveTextContent(en.activity.detail.replace('{{percent}}', '58'));
    expect(bar).not.toHaveTextContent('4 of 10');
  });

  it('keeps shell title and stage helper under a ring with center percent', () => {
    render(
      <ActivityProgress
        layout="page"
        view={{ activity: 'preparing_library', percent: 50, current: 1, total: 2 }}
      />,
      'en',
    );

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveTextContent(en.activity.starting_assistant);
    expect(bar).toHaveTextContent(en.activity.preparing_library);
    expect(bar).toHaveTextContent(en.activity.detail.replace('{{percent}}', '50'));
  });

  it('uses the unknown line when no activity code is set', () => {
    render(<ActivityProgress layout="page" view={{ activity: null, percent: null }} />, 'pl');

    expect(screen.getByRole('status')).toHaveTextContent(pl.activity.unknown);
  });

  it('puts page copy below the ring by default', () => {
    render(
      <ActivityProgress layout="page" view={{ activity: 'checking_computer', percent: null }} />,
      'en',
    );

    expect(screen.getByRole('status')).toHaveAttribute('data-message-placement', 'below');
  });

  it('puts inline copy beside the ring by default', () => {
    render(<ActivityProgress layout="inline" view={{ activity: 'drawing', percent: 10 }} />, 'en');

    expect(screen.getByRole('progressbar')).toHaveAttribute('data-message-placement', 'beside');
  });

  it('honours an explicit messagePlacement override', () => {
    render(
      <ActivityProgress
        layout="page"
        messagePlacement="beside"
        view={{ activity: 'checking_computer', percent: null }}
      />,
      'en',
    );

    expect(screen.getByRole('status')).toHaveAttribute('data-message-placement', 'beside');
  });
});
