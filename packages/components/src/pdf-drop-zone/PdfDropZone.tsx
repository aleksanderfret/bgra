'use client';

import { gameTitlesEqual, isGameId, isValidGameTitle, slugifyGameId } from '@bga/api-contract';
import { ActivityProgress } from '@bga/components/activity-progress';
import { GamePicker } from '@bga/components/game-picker';
import { useEngineReadiness } from '@bga/hooks/use-engine-readiness';
import { useGameCatalogue } from '@bga/hooks/use-game-catalogue';
import {
  type ActivityView,
  blendUploadPercent,
  ingestProgressToActivity,
  sendingActivity,
} from '@bga/utils/activity-progress';
import { GAMES_CHANGED_EVENT } from '@bga/utils/desktop-bridge';
import { type IngestUploadSession, postIngestPdf } from '@bga/utils/ingest-upload';
import {
  Alert,
  Button,
  Checkbox,
  Fieldset,
  FileButton,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  type ChangeEvent,
  type DragEvent,
  type FC,
  type ReactElement,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

type ImportMode = 'create' | 'attach';

type ImportFeedback =
  | { kind: 'idle' }
  | { kind: 'invalid_game_id' }
  | { kind: 'invalid_game_title' }
  | { kind: 'game_id_taken' }
  | { kind: 'game_title_taken' }
  | { kind: 'unknown_game' }
  | { kind: 'invalid_document_title' }
  | { kind: 'invalid_base_game' }
  | { kind: 'invalid_doc_key' }
  | { kind: 'invalid_file' }
  | { kind: 'ingest_not_ready'; fileName: string }
  | { kind: 'engine_unreachable' }
  | { kind: 'limit_exceeded' }
  | { kind: 'page_image_too_large' }
  | { kind: 'ingest_failed' }
  | { kind: 'index_failed' }
  | { kind: 'index_retry_success' }
  | { kind: 'ingest_busy' }
  | { kind: 'success'; gameId: string; documentTitle: string; attached: boolean };

interface EngineErrorEvent {
  type: 'error';
  code: string;
}

interface FileButtonRenderProps {
  onClick: () => void;
}

const isEngineErrorEvent = (value: unknown): value is EngineErrorEvent => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return (
    'type' in value && value.type === 'error' && 'code' in value && typeof value.code === 'string'
  );
};

const engineErrorCode = (payload: unknown): string | null =>
  isEngineErrorEvent(payload) ? payload.code : null;

const isImportMode = (value: string): value is ImportMode =>
  value === 'create' || value === 'attach';

export const PdfDropZone: FC = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'pl' ? 'pl' : 'en';
  const headingId = useId();
  const dropTitleId = useId();
  const dropHintId = useId();
  const [mode, setMode] = useState<ImportMode>('create');
  const [gameId, setGameId] = useState('');
  const [gameIdTouched, setGameIdTouched] = useState(false);
  const [attachGameId, setAttachGameId] = useState<string | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [documentTitle, setDocumentTitle] = useState('');
  const [baseGameId, setBaseGameId] = useState<string | null>(null);
  const [fetchCommunityFaq, setFetchCommunityFaq] = useState(false);
  const [feedback, setFeedback] = useState<ImportFeedback>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<ActivityView | null>(null);
  const { phase: enginePhase } = useEngineReadiness();
  const { games } = useGameCatalogue();
  const gameIdRef = useRef<HTMLInputElement>(null);
  const gameTitleRef = useRef<HTMLInputElement>(null);
  const documentTitleRef = useRef<HTMLInputElement>(null);
  const resetFileRef = useRef<() => void>(null);
  const uploadAbortRef = useRef<IngestUploadSession | null>(null);
  const shownPercentRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  const importAllowed = enginePhase === 'ready';
  const controlsDisabled = busy || !importAllowed;

  const handleFile = (file: File | null): void => {
    if (file === null || !importAllowed) {
      return;
    }

    const resolvedGameId = mode === 'attach' ? (attachGameId ?? '') : gameId;
    const resolvedDocumentTitle =
      mode === 'attach'
        ? documentTitle.trim()
        : documentTitle.trim() || t('pdfImport.documentTitle.placeholder');

    if (mode === 'create') {
      if (!isValidGameTitle(gameTitle)) {
        setFeedback({ kind: 'invalid_game_title' });
        queueMicrotask(() => gameTitleRef.current?.focus());
        return;
      }
      if (!isGameId(resolvedGameId)) {
        setFeedback({ kind: 'invalid_game_id' });
        queueMicrotask(() => gameIdRef.current?.focus());
        return;
      }
      if (games?.some((game) => game.gameId === resolvedGameId)) {
        setFeedback({ kind: 'game_id_taken' });
        queueMicrotask(() => gameIdRef.current?.focus());
        return;
      }
      if (games?.some((game) => gameTitlesEqual(game.title, gameTitle))) {
        setFeedback({ kind: 'game_title_taken' });
        queueMicrotask(() => gameTitleRef.current?.focus());
        return;
      }
    }

    if (mode === 'attach' && (attachGameId === null || !isGameId(attachGameId))) {
      setFeedback({ kind: 'unknown_game' });
      return;
    }

    if (mode === 'attach' && resolvedDocumentTitle.length === 0) {
      setFeedback({ kind: 'invalid_document_title' });
      queueMicrotask(() => documentTitleRef.current?.focus());
      return;
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setFeedback({ kind: 'invalid_file' });
      return;
    }

    const form = new FormData();
    form.set('file', file);
    form.set('gameId', resolvedGameId);
    form.set('mode', mode);
    form.set('documentTitle', resolvedDocumentTitle);
    form.set('fetchCommunityFaq', fetchCommunityFaq ? 'true' : 'false');
    if (mode === 'create') {
      form.set('title', gameTitle.trim());
      if (baseGameId !== null) {
        form.set('baseGameId', baseGameId);
      }
    }

    const previousUpload = uploadAbortRef.current;
    uploadAbortRef.current = null;
    previousUpload?.abort();
    shownPercentRef.current = null;
    setBusy(true);
    setActivity(sendingActivity(0));
    setFeedback({ kind: 'idle' });

    const applyErrorCode = (code: string): void => {
      if (code === 'invalid_game_id') {
        setFeedback({ kind: 'invalid_game_id' });
        queueMicrotask(() => gameIdRef.current?.focus());
        return;
      }
      if (code === 'invalid_game_title') {
        setFeedback({ kind: 'invalid_game_title' });
        queueMicrotask(() => gameTitleRef.current?.focus());
        return;
      }
      if (code === 'game_id_taken') {
        setFeedback({ kind: 'game_id_taken' });
        queueMicrotask(() => gameIdRef.current?.focus());
        return;
      }
      if (code === 'game_title_taken') {
        setFeedback({ kind: 'game_title_taken' });
        queueMicrotask(() => gameTitleRef.current?.focus());
        return;
      }
      if (code === 'unknown_game') {
        setFeedback({ kind: 'unknown_game' });
        return;
      }
      if (code === 'invalid_document_title') {
        setFeedback({ kind: 'invalid_document_title' });
        queueMicrotask(() => documentTitleRef.current?.focus());
        return;
      }
      if (code === 'invalid_base_game') {
        setFeedback({ kind: 'invalid_base_game' });
        return;
      }
      if (code === 'invalid_doc_key') {
        setFeedback({ kind: 'invalid_doc_key' });
        return;
      }
      if (code === 'invalid_file') {
        setFeedback({ kind: 'invalid_file' });
        return;
      }
      if (code === 'ingest_not_ready') {
        setFeedback({ kind: 'ingest_not_ready', fileName: file.name });
        return;
      }
      if (code === 'limit_exceeded') {
        setFeedback({ kind: 'limit_exceeded' });
        return;
      }
      if (code === 'page_image_too_large') {
        setFeedback({ kind: 'page_image_too_large' });
        return;
      }
      if (code === 'engine_unreachable') {
        setFeedback({ kind: 'engine_unreachable' });
        return;
      }
      if (code === 'ingest_busy') {
        setFeedback({ kind: 'ingest_busy' });
        return;
      }
      if (code === 'index_failed') {
        setFeedback({ kind: 'index_failed' });
        return;
      }
      setFeedback({ kind: 'ingest_failed' });
    };

    const finishUpload = (): void => {
      setBusy(false);
      setActivity(null);
      resetFileRef.current?.();
      uploadAbortRef.current = null;
    };

    let session: IngestUploadSession;
    session = postIngestPdf(form, {
      onAbort: () => {
        if (uploadAbortRef.current === session) {
          finishUpload();
        }
      },
      onUploadPercent: (percent) => {
        shownPercentRef.current = blendUploadPercent({
          uploadPercent: percent,
          serverPercent: null,
          shown: shownPercentRef.current,
        });
        setActivity(sendingActivity(shownPercentRef.current ?? 0));
      },
      onEvent: (event) => {
        if (event.type === 'ingest_progress') {
          shownPercentRef.current = blendUploadPercent({
            uploadPercent: null,
            serverPercent: event.percent,
            shown: shownPercentRef.current,
          });
          setActivity(
            ingestProgressToActivity({
              stage: event.stage,
              current: event.current ?? undefined,
              total: event.total ?? undefined,
              displayPercent: shownPercentRef.current ?? event.percent,
            }),
          );
          return;
        }
        if (event.type === 'ingest_done') {
          setFeedback({
            kind: 'success',
            gameId: resolvedGameId,
            documentTitle: resolvedDocumentTitle,
            attached: mode === 'attach',
          });
          window.dispatchEvent(new Event(GAMES_CHANGED_EVENT));
          finishUpload();
          return;
        }
        applyErrorCode(event.code);
        finishUpload();
      },
    });
    uploadAbortRef.current = session;
  };

  const handleRetryIndex = (): void => {
    if (!importAllowed || busy) {
      return;
    }
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setBusy(true);
    void fetch('/api/engine/ingest/reindex', {
      method: 'POST',
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (response.ok) {
          setFeedback({ kind: 'index_retry_success' });
          window.dispatchEvent(new Event(GAMES_CHANGED_EVENT));
          return;
        }
        const code =
          engineErrorCode(payload) ?? (response.status === 502 ? 'engine_unreachable' : '');
        if (code === 'ingest_busy') {
          setFeedback({ kind: 'ingest_busy' });
          return;
        }
        if (code === 'engine_unreachable') {
          setFeedback({ kind: 'engine_unreachable' });
          return;
        }
        setFeedback({ kind: 'index_failed' });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setFeedback({ kind: 'engine_unreachable' });
      })
      .finally(() => {
        if (uploadAbortRef.current !== controller) {
          return;
        }
        setBusy(false);
        uploadAbortRef.current = null;
      });
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    if (controlsDisabled) {
      return;
    }

    const file = event.dataTransfer.files.item(0);
    if (file !== null) {
      handleFile(file);
    }
  };

  const gameIdError = (() => {
    if (feedback.kind === 'invalid_game_id') {
      return t('pdfImport.error.invalidGameIdBody');
    }
    if (feedback.kind === 'game_id_taken') {
      return t('pdfImport.error.gameIdTakenBody');
    }
    return undefined;
  })();
  const gameTitleError = (() => {
    if (feedback.kind === 'invalid_game_title') {
      return t('pdfImport.error.invalidGameTitleBody');
    }
    if (feedback.kind === 'game_title_taken') {
      return t('pdfImport.error.gameTitleTakenBody');
    }
    return undefined;
  })();
  const documentTitleError =
    feedback.kind === 'invalid_document_title'
      ? t('pdfImport.error.invalidDocumentTitleBody')
      : undefined;

  const handleFormSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
  };

  const handleModeChange = (value: string): void => {
    if (isImportMode(value)) {
      setMode(value);
      setFeedback({ kind: 'idle' });
    }
  };

  const handleGameIdChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setGameIdTouched(true);
    setGameId(event.currentTarget.value);
    setFeedback({ kind: 'idle' });
  };

  const handleGameTitleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const nextTitle = event.currentTarget.value;
    setGameTitle(nextTitle);
    if (!gameIdTouched) {
      setGameId(slugifyGameId(nextTitle) ?? '');
    }
    setFeedback({ kind: 'idle' });
  };

  const handleDocumentTitleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setDocumentTitle(event.currentTarget.value);
  };

  const handleCommunityFaqChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setFetchCommunityFaq(event.currentTarget.checked);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    if (!controlsDisabled) {
      setDragging(true);
    }
  };

  const handleDragLeave = (): void => {
    setDragging(false);
  };

  const renderChooseFileButton = (props: FileButtonRenderProps): ReactElement => (
    <Button
      {...props}
      type="button"
      variant="light"
      loading={busy}
      disabled={controlsDisabled}
      mih={44}
    >
      {t('pdfImport.drop.chooseFile')}
    </Button>
  );

  return (
    <form aria-labelledby={headingId} aria-busy={busy} onSubmit={handleFormSubmit}>
      <Stack gap="md">
        <Stack gap={4}>
          <Title order={2} id={headingId}>
            {t('pdfImport.title')}
          </Title>
          <Text c="dimmed" size="sm">
            {t('pdfImport.subtitle')}
          </Text>
        </Stack>

        <Fieldset legend={t('pdfImport.howAdding.legend')} variant="filled">
          <Stack gap="sm">
            <Text size="sm">{t('pdfImport.howAdding.helper')}</Text>
            <SegmentedControl
              value={mode}
              onChange={handleModeChange}
              data={[
                { value: 'create', label: t('pdfImport.howAdding.create') },
                { value: 'attach', label: t('pdfImport.howAdding.attach') },
              ]}
              disabled={controlsDisabled}
              fullWidth
            />
          </Stack>
        </Fieldset>

        {mode === 'create' ? (
          <Fieldset legend={t('pdfImport.newGame.legend')} variant="filled">
            <Stack gap="sm">
              <TextInput
                ref={gameTitleRef}
                label={t('pdfImport.gameTitle.label')}
                description={t('pdfImport.gameTitle.description')}
                placeholder={t('pdfImport.gameTitle.placeholder')}
                value={gameTitle}
                onChange={handleGameTitleChange}
                error={gameTitleError}
                required
                disabled={controlsDisabled}
              />
              <TextInput
                ref={gameIdRef}
                label={t('pdfImport.gameId.label')}
                description={t('pdfImport.gameId.description')}
                placeholder={t('pdfImport.gameId.placeholder')}
                value={gameId}
                onChange={handleGameIdChange}
                error={gameIdError}
                required
                disabled={controlsDisabled}
              />
              <GamePicker
                label={t('pdfImport.baseGame.label')}
                description={t('pdfImport.baseGame.description')}
                value={baseGameId}
                onChange={setBaseGameId}
                locale={locale}
                games={games}
                basesOnly
                clearable
                disabled={controlsDisabled || games === null}
                placeholder={t('pdfImport.baseGame.placeholder')}
              />
              <TextInput
                ref={documentTitleRef}
                label={t('pdfImport.documentTitle.label')}
                description={t('pdfImport.documentTitle.description')}
                placeholder={t('pdfImport.documentTitle.placeholder')}
                value={documentTitle}
                onChange={handleDocumentTitleChange}
                disabled={controlsDisabled}
              />
              <Checkbox
                label={t('pdfImport.communityFaq.label')}
                description={t('pdfImport.communityFaq.description')}
                checked={fetchCommunityFaq}
                onChange={handleCommunityFaqChange}
                disabled={controlsDisabled}
              />
            </Stack>
          </Fieldset>
        ) : (
          <Fieldset legend={t('pdfImport.attachGame.legend')} variant="filled">
            <Stack gap="sm">
              <GamePicker
                label={t('pdfImport.attachGame.selectLabel')}
                description={t('pdfImport.attachGame.selectDescription')}
                value={attachGameId}
                onChange={setAttachGameId}
                locale={locale}
                games={games}
                disabled={controlsDisabled || games === null || games.length === 0}
                placeholder={
                  games === null
                    ? t('pdfImport.attachGame.loading')
                    : t('pdfImport.attachGame.selectPlaceholder')
                }
              />
              {feedback.kind === 'unknown_game' && (
                <Text size="sm" c="red">
                  {t('pdfImport.error.unknownGameBody')}
                </Text>
              )}
              <TextInput
                ref={documentTitleRef}
                label={t('pdfImport.documentTitle.label')}
                description={t('pdfImport.documentTitle.requiredAttach')}
                placeholder={t('pdfImport.documentTitle.placeholder')}
                value={documentTitle}
                onChange={handleDocumentTitleChange}
                error={documentTitleError}
                required
                disabled={controlsDisabled}
              />
            </Stack>
          </Fieldset>
        )}

        <Fieldset legend={t('pdfImport.drop.legend')} variant="filled">
          <Paper
            p="xl"
            aria-labelledby={dropTitleId}
            aria-describedby={dropHintId}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={onDrop}
            bg={dragging ? 'var(--mantine-color-navy-light)' : 'var(--bga-input-bg)'}
            style={{
              minHeight: '14rem',
              cursor: controlsDisabled ? 'not-allowed' : 'copy',
              border: `1.5px dashed color-mix(in srgb, var(--mantine-color-navy-filled) ${dragging ? '45%' : '22%'}, transparent)`,
            }}
          >
            <Stack gap="sm">
              <Text id={dropTitleId} fw={600}>
                {t('pdfImport.drop.title')}
              </Text>
              <div id={dropHintId}>
                {busy && activity !== null ? (
                  <ActivityProgress layout="inline" view={activity} />
                ) : (
                  <Text size="sm">
                    {t('pdfImport.drop.body')} {t('pdfImport.drop.keyboardHint')}
                  </Text>
                )}
              </div>
              <Group>
                <FileButton
                  resetRef={resetFileRef}
                  accept="application/pdf,.pdf"
                  disabled={controlsDisabled}
                  onChange={handleFile}
                  inputProps={{ 'aria-label': t('pdfImport.drop.chooseFile') }}
                >
                  {renderChooseFileButton}
                </FileButton>
              </Group>
            </Stack>
          </Paper>
        </Fieldset>

        {feedback.kind === 'success' && (
          <Alert color="teal" title={t('pdfImport.success.title')} role="status" aria-live="polite">
            {feedback.attached
              ? t('pdfImport.success.attachedBody', {
                  gameId: feedback.gameId,
                  documentTitle: feedback.documentTitle,
                })
              : t('pdfImport.success.body', { gameId: feedback.gameId })}
          </Alert>
        )}
        {feedback.kind === 'ingest_not_ready' && (
          <Alert color="orange" title={t('pdfImport.error.ingestNotReadyTitle')} role="alert">
            {t('pdfImport.error.ingestNotReadyBody', { fileName: feedback.fileName })}
          </Alert>
        )}
        {feedback.kind === 'invalid_file' && (
          <Alert color="red" title={t('pdfImport.error.invalidFileTitle')} role="alert">
            {t('pdfImport.error.invalidFileBody')}
          </Alert>
        )}
        {feedback.kind === 'unknown_game' && mode === 'create' && (
          <Alert color="red" title={t('pdfImport.error.unknownGameTitle')} role="alert">
            {t('pdfImport.error.unknownGameBody')}
          </Alert>
        )}
        {feedback.kind === 'invalid_base_game' && (
          <Alert color="red" title={t('pdfImport.error.invalidBaseGameTitle')} role="alert">
            {t('pdfImport.error.invalidBaseGameBody')}
          </Alert>
        )}
        {feedback.kind === 'invalid_doc_key' && (
          <Alert color="red" title={t('pdfImport.error.invalidDocKeyTitle')} role="alert">
            {t('pdfImport.error.invalidDocKeyBody')}
          </Alert>
        )}
        {feedback.kind === 'engine_unreachable' && (
          <Alert color="red" title={t('pdfImport.error.engineUnreachableTitle')} role="alert">
            {t('pdfImport.error.engineUnreachableBody')}
          </Alert>
        )}
        {feedback.kind === 'limit_exceeded' && (
          <Alert color="red" title={t('pdfImport.error.limitExceededTitle')} role="alert">
            {t('pdfImport.error.limitExceededBody')}
          </Alert>
        )}
        {feedback.kind === 'page_image_too_large' && (
          <Alert color="red" title={t('pdfImport.error.pageImageTooLargeTitle')} role="alert">
            {t('pdfImport.error.pageImageTooLargeBody')}
          </Alert>
        )}
        {feedback.kind === 'ingest_failed' && (
          <Alert color="red" title={t('pdfImport.error.ingestFailedTitle')} role="alert">
            {t('pdfImport.error.ingestFailedBody')}
          </Alert>
        )}
        {feedback.kind === 'index_failed' && (
          <Alert color="orange" title={t('pdfImport.error.indexFailedTitle')} role="alert">
            <Stack gap="sm">
              <Text size="sm">{t('pdfImport.error.indexFailedBody')}</Text>
              <Button
                type="button"
                variant="light"
                loading={busy}
                disabled={!importAllowed}
                onClick={handleRetryIndex}
                mih={44}
              >
                {t('pdfImport.error.indexFailedRetry')}
              </Button>
            </Stack>
          </Alert>
        )}
        {feedback.kind === 'index_retry_success' && (
          <Alert
            color="teal"
            title={t('pdfImport.error.indexRetrySuccessTitle')}
            role="status"
            aria-live="polite"
          >
            {t('pdfImport.error.indexRetrySuccessBody')}
          </Alert>
        )}
        {feedback.kind === 'ingest_busy' && (
          <Alert color="orange" title={t('pdfImport.error.ingestBusyTitle')} role="alert">
            {t('pdfImport.error.ingestBusyBody')}
          </Alert>
        )}
      </Stack>
    </form>
  );
};
