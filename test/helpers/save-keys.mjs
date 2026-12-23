// Test only: an Electron script that saves made-up keys the way the app does (encrypted), into the folder in SEOMENA_USER_DATA.
import { app, safeStorage } from 'electron';
import { createSettings } from '../../app/backend/settings.mjs';

app.setPath('userData', process.env.SEOMENA_USER_DATA);
app.whenReady().then(() => {
  if (process.platform === 'linux' && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  const s = createSettings({ dir: app.getPath('userData'), documents: app.getPath('documents'), safeStorage });
  for (const [name, value] of Object.entries(JSON.parse(process.env.SEOMENA_TEST_KEYS))) {
    if (name === 'gscClientId') s.set({ gscClientId: value }); else if (name === 'gscRefresh') s.setSecret('gscRefresh', value); else s.setKey(name, value);
  }
  app.quit();
}).catch((e) => { console.error(e.message); app.exit(1); });
