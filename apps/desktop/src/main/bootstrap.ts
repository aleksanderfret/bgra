/**
 * Tiny entry: take the single-instance lock before loading the rest of main.
 * A second Dock/Finder launch must not evaluate main.ts (V8 crashes there have
 * shown up as “BGA quit unexpectedly” while the first window kept running).
 */
import { app } from 'electron';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  // Wait until ready so Launch Services treats this as a normal exit, not a
  // failed launch (sync exit(0) still opens the macOS Problem Report dialog).
  void app.whenReady().then(() => {
    app.exit(0);
  });
} else {
  require('./main');
}
