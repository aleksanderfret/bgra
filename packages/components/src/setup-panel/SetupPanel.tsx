'use client';

import { ActivityProgress } from '@bga/components/activity-progress';
import { SettingsEntryLink } from '@bga/components/settings-entry-link';
import { useEngineReadiness } from '@bga/hooks/use-engine-readiness';
import { bootReadinessToActivity, resolveSetupWaitActivity } from '@bga/utils/activity-progress';
import {
  type DesktopSetupState,
  getDesktopApi,
  type RuntimeProgress,
} from '@bga/utils/desktop-bridge';
import { DEFAULT_LOCALE, isLocale } from '@bga/utils/locale';
import { Alert, Button, Group, List, Paper, Stack, Text, Title } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { type FC, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import classes from './SetupPanel.module.css';

const CHECKING_VIEW = { activity: 'checking_computer' as const, percent: null };

/** Already finished Install, or tools are present / boot is catching up. */
export const isReturningSetupPlayer = (state: DesktopSetupState): boolean => {
  return state.runtimeBusy || state.setupComplete || state.ollamaPath !== null;
};

/** Ollama present or runtime already running — resume without another Install tap. */
export const shouldAutoResumeSetup = (state: DesktopSetupState): boolean => {
  return isReturningSetupPlayer(state);
};

type Translate = ReturnType<typeof useTranslation>['t'];

const runtimeErrorMessage = (t: Translate, code: string): string => {
  switch (code) {
    case 'download_failed':
      return t('setup.runtime.error.download_failed');
    case 'ollama_timeout':
      return t('setup.runtime.error.ollama_timeout');
    case 'pull_failed':
      return t('setup.runtime.error.pull_failed');
    case 'search_timeout':
      return t('setup.runtime.error.search_timeout');
    default:
      return t('setup.runtime.error.runtime_failed');
  }
};

export const SetupPanel: FC = () => {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const locale = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
  const readiness = useEngineReadiness();
  const [state, setState] = useState<DesktopSetupState | null>(null);
  const [diagnosticsPath, setDiagnosticsPath] = useState<string | null>(null);
  const [browserOnly, setBrowserOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<RuntimeProgress | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const autoResumeStarted = useRef(false);

  useEffect(() => {
    const api = getDesktopApi();
    if (api === null) {
      setBrowserOnly(true);
      return;
    }
    let cancelled = false;
    const refreshState = (): void => {
      void api.getSetupState().then((next) => {
        if (!cancelled) {
          setState(next);
        }
      });
    };
    refreshState();
    const poll = window.setInterval(refreshState, 1_000);
    const stopProgress = api.onRuntimeProgress((event) => {
      setProgress(event);
      if (event.stage === 'error') {
        setErrorCode(event.code);
        setBusy(false);
      }
      if (event.stage === 'ready') {
        setErrorCode(null);
        refreshState();
      }
    });
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      stopProgress();
    };
  }, []);

  useEffect(() => {
    if (state === null || errorCode !== null || autoResumeStarted.current) {
      return;
    }
    // Has Ollama / mid-runtime but never finished Install — resume under overlay.
    if (!shouldAutoResumeSetup(state) || state.askReady || state.setupComplete) {
      return;
    }
    const api = getDesktopApi();
    if (api === null) {
      return;
    }
    autoResumeStarted.current = true;
    setBusy(true);
    void api
      .ensureRuntime()
      .then(() => api.getSetupState())
      .then((next) => {
        setState(next);
      })
      .catch(() => {
        /* main may already be ensuring; progress event carries real failures */
      })
      .finally(() => {
        setBusy(false);
      });
  }, [state, errorCode]);

  useEffect(() => {
    if (state === null || errorCode !== null) {
      return;
    }
    if (!isReturningSetupPlayer(state) || !state.askReady) {
      return;
    }
    // Stay until catch-up ends so we do not flash AssistantReadyGate after leave.
    if (readiness.libraryCatchUp) {
      return;
    }
    const api = getDesktopApi();
    if (api === null) {
      return;
    }
    let cancelled = false;
    void api.markSetupComplete().then(() => {
      if (!cancelled) {
        router.replace(`/${locale}/add-game`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [state, errorCode, locale, router, readiness.libraryCatchUp]);

  if (browserOnly) {
    return (
      <Stack gap="xl" py="xl" px={0} w="100%">
        <Alert color="blue" title={t('setup.browserOnly.title')}>
          {t('setup.browserOnly.body')}
        </Alert>
      </Stack>
    );
  }

  if (state === null) {
    return <ActivityProgress layout="page" view={CHECKING_VIEW} />;
  }

  const api = getDesktopApi();
  const profileId = state.recommendation?.profileId ?? 'starter-32gb';
  const reason = state.recommendation?.reason ?? 'starter';
  const warningReason = reason === 'insufficient_memory' || reason === 'insufficient_disk';
  const platform = state.machine?.platform;
  const missingValue = t('ui.missingValue');
  const waitView = resolveSetupWaitActivity(progress, bootReadinessToActivity(readiness));
  const showOverlay =
    errorCode === null &&
    (busy ||
      state.runtimeBusy ||
      readiness.libraryCatchUp ||
      (shouldAutoResumeSetup(state) && !state.askReady));

  const handleOpenDownloadPage = (): void => {
    void api?.openExternalHttps(state.ollamaDownloadUrl);
  };

  const handleContinue = (): void => {
    if (api === null) {
      return;
    }
    void api.markSetupComplete().then(() => {
      router.replace(`/${locale}/add-game`);
    });
  };

  const handleEnsureRuntime = (): void => {
    if (api === null) {
      return;
    }
    setBusy(true);
    setErrorCode(null);
    setProgress(null);
    void api
      .ensureRuntime()
      .then(() => api.getSetupState())
      .then((next) => {
        setState(next);
      })
      .catch(() => {
        /* progress event carries the error code */
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const handleSaveDiagnostics = (): void => {
    void api?.saveDiagnostics().then((result) => {
      setDiagnosticsPath(result.path);
    });
  };

  return (
    <div className={classes.shell}>
      <Stack gap="xl" py="xl" px={0} w="100%">
        <Group justify="flex-end" wrap="wrap" component="nav" aria-label={t('appChrome.tools')}>
          <SettingsEntryLink />
        </Group>
        <Paper p="xl">
          <Stack gap="lg">
            <Stack gap={4}>
              <Title order={1}>{t('setup.title')}</Title>
              <Text c="dimmed">{t('setup.subtitle')}</Text>
            </Stack>

            <Alert color="gray" title={t('setup.hardware.title')}>
              <List spacing="xs" size="sm">
                <List.Item>
                  {t('setup.hardware.memory', {
                    gib: state.machine?.totalMemoryGiB ?? missingValue,
                  })}
                </List.Item>
                {state.machine?.gpuMemoryGiB != null && (
                  <List.Item>
                    {t('setup.hardware.gpu', { gib: state.machine.gpuMemoryGiB })}
                  </List.Item>
                )}
                <List.Item>
                  {t('setup.hardware.disk', {
                    gib: state.machine?.freeDiskGiB ?? missingValue,
                  })}
                </List.Item>
                <List.Item>
                  {t('setup.hardware.platform', {
                    platform: state.machine?.platform ?? missingValue,
                  })}
                </List.Item>
              </List>
            </Alert>

            <Alert
              color={warningReason ? 'orange' : 'teal'}
              title={t(`setup.profile.${profileId}.title`)}
            >
              <Stack gap="xs">
                <Text size="sm">{t(`setup.profile.${profileId}.body`)}</Text>
                <Text size="sm" c="dimmed">
                  {t('setup.profile.sharedRetrieval')}
                </Text>
                <Text size="sm">{t(`setup.reason.${reason}`)}</Text>
              </Stack>
            </Alert>

            <Alert color="gray" title={t('setup.runtime.needsTitle')}>
              <List spacing="xs" size="sm">
                <List.Item>{t('setup.runtime.needsOllama')}</List.Item>
                <List.Item>
                  {t('setup.runtime.needsChatModel', {
                    model: state.healthModels.llm || missingValue,
                  })}
                </List.Item>
                <List.Item>
                  {t('setup.runtime.needsEmbeddingModel', {
                    model: state.healthModels.embedding || missingValue,
                  })}
                </List.Item>
              </List>
            </Alert>

            {platform === 'darwin' ? (
              <Alert color="yellow" title={t('setup.runtime.osPromptMacTitle')}>
                <Text size="sm">{t('setup.runtime.osPromptMac')}</Text>
                <Text size="sm" mt="xs">
                  {t('setup.runtime.macDragToApplications')}
                </Text>
                <Text size="sm" mt="xs">
                  {t('setup.runtime.ignoreOllamaTerminal')}
                </Text>
              </Alert>
            ) : null}
            {platform === 'win32' ? (
              <Alert color="yellow" title={t('setup.runtime.osPromptWindowsTitle')}>
                <Text size="sm">{t('setup.runtime.osPromptWindows')}</Text>
              </Alert>
            ) : null}

            {errorCode !== null ? (
              <Alert color="red" title={t('setup.runtime.errorTitle')}>
                <Text size="sm">{runtimeErrorMessage(t, errorCode)}</Text>
                <Button mt="sm" variant="light" onClick={handleOpenDownloadPage}>
                  {t('setup.runtime.openDownloadPage')}
                </Button>
              </Alert>
            ) : null}

            {state.askReady ? (
              <Alert color="teal" title={t('setup.runtime.readyTitle')}>
                <Text size="sm">{t('setup.runtime.readyBody')}</Text>
              </Alert>
            ) : null}

            <Group>
              {state.askReady ? (
                <Button type="button" variant="filled" disabled={busy} onClick={handleContinue}>
                  {t('setup.continue')}
                </Button>
              ) : (
                <Button type="button" loading={busy} disabled={busy} onClick={handleEnsureRuntime}>
                  {t('setup.runtime.primaryAction')}
                </Button>
              )}
              {!state.askReady && !busy ? (
                <Text size="sm" c="dimmed">
                  {t('setup.continueDisabledHint')}
                </Text>
              ) : null}
            </Group>

            <Group>
              <Button type="button" variant="default" onClick={handleSaveDiagnostics}>
                {t('setup.diagnostics.save')}
              </Button>
              {diagnosticsPath !== null ? (
                <Text size="sm" c="dimmed">
                  {t('setup.diagnostics.saved', { path: diagnosticsPath })}
                </Text>
              ) : null}
            </Group>
          </Stack>
        </Paper>
      </Stack>

      {showOverlay ? (
        <div className={classes.overlay}>
          <ActivityProgress layout="page" view={waitView} />
        </div>
      ) : null}
    </div>
  );
};
