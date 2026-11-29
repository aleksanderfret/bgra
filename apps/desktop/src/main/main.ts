import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, session, shell } from 'electron';
import type { DesktopSetupState, RuntimeProgress } from '../ipc/desktop-api';
import { BinaryNotFoundError, resolveBinary } from '../runtime/binaries';
import { engineUvSyncArgs } from '../runtime/engine-uv-extras';
import {
  downloadAllowlistedFile,
  installerDestination,
  OLLAMA_DOWNLOAD_PAGE,
  ollamaInstallerUrl,
} from '../runtime/ollama_runtime';
import { findFreePort } from '../runtime/ports';
import {
  engineArgs,
  enginePythonArgs,
  type ManagedProcess,
  nextServerArgs,
  resolveElectronNodeCommand,
  resolveEngineDir,
  resolveNextCli,
  resolveRepoRootFromDesktopPackage,
  resolveWebDir,
  spawnLogged,
  stopManaged,
  waitForExit,
  waitForHttp,
  waitForHttpWhileAlive,
} from '../runtime/processes';
import { withVenvPythonPath } from '../runtime/venv-python-path';
import { writeDiagnosticsFile } from '../setup/diagnostics';
import {
  argvHasUninstallFlag,
  findingRulesTipIndex,
  gatePassed,
  type HealthProbe,
  initialAppPath,
  isAllowedWhenGated,
  liveProbeOk,
  nextSplashStageHold,
  parseHealthProbe,
  resolveUiLocale,
  SPLASH_READY_HOLD_MS,
  type SplashStageHoldState,
  shellReady,
  splashActivityFromProbe,
  splashCatchUpPercentFromProbe,
  UI_LOCALE_COOKIE_NAME,
} from '../setup/gate';
import { desktopLaunchActions } from '../setup/launch-order';
import {
  applySplashActivity,
  buildSplashHtml,
  readStartupCopy,
  type SplashActivityCode,
  splashDataUrl,
} from '../setup/splash';
import {
  type MachineSnapshot,
  type ProfileRecommendation,
  recommendProfile,
} from '../system/capabilities';
import { ensureMacHiddenCliApp } from '../system/mac_hidden_app';
import {
  copyMacUninstallHelperToApplications,
  writeMacUninstallHelperApp,
} from '../system/mac_uninstall_helper';
import { readMachineSnapshot } from '../system/machine';
import { spawnDeferredDelete } from '../uninstall/deferred-delete';
import {
  macAppBundleFromExecPath,
  removeOllamaApplication,
  removeOwnedOllamaModels,
} from '../uninstall/remove-ollama';
import { runUninstall } from '../uninstall/run-uninstall';
import { defaultUninstallSelection, parseUninstallSelection } from '../uninstall/selection';
import {
  readPreferredColorScheme,
  splashUsesDarkColors,
  writePreferredColorScheme,
} from './color-scheme-preference';
import { macOllamaShutdownCommands, macOllamaStartupCommand } from './mac-ollama-lifecycle';
import { shouldRecoverRuntimeOnActivate } from './runtime-recovery';
import {
  browserWindowAdditionalArguments,
  frostedWindowOptions,
  isPreferredColorScheme,
  nativeThemeSourceForPreference,
  supportsFrostedWindow,
} from './window-appearance';

if (typeof app === 'undefined') {
  console.error(
    'BGA desktop must be started with the Electron binary (unset ELECTRON_RUN_AS_NODE).',
  );
  process.exit(1);
}

const isDev = !app.isPackaged;
if (isDev) {
  // CSS/HMR from workspace packages often stick in Electron’s HTTP cache.
  app.commandLine.appendSwitch('disable-http-cache');
}
const uninstallMode = argvHasUninstallFlag(process.argv);
const uninstallViaNsis = process.env.BGA_UNINSTALL_VIA_NSIS === '1';
/** Set only after the player confirms and runUninstall finishes (success or partial). */
let uninstallFlowFinished = false;

let mainWindow: BrowserWindow | null = null;
let engineProcess: ManagedProcess | null = null;
let nextProcess: ManagedProcess | null = null;
let ollamaServeProcess: ManagedProcess | null = null;
let ollamaServeOwned = false;
let webPort = 3000;
let enginePort = 8000;
let machine: MachineSnapshot | null = null;
let recommendation: ProfileRecommendation | null = null;
let ollamaPath: string | null = null;
let uvPath: string | null = null;
let engineLogPath: string | null = null;
let nextLogPath: string | null = null;
let dataDir = '';
let uiLocale: 'en' | 'pl' = 'en';
let lastProbe: HealthProbe | null = null;
let ensureRuntimeBusy = false;
let backendsReady = false;
let pendingSplashActivity: SplashActivityCode = 'checking_computer';
let pendingSplashPercent: number | null = null;
let splashFirstRun = true;
let splashHealthPollTimer: ReturnType<typeof setInterval> | null = null;
let splashStageHold: SplashStageHoldState = { displayed: null, displayedAtMs: 0 };
let splashFindingRulesSinceMs: number | null = null;
const SPLASH_HEALTH_POLL_MS = 500;
const windowsWithNavigationLock = new WeakSet<BrowserWindow>();

function packageRoot(): string {
  return join(__dirname, '../..');
}

function repoRoot(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'repo');
  }
  return resolveRepoRootFromDesktopPackage(packageRoot());
}

function ensureMacUninstallHelperInstalled(): void {
  if (!app.isPackaged || process.platform !== 'darwin') {
    return;
  }
  try {
    const helpersDir = join(app.getPath('userData'), 'helpers');
    const source = writeMacUninstallHelperApp({
      destinationDir: helpersDir,
      bgaExecPath: process.execPath,
      version: app.getVersion(),
    });
    copyMacUninstallHelperToApplications({ sourceApp: source });
  } catch {
    // Best-effort — in-app remover remains available if copy fails.
  }
}

function pythonEnvDir(): string {
  return join(app.getPath('userData'), 'python-env');
}

/** macOS: never spawn bare `uv` — Dock shows a black "exec" icon for CLI binaries. */
function uvCommandForSpawn(resolvedUv: string): string {
  if (process.platform !== 'darwin') {
    return resolvedUv;
  }
  return ensureMacHiddenCliApp({
    userDataDir: app.getPath('userData'),
    appFileName: 'BGAUv.app',
    bundleId: 'local.bga.uv-helper',
    bundleName: 'BGA Runtime',
    executableName: 'uv',
    targetBinary: resolvedUv,
    trampoline: 'symlink',
  });
}

/** macOS: Mach-O python inside an LSUIElement app (not a bash trampoline). */
function enginePythonCommandForSpawn(): string {
  const venvPython = join(pythonEnvDir(), 'bin', 'python');
  return ensureMacHiddenCliApp({
    userDataDir: app.getPath('userData'),
    appFileName: 'BGAEngine.app',
    bundleId: 'local.bga.engine-helper',
    bundleName: 'BGA Engine',
    executableName: 'BGAEngine',
    targetBinary: venvPython,
    trampoline: 'binary-link',
  });
}

function uvEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    UV_PROJECT_ENVIRONMENT: pythonEnvDir(),
  };
}

function bundledUvCandidate(): string | null {
  if (!app.isPackaged) {
    return null;
  }
  if (process.platform === 'win32') {
    const candidate = join(process.resourcesPath, 'bin', 'uv.exe');
    return existsSync(candidate) ? candidate : null;
  }
  const wrapped = join(process.resourcesPath, 'bin', 'BGAUv.app', 'Contents', 'MacOS', 'uv');
  if (existsSync(wrapped)) {
    return wrapped;
  }
  const legacy = join(process.resourcesPath, 'bin', 'uv');
  return existsSync(legacy) ? legacy : null;
}

function setupCompletePath(): string {
  return join(app.getPath('userData'), 'setup-complete');
}

function setupCompleteFlagExists(): boolean {
  return existsSync(setupCompletePath());
}

function writeSetupCompleteFlag(): void {
  mkdirSync(app.getPath('userData'), { recursive: true });
  writeFileSync(setupCompletePath(), '1', 'utf8');
}

function clearSetupCompleteFlag(): void {
  if (setupCompleteFlagExists()) {
    unlinkSync(setupCompletePath());
  }
}

function emitRuntimeProgress(progress: RuntimeProgress): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('desktop:runtime-progress', progress);
  }
}

function writeSplashActivity(code: SplashActivityCode, percent: number | null = null): void {
  if (code === 'finding_rules') {
    splashFindingRulesSinceMs ??= Date.now();
  } else {
    splashFindingRulesSinceMs = null;
  }
  const tipIndex =
    splashFindingRulesSinceMs === null
      ? null
      : findingRulesTipIndex(Date.now() - splashFindingRulesSinceMs);
  applySplashActivity({
    target: mainWindow?.webContents ?? null,
    localesDir: i18nLocalesDir(),
    locale: uiLocale,
    code,
    firstRun: splashFirstRun,
    percent,
    findingRulesTipIndex: tipIndex,
  });
}

function pushSplashActivity(code: SplashActivityCode, percent: number | null = null): void {
  pendingSplashActivity = code;
  pendingSplashPercent = percent;
  if (mainWindow === null || mainWindow.webContents.isLoading()) {
    return;
  }
  writeSplashActivity(code, percent);
}

function stopSplashHealthPoll(): void {
  if (splashHealthPollTimer !== null) {
    clearInterval(splashHealthPollTimer);
    splashHealthPollTimer = null;
  }
}

async function syncSplashFromProbe(): Promise<void> {
  const probe = await refreshProbe();
  if (probe === null) {
    return;
  }
  const code = splashActivityFromProbe(probe);
  if (code === null) {
    return;
  }
  const held = nextSplashStageHold({
    state: splashStageHold,
    incoming: code,
    nowMs: Date.now(),
  });
  splashStageHold = held.state;
  // Only real catch-up progress, and only while that helper line is on screen.
  const percent = held.show === 'preparing_library' ? splashCatchUpPercentFromProbe(probe) : null;
  pushSplashActivity(held.show, percent);
}

function startSplashHealthPoll(): void {
  if (splashHealthPollTimer !== null) {
    return;
  }
  void syncSplashFromProbe();
  splashHealthPollTimer = setInterval(() => {
    void syncSplashFromProbe();
  }, SPLASH_HEALTH_POLL_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function currentShellReady(): boolean {
  if (lastProbe === null) {
    return false;
  }
  return shellReady({
    setupCompleteFlag: setupCompleteFlagExists(),
    probe: lastProbe,
  });
}

/**
 * Keep the splash up for players who already finished Install until Ask-ready
 * and library catch-up both finish. Returns false on timeout (do not navigate).
 */
async function waitForShellReady(timeoutMs: number): Promise<boolean> {
  if (!setupCompleteFlagExists()) {
    return true;
  }
  startSplashHealthPoll();
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    await syncSplashFromProbe();
    if (currentShellReady()) {
      // Leave "checking games" up long enough to read — catch-up can finish in a blink.
      pushSplashActivity('preparing_library', 100);
      await sleep(SPLASH_READY_HOLD_MS);
      return true;
    }
    await sleep(SPLASH_HEALTH_POLL_MS);
  }
  return false;
}

async function resolveTools(): Promise<void> {
  const preferUv = bundledUvCandidate();
  uvPath = resolveBinary({
    name: 'uv',
    platform: process.platform,
    homeDir: homedir(),
    prefer: preferUv ? [preferUv] : [],
    exists: existsSync,
  });

  try {
    ollamaPath = resolveBinary({
      name: 'ollama',
      platform: process.platform,
      homeDir: homedir(),
      exists: existsSync,
    });
  } catch (error) {
    if (error instanceof BinaryNotFoundError) {
      ollamaPath = null;
    } else {
      throw error;
    }
  }
}

async function syncPythonEnvironment(engineDir: string): Promise<void> {
  if (uvPath === null) {
    throw new Error('uv is required to sync the Python environment');
  }
  mkdirSync(pythonEnvDir(), { recursive: true });
  const child = spawnLogged({
    label: 'uv-sync',
    command: uvCommandForSpawn(uvPath),
    args: engineUvSyncArgs(),
    cwd: engineDir,
    env: uvEnv(),
    logPath: join(app.getPath('userData'), 'logs', 'uv-sync.log'),
  });
  const code = await waitForExit(child.child);
  if (code !== 0) {
    throw new Error(`uv sync failed with exit code ${code}`);
  }
}

async function fetchHealthProbe(): Promise<HealthProbe | null> {
  try {
    const response = await fetch(`http://127.0.0.1:${enginePort}/health`, {
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) {
      return null;
    }
    return parseHealthProbe(await response.json());
  } catch {
    return null;
  }
}

async function refreshProbe(): Promise<HealthProbe | null> {
  lastProbe = await fetchHealthProbe();
  return lastProbe;
}

function currentGatePassed(): boolean {
  if (lastProbe === null) {
    return false;
  }
  return gatePassed({
    setupCompleteFlag: setupCompleteFlagExists(),
    probe: lastProbe,
  });
}

function setupState(): DesktopSetupState {
  const probe = lastProbe;
  const askReady = probe !== null && liveProbeOk(probe);
  return {
    machine,
    recommendation,
    ollamaPath,
    ollamaDownloadUrl: OLLAMA_DOWNLOAD_PAGE,
    uvPath,
    setupComplete: setupCompleteFlagExists(),
    askReady,
    gatePassed: currentGatePassed(),
    runtimeBusy: ensureRuntimeBusy,
    missingModels: probe?.missingModels ?? [],
    healthModels: {
      llm: probe?.llm ?? '',
      embedding: probe?.embedding ?? '',
    },
  };
}

async function ensureOllamaServeIfNeeded(): Promise<void> {
  await resolveTools();
  const probe = await refreshProbe();
  if (probe?.ollama) {
    return;
  }
  if (ollamaPath === null) {
    return;
  }
  if (ollamaServeOwned && ollamaServeProcess !== null) {
    return;
  }
  try {
    // macOS: only open the real app. Spawning the bare `ollama` binary puts a
    // blinking black "exec" icon in the Dock for as long as serve runs.
    const ollamaApp = join('/Applications', 'Ollama.app');
    if (process.platform === 'darwin' && existsSync(ollamaApp)) {
      const startup = macOllamaStartupCommand(process.platform);
      if (startup === null) {
        return;
      }
      spawnLogged({
        label: 'ollama-open',
        command: startup.command,
        args: startup.args,
        cwd: app.getPath('userData'),
        env: { ...process.env },
        logPath: join(app.getPath('userData'), 'logs', 'ollama-serve.log'),
      });
      return;
    }
    ollamaServeProcess = spawnLogged({
      label: 'ollama-serve',
      command: ollamaPath,
      args: ['serve'],
      cwd: app.getPath('userData'),
      env: { ...process.env },
      logPath: join(app.getPath('userData'), 'logs', 'ollama-serve.log'),
    });
    ollamaServeOwned = true;
  } catch {
    ollamaServeOwned = false;
    ollamaServeProcess = null;
  }
}

async function waitForOllamaApi(timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  emitRuntimeProgress({ stage: 'waiting_for_ollama' });
  while (Date.now() < deadline) {
    await resolveTools();
    await ensureOllamaServeIfNeeded();
    const probe = await refreshProbe();
    if (probe?.ollama) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error('Timed out waiting for Ollama');
}

async function pullProfileModels(): Promise<void> {
  if (uvPath === null) {
    throw new Error('uv is not available');
  }
  emitRuntimeProgress({ stage: 'pulling_models' });
  const engineDir = resolveEngineDir(repoRoot());
  const profile = recommendation?.profileId ?? 'starter-32gb';
  const pullEnv = withVenvPythonPath(
    {
      ...uvEnv(),
      BGA_MODEL_PROFILE: profile,
      BGA_STORAGE_DIR: dataDir,
      HF_HOME: join(app.getPath('userData'), 'hf-cache'),
    },
    pythonEnvDir(),
  );
  const child =
    process.platform === 'darwin'
      ? spawnLogged({
          label: 'pull-models',
          command: enginePythonCommandForSpawn(),
          args: ['-m', 'rag_engine.pull_models', '--profile', profile, '--locale', uiLocale],
          cwd: engineDir,
          env: pullEnv,
          logPath: join(app.getPath('userData'), 'logs', 'pull-models.log'),
        })
      : spawnLogged({
          label: 'pull-models',
          command: uvCommandForSpawn(uvPath),
          args: [
            'run',
            'python',
            '-m',
            'rag_engine.pull_models',
            '--profile',
            profile,
            '--locale',
            uiLocale,
          ],
          cwd: engineDir,
          env: pullEnv,
          logPath: join(app.getPath('userData'), 'logs', 'pull-models.log'),
        });
  const code = await waitForExit(child.child);
  if (code !== 0) {
    throw new Error(`Model pull exited with code ${code}`);
  }
}

async function waitForAskReady(timeoutMs: number): Promise<void> {
  emitRuntimeProgress({ stage: 'preparing_search' });
  // Keep splash copy in sync if the window has not navigated yet.
  startSplashHealthPoll();
  const deadline = Date.now() + timeoutMs;
  let lastReloadAt = 0;
  while (Date.now() < deadline) {
    const probe = await refreshProbe();
    if (probe !== null) {
      const code = splashActivityFromProbe(probe);
      if (code !== null) {
        pushSplashActivity(code, splashCatchUpPercentFromProbe(probe));
      }
    }
    if (probe !== null && liveProbeOk(probe)) {
      return;
    }
    const needsReload =
      probe === null ||
      (!probe.reranker && !probe.retrievalLoading && Date.now() - lastReloadAt > 5_000);
    if (needsReload) {
      lastReloadAt = Date.now();
      try {
        await fetch(`http://127.0.0.1:${enginePort}/retrieval/reload`, {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        // Keep polling — the engine may still be starting.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error('Timed out waiting for search to become ready');
}

async function runEnsureRuntime(): Promise<void> {
  if (ensureRuntimeBusy) {
    throw new Error('Runtime setup is already running');
  }
  ensureRuntimeBusy = true;
  try {
    await resolveTools();
    if (ollamaPath === null || !(await refreshProbe())?.ollama) {
      if (ollamaPath === null) {
        emitRuntimeProgress({ stage: 'downloading_installer' });
        const destination = installerDestination(app.getPath('userData'), process.platform);
        await downloadAllowlistedFile({
          url: ollamaInstallerUrl(process.platform),
          destinationPath: destination,
          onProgress: (progress) => {
            emitRuntimeProgress({
              stage: 'downloading_installer',
              receivedBytes: progress.receivedBytes,
              totalBytes: progress.totalBytes ?? undefined,
            });
          },
        });
        const openError = await shell.openPath(destination);
        if (openError) {
          throw new Error(openError);
        }
      }
      await waitForOllamaApi(15 * 60_000);
    }
    await pullProfileModels();
    await waitForAskReady(20 * 60_000);
    writeSetupCompleteFlag();
    await refreshProbe();
    emitRuntimeProgress({ stage: 'ready' });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    let code = 'runtime_failed';
    if (message.includes('Timed out waiting for Ollama')) {
      code = 'ollama_timeout';
    } else if (message.includes('Timed out waiting for search')) {
      code = 'search_timeout';
    } else if (message.includes('Model pull')) {
      code = 'pull_failed';
    } else if (
      message.includes('download') ||
      message.includes('Installer') ||
      message.includes('installer redirect') ||
      message.includes('allowlist')
    ) {
      code = 'download_failed';
    }
    emitRuntimeProgress({ stage: 'error', code });
    throw error;
  } finally {
    ensureRuntimeBusy = false;
  }
}

async function startBackend(options: { skipRetrievalWarm: boolean }): Promise<void> {
  pushSplashActivity('checking_computer');
  dataDir = join(app.getPath('userData'), 'storage');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(join(app.getPath('userData'), 'logs'), { recursive: true });

  machine = await readMachineSnapshot(dataDir);
  recommendation = recommendProfile(machine);
  await refreshUiLocale();

  await resolveTools();

  enginePort = await findFreePort(8000);
  webPort = await findFreePort(3000);

  const root = repoRoot();
  const engineDir = resolveEngineDir(root);
  const webDir = resolveWebDir(root);
  const logDir = join(app.getPath('userData'), 'logs');
  engineLogPath = join(logDir, 'engine.log');
  nextLogPath = join(logDir, 'next.log');

  if (uvPath === null) {
    throw new Error('uv is required to start the engine');
  }

  pushSplashActivity('starting_assistant');
  await syncPythonEnvironment(engineDir);

  const profileEnv = recommendation?.profileId ?? 'starter-32gb';
  const engineEnv: NodeJS.ProcessEnv = {
    ...uvEnv(),
    BGA_STORAGE_DIR: dataDir,
    BGA_OLLAMA_URL: process.env.BGA_OLLAMA_URL ?? 'http://127.0.0.1:11434',
    BGA_MODEL_PROFILE: process.env.BGA_MODEL_PROFILE ?? profileEnv,
    HF_HOME: join(app.getPath('userData'), 'hf-cache'),
    ...(options.skipRetrievalWarm ? { BGA_SKIP_RETRIEVAL_WARM: '1' } : {}),
    // Stage 6: never enable eval in a packaged install, even if the shell has the var.
    ...(app.isPackaged
      ? {}
      : {
          BGA_EVAL_ENABLED: '1',
          BGA_EVAL_DIR: join(root, 'eval'),
        }),
  };
  if (app.isPackaged) {
    delete engineEnv.BGA_EVAL_ENABLED;
    delete engineEnv.BGA_EVAL_DIR;
  }

  let engineCommand = uvCommandForSpawn(uvPath);
  let engineArgList = engineArgs(enginePort);
  let engineSpawnEnv: NodeJS.ProcessEnv = engineEnv;
  if (process.platform === 'darwin') {
    engineCommand = enginePythonCommandForSpawn();
    engineArgList = enginePythonArgs(enginePort);
    engineSpawnEnv = withVenvPythonPath(engineEnv, pythonEnvDir());
  }

  engineProcess = spawnLogged({
    label: 'engine',
    command: engineCommand,
    args: engineArgList,
    cwd: engineDir,
    env: engineSpawnEnv,
    logPath: engineLogPath,
  });

  if (isDev && process.env.BGA_WEB_URL) {
    const url = new URL(process.env.BGA_WEB_URL);
    webPort = Number(url.port || 3000);
    await waitForHttp(`http://127.0.0.1:${webPort}/${uiLocale}/check-rule`, {
      timeoutMs: 120_000,
    });
    await waitForHttp(`http://127.0.0.1:${enginePort}/health`, { timeoutMs: 120_000 });
    await refreshProbe();
    return;
  }

  if (app.isPackaged) {
    const standaloneServer = join(webDir, 'server.js');
    if (!existsSync(standaloneServer)) {
      throw new Error(
        `Packaged Next server missing at ${standaloneServer}. Rebuild with output: 'standalone'.`,
      );
    }
    const packagedNextEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      HOSTNAME: '127.0.0.1',
      PORT: String(webPort),
      RAG_ENGINE_URL: `http://127.0.0.1:${enginePort}`,
      NODE_ENV: 'production',
    };
    delete packagedNextEnv.BGA_EVAL_ENABLED;
    delete packagedNextEnv.BGA_EVAL_DIR;

    nextProcess = spawnLogged({
      label: 'next',
      command: resolveElectronNodeCommand({
        execPath: process.execPath,
        platform: process.platform,
        packaged: app.isPackaged,
      }),
      args: [standaloneServer],
      cwd: webDir,
      env: packagedNextEnv,
      logPath: nextLogPath,
    });
  } else {
    const nextCli = resolveNextCli(webDir);
    if (!existsSync(nextCli)) {
      throw new Error(
        `Next.js CLI not found at ${nextCli}. Run pnpm install && pnpm --filter web build first.`,
      );
    }

    nextProcess = spawnLogged({
      label: 'next',
      command: resolveElectronNodeCommand({
        execPath: process.execPath,
        platform: process.platform,
        packaged: app.isPackaged,
      }),
      args: nextServerArgs({
        nextCli,
        hostname: '127.0.0.1',
        port: webPort,
        webDir,
      }),
      cwd: webDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        HOSTNAME: '127.0.0.1',
        PORT: String(webPort),
        RAG_ENGINE_URL: `http://127.0.0.1:${enginePort}`,
        NODE_ENV: 'production',
        BGA_EVAL_ENABLED: '1',
      },
      logPath: nextLogPath,
    });
  }

  await waitForHttpWhileAlive(`http://127.0.0.1:${enginePort}/health`, engineProcess, {
    timeoutMs: 60_000,
  });
  startSplashHealthPoll();
  if (nextProcess === null) {
    throw new Error('Next.js process failed to start');
  }
  await waitForHttpWhileAlive(`http://127.0.0.1:${webPort}/${uiLocale}/check-rule`, nextProcess, {
    timeoutMs: 60_000,
  });
  await syncSplashFromProbe();
  backendsReady = true;
}

/** Uninstall UI needs Next only — no engine, uv sync, or retrieval warm. */
async function startUninstallUi(): Promise<void> {
  pushSplashActivity('checking_computer');
  mkdirSync(join(app.getPath('userData'), 'logs'), { recursive: true });
  await refreshUiLocale();
  await resolveTools();
  webPort = await findFreePort(3000);
  const root = repoRoot();
  const webDir = resolveWebDir(root);
  nextLogPath = join(app.getPath('userData'), 'logs', 'next.log');

  if (isDev && process.env.BGA_WEB_URL) {
    const url = new URL(process.env.BGA_WEB_URL);
    webPort = Number(url.port || 3000);
    await waitForHttp(`http://127.0.0.1:${webPort}/${uiLocale}/check-rule`, {
      timeoutMs: 120_000,
    });
    backendsReady = true;
    return;
  }

  if (app.isPackaged) {
    const standaloneServer = join(webDir, 'server.js');
    if (!existsSync(standaloneServer)) {
      throw new Error(
        `Packaged Next server missing at ${standaloneServer}. Rebuild with output: 'standalone'.`,
      );
    }
    nextProcess = spawnLogged({
      label: 'next',
      command: resolveElectronNodeCommand({
        execPath: process.execPath,
        platform: process.platform,
        packaged: app.isPackaged,
      }),
      args: [standaloneServer],
      cwd: webDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        HOSTNAME: '127.0.0.1',
        PORT: String(webPort),
        RAG_ENGINE_URL: `http://127.0.0.1:${enginePort}`,
        NODE_ENV: 'production',
      },
      logPath: nextLogPath,
    });
  } else {
    const nextCli = resolveNextCli(webDir);
    if (!existsSync(nextCli)) {
      throw new Error(
        `Next.js CLI not found at ${nextCli}. Run pnpm install && pnpm --filter web build first.`,
      );
    }
    nextProcess = spawnLogged({
      label: 'next',
      command: resolveElectronNodeCommand({
        execPath: process.execPath,
        platform: process.platform,
        packaged: app.isPackaged,
      }),
      args: nextServerArgs({
        nextCli,
        hostname: '127.0.0.1',
        port: webPort,
        webDir,
      }),
      cwd: webDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        HOSTNAME: '127.0.0.1',
        PORT: String(webPort),
        RAG_ENGINE_URL: `http://127.0.0.1:${enginePort}`,
        NODE_ENV: 'production',
      },
      logPath: nextLogPath,
    });
  }

  if (nextProcess === null) {
    throw new Error('Next.js process failed to start');
  }
  await waitForHttpWhileAlive(`http://127.0.0.1:${webPort}/${uiLocale}/check-rule`, nextProcess, {
    timeoutMs: 60_000,
  });
  backendsReady = true;
}

function registerIpc(): void {
  ipcMain.handle('desktop:get-setup-state', async () => {
    await refreshProbe();
    return setupState();
  });

  ipcMain.handle('desktop:save-diagnostics', async () => {
    const path = writeDiagnosticsFile(join(app.getPath('userData'), 'diagnostics'), {
      createdAt: new Date().toISOString(),
      profile: recommendation,
      machine,
      engineLogPath,
      nextLogPath,
      notes: [
        `webPort=${webPort}`,
        `enginePort=${enginePort}`,
        `ollamaPath=${ollamaPath ?? 'missing'}`,
        `uvPath=${uvPath ?? 'missing'}`,
        `packaged=${app.isPackaged}`,
        `gatePassed=${currentGatePassed()}`,
      ],
    });
    return { path };
  });

  ipcMain.handle('desktop:mark-setup-complete', async () => {
    await refreshProbe();
    if (lastProbe === null || !liveProbeOk(lastProbe)) {
      throw new Error('Setup is not complete until Ollama and search are ready');
    }
    writeSetupCompleteFlag();
    return setupState();
  });

  ipcMain.handle('desktop:open-external-https', async (_event, url: string) => {
    if (typeof url !== 'string' || !url.startsWith('https://')) {
      throw new Error('Only https URLs can be opened');
    }
    await shell.openExternal(url);
  });

  ipcMain.handle('desktop:ensure-runtime', async () => {
    await runEnsureRuntime();
    await refreshProbe();
    return { ok: true as const };
  });

  ipcMain.handle('desktop:pull-models', async () => {
    await pullProfileModels();
    return { ok: true as const };
  });

  ipcMain.handle('desktop:get-uninstall-preview', async () => {
    const platform =
      process.platform === 'darwin' || process.platform === 'win32' || process.platform === 'linux'
        ? process.platform
        : 'linux';
    return { platform, defaults: defaultUninstallSelection() };
  });

  ipcMain.handle('desktop:set-preferred-color-scheme', (_event, raw: unknown) => {
    if (!isPreferredColorScheme(raw)) {
      throw new Error('Invalid colour scheme preference');
    }
    writePreferredColorScheme(app.getPath('userData'), raw);
    nativeTheme.themeSource = nativeThemeSourceForPreference(raw);
    return { ok: true as const };
  });

  ipcMain.handle('desktop:run-uninstall', async (_event, raw: unknown) => {
    const selection = parseUninstallSelection(raw);
    if (selection === null) {
      throw new Error('Invalid uninstall selection');
    }
    await resolveTools();
    const report = await runUninstall(selection, {
      userDataDir: app.getPath('userData'),
      homeDir: homedir(),
      stopProcesses: () => {
        shutdown();
      },
      clearChromiumChat: async () => {
        await session.defaultSession.clearStorageData({
          storages: ['localstorage', 'indexdb', 'cookies'],
        });
      },
      removeOllamaModels: async (tags) => removeOwnedOllamaModels({ ollamaPath, tags }),
      removeOllamaApp: async () => removeOllamaApplication({ platform: process.platform }),
      scheduleProgramRemoval: (deferredPaths) => {
        const paths: string[] = [...deferredPaths];
        if (uninstallViaNsis) {
          // NSIS removes the install directory after a successful UI exit (code 0).
        } else if (app.isPackaged && process.platform === 'darwin') {
          paths.push(macAppBundleFromExecPath(process.execPath));
          paths.push(join('/Applications', 'BGA Uninstall.app'));
        } else if (app.isPackaged && process.platform === 'win32') {
          paths.push(join(process.execPath, '..'));
        }
        if (paths.length > 0) {
          spawnDeferredDelete({
            platform: process.platform,
            pid: process.pid,
            paths,
          });
        }
        return { id: 'schedule_program_removal', ok: true };
      },
    });
    // Intentional run finished — NSIS must remove Program Files even if some extras failed.
    uninstallFlowFinished = true;
    setTimeout(() => {
      app.exit(0);
    }, 800);
    return report;
  });
}

function installNavigationLock(window: BrowserWindow): void {
  if (windowsWithNavigationLock.has(window)) {
    return;
  }
  windowsWithNavigationLock.add(window);
  window.webContents.on('will-navigate', (event, url) => {
    if (uninstallMode || currentGatePassed()) {
      return;
    }
    if (!isAllowedWhenGated(url, uiLocale)) {
      event.preventDefault();
      void window.loadURL(`http://127.0.0.1:${webPort}/${uiLocale}/init`);
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function i18nLocalesDir(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'i18n');
  }
  return join(repoRoot(), 'apps/web/src/i18n/locales');
}

function createWindow(): Promise<void> {
  if (mainWindow !== null) {
    mainWindow.show();
    return Promise.resolve();
  }

  const frosted = supportsFrostedWindow(process.platform);
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 800,
    show: false,
    ...frostedWindowOptions(process.platform),
    ...(process.platform === 'darwin'
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 14, y: 14 },
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Sandboxed preload cannot import `app`; main decides flags via argv.
      additionalArguments: browserWindowAdditionalArguments({
        evalAllowed: !app.isPackaged,
        frosted,
      }),
    },
  });

  if (isDev) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = input.key.toLowerCase();
      const mod = input.meta || input.control;
      if (mod && !input.alt && key === 'r') {
        // Soft HMR often skips CSS modules from @bga/* — force a full reload.
        mainWindow?.webContents.reloadIgnoringCache();
        event.preventDefault();
      }
      if (mod && input.alt && key === 'i') {
        mainWindow?.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }

  const copy = readStartupCopy(
    i18nLocalesDir(),
    uiLocale,
    splashFirstRun ? 'firstRun' : 'returning',
  );
  const colorPreference = readPreferredColorScheme(app.getPath('userData'));
  const html = buildSplashHtml({
    copy,
    dark: splashUsesDarkColors({
      preference: colorPreference,
      systemDark: nativeTheme.shouldUseDarkColors,
    }),
    locale: uiLocale,
    insetTitleBar: process.platform === 'darwin',
    frosted,
  });
  const shown = new Promise<void>((resolve) => {
    mainWindow?.once('ready-to-show', () => {
      mainWindow?.show();
      resolve();
    });
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.once('did-finish-load', () => {
    writeSplashActivity(pendingSplashActivity, pendingSplashPercent);
  });
  void mainWindow.loadURL(splashDataUrl(html));
  return shown;
}

async function readSavedUiLocale(): Promise<string | null> {
  try {
    const cookies = await session.defaultSession.cookies.get({ name: UI_LOCALE_COOKIE_NAME });
    const hit = cookies.find((cookie) => cookie.value === 'en' || cookie.value === 'pl');
    return hit?.value ?? null;
  } catch {
    return null;
  }
}

async function refreshUiLocale(): Promise<void> {
  uiLocale = resolveUiLocale({
    appLocale: app.getLocale(),
    savedLocale: await readSavedUiLocale(),
  });
}

async function loadAppPage(): Promise<void> {
  stopSplashHealthPoll();
  if (mainWindow === null) {
    await createWindow();
  }
  const window = mainWindow;
  if (window === null) {
    throw new Error('Main window failed to open');
  }
  await refreshUiLocale();
  const path = initialAppPath({
    locale: uiLocale,
    gatePassed: currentGatePassed(),
    uninstallMode,
  });
  installNavigationLock(window);
  await window.loadURL(`http://127.0.0.1:${webPort}${path}`);
}

function installMicPermissionHandler(): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });
}

function focusMainWindow(): void {
  if (mainWindow === null) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  if (process.platform === 'darwin') {
    app.focus({ steal: true });
  }
}

async function recoverRuntimeAfterActivation(): Promise<void> {
  const probe = await refreshProbe();
  if (
    !shouldRecoverRuntimeOnActivate({
      uninstallMode,
      backendsReady,
      ensureRuntimeBusy,
      ollamaReady: probe?.ollama ?? false,
    })
  ) {
    return;
  }

  try {
    await waitForOllamaApi(2 * 60_000);
    await refreshProbe();
  } catch {
    // A running session should stay open even if a background Ollama restart fails.
  }
}

function stopMacOllamaApp(): void {
  for (const invocation of macOllamaShutdownCommands(process.platform)) {
    try {
      execFileSync(invocation.command, invocation.args, { stdio: 'ignore' });
    } catch {
      // Best-effort shutdown: if Ollama is already gone, closing BGA should continue.
    }
  }
}

function shutdown(): void {
  stopSplashHealthPoll();
  stopManaged(nextProcess);
  stopManaged(engineProcess);
  stopMacOllamaApp();
  if (ollamaServeOwned) {
    stopManaged(ollamaServeProcess);
  }
  nextProcess = null;
  engineProcess = null;
  ollamaServeProcess = null;
  ollamaServeOwned = false;
}

// Single-instance lock is acquired in bootstrap.ts before this module loads.
app.on('second-instance', (_event, argv) => {
  if (argvHasUninstallFlag(argv)) {
    focusMainWindow();
    if (mainWindow !== null && backendsReady) {
      void mainWindow.loadURL(`http://127.0.0.1:${webPort}/${uiLocale}/uninstall`);
    }
    return;
  }
  focusMainWindow();
  void recoverRuntimeAfterActivation();
});

app.whenReady().then(async () => {
  registerIpc();
  installMicPermissionHandler();
  // Packaged .app uses packaging/icon.icns via electron-builder. Unpackaged
  // Electron keeps the default Dock glyph unless we set it from the PNG.
  if (process.platform === 'darwin' && !app.isPackaged) {
    const dockIcon = join(__dirname, '../../packaging/icon.png');
    if (existsSync(dockIcon)) {
      app.dock?.setIcon(dockIcon);
    }
  }
  // Before splash: match vibrancy + first loader to the saved in-app theme.
  const colorPreference = readPreferredColorScheme(app.getPath('userData'));
  nativeTheme.themeSource = nativeThemeSourceForPreference(colorPreference);
  await refreshUiLocale();
  splashFirstRun = !setupCompleteFlagExists();
  const splashShown = createWindow();

  try {
    if (uninstallMode) {
      await startUninstallUi();
      await splashShown;
      await loadAppPage();
    } else if (isDev && process.env.BGA_WEB_URL) {
      dataDir = join(app.getPath('userData'), 'storage');
      mkdirSync(dataDir, { recursive: true });
      machine = await readMachineSnapshot(dataDir);
      recommendation = recommendProfile(machine);
      await resolveTools();
      const url = new URL(process.env.BGA_WEB_URL);
      webPort = Number(url.port || 3000);
      enginePort = Number(process.env.BGA_ENGINE_PORT ?? 8000);
      // Cold `pnpm dev:desktop`: Next/engine may still be starting — wait.
      await waitForHttp(`http://127.0.0.1:${webPort}/${uiLocale}/check-rule`, {
        timeoutMs: 120_000,
      });
      await waitForHttp(`http://127.0.0.1:${enginePort}/health`, { timeoutMs: 120_000 });
      startSplashHealthPoll();
      backendsReady = true;
      await splashShown;
      if (setupCompleteFlagExists()) {
        const ready = await waitForShellReady(10 * 60_000);
        if (!ready) {
          dialog.showErrorBox(
            'BGA failed to start',
            'The assistant did not finish getting ready. Close the app and open it again.',
          );
          shutdown();
          app.quit();
          return;
        }
      }
      await loadAppPage();
    } else {
      // First consent is the Install button. After that (flag set, or Ollama
      // already on the machine from a prior install) start runtime alone and
      // open the assistant — never make the player re-tap Install.
      await resolveTools();
      const returningPlayer = setupCompleteFlagExists() || ollamaPath !== null;
      splashFirstRun = !returningPlayer;
      writeSplashActivity(pendingSplashActivity, pendingSplashPercent);
      for (const action of desktopLaunchActions({ returningPlayer })) {
        switch (action.type) {
          case 'startBackend':
            await startBackend({ skipRetrievalWarm: action.skipRetrievalWarm });
            break;
          case 'loadAppPage':
            await splashShown;
            // Finished Install: stay on splash until Ask-ready and catch-up end.
            if (setupCompleteFlagExists()) {
              const ready = await waitForShellReady(10 * 60_000);
              if (!ready) {
                dialog.showErrorBox(
                  'BGA failed to start',
                  'The assistant did not finish getting ready. Close the app and open it again.',
                );
                shutdown();
                app.quit();
                return;
              }
            }
            await loadAppPage();
            break;
          case 'ensureRuntime':
            try {
              await runEnsureRuntime();
            } catch (error) {
              await resolveTools();
              if (ollamaPath === null) {
                clearSetupCompleteFlag();
              }
              throw error;
            }
            break;
        }
      }
      backendsReady = true;
    }
    if (!uninstallMode) {
      ensureMacUninstallHelperInstalled();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    dialog.showErrorBox('BGA failed to start', message);
    shutdown();
    app.quit();
  }
});

app.on('before-quit', () => {
  shutdown();
  // Apps & features → Uninstall: closing the UI without confirming must Abort NSIS.
  if ((uninstallMode || uninstallViaNsis) && !uninstallFlowFinished) {
    app.exit(1);
  }
});

app.on('window-all-closed', () => {
  if ((uninstallMode || uninstallViaNsis) && !uninstallFlowFinished) {
    app.exit(1);
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (!app.isReady()) {
    return;
  }
  // Dock click while running: bring the existing window forward.
  if (mainWindow !== null) {
    focusMainWindow();
    void recoverRuntimeAfterActivation();
    return;
  }
  void createWindow().then(() => {
    if (backendsReady) {
      return loadAppPage();
    }
    return undefined;
  });
});
