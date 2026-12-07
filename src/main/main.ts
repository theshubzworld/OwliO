import { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, clipboard, dialog, nativeTheme } from 'electron';
import path from 'path';
import { helperBridge } from './helperBridge';
import { processAudioDictation, transcribeAudio, summarizeMeeting, WindowContext, DictationResult } from './aiService';
import { store } from './store';
import { getLocalModels, speechModelAction, pullFormattingModel, importSpeechModel, deleteSpeechModel } from './localModels';
import { normalizeShortcut } from '../shared/shortcuts';
import { SpeechServer } from './speechServer';
import { LearningService } from './learningService';
import { text } from './validation';
import fs from 'fs';
import { LocalSetup } from './localSetup';
import { storagePaths } from './localStorage';
import type { StorageTarget } from '../shared/localSetup';
import { MeetingCaptureStore } from './meetingCapture';
import { WindowsStartup } from './windowsStartup';
import { startCloudServices, stopCloudServices, captureMetric, requireAccountAccess } from './cloudRuntime';
import {
  DEFAULT_FLOATING_BAR_POSITION,
  FLOATING_BAR_POSITIONS,
  getFloatingBarPositionMeta,
  normalizeFloatingBarPosition,
  type FloatingBarPosition,
  type FloatingBarVisibility,
} from '../shared/floatingBar';

const windowsStartup = new WindowsStartup(app);

const speechDirectory=app.isPackaged ? path.join(process.resourcesPath,'speech') : path.resolve(__dirname,'../..');
const speechServer = new SpeechServer({ packaged: app.isPackaged, profile: app.getPath('userData'), resources: process.resourcesPath, speechDirectory });
const learningService = new LearningService(store);
const meetingCaptures = new MeetingCaptureStore(path.join(app.getPath('userData'), 'meeting-captures'));
let activeMeetingCapture: string | undefined;
let meetingStarting = false;
let meetingProcessing: AbortController | undefined;
let dictationRecovery: AbortController | undefined;
const ownsInstance = !app.isPackaged || app.requestSingleInstanceLock();
if (!ownsInstance) app.quit();
if (app.isPackaged && ownsInstance) app.on('second-instance', (_event, commandLine) => { if (!commandLine.includes('--startup')) createDashboardWindow(); });

let pillWindow: BrowserWindow | null = null;
let dashboardWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let lastFailure: { timestamp: number; errorMessage: string } | null = null;
let switchingModel = false;
const iconPath = path.join(__dirname, '../../assets/brand/owlio-icon.png');
const windowIconPath = path.join(__dirname, '../../assets/brand/owlio.ico');
app.setAppUserModelId('com.owlio.desktop');
app.setPath('userData', path.join(app.getPath('appData'), 'Owlio'));
let pillHover = false;
let pillContextMenuOpen = false;
let pillHitArea = { x: 8, y: 4, width: 48, height: 32 };
let pillPointerTimer: ReturnType<typeof setInterval> | undefined;
let pillIdleTimer: ReturnType<typeof setTimeout> | undefined;
let pillRendererActive = false;
let pillRendererExpanded = false;
let quitting = false;
let repairingPill = false;
let lastPillRepaint = 0;
let pillRevision = 0;
let latestPillState: Record<string, unknown> = { state: 'idle', revision: 0 };
const learningTargets = new Map<string,{historyId:string;original:string;expiresAt:number}>();
const PILL_HEIGHT = 40;
const PILL_IDLE_WIDTH = 64;
const PILL_EXPANDED_WIDTH = 148;
const PILL_ACTIVE_WIDTH = 180;
const PILL_EDGE_GAP = 10;
const PILL_TOP_GAP = 8;
const PILL_BOTTOM_GAP = 4;

let sessionSequence = 0;
let activeSession: { id: number; phase: 'recording' | 'processing' | 'submitted'; context: Promise<WindowContext>; controller: AbortController; stopTimer?: ReturnType<typeof setTimeout> } | null = null;
const localSetup = new LocalSetup({profile:app.getPath('userData'),speech:speechDirectory,
  currentModel:()=>store.getSettings().localSttModel,
  currentLanguage:()=>store.getSettings().dictationLanguage,
  beforeStart:()=>{if(activeSession || switchingModel || activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery)throw Error('Finish recording, processing or model switching before setting up local speech.');},
  onReady:async(config,model,language)=>{
    switchingModel=true;
    const configPath=path.join(app.getPath('userData'),'speech-runtime.json');
    const previous=fs.existsSync(configPath)?fs.readFileSync(configPath):undefined;
    const settings=store.getSettings();
    const temporary=configPath+`.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(temporary,JSON.stringify(config,null,2));fs.renameSync(temporary,configPath);
      const updated=store.updateSettings({provider:'local',localSttUrl:'http://127.0.0.1:17861/v1',localSttModel:model,...(language?{dictationLanguage:language}:{})});
      await speechServer.reload();await speechServer.ensure(updated);
      dashboardWindow?.webContents.send('dictation-updated');
    } catch(error) {
      await speechServer.reload();
      if(previous)fs.writeFileSync(configPath,previous);else if(fs.existsSync(configPath))fs.unlinkSync(configPath);
      store.updateSettings({provider:settings.provider,localSttUrl:settings.localSttUrl,localSttModel:settings.localSttModel,dictationLanguage:settings.dictationLanguage});
      if(previous)void speechServer.ensure(settings).catch(()=>{});
      throw error;
    } finally {if(fs.existsSync(temporary))fs.unlinkSync(temporary);switchingModel=false;}
  }});
localSetup.on('status',status=>dashboardWindow?.webContents.send('local-setup-status',status));
let currentContext: WindowContext = {
  processName: 'desktop',
  windowTitle: '',
  browserUrl: '',
  surroundingText: '',
};

function getFloatingBarPosition(): FloatingBarPosition {
  try { return normalizeFloatingBarPosition(store.getSettings().floatingBarPosition); }
  catch { return DEFAULT_FLOATING_BAR_POSITION; }
}

function defaultPillHitArea(width: number, height: number, expanded: boolean, active: boolean, position = getFloatingBarPosition()) {
  const controlWidth = active ? Math.min(width - 16, 156) : expanded ? Math.min(width - 16, 124) : 48;
  const { align } = getFloatingBarPositionMeta(position);
  const x = align === 'left'
    ? 8
    : align === 'right'
      ? Math.max(0, width - controlWidth - 8)
      : Math.max(0, Math.round((width - controlWidth) / 2));
  return { x, y: Math.max(0, Math.round((height - 32) / 2)), width: controlWidth, height: 32 };
}

function pillBoundsForSize(width: number, height: number, position = getFloatingBarPosition()): Electron.Rectangle {
  const area = screen.getPrimaryDisplay().workArea;
  const { align, edge } = getFloatingBarPositionMeta(position);
  const rawX = align === 'left'
    ? area.x + PILL_EDGE_GAP
    : align === 'right'
      ? area.x + area.width - width - PILL_EDGE_GAP
      : area.x + Math.round((area.width - width) / 2);
  const rawY = edge === 'top'
    ? area.y + PILL_TOP_GAP
    : area.y + area.height - height - PILL_BOTTOM_GAP;
  const x = Math.max(area.x, Math.min(area.x + area.width - width, Math.round(rawX)));
  const y = Math.max(area.y, Math.min(area.y + area.height - height, Math.round(rawY)));
  return { x, y, width, height };
}

function setPillBoundsSafe(target: Electron.Rectangle) {
  if (!pillWindow || pillWindow.isDestroyed()) return;
  const current = pillWindow.getBounds();
  if (
    Math.abs(current.x - target.x) <= 1 &&
    Math.abs(current.y - target.y) <= 1 &&
    Math.abs(current.width - target.width) <= 1 &&
    Math.abs(current.height - target.height) <= 1
  ) {
    return;
  }
  pillWindow.setBounds(target);
}

function clearPillHover() {
  const wasHovered = pillHover;
  pillHover = false;
  if (pillWindow && !pillWindow.isDestroyed()) {
    pillWindow.setIgnoreMouseEvents(true, { forward: true });
    if (wasHovered && !pillWindow.webContents.isCrashed()) {
      pillWindow.webContents.send('pill-hover', false);
    }
  }
}

function shouldShowPill(activeOverride?: boolean): boolean {
  let visibility: FloatingBarVisibility = 'always';
  try { visibility = store.getSettings().floatingBarVisibility || 'always'; } catch { visibility = 'always'; }
  if (visibility === 'hidden') return false;
  if (visibility === 'while_dictating') {
    const isActive = activeOverride ?? (activeSession !== null || pillRendererActive || Boolean(latestPillState.state && latestPillState.state !== 'idle'));
    return isActive;
  }
  return true;
}

function syncPillVisibility(reposition = false, activeOverride?: boolean) {
  if (quitting) return;
  if (!shouldShowPill(activeOverride)) {
    if (pillWindow && !pillWindow.isDestroyed()) {
      pillRendererExpanded = false;
      clearPillHover();
      pillWindow.hide();
    }
    return;
  }
  showPillWindow(reposition);
}

function applyFloatingBarSettings(patch: Partial<{ floatingBarVisibility: FloatingBarVisibility; floatingBarPosition: FloatingBarPosition }>) {
  const updated = store.updateSettings(patch);
  notifyPill({ floatingBarPosition: updated.floatingBarPosition });
  dashboardWindow?.webContents.send('settings-updated');
  refreshTrayMenu();
  if (patch.floatingBarVisibility === 'always') {
    syncPillVisibility(true);
  } else {
    syncPillVisibility(patch.floatingBarPosition !== undefined);
  }
}

function createPillWindow() {
  clearInterval(pillPointerTimer);
  const position = getFloatingBarPosition();
  const pillWidth = PILL_IDLE_WIDTH;
  const pillHeight = PILL_HEIGHT;
  pillHitArea = defaultPillHitArea(pillWidth, pillHeight, false, false, position);
  const { x, y } = pillBoundsForSize(pillWidth, pillHeight, position);

  pillWindow = new BrowserWindow({
    width: pillWidth,
    height: pillHeight,
    minWidth: 1,
    minHeight: 1,
    x,
    y,
    show: shouldShowPill(),
    frame: false,
    transparent: true,
    // Keep the visible floating companion above normal windows (hidden in fullscreen)
    // so it never triggers phantom hovers behind maximized apps. Users who want zero
    // desktop chrome while idle can choose "While dictating" or "Hidden".
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: false,
    type: 'toolbar',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required',
      // A transparent toolbar can be treated as occluded by Windows even while
      // its microphone is running. Keep its frames drawing in the background.
      backgroundThrottling: false,
    },
  });

  const devUrl = 'http://localhost:5173?view=pill';
  const prodPath = path.join(__dirname, '../renderer/index.html');

  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    pillWindow.loadURL(`file://${prodPath}?view=pill`).catch(() => {
      pillWindow?.loadURL(devUrl);
    });
  } else {
    pillWindow.loadFile(prodPath, { query: { view: 'pill' } });
  }

  pillWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  pillWindow.setAlwaysOnTop(true, 'floating');
  pillWindow.setIgnoreMouseEvents(true, { forward: true });
  const window = pillWindow;
  window.once('ready-to-show', () => syncPillVisibility());
  window.webContents.on('did-finish-load', () => {
    if (quitting || pillWindow !== window) return;
    syncPillVisibility();
    window.webContents.send('pill-state-changed', { ...latestPillState, floatingBarPosition: getFloatingBarPosition(), snapshot: true });
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    if (quitting) return;
    console.error('Floating bar renderer exited:', details.reason);
    if (activeSession?.phase !== 'submitted') finishSession({ state: 'error', errorMessage: 'The floating bar restarted. Please retry dictation.' });
    // Recreate the native transparent surface as well as the renderer. Reloading
    // a crashed renderer can leave Windows' old layered surface blank.
    setTimeout(() => { if (!quitting && !window.isDestroyed()) window.destroy(); }, 100);
  });
  window.on('closed', () => {
    if (pillWindow !== window) return;
    pillHover = false;
    pillContextMenuOpen = false;
    pillRendererExpanded = false;
    pillWindow = null;
    if (!quitting) {
      if (!repairingPill && activeSession?.phase !== 'submitted') finishSession({ state: 'error', errorMessage: 'The floating bar restarted. Please retry dictation.' });
      // finishSession may already create the replacement while showing its error.
      if (!pillWindow) createPillWindow();
    }
  });
  // Mouse forwarding varies between Windows window styles. Track the native cursor
  // against the visible controls, so transparent margins always remain click-through.
  pillPointerTimer = setInterval(() => {
    if (!pillWindow || pillWindow.isDestroyed()) return;
    if (pillContextMenuOpen) return;
    if (!shouldShowPill()) {
      if (pillWindow.isVisible()) {
        clearPillHover();
        pillWindow.hide();
      }
      return;
    }
    if (!pillWindow.isVisible() || pillWindow.isMinimized()) showPillWindow();
    if (Date.now() - lastPillRepaint >= 1000) {
      lastPillRepaint = Date.now();
      pillWindow.webContents.invalidate();
    }
    const cursor = screen.getCursorScreenPoint();
    const bounds = pillWindow.getBounds();
    const pad = pillHover ? 6 : 0;
    const hit =
      cursor.x >= bounds.x + pillHitArea.x - pad &&
      cursor.x < bounds.x + pillHitArea.x + pillHitArea.width + pad &&
      cursor.y >= bounds.y + pillHitArea.y - pad &&
      cursor.y < bounds.y + pillHitArea.y + pillHitArea.height + pad;
    if (hit !== pillHover) {
      pillHover = hit;
      pillWindow.setIgnoreMouseEvents(!hit, { forward: true });
      pillWindow.webContents.send('pill-hover', hit);
    }
  }, 50);
  pillPointerTimer.unref();
}

function showPillWindow(reposition = false) {
  if (quitting) return;
  if (!pillWindow || pillWindow.isDestroyed()) { createPillWindow(); return; }
  if (reposition) {
    const width = pillRendererActive ? PILL_ACTIVE_WIDTH : pillRendererExpanded ? PILL_EXPANDED_WIDTH : PILL_IDLE_WIDTH;
    const position = getFloatingBarPosition();
    pillHitArea = defaultPillHitArea(width, PILL_HEIGHT, pillRendererExpanded, pillRendererActive, position);
    setPillBoundsSafe(pillBoundsForSize(width, PILL_HEIGHT, position));
  }
  if (pillWindow.isMinimized()) pillWindow.restore();
  const dictationInProgress = activeSession !== null;
  pillWindow.setAlwaysOnTop(true, 'floating');
  pillWindow.showInactive();
  if (dictationInProgress) pillWindow.moveTop();
  pillWindow.webContents.invalidate();
}

function repairPillWindow(forceShow = false) {
  if (quitting) return;
  if (pillIdleTimer) { clearTimeout(pillIdleTimer); pillIdleTimer = undefined; }
  if (forceShow) {
    try {
      if (store.getSettings().floatingBarVisibility === 'hidden') {
        store.updateSettings({ floatingBarVisibility: 'always' });
        dashboardWindow?.webContents.send('dictation-updated');
        dashboardWindow?.webContents.send('settings-updated');
        refreshTrayMenu();
      }
    } catch {}
  }
  if (activeSession) { syncPillVisibility(true); return; }
  const settings = store.getSettings();
  pillRendererActive = false;
  pillRendererExpanded = false;
  latestPillState = {
    state: 'idle',
    hotkey: settings.hotkey,
    mode: settings.mode,
    microphoneDeviceId: settings.microphoneDeviceId,
    barDesign: settings.barDesign,
    meetingNotesEnabled: settings.meetingNotesEnabled,
    floatingBarPosition: settings.floatingBarPosition,
    revision: ++pillRevision,
  };
  repairingPill = true;
  try {
    if (pillWindow && !pillWindow.isDestroyed()) pillWindow.destroy();
    else createPillWindow();
  } finally { repairingPill = false; }
}

function createDashboardWindow(tab?: 'settings' | 'notetaker' | 'dictation' | 'account' | 'appearance', minimized = false) {
  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    dashboardWindow.show();
    dashboardWindow.focus();
    if (tab) dashboardWindow.webContents.send('dashboard-navigate', tab);
    return;
  }

  dashboardWindow = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: !minimized,
    icon: windowIconPath,
    title: 'Owlio - AI Voice Dictation & Notes',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#16131A' : '#F5F3EE',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const prodPath = path.join(__dirname, '../renderer/index.html');
  dashboardWindow.loadFile(prodPath, { query: { view: 'dashboard', ...(tab ? { tab } : {}) } });
  dashboardWindow.once('ready-to-show', () => {
    if (minimized) {
      dashboardWindow?.showInactive();
      dashboardWindow?.minimize();
    } else {
      dashboardWindow?.show();
      dashboardWindow?.focus();
    }
  });

  dashboardWindow.on('closed', () => {
    dashboardWindow = null;
    const capture = activeMeetingCapture;
    activeMeetingCapture = undefined;
    if (capture) void meetingCaptures.failed(capture).catch(console.error);
    void helperBridge.cancelShortcut().catch(() => {});
  });
}

function refreshTrayMenu() {
  if (!tray) return;
  let visibility: FloatingBarVisibility = 'always';
  let position: FloatingBarPosition = DEFAULT_FLOATING_BAR_POSITION;
  try {
    const s = store.getSettings();
    visibility = s.floatingBarVisibility || 'always';
    position = normalizeFloatingBarPosition(s.floatingBarPosition);
  } catch {}

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open Dashboard',
      click: () => createDashboardWindow(),
    },
    {
      label: 'Floating bar visibility',
      submenu: [
        {
          label: 'Always visible',
          type: 'radio',
          checked: visibility === 'always',
          click: () => { try { applyFloatingBarSettings({ floatingBarVisibility: 'always' }); } catch {} },
        },
        {
          label: 'Only while dictating',
          type: 'radio',
          checked: visibility === 'while_dictating',
          click: () => { try { applyFloatingBarSettings({ floatingBarVisibility: 'while_dictating' }); } catch {} },
        },
        {
          label: 'Hidden',
          type: 'radio',
          checked: visibility === 'hidden',
          click: () => { try { applyFloatingBarSettings({ floatingBarVisibility: 'hidden' }); } catch {} },
        },
      ],
    },
    {
      label: 'Floating bar position',
      submenu: FLOATING_BAR_POSITIONS.map((slot) => ({
        label: slot.label,
        type: 'radio' as const,
        checked: position === slot.id,
        click: () => { try { applyFloatingBarSettings({ floatingBarPosition: slot.id }); } catch {} },
      })),
    },
    {
      label: 'Start dictation',
      click: () => startDictation(),
    },
    { type: 'separator' },
    {
      label: 'Quit Owlio',
      click: () => {
        helperBridge.stop();
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function setupTray() {
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 24, height: 24 });
  tray = new Tray(icon);
  tray.setToolTip('Owlio - Voice Dictation Active');
  refreshTrayMenu();
  tray.on('click', () => createDashboardWindow());
  tray.on('double-click', () => createDashboardWindow());
}

function notifyPill(message: Record<string, unknown>) {
  if (message.state && pillIdleTimer) {
    clearTimeout(pillIdleTimer);
    pillIdleTimer = undefined;
  }
  latestPillState = message.state
    ? {
        hotkey: latestPillState.hotkey,
        mode: latestPillState.mode,
        barDesign: latestPillState.barDesign,
        microphoneDeviceId: latestPillState.microphoneDeviceId,
        micNoiseSuppression: latestPillState.micNoiseSuppression,
        micAutoGainControl: latestPillState.micAutoGainControl,
        micEchoCancellation: latestPillState.micEchoCancellation,
        meetingNotesEnabled: latestPillState.meetingNotesEnabled,
        floatingBarPosition: latestPillState.floatingBarPosition ?? getFloatingBarPosition(),
        ...message,
        revision: ++pillRevision,
      }
    : { ...latestPillState, ...message, revision: ++pillRevision };
  if (message.state === 'error') {
    lastFailure = { timestamp: Date.now(), errorMessage: String(message.errorMessage || 'Dictation failed') };
    dashboardWindow?.webContents.send('dictation-updated');
  }
  if (message.state && message.state !== 'idle') {
    pillRendererActive = true;
    syncPillVisibility(false, true);
    if (message.state === 'pasted' || message.state === 'error') {
      const targetState = message.state;
      pillIdleTimer = setTimeout(() => {
        pillIdleTimer = undefined;
        if (!quitting && !activeSession && latestPillState.state === targetState) {
          notifyPill({ state: 'idle' });
        }
      }, targetState === 'error' ? 5000 : 2500);
      pillIdleTimer.unref();
    }
  } else if (message.state === 'idle') {
    pillRendererActive = false;
    syncPillVisibility(false, false);
  }
  if (pillWindow && !pillWindow.isDestroyed() && !pillWindow.webContents.isCrashed()) pillWindow.webContents.send('pill-state-changed', { ...message, revision: pillRevision });
}

function finishSession(message: Record<string, unknown>) {
  const session = activeSession;
  const sessionId = activeSession?.id;
  clearTimeout(activeSession?.stopTimer);
  activeSession = null;
  session?.controller.abort();
  notifyPill({ ...message, sessionId });
}

function startDictation(targetHwnd?: string) {
  try{requireAccountAccess();}catch(error){notifyPill({state:'error',errorMessage:(error as Error).message});createDashboardWindow('account');return;}
  if (activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery) { notifyPill({state:'error', errorMessage:'Finish the current recording or recovery before dictating.'}); return; }
  if (switchingModel) { notifyPill({ state: 'error', errorMessage: 'Speech model is loading. Wait for it to finish before dictating.' }); return; }
  if (activeSession) return;
  learningTargets.clear();
  const context = helperBridge.getContext(targetHwnd);
  const session = { id: ++sessionSequence, phase: 'recording' as const, context, controller: new AbortController() };
  activeSession = session;
  // Start the microphone immediately; slow UI Automation must not delay or reorder recording.
  const micSettings = store.getSettings();
  notifyPill({
    state: 'listening',
    sessionId: session.id,
    microphoneDeviceId: micSettings.microphoneDeviceId,
    micNoiseSuppression: micSettings.micNoiseSuppression,
    micAutoGainControl: micSettings.micAutoGainControl,
    micEchoCancellation: micSettings.micEchoCancellation,
  });
  void context.then((result) => {
    if (activeSession === session) currentContext = result;
  }).catch((error: Error) => {
    if (activeSession === session) finishSession({ state: 'error', errorMessage: error.message });
  });
}

function stopDictation() {
  const session = activeSession;
  if (!session || session.phase !== 'recording') return;
  session.phase = 'processing';
  notifyPill({ state: 'processing', sessionId: session.id, targetApp: currentContext.processName });
  session.stopTimer = setTimeout(() => {
    if (activeSession === session && session.phase === 'processing') finishSession({ state: 'error', errorMessage: 'Microphone did not finish recording. Please retry.' });
  }, 10000);
}

function setupHelperListeners() {
  helperBridge.on('learning-correction', async message => {
    const target = learningTargets.get(message?.targetId);
    learningTargets.delete(message?.targetId);
    if (!target || Date.now()>target.expiresAt || !store.getSettings().autoLearnCorrections || message.originalText !== target.original || typeof message.editedText !== 'string' || message.editedText.length>5000) return;
    try {
      await learningService.correct(target.historyId,message.editedText);
      dashboardWindow?.webContents.send('writing-memory-updated');
      dashboardWindow?.webContents.send('dictation-updated');
    } catch { /* Optional correction learning must not interrupt a new dictation. */ }
  });
  helperBridge.on('hotkey_down', (message) => {
    startDictation(message?.targetHwnd);
  });

  helperBridge.on('hotkey_up', () => {
    stopDictation();
  });

  helperBridge.on('hotkey_toggle', (message) => {
    if (activeSession) {
      stopDictation();
    } else {
      startDictation(message?.targetHwnd);
    }
  });

  helperBridge.on('helper-error', (error: Error) => {
    finishSession({ state: 'error', errorMessage: error.message });
    dashboardWindow?.webContents.send('shortcut-feedback', { name: 'shortcut_cancelled', message: error.message });
  });
  helperBridge.on('shortcut-event', (message) => dashboardWindow?.webContents.send('shortcut-feedback', message));
  const settings = store.getSettings();
  helperBridge.updateHotkey(settings.hotkey, settings.mode);
  helperBridge.start();
}

app.whenReady().then(() => {
  if (!ownsInstance) return;
  nativeTheme.themeSource = store.getSettings().theme;
  try { store.pruneExpiredAudio(); } catch (error) { console.warn('Could not remove expired recordings:', error); }
  startCloudServices(()=>{
    finishSession({state:'idle'});helperBridge.cancelPaste();meetingProcessing?.abort();dictationRecovery?.abort();
    if(activeMeetingCapture){const id=activeMeetingCapture;activeMeetingCapture=undefined;void meetingCaptures.failed(id).catch(()=>{});}
    createDashboardWindow('account');
  });
  createPillWindow();
  // Always show the required account/terms gate on launch, including upgrades.
  createDashboardWindow(undefined, process.argv.includes('--startup'));
  setupTray();
  setupHelperListeners();
  void meetingCaptures.list().catch(error => console.error('Meeting recovery cleanup failed:', error));
  if(store.getSettings().setupCompleted !== false) void speechServer.ensure(store.getSettings()).catch(error => finishSession({ state: 'error', errorMessage: error.message }));
  screen.on('display-added', () => syncPillVisibility(true));
  screen.on('display-removed', () => syncPillVisibility(true));
  screen.on('display-metrics-changed', () => syncPillVisibility(true));

  // IPC Handlers
  ipcMain.handle('get-pill-state', () => latestPillState);
  ipcMain.handle('get-local-setup',()=>localSetup.getStatus());
  ipcMain.handle('start-local-setup',(_event,request)=>{requireAccountAccess();return localSetup.start(request);});
  ipcMain.handle('cancel-local-setup',()=>localSetup.cancel());
  ipcMain.handle('choose-local-storage',async(_event,target:StorageTarget)=>{
    if(!['root','runtimes','models','cache'].includes(target))throw Error('Choose a supported storage folder.');
    localSetup.assertIdle();
    const locations=localSetup.getStatus().storage!;
    const names={root:'OwlioData',runtimes:'Owlio-environments',models:'Owlio-models',cache:'Owlio-downloads'};
    const options={title:`Choose a parent folder for ${names[target]}`,defaultPath:locations[target],properties:['openDirectory','createDirectory'] as ('openDirectory'|'createDirectory')[],buttonLabel:'Use this folder'};
    const result=dashboardWindow?await dialog.showOpenDialog(dashboardWindow,options):await dialog.showOpenDialog(options);
    if(result.canceled||!result.filePaths.length)return localSetup.getStatus();
    const selected=result.filePaths[0];
    const folder=path.basename(selected).toLowerCase()===names[target].toLowerCase()?selected:path.join(selected,names[target]);
    return localSetup.setStorage(target==='root'?storagePaths(folder):{...locations,[target]:folder});
  });
  ipcMain.handle('reset-local-storage',()=>localSetup.resetStorage());
  ipcMain.handle('copy-local-models',()=>localSetup.copyModels());
  ipcMain.handle('clear-local-download-cache',()=>localSetup.clearCache());
  ipcMain.handle('show-floating-bar', () => repairPillWindow(true));
  ipcMain.on('audio-recorded', async (_event, payload: any) => {
    const session = activeSession;
    if (!session || payload?.sessionId !== session.id || session.phase !== 'processing') return;
    session.phase = 'submitted';
    clearTimeout(session.stopTimer);
    let result: DictationResult | undefined;
    let context: WindowContext | undefined;
    let wavBuffer: Buffer | undefined;
    let audioSeconds = 0;
    let inserted = false;
    let audioSaved = false;
    const metricsStarted=Date.now();
    const historyId = String(Date.now()) + '-' + session.id;
    const saveHistory = (errorMessage?: string, processing = false) => {
      if (!context || !wavBuffer) return;
      const text = result?.formattedText || '';
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      store.addHistory({
        id: historyId, timestamp: Date.now(), processName: context.processName, windowTitle: context.windowTitle,
        rawText: result?.rawText || '', formattedText: text, isInstruct: result?.isInstruct || false, warning: result?.warning,
        durationMs: Math.round(audioSeconds * 1000), wordCount: words,
        wpm: Math.round(words / Math.max(audioSeconds, .5) * 60),
        deliveryStatus: inserted ? 'inserted' : processing ? 'processing' : 'failed', errorMessage,
      }, audioSaved ? undefined : wavBuffer);
      audioSaved = true;
      dashboardWindow?.webContents.send('dictation-updated');
    };
    try {
      context = await session.context;
      requireAccountAccess();
      if (activeSession !== session) return;
      const arrayBuffer = payload?.buffer || payload;
      if (!arrayBuffer || (!(arrayBuffer instanceof ArrayBuffer) && !Buffer.isBuffer(arrayBuffer))) throw new Error('Invalid audio payload');
      wavBuffer = Buffer.isBuffer(arrayBuffer) ? arrayBuffer : Buffer.from(new Uint8Array(arrayBuffer));
      if (wavBuffer.length > 25 * 1024 * 1024) throw new Error('Audio payload is too large');
      if (wavBuffer.length < 1000) throw new Error('No audio captured. Hold the key longer and check your microphone.');
      audioSeconds = typeof payload.durationSeconds === 'number' && Number.isFinite(payload.durationSeconds) && payload.durationSeconds > 0 && payload.durationSeconds <= 900
        ? payload.durationSeconds : Math.max(0, (wavBuffer.length - 44) / 32000);
      try { saveHistory('Processing recording. If interrupted, use the retained audio to recover it.', true); }
      catch (error) { console.error('Recovery recording could not be saved:', error); }
      await speechServer.ensure(store.getSettings());
      if (activeSession !== session) return;
      result = await processAudioDictation(wavBuffer, context, {signal: session.controller.signal,
        onStage:(stage,outcome,duration_ms)=>captureMetric(outcome==='success'?'stage_completed':'stage_failed',{stage,outcome,duration_ms}),
        onTranscribed: rawText => {
        result = {rawText, formattedText: rawText, isInstruct: false};
        try { saveHistory('Speech recognized; text cleanup is still processing.', true); }
        catch (error) { console.error('Recognized text could not be saved:', error); }
      }});
      if (activeSession !== session) return;
      if (!result.formattedText.trim()) throw new Error('No speech detected. Check your microphone and try again.');
      if (result.skipInsertion) throw new Error(result.warning || 'The rewrite could not finish. The selected text was left unchanged.');
      if (result.isInstruct && !result.replaceText?.trim()) throw new Error('A rewrite requires the exact selected source text. Your revision was saved to history.');
      requireAccountAccess();
      clipboard.writeText(result.formattedText);
      const learn = store.getSettings().autoLearnCorrections === true && !result.isInstruct;
      const insertionStarted=Date.now();
      const pasted = result.isInstruct
        ? await helperBridge.paste(result.formattedText, context.targetId, false, result.replaceText)
        : await helperBridge.paste(result.formattedText, context.targetId, learn);
      captureMetric(pasted?'stage_completed':'stage_failed',{stage:'insertion',outcome:pasted?'success':'failed',duration_ms:Date.now()-insertionStarted});
      if (!pasted) throw new Error('Could not paste. Your words are on the clipboard; use Ctrl+V in your text field.');
      inserted = true;
      const metricSettings=store.getSettings();
      captureMetric('dictation_completed',{provider:metricSettings.provider,model:metricSettings.provider==='groq'?(metricSettings.groqSttModel==='whisper-large-v3'?'large-v3':'turbo'):metricSettings.provider==='openai'?'custom':metricSettings.localSttModel,language:metricSettings.dictationLanguage,audio_seconds:audioSeconds,words:result.formattedText.trim().split(/\s+/).length,is_rewrite:result.isInstruct,duration_ms:Date.now()-metricsStarted});
      if (activeSession !== session) return;
      // Failure to save history must never reclassify a successful insertion or paste twice.
      try {
        saveHistory();
        if (learn && context.targetId) learningTargets.set(context.targetId,{historyId,original:result.formattedText.replace(/\r\n?/g,'\n'),expiresAt:Date.now()+32000});
      } catch (error) { console.error('History could not be saved:', error); }
      notifyPill({ state: 'pasted', sessionId: session.id, targetApp: context.processName, transcription: result.formattedText, isInstruct: result.isInstruct });
    } catch (err: any) {
      if(!inserted)captureMetric('dictation_failed',{outcome:session.controller.signal.aborted?'cancelled':'failed',duration_ms:Date.now()-metricsStarted});
      if (activeSession !== session) {
        if (!inserted && wavBuffer && context) { try { saveHistory('Processing cancelled. Retained audio and recognized words remain available in history.'); } catch {} }
        return;
      }
      console.error('Dictation pipeline error:', err);
      const reason = err.message || 'Processing error';
      try { if (!inserted) saveHistory(reason); } catch (error) { console.error('Recovery history could not be saved:', error); }
      notifyPill({ state: 'error', sessionId: session.id, errorMessage: reason });
    } finally {
      if (activeSession === session) activeSession = null;
    }
  });

  ipcMain.on('toggle-dictation', () => {
    if (activeSession) stopDictation(); else startDictation();
  });
  ipcMain.on('recording-failed', (_event, payload) => {
    if (payload?.sessionId === activeSession?.id) finishSession({ state: 'error', errorMessage: String(payload?.errorMessage || 'Microphone recording failed').slice(0, 500) });
  });

  ipcMain.on('open-dashboard', (_event, tab) => {
    createDashboardWindow(tab === 'settings' || tab === 'notetaker' || tab === 'dictation' || tab === 'appearance' ? tab : undefined);
  });

  ipcMain.on('pill-layout', (event, payload) => {
    if (!pillWindow || pillWindow.isDestroyed() || event.sender !== pillWindow.webContents) return;
    const expanded = payload?.expanded === true;
    const active = payload?.active === true;
    pillRendererActive = active;
    pillRendererExpanded = expanded;
    const width = active ? PILL_ACTIVE_WIDTH : expanded ? PILL_EXPANDED_WIDTH : PILL_IDLE_WIDTH;
    const height = PILL_HEIGHT;
    const position = getFloatingBarPosition();
    const bounds = pillWindow.getBounds();
    if (Math.abs(bounds.width - width) > 1 || Math.abs(bounds.height - height) > 1) {
      pillHitArea = defaultPillHitArea(width, height, expanded, active, position);
      setPillBoundsSafe(pillBoundsForSize(width, height, position));
    }
    syncPillVisibility(false, active);
  });
  ipcMain.on('pill-context-menu', (event, payload) => {
    if (!pillWindow || pillWindow.isDestroyed() || event.sender !== pillWindow.webContents) return;
    const s = store.getSettings();
    const currentPos = normalizeFloatingBarPosition(s.floatingBarPosition);
    const currentMicId = s.microphoneDeviceId || '';
    const rawMics = Array.isArray(payload?.microphones) ? payload.microphones : [];
    const seenMics = new Set<string>();
    const microphones: Array<{ deviceId: string; label: string }> = [];
    for (const item of rawMics) {
      if (microphones.length >= 24) break;
      const deviceId = typeof item?.deviceId === 'string' ? item.deviceId.trim() : '';
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      if (!deviceId || deviceId.length > 1024 || !label || seenMics.has(deviceId)) continue;
      seenMics.add(deviceId);
      microphones.push({ deviceId, label: label.slice(0, 100) });
    }
    const escapeMenuLabel = (value: string) => value.replace(/&/g, '&&');
    const selectMicrophone = (microphoneDeviceId: string) => {
      try {
        const updated = store.updateSettings({ microphoneDeviceId });
        notifyPill({ microphoneDeviceId: updated.microphoneDeviceId });
        dashboardWindow?.webContents.send('settings-updated');
      } catch {}
    };
    const micMenuItems: Electron.MenuItemConstructorOptions[] = [
      {
        label: 'Windows default',
        type: 'radio',
        checked: !currentMicId,
        click: () => selectMicrophone(''),
      },
      ...(microphones.length > 0 ? [{ type: 'separator' as const }] : []),
      ...microphones.map((mic) => ({
        label: escapeMenuLabel(mic.label),
        type: 'radio' as const,
        checked: currentMicId === mic.deviceId,
        click: () => selectMicrophone(mic.deviceId),
      })),
      ...(currentMicId && !seenMics.has(currentMicId)
        ? [
            { type: 'separator' as const },
            {
              label: 'Saved microphone (disconnected)',
              type: 'radio' as const,
              checked: true,
              enabled: false,
            },
          ]
        : []),
      { type: 'separator' },
      {
        label: 'Audio & mic settings…',
        click: () => createDashboardWindow('settings'),
      },
    ];
    pillContextMenuOpen = true;
    clearPillHover();
    const menu = Menu.buildFromTemplate([
      {
        label: 'Microphone',
        submenu: micMenuItems,
      },
      {
        label: 'Position',
        submenu: FLOATING_BAR_POSITIONS.map((slot) => ({
          label: slot.label,
          type: 'radio' as const,
          checked: currentPos === slot.id,
          click: () => applyFloatingBarSettings({ floatingBarPosition: slot.id }),
        })),
      },
      { type: 'separator' },
      {
        label: 'Always visible',
        type: 'radio',
        checked: s.floatingBarVisibility === 'always',
        click: () => applyFloatingBarSettings({ floatingBarVisibility: 'always' }),
      },
      {
        label: 'Only while dictating',
        type: 'radio',
        checked: s.floatingBarVisibility === 'while_dictating',
        click: () => applyFloatingBarSettings({ floatingBarVisibility: 'while_dictating' }),
      },
      {
        label: 'Hide floating bar',
        type: 'radio',
        checked: s.floatingBarVisibility === 'hidden',
        click: () => applyFloatingBarSettings({ floatingBarVisibility: 'hidden' }),
      },
      { type: 'separator' },
      {
        label: 'Appearance settings…',
        click: () => createDashboardWindow('appearance'),
      },
    ]);
    menu.popup({
      window: pillWindow,
      callback: () => {
        pillContextMenuOpen = false;
      },
    });
  });
  ipcMain.on('pill-hit-area', (event, rectangle) => {
    if (!pillWindow || event.sender !== pillWindow.webContents || !rectangle) return;
    const bounds = pillWindow.getBounds();
    const { x, y, width, height } = rectangle;
    if ([x, y, width, height].every(Number.isFinite) && x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= bounds.width + 1 && y + height <= bounds.height + 1) {
      pillHitArea = { x, y, width, height };
    }
  });
  ipcMain.handle('begin-shortcut-capture', async () => {
    if (activeSession) throw new Error('Finish dictation before recording a shortcut.');
    await helperBridge.beginShortcutCapture();
  });
  ipcMain.handle('begin-shortcut-test', async (_event, payload) => {
    if (activeSession) throw new Error('Finish dictation before testing a shortcut.');
    if (!['push_to_talk', 'toggle'].includes(payload?.mode)) throw new Error('Choose a dictation mode.');
    await helperBridge.beginShortcutTest(normalizeShortcut(payload?.key), payload.mode);
  });
  ipcMain.handle('cancel-shortcut', () => helperBridge.cancelShortcut());

  ipcMain.handle('begin-meeting-capture', async () => {
    requireAccountAccess();
    if (activeSession || activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery || switchingModel) throw new Error('Finish the current recording or processing first.');
    meetingStarting = true;
    try {
      if ((await meetingCaptures.list()).length >= 20) throw new Error('Recover or discard an unfinished meeting before recording another.');
      const captureId = await meetingCaptures.create(store.getSettings().retainAudio);
      try { requireAccountAccess(); }
      catch (error) { await meetingCaptures.failed(captureId).catch(()=>{}); throw error; }
      activeMeetingCapture = captureId;
      return activeMeetingCapture;
    } finally { meetingStarting = false; }
  });
  ipcMain.handle('append-meeting-chunk', async (_event, id, index, buffer) => {
    requireAccountAccess();
    if (id !== activeMeetingCapture || (!(buffer instanceof ArrayBuffer) && !Buffer.isBuffer(buffer))) throw new Error('This meeting recording is no longer active.');
    await meetingCaptures.append(id, index, Buffer.from(new Uint8Array(buffer)));
  });
  ipcMain.handle('get-meeting-recoveries', () => meetingCaptures.list());
  ipcMain.handle('discard-meeting-capture', async (_event, id) => {
    if (meetingProcessing || id === activeMeetingCapture) throw new Error('Finish the meeting before discarding it.');
    await meetingCaptures.remove(text(id, 100));
  });
  ipcMain.handle('abandon-meeting-capture', async (_event, id) => {
    if (id !== activeMeetingCapture) return;
    activeMeetingCapture = undefined;
    await meetingCaptures.failed(id);
  });
  ipcMain.handle('finish-meeting-capture', async (_event, id) => {
    requireAccountAccess();
    if (activeSession || meetingProcessing || dictationRecovery || (activeMeetingCapture && activeMeetingCapture !== id)) throw new Error('Finish the current recording or processing first.');
    const captureId = text(id, 100);
    activeMeetingCapture = undefined;
    const controller = new AbortController();
    meetingProcessing = controller;
    const meetingStarted=Date.now();
    try {
      await speechServer.ensure(store.getSettings());
      const transcript = await meetingCaptures.transcript(captureId, wav => transcribeAudio(wav, {processName:'meeting',windowTitle:'',browserUrl:'',surroundingText:''}, controller.signal), controller.signal);
      const result = await summarizeMeeting(transcript.text, controller.signal);
      controller.signal.throwIfAborted();
      requireAccountAccess();
      const note = store.addMeeting({id:captureId, timestamp:Date.now(), title:`Meeting Note — ${new Date().toLocaleDateString()}`, duration:transcript.seconds, transcript:result.transcript, summary:result.summary, actions:result.actions, warning:result.warning});
      try { await meetingCaptures.remove(captureId); } catch (error) { console.error('Completed meeting audio cleanup failed:', error); }
      captureMetric('stage_completed',{stage:'meeting',outcome:'success',duration_ms:Date.now()-meetingStarted});
      return note;
    } catch (error) {
      captureMetric('stage_failed',{stage:'meeting',outcome:controller.signal.aborted?'cancelled':'failed',duration_ms:Date.now()-meetingStarted});
      try {
        const partial = await meetingCaptures.progress(captureId);
        if (partial.text.trim()) store.addMeeting({id:captureId, timestamp:Date.now(), title:'Unfinished meeting — partial transcript', duration:partial.seconds, transcript:partial.text, summary:partial.text, actions:[], warning:'Processing stopped before completion. This is the recognized portion only.'});
      } catch { /* Preserve the original processing error. */ }
      await meetingCaptures.failed(captureId).catch(() => {});
      throw error;
    } finally { if (meetingProcessing === controller) meetingProcessing = undefined; }
  });
  ipcMain.handle('cancel-meeting-processing', () => { meetingProcessing?.abort(); });

  ipcMain.handle('recover-dictation', async (_event, id) => {
    requireAccountAccess();
    if (activeSession || activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery) throw new Error('Finish the current recording or processing first.');
    const item = store.getHistory().find(entry => entry.id === text(id, 100));
    if (!item) throw new Error('This recording is no longer in history.');
    const audio = store.getHistoryAudio(item.id);
    const controller = new AbortController();
    dictationRecovery = controller;
    try {
    await speechServer.ensure(store.getSettings());
    // Recovery copies text only; never inject into a field captured by an old session.
    const result = await processAudioDictation(audio, {processName:item.processName,windowTitle:'',browserUrl:'',surroundingText:''}, {signal:controller.signal});
    requireAccountAccess();
    clipboard.writeText(result.formattedText);
    store.addHistory({...item, ...result, deliveryStatus:'failed', errorMessage:'Recovered text copied to the clipboard. Paste it into your intended field.'});
    dashboardWindow?.webContents.send('dictation-updated');
    return result.formattedText;
    } finally { if (dictationRecovery === controller) dictationRecovery = undefined; }
  });

  ipcMain.on('cancel-dictation', () => {
    finishSession({ state: 'idle' });
    helperBridge.cancelPaste();
  });

  ipcMain.handle('get-settings', () => windowsStartup.settings(store.getSettings()));
  ipcMain.handle('get-startup-status', () => windowsStartup.status());
  ipcMain.handle('get-last-failure', () => lastFailure);
  ipcMain.handle('copy-text', (_event, text) => {
    if (typeof text !== 'string' || text.length > 100000) throw new Error('Cannot copy invalid or oversized text.');
    clipboard.writeText(text);
  });
  ipcMain.handle('get-local-models', async () => {
    try { await speechServer.ensure(store.getSettings()); }
    catch (error) { const status = await getLocalModels(); status.speech.error = (error as Error).message; return status; }
    return getLocalModels();
  });
  ipcMain.handle('speech-model-action', async (_event, model, action) => {
    requireAccountAccess();
    if ((activeSession || activeMeetingCapture || meetingProcessing || dictationRecovery) && action === 'activate') throw new Error('Finish dictation or meeting processing before switching speech models.');
    if (switchingModel) throw new Error('A speech model is already loading.');
    if (action !== 'activate') return speechModelAction(model, action);
    switchingModel = true;
    try {
      const job = await speechModelAction(model, action);
      const deadline = Date.now() + 5 * 60 * 1000;
      while (Date.now() < deadline) {
        const catalogue = await getLocalModels();
        const progress = catalogue.speech.jobs?.find((item: any) => item.id === job.id);
        if (progress?.status === 'failed') throw new Error(progress.error || 'Model could not load.');
        if (progress?.status === 'ready') {
          const updated = store.updateSettings({ localSttModel: model });
          dashboardWindow?.webContents.send('dictation-updated');
          return updated;
        }
        await new Promise(resolve => setTimeout(resolve, 750));
      }
      throw new Error('Model loading timed out. Check the speech server before trying again.');
    } finally { switchingModel = false; }
  });
  ipcMain.handle('import-speech-model', (_event, url, token) => {requireAccountAccess();return importSpeechModel(url, token);});
  ipcMain.handle('delete-speech-model', async (_event, model) => {
    if (activeSession || activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery) {
      throw new Error('Finish dictation before deleting speech models.');
    }
    const res = await deleteSpeechModel(model);
    const current = store.getSettings();
    if (current.localSttModel === model || current.localSttModel === ('hf:' + model)) {
      store.updateSettings({ localSttModel: 'base' });
      dashboardWindow?.webContents.send('dictation-updated');
    }
    return res;
  });
  ipcMain.handle('pull-formatting-model', (_event, model) => {requireAccountAccess();return pullFormattingModel(model);});
  ipcMain.handle('update-settings', async (_event, newSettings) => {
    const current = store.getSettings();
    if(switchingModel) throw new Error('Wait for speech setup or model switching to finish before saving settings.');
    const connectionFields = ['provider','groqApiKey','groqSttModel','geminiApiKey','localSttUrl','localSttModel','dictationLanguage','instructModeEnabled','writingProvider','formattingProvider','romanizationProvider','localLlmUrl','localLlmModel'] as const;
    if(localSetup.getStatus().state==='running'&&connectionFields.some(key=>newSettings[key]!==undefined&&newSettings[key]!==current[key])) throw new Error('Wait for speech setup to finish, or cancel it, before changing speech or text connections.');
    if ((activeSession || activeMeetingCapture || meetingStarting || meetingProcessing || dictationRecovery) && connectionFields.some(key => newSettings[key] !== undefined && newSettings[key] !== current[key])) throw new Error('Finish dictation or meeting processing before changing speech or text connections.');
    const changingShortcut = (newSettings.hotkey !== undefined && normalizeShortcut(newSettings.hotkey) !== current.hotkey) ||
      (newSettings.mode !== undefined && newSettings.mode !== current.mode);
    if (activeSession && newSettings.localSttModel !== undefined && newSettings.localSttModel !== current.localSttModel) throw new Error('Finish dictation before switching speech models.');
    if (activeSession && newSettings.romanizationProvider !== undefined && newSettings.romanizationProvider !== current.romanizationProvider) throw new Error('Finish dictation before changing Roman Hinglish conversion.');
    if (activeSession && changingShortcut) throw new Error('Finish dictation before changing the shortcut or mode.');
    const target=store.previewSettings(newSettings);
    const checkingSpeech=target.provider==='local'&&(target.localSttModel!==current.localSttModel||target.localSttModel.startsWith('hf:')&&target.dictationLanguage!==current.dictationLanguage);
    const checkingWriter=target.writingProvider==='local'&&target.instructModeEnabled&&['writingProvider','formattingProvider','instructModeEnabled','localLlmUrl','localLlmModel'].some(key=>(newSettings as any)[key]!==undefined&&(newSettings as any)[key]!==(current as any)[key]);
    if(checkingSpeech||checkingWriter){
      if(checkingSpeech&&target.localSttUrl!==current.localSttUrl) throw new Error('Save the speech server address before selecting a different model.');
      if(checkingWriter&&target.localLlmUrl!==current.localLlmUrl) throw new Error('Save the Ollama address before enabling voice rewrites.');
      switchingModel=true;
      try {
        if(checkingSpeech) await speechServer.ensure(current);
        const catalogue=await getLocalModels();
        if(checkingSpeech&&(!catalogue.speech.online||!catalogue.speech.models?.some((model:any)=>model.id===target.localSttModel&&model.downloaded))) throw new Error('Download the selected speech model before saving settings.');
        if(checkingSpeech&&catalogue.speech.models?.find((model:any)=>model.id===target.localSttModel)?.runtime_ready===false)throw new Error('Set up the selected speech model before saving settings. It needs additional speech libraries.');
        const declared=checkingSpeech?catalogue.speech.models?.find((model:any)=>model.id===target.localSttModel)?.languages:undefined;
        if(declared?.length&&target.dictationLanguage!=='auto'&&(!declared.includes(target.dictationLanguage==='hinglish'?'hi':target.dictationLanguage)||target.dictationLanguage==='hinglish'&&!declared.includes('en')))throw new Error('This custom model does not declare the selected language. Choose a compatible speech model.');
        if(checkingWriter&&(!catalogue.formatting.online||!catalogue.formatting.models?.some((model:any)=>model.name===target.localLlmModel||model.name===target.localLlmModel+':latest'))) throw new Error('Start Ollama and install the selected Writing AI model before enabling voice rewrites.');
      } finally {switchingModel=false;}
    }
    const { startWithWindows, ...settingsPatch } = newSettings;
    let updated = store.updateSettings(settingsPatch);
    let startupError: string | undefined;
    if (startWithWindows !== undefined) {
      try {
        updated = windowsStartup.save(startWithWindows, () => store.updateSettings({ startWithWindows }));
      } catch (error) {
        // A Windows Startup registration failure must not discard unrelated
        // settings from the same Save action (for example a downloaded model).
        startupError = (error as Error).message;
      }
    }
    updated = windowsStartup.settings(updated);
    if(!current.setupCompleted&&updated.setupCompleted)captureMetric('setup_completed');
    if (newSettings.hotkey || newSettings.mode) {
      helperBridge.updateHotkey(updated.hotkey, updated.mode);
    }
    notifyPill({
      hotkey: updated.hotkey,
      mode: updated.mode,
      microphoneDeviceId: updated.microphoneDeviceId,
      micNoiseSuppression: updated.micNoiseSuppression,
      micAutoGainControl: updated.micAutoGainControl,
      micEchoCancellation: updated.micEchoCancellation,
      barDesign: updated.barDesign,
      meetingNotesEnabled: updated.meetingNotesEnabled,
      floatingBarPosition: updated.floatingBarPosition,
    });
    // The dashboard follows prefers-color-scheme, which nativeTheme drives (also the Windows title bar).
    nativeTheme.themeSource = updated.theme;
    if (newSettings.floatingBarVisibility !== undefined || newSettings.floatingBarPosition !== undefined) {
      refreshTrayMenu();
      syncPillVisibility(newSettings.floatingBarPosition !== undefined);
    }
    if (updated.autoLearnCorrections === false) { learningTargets.clear(); helperBridge.cancelLearning(); }
    return startupError ? { ...updated, startupError } : updated;
  });

  ipcMain.handle('get-dictionary', () => store.getDictionary());
  const memory = () => ({ vocabulary:store.getLearnedVocabulary(), preferences:store.getWritingPreferences() });
  ipcMain.handle('get-writing-memory', memory);
  ipcMain.handle('set-writing-preferences', (_event,value) => {
    store.setWritingPreferences(value);
    dashboardWindow?.webContents.send('writing-memory-updated');
    return memory();
  });
  ipcMain.handle('review-learned-word', (_event,id,action) => {
    if (!['accept','forget'].includes(action)) throw new Error('Choose accept or forget.');
    store.reviewLearnedWord(text(id,100),action);
    dashboardWindow?.webContents.send('writing-memory-updated');
    return memory();
  });
  ipcMain.handle('correct-dictation', async (_event,id,edited) => {
    requireAccountAccess();
    learningTargets.clear(); helperBridge.cancelLearning();
    const result = await learningService.correct(id,edited);
    dashboardWindow?.webContents.send('writing-memory-updated');
    dashboardWindow?.webContents.send('dictation-updated');
    return result;
  });
  ipcMain.handle('set-dictionary', (_event, dict) => {
    store.setDictionary(dict);
    return store.getDictionary();
  });

  ipcMain.handle('get-snippets', () => store.getSnippets());
  ipcMain.handle('set-snippets', (_event, s) => {
    store.setSnippets(s);
    return store.getSnippets();
  });

  ipcMain.handle('get-scratchpad', () => store.getScratchpad());
  ipcMain.handle('set-scratchpad', (_event, text) => {
    store.setScratchpad(text);
    return store.getScratchpad();
  });

  ipcMain.handle('get-history', () => store.getHistory());
  ipcMain.handle('clear-history', () => {
    if (activeSession || dictationRecovery) throw new Error('Finish processing or cancel dictation before clearing history.');
    learningTargets.clear(); helperBridge.cancelLearning();
    store.clearHistory();
    return [];
  });
  ipcMain.handle('get-meetings', () => store.getMeetings());
  ipcMain.handle('add-meeting', (_event, note) => store.addMeeting(note));
  ipcMain.handle('clear-meetings', () => { store.clearMeetings(); return []; });

  ipcMain.handle('trigger-test-dictation', async () => {
    startDictation();
    setTimeout(() => {
      stopDictation();
    }, 2500);
  });
});

app.on('window-all-closed', () => {
  // Keep running in the system tray after the dashboard closes.
});

app.on('before-quit', () => {
  stopCloudServices();
  quitting = true;
  activeSession?.controller.abort();
  meetingProcessing?.abort();
  dictationRecovery?.abort();
  clearInterval(pillPointerTimer);
  if (pillIdleTimer) { clearTimeout(pillIdleTimer); pillIdleTimer = undefined; }
  helperBridge.stop();
  speechServer.stop();
  localSetup.cancel(true);
});
