import {
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export type MacHiddenTrampoline = 'symlink' | 'binary-link' | 'exec-script';

/**
 * macOS shows bare CLI binaries (python, uv) as a blinking black "exec" Dock icon.
 * Pointing the spawn at Contents/MacOS inside an LSUIElement .app avoids that.
 *
 * Prefer `binary-link` (hardlink/copy of a real Mach-O) over `exec-script`: a
 * shell-script CFBundleExecutable is itself shown as the black "exec" icon.
 * `symlink` is fine when the target is already a self-contained Mach-O (uv).
 */
export function ensureMacHiddenCliApp(options: {
  userDataDir: string;
  appFileName: string;
  bundleId: string;
  bundleName: string;
  executableName: string;
  targetBinary: string;
  trampoline?: MacHiddenTrampoline;
}): string {
  const appRoot = join(options.userDataDir, 'helpers', options.appFileName);
  const macOsDir = join(appRoot, 'Contents', 'MacOS');
  const wrapped = join(macOsDir, options.executableName);
  mkdirSync(macOsDir, { recursive: true });
  writeFileSync(
    join(appRoot, 'Contents', 'Info.plist'),
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>${options.executableName}</string>
  <key>CFBundleIdentifier</key>
  <string>${options.bundleId}</string>
  <key>CFBundleName</key>
  <string>${options.bundleName}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSBackgroundOnly</key>
  <true/>
  <key>LSUIElement</key>
  <true/>
</dict>
</plist>
`,
    'utf8',
  );
  rmSync(wrapped, { force: true });
  const trampoline = options.trampoline ?? 'symlink';
  if (trampoline === 'exec-script') {
    writeFileSync(wrapped, `#!/bin/bash\nexec ${JSON.stringify(options.targetBinary)} "$@"\n`, {
      mode: 0o755,
    });
  } else if (trampoline === 'binary-link') {
    linkMachO(options.targetBinary, wrapped);
  } else {
    symlinkSync(options.targetBinary, wrapped);
  }
  chmodSync(wrapped, 0o755);
  if (!existsSync(wrapped)) {
    throw new Error(`Failed to create hidden helper at ${wrapped}`);
  }
  return wrapped;
}

const linkMachO = (targetBinary: string, wrapped: string): void => {
  const resolved = realpathSync(targetBinary);
  try {
    linkSync(resolved, wrapped);
  } catch {
    copyFileSync(resolved, wrapped);
  }
};
