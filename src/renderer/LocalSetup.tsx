import React, { useEffect, useRef, useState } from 'react';
import { Download, Check, ChevronDown, Mic, Settings2, ArrowRight, Cloud, Laptop, RefreshCw, FolderOpen, Trash2, Copy } from 'lucide-react';
import { RUNTIME_PRESETS, SETUP_MODELS, recommendedPreset, type RuntimePreset, type SetupModel, type SetupAction, type SetupRequest, type LocalSetupStatus, type StorageTarget } from '../shared/localSetup';
import {
  DEFAULT_GROQ_SPEECH_MODEL,
  DEFAULT_OPENAI_SPEECH_MODEL,
  GROQ_SPEECH_MODELS,
  OPENAI_SPEECH_MODELS,
  type GroqSpeechModel,
  type OpenAiSpeechModel,
} from '../shared/speechModels';
import { SegmentedControl } from './ui';
import type { AppSettings } from '../main/store';
import { AudioRecorder } from './audioRecorder';
import owlioLogo from '../../assets/brand/owlio-logo.png';
import { UsageConsent } from './AccountPrivacy';
import { SetupProgress } from './SetupProgress';

type SetupApi = {
  getLocalSetup: () => Promise<LocalSetupStatus>;
  startLocalSetup: (request: SetupRequest) => Promise<LocalSetupStatus>;
  cancelLocalSetup: () => Promise<unknown>;
  onLocalSetupStatus: (callback: (status: LocalSetupStatus) => void) => () => void;
  chooseLocalStorage: (target: StorageTarget) => Promise<LocalSetupStatus>;
  resetLocalStorage: () => Promise<LocalSetupStatus>;
  copyLocalModels: () => Promise<LocalSetupStatus>;
  clearLocalDownloadCache: () => Promise<LocalSetupStatus>;
  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
};
const api = () => (window as unknown as { api: SetupApi }).api;

type Props = {
  onConnected: (patch: Partial<AppSettings>) => void;
  firstRun?: boolean;
  flat?: boolean;
  onFinish?: () => void;
  onOpenWizard?: () => void;
  currentModel?: string;
  initialModel?: string;
  initialLanguage?: string;
  onManageModels?: () => void;
  hideProgress?: boolean;
};

function SetupMicrophoneTest() {
  const recorder = useRef<AudioRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const [testing, setTesting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      void recorder.current?.dispose();
    };
  }, []);

  const stop = async () => {
    if (timer.current) clearTimeout(timer.current);
    await recorder.current?.stop();
    if (mounted.current) {
      setTesting(false);
      setStarting(false);
      setLevel(0);
    }
  };

  const start = async () => {
    setStarting(true);
    setError('');
    setHeard(false);
    const audio = recorder.current || new AudioRecorder();
    recorder.current = audio;
    audio.onVolumeChange = (volume) => {
      if (mounted.current) {
        setLevel(volume);
        if (volume > 0.04) setHeard(true);
      }
    };
    try {
      await audio.start();
      if (mounted.current) {
        setTesting(true);
        setStarting(false);
        timer.current = setTimeout(() => { void stop(); }, 30000);
      }
    } catch (err) {
      if (mounted.current) {
        setError(err instanceof Error ? err.message : 'Could not open the microphone.');
        setStarting(false);
      }
    }
  };

  return (
    <div className="v2-subcard setup-mic-test">
      <div className="setup-storage-heading">
        <div>
          <h4 className="setup-sub-title"><Mic size={15} /><span>Check your microphone</span></h4>
          <p className="muted">Speak a few words using your Windows default microphone. Audio is discarded.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void (testing || starting ? stop() : start()); }}>
          <Mic size={14} />
          <span>{testing || starting ? 'Stop test' : 'Test mic'}</span>
        </button>
      </div>
      {(testing || heard) && (
        <>
          <div className="setup-meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
            <span style={{ width: `${Math.min(100, level * 100)}%` }} />
          </div>
          <p role="status" className="muted">{heard ? 'Microphone signal detected.' : 'Speak and watch the level move…'}</p>
        </>
      )}
      {error && <div role="alert" className="v2-alert v2-alert-danger">{error}</div>}
    </div>
  );
}

export function LocalSetupPanel({
  onConnected,
  firstRun = false,
  flat = false,
  onFinish,
  onOpenWizard,
  currentModel,
  initialModel,
  initialLanguage,
  hideProgress = false,
}: Props) {
  const [status, setStatus] = useState<LocalSetupStatus | null>(null);
  const [presetChoice, setPresetChoice] = useState<RuntimePreset | 'auto'>('auto');
  const [model, setModel] = useState<SetupModel>(SETUP_MODELS.find((item) => item.id === initialModel)?.id || 'base');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [editingPackage, setEditingPackage] = useState(false);
  const connected = useRef(onConnected);
  connected.current = onConnected;

  useEffect(() => {
    let mounted = true;
    const update = (next: LocalSetupStatus) => {
      if (mounted) {
        setStatus((previous) =>
          typeof next.revision === 'number' && typeof previous?.revision === 'number' && next.revision < previous.revision
            ? previous
            : next
        );
      }
    };
    const unsub = api().onLocalSetupStatus?.(update);
    void api().getLocalSetup().then(update).catch((err) => {
      if (mounted) setError(err instanceof Error ? err.message : 'Cannot check local setup.');
    });
    return () => { mounted = false; unsub?.(); };
  }, []);

  useEffect(() => {
    if (status?.state !== 'ready' || !status.modelInstalled) return;
    let mounted = true;
    void api().getSettings().then((settings) => {
      if (mounted) {
        connected.current({
          provider: settings.provider,
          localSttUrl: settings.localSttUrl,
          localSttModel: settings.localSttModel,
          dictationLanguage: settings.dictationLanguage,
        });
      }
    }).catch((err) => { if (mounted) setError(err.message); });
    return () => { mounted = false; };
  }, [status?.state, status?.modelInstalled]);

  const preset = presetChoice === 'auto' ? recommendedPreset(model, status?.connectedPreset) : presetChoice;
  const busy = requesting || status?.state === 'running';
  const configured = status?.runtimeConfigured === true;

  useEffect(() => {
    const desired = SETUP_MODELS.find((item) => item.id === initialModel);
    if (!configured && desired) {
      setModel(desired.id);
      setPresetChoice('auto');
    }
  }, [initialModel, configured]);

  const connectedModel = currentModel || status?.connectedModel;
  const setupLanguage = initialLanguage || (firstRun && model === 'bark-pro' ? 'en' : undefined);
  const modelChoices: { label: string; models: readonly (typeof SETUP_MODELS)[number][] }[] = firstRun
    ? [
        { label: 'Recommended starting points', models: SETUP_MODELS.filter((item) => ['base', 'bark-pro'].includes(item.id)) },
        { label: 'More models', models: SETUP_MODELS.filter((item) => !['base', 'bark-pro'].includes(item.id)) },
      ]
    : [{ label: 'Speech models', models: SETUP_MODELS }];

  const modelGuidance: Record<string, string> = {
    tiny: 'Whisper Tiny · Multilingual, about 75 MB. The lightest download; may miss more words than larger models.',
    base: 'Whisper Base · Multilingual, about 145 MB. A good balance of speed and capability for most computers.',
    small: 'Whisper Small · Multilingual, about 500 MB. Try it if Base misses words; it uses more memory and runs slower.',
    turbo: 'Whisper Large v3 Turbo · Multilingual, about 1.6 GB. A stronger, faster-decoding option that needs more disk, memory and setup time.',
    'bark-pro': 'Bark 3.0 Pro · English only, about 1.25 GB. Strong English recognition; needs the full speech runtime and can be slow on CPU.',
    'bodhan-flex': 'Bodhan Flex · Covers 27 Indic languages, about 4.9 GB. Requires approved Hugging Face access and a read token.',
  };

  const modelCardLinks: Record<string, string> = {
    tiny: 'https://huggingface.co/openai/whisper-tiny',
    base: 'https://huggingface.co/openai/whisper-base',
    small: 'https://huggingface.co/openai/whisper-small',
    turbo: 'https://huggingface.co/openai/whisper-large-v3-turbo',
    'bark-pro': 'https://huggingface.co/ConwayResearch/Underdog-Bark-3.0-Pro',
    'bodhan-flex': 'https://huggingface.co/bodhan-ai/indic-transcribe-flex',
  };

  const connectedPackage = RUNTIME_PRESETS.find((item) => item.id === status?.connectedPreset);
  const connectedModelName = SETUP_MODELS.find((item) => item.id === connectedModel)?.name || connectedModel?.replace(/^hf:/, '');
  const showInstaller = !!status && (!configured || editingPackage);

  const openInstaller = () => {
    const nextPreset = recommendedPreset(connectedModel || 'base', status?.connectedPreset);
    setPresetChoice('auto');
    const setupModel = SETUP_MODELS.find((item) => item.id === connectedModel && (!item.full || nextPreset !== 'whisper-cpu'));
    setModel(setupModel?.id || 'base');
    setToken('');
    setError('');
    setEditingPackage(true);
  };

  const acceptStatus = (next: LocalSetupStatus) =>
    setStatus((previous) =>
      typeof next.revision === 'number' && typeof previous?.revision === 'number' && next.revision < previous.revision
        ? previous
        : next
    );

  const storageAction = async (action: () => Promise<LocalSetupStatus>) => {
    setRequesting(true);
    setError('');
    try {
      acceptStatus(await action());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update storage.');
    } finally {
      setRequesting(false);
    }
  };

  const start = async (action: SetupAction) => {
    setRequesting(true);
    setError('');
    try {
      const result = await api().startLocalSetup({
        action,
        ...(setupLanguage && ['all', 'model'].includes(action) ? { language: setupLanguage } : {}),
        preset: action === 'check' ? recommendedPreset(connectedModel || model, status?.connectedPreset) : preset,
        model,
        token: token.trim() || undefined,
      });
      acceptStatus(result);
      setToken('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start setup.');
    } finally {
      setRequesting(false);
    }
  };

  const differentModels = !!status?.connectedModels && !!status.storage && status.connectedModels.toLowerCase() !== status.storage.models.toLowerCase();

  return (
    <section
      className={`local-setup${firstRun ? ' first-run-local v2-panel' : ''}${flat ? ' local-setup-flat' : ''}`}
      aria-labelledby="local-setup-heading"
    >
      {!flat && (
        <div id="local-setup-heading" className="v2-row-title">
          <Download size={17} />
          <span>{configured ? 'Installed speech package' : 'Set up local speech'}</span>
        </div>
      )}

      {!status ? (
        <p className="muted" role="status">Checking your local speech setup…</p>
      ) : configured ? (
        <>
          <div className="v2-subcard setup-installed" aria-label="Connected speech setup">
            <div className="setup-storage-heading">
              <div>
                <div className="setup-connected">
                  <span className="setup-connected-badge"><Check size={13} /></span>
                  <span>{status.managed ? 'Managed by Owlio' : 'Custom runtime'} · {connectedPackage?.name || 'Package not recorded'}</span>
                </div>
                <p className="muted">Verify files, repair the speech runtime, or rerun guided setup.</p>
              </div>
            </div>
            <div className="setup-actions">
              <button
                id="repair-speech-package"
                type="button"
                className={`btn btn-sm ${editingPackage ? 'btn-primary' : 'btn-secondary'}`}
                disabled={busy}
                aria-expanded={editingPackage}
                aria-controls="speech-package-installer"
                onClick={() => (editingPackage ? setEditingPackage(false) : openInstaller())}
              >
                <Settings2 size={14} />
                <span>{editingPackage ? 'Close repair' : 'Repair package'}</span>
              </button>
              {!busy && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void start('check'); }}>
                  <RefreshCw size={14} />
                  <span>Check setup</span>
                </button>
              )}
              {!firstRun && onOpenWizard && (
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onOpenWizard}>
                  <span>Guided setup</span>
                </button>
              )}
            </div>
          </div>
          {firstRun && !editingPackage && (
            <button type="button" className="btn btn-primary setup-finish" disabled={busy} onClick={onFinish}>
              <span>Use this setup</span>
              <ArrowRight size={16} />
            </button>
          )}
        </>
      ) : (
        <p className="muted">Choose a speech model below. Owlio downloads and installs everything automatically.</p>
      )}

      {status?.storage && (
        <div className="v2-subcard setup-storage" aria-label="Local speech storage">
          <div className="setup-storage-heading">
            <div className="setup-storage-info">
              <h4 className="setup-sub-title">
                <FolderOpen size={15} />
                <span>Storage folder</span>
              </h4>
              <p className="setup-storage-path">{status.storage.root}</p>
            </div>
            <button
              id="choose-storage-root"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => { void storageAction(() => api().chooseLocalStorage('root')); }}
            >
              Change
            </button>
          </div>
          <div className="setup-actions">
            {differentModels && (
              <button
                id="copy-existing-models"
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => { void storageAction(() => api().copyLocalModels()); }}
              >
                <Copy size={14} />
                <span>Copy models</span>
              </button>
            )}
            <button
              id="clear-download-cache"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => { void storageAction(() => api().clearLocalDownloadCache()); }}
            >
              <Trash2 size={14} />
              <span>Clear cache</span>
            </button>
            {!status.defaultStorage && (
              <button
                id="reset-storage"
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => { void storageAction(() => api().resetLocalStorage()); }}
              >
                <span>Reset folder</span>
              </button>
            )}
          </div>
        </div>
      )}

      {showInstaller && (
        <div id="speech-package-installer" className="v2-subcard setup-installer" aria-label="Speech package installation options">
          {configured && (
            <div className="setup-installer-head">
              <h4 className="setup-sub-title">Repair or change speech package</h4>
              <p className="muted">Choose the model to connect after reinstalling. Changes apply only after verification.</p>
              {connectedModel && !SETUP_MODELS.some((item) => item.id === connectedModel) && (
                <p className="muted">This installer does not include {connectedModelName}. Choose a model below to connect after installation.</p>
              )}
            </div>
          )}

          <div className="v2-field">
            <label className="v2-mini-label" htmlFor="setup-model">
              {configured ? 'Model to connect after setup' : firstRun ? 'Choose a speech model' : 'Starting speech model'}
            </label>
            <select
              id="setup-model"
              className="select"
              aria-label="Setup speech model"
              value={model}
              disabled={busy}
              onChange={(event) => { setModel(event.target.value as SetupModel); setPresetChoice('auto'); }}
            >
              {modelChoices.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {firstRun && m.id === 'base'
                        ? 'Whisper Base · Recommended'
                        : firstRun && m.id === 'bark-pro'
                          ? 'Bark 3.0 Pro · English only · Recommended'
                          : m.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {firstRun && (
            <p className="muted" aria-live="polite">
              {modelGuidance[model] || 'Choose the speech model that best matches your language and computer.'}{' '}
              <a href={modelCardLinks[model]} target="_blank" rel="noreferrer">Model details</a>.
            </p>
          )}

          <p className="muted setup-plan">
            Owlio installs required speech libraries automatically. {SETUP_MODELS.find((item) => item.id === model)?.size}.{' '}
            {RUNTIME_PRESETS.find((item) => item.id === preset)?.disk}
            {firstRun && model === 'bark-pro' && !initialLanguage ? ' Bark Pro uses English, so Owlio will set your spoken language to English.' : ''}
          </p>

          {model === 'bodhan-flex' && (
            <div className="v2-field setup-model-access">
              <p className="muted">
                Built with Bodhan Flex from Bodhan AI / AI4Bharat. Needs approved{' '}
                <a href="https://huggingface.co/bodhan-ai/indic-transcribe-flex" target="_blank" rel="noreferrer">Hugging Face access</a>{' '}
                and a read token (used once, never saved).
              </p>
              <label className="v2-mini-label" htmlFor="setup-hf-token">Hugging Face read token</label>
              <input
                id="setup-hf-token"
                type="password"
                className="input"
                aria-label="Hugging Face read token"
                value={token}
                disabled={busy}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="hf_…"
              />
            </div>
          )}

          <div className="setup-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !status} onClick={() => { void start('all'); }}>
              <Download size={14} />
              <span>{status?.state === 'failed' || status?.state === 'cancelled' ? 'Retry local speech setup' : configured ? 'Repair & reconnect speech' : 'Download & set up local speech'}</span>
            </button>
          </div>

          <details className="v2-disclosure v2-disclosure-inset setup-individual">
            <summary>
              <div>
                Advanced component installation
                <span className="v2-disclosure-meta">Choose CPU / GPU package or reinstall individual components</span>
              </div>
              <ChevronDown size={15} className="v2-chevron" />
            </summary>
            <div className="v2-disclosure-body">
              <div className="v2-field">
                <label className="v2-mini-label" htmlFor="setup-package">Runtime package</label>
                <select
                  id="setup-package"
                  className="select"
                  aria-label="Speech package"
                  value={presetChoice}
                  disabled={busy}
                  onChange={(event) => setPresetChoice(event.target.value as RuntimePreset | 'auto')}
                >
                  <option value="auto">Automatic</option>
                  {RUNTIME_PRESETS.map((item) => (
                    <option key={item.id} value={item.id} disabled={item.id === 'whisper-cpu' && SETUP_MODELS.find((entry) => entry.id === model)?.full}>
                      {item.id === 'whisper-cpu' ? 'Lightweight CPU' : item.id === 'full-cpu' ? 'Full CPU' : 'NVIDIA GPU'}
                    </option>
                  ))}
                </select>
                <p className="muted">
                  {presetChoice === 'auto'
                    ? 'Reuses a compatible package or installs the runtime this model needs.'
                    : RUNTIME_PRESETS.find((item) => item.id === presetChoice)?.detail}
                </p>
              </div>

              <div className="v2-field">
                <span className="v2-mini-label">Install components individually (in order)</span>
                <div className="setup-actions">
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !status} onClick={() => { void start('python'); }}>
                    1. Download Python
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !status} onClick={() => { void start('libraries'); }}>
                    2. Repair libraries
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !status} onClick={() => { void start('model'); }}>
                    3. Verify model
                  </button>
                </div>
              </div>

              <p className="muted">
                Interrupted downloads are cached automatically and connect only after verification.
              </p>

              {status && (
                <div className="setup-paths-box">
                  <div className="setup-path">Runtime: {status.runtimeFolder}</div>
                  <div className="setup-path">Models: {status.modelFolder}</div>
                </div>
              )}
            </div>
          </details>
        </div>
      )}

      {!hideProgress && status && (!configured || status.stage !== 'idle' || status.state !== 'idle') && (
        <SetupProgress status={status} onCancel={() => { void api().cancelLocalSetup().catch((err) => setError(err.message)); }} />
      )}

      {error && <div role="alert" className="v2-alert v2-alert-danger">{error}</div>}

      {firstRun && status?.modelInstalled && status.state === 'ready' && (
        <>
          <SetupMicrophoneTest />
          {editingPackage && (
            <button type="button" className="btn btn-primary setup-finish" onClick={onFinish}>
              <span>Finish setup</span>
              <ArrowRight size={16} />
            </button>
          )}
        </>
      )}

      {!firstRun && !configured && onOpenWizard && (
        <div className="setup-actions">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onOpenWizard}>
            <Settings2 size={14} />
            <span>Guided setup</span>
          </button>
        </div>
      )}
    </section>
  );
}

export function FirstRunSetup({
  onChange,
  onDone,
  onAccount,
}: {
  onChange: (patch: Partial<AppSettings>) => void;
  onDone: () => void;
  onAccount?: () => void;
}) {
  const [choice, setChoice] = useState<'welcome' | 'local' | 'cloud'>('welcome');
  const [cloudProvider, setCloudProvider] = useState<'groq' | 'openai'>('groq');
  const [key, setKey] = useState('');
  const [groqModel, setGroqModel] = useState<GroqSpeechModel>(DEFAULT_GROQ_SPEECH_MODEL);
  const [openaiModel, setOpenaiModel] = useState<OpenAiSpeechModel>(DEFAULT_OPENAI_SPEECH_MODEL);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const complete = async (later = false) => {
    setSaving(true);
    setError('');
    try {
      if (later) await api().cancelLocalSetup();
      const updated = await api().updateSettings({ setupCompleted: true });
      onChange(updated);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save setup choice.');
    } finally {
      setSaving(false);
    }
  };

  const cloud = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api().cancelLocalSetup();
      const patch: Partial<AppSettings> =
        cloudProvider === 'openai'
          ? { provider: 'openai', openaiApiKey: key.trim(), openaiSttModel: openaiModel, setupCompleted: true }
          : { provider: 'groq', groqApiKey: key.trim(), groqSttModel: groqModel, setupCompleted: true };
      const updated = await api().updateSettings(patch);
      setKey('');
      onChange(updated);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save cloud setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="first-run-setup" aria-label="Welcome to Owlio">
      <img className="setup-logo" src={owlioLogo} alt="Owlio" />
      <div className="first-run-heading">
        <span className="v2-group-title">Welcome to Owlio</span>
        <h1>Set up speech recognition</h1>
        <p className="muted">Choose where to transcribe your speech.</p>
      </div>

      {choice === 'welcome' ? (
        <div className="setup-choice-grid">
          <button type="button" className="setup-choice" onClick={() => setChoice('local')}>
            <Laptop size={28} />
            <strong>On this computer</strong>
            <span>Transcribe offline after setup. Download required.</span>
            <b>Set up local speech →</b>
          </button>
          <button type="button" className="setup-choice" onClick={() => setChoice('cloud')}>
            <Cloud size={28} />
            <strong>With a cloud provider</strong>
            <span>Send audio to Groq or OpenAI. API key required.</span>
            <b>Set up cloud speech →</b>
          </button>
        </div>
      ) : choice === 'local' ? (
        <>
          <button type="button" className="btn btn-secondary btn-sm setup-back" onClick={() => setChoice('welcome')}>
            ← Other setup options
          </button>
          <LocalSetupPanel firstRun onConnected={onChange} onFinish={() => { void complete(); }} />
        </>
      ) : (
        <form className="v2-panel setup-cloud" onSubmit={(event) => { void cloud(event); }}>
          <button type="button" className="btn btn-secondary btn-sm setup-back" onClick={() => setChoice('welcome')}>
            ← Other setup options
          </button>
          <h3>Cloud speech recognition</h3>
          <p className="muted">Audio is sent to your chosen cloud provider. Provider usage limits or charges may apply.</p>
          <div className="v2-field">
            <span className="v2-mini-label">Cloud provider</span>
            <SegmentedControl<'groq' | 'openai'>
              ariaLabel="Cloud speech provider"
              value={cloudProvider}
              onChange={(next) => { setCloudProvider(next); setKey(''); setError(''); }}
              options={[
                { value: 'groq', label: 'Groq Cloud' },
                { value: 'openai', label: 'OpenAI' },
              ]}
            />
          </div>
          <div className="v2-field">
            <label className="v2-mini-label" htmlFor="setup-cloud-key">{cloudProvider === 'openai' ? 'OpenAI API key' : 'Groq API key'}</label>
            <input
              id="setup-cloud-key"
              className="input"
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              required
              placeholder={cloudProvider === 'openai' ? 'sk-…' : 'gsk_…'}
            />
          </div>
          {cloudProvider === 'openai' ? (
            <div className="v2-field">
              <label className="v2-mini-label" htmlFor="setup-openai-model">OpenAI speech model</label>
              <select id="setup-openai-model" className="select" value={openaiModel} onChange={(event) => setOpenaiModel(event.target.value as OpenAiSpeechModel)}>
                {OPENAI_SPEECH_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
          ) : (
            <div className="v2-field">
              <label className="v2-mini-label" htmlFor="setup-groq-model">Whisper model</label>
              <select id="setup-groq-model" className="select" value={groqModel} onChange={(event) => setGroqModel(event.target.value as GroqSpeechModel)}>
                {GROQ_SPEECH_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
          )}
          <p className="muted">Stored with Windows encryption. You can change this anytime in Voice &amp; Models.</p>
          <div>
            <button type="submit" className="btn btn-primary" disabled={saving || !key.trim()}>
              <span>Save and continue</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      )}

      {error && <div role="alert" className="v2-alert v2-alert-danger">{error}</div>}
      <button type="button" className="btn btn-secondary btn-sm setup-later" disabled={saving} onClick={() => { void complete(true); }}>
        <Settings2 size={14} />
        <span>Set up later</span>
      </button>
      <UsageConsent compact />
      <p className="muted">
        No account needed. Signing in is optional.{' '}
        {onAccount && (
          <button className="setup-account-link" type="button" onClick={onAccount}>
            Account &amp; privacy settings →
          </button>
        )}
      </p>
    </section>
  );
}
