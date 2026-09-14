import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EvaluationEntryLink } from './EvaluationEntryLink';

const push = vi.fn();
const EVAL_LINK = 'Evaluation (developers)';

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/settings',
  useRouter: () => ({ push }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (key === 'settings.evalLink' ? EVAL_LINK : key),
  }),
}));

vi.mock('@bga/utils/eval-access', () => ({
  isEvalUiAllowed: vi.fn(),
}));

import { isEvalUiAllowed } from '@bga/utils/eval-access';

describe('EvaluationEntryLink', () => {
  beforeEach(() => {
    push.mockReset();
  });

  it('hides when evaluation is not allowed', () => {
    vi.mocked(isEvalUiAllowed).mockReturnValue(false);
    render(
      <MantineProvider>
        <EvaluationEntryLink />
      </MantineProvider>,
    );
    expect(screen.queryByRole('button', { name: EVAL_LINK })).not.toBeInTheDocument();
  });

  it('navigates to eval when allowed', async () => {
    vi.mocked(isEvalUiAllowed).mockReturnValue(true);
    const user = userEvent.setup();
    render(
      <MantineProvider>
        <EvaluationEntryLink />
      </MantineProvider>,
    );
    await user.click(screen.getByRole('button', { name: EVAL_LINK }));
    expect(push).toHaveBeenCalledWith('/en/eval');
  });
});
