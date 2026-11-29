import React, { useEffect, useRef, useState } from 'react';
import { modelLanguageSummary, modelHasDocumentedLanguage, documentedModelLanguages, languageName } from '../shared/speechLanguages';
import { recommendedPreset, type LocalSetupStatus } from '../shared/localSetup';
import { ChevronDown, Download, RefreshCw, Loader2, Trash2 } from 'lucide-react';
import { SetupProgress } from './SetupProgress';
import { SettingGroup, SettingRow, StatusPill } from './ui';

type SpeechModel = { id: string; name: string; downloaded: boolean; bytes?: number; engine?: string; languages?: string[] | null; runtime_ready?: boolean; runtime_error?: string };
type Job = { id: string; model: string; status: string; action?: string; error?: string; state?: string; completed?: number; total?: number };
type Catalogue = {
  speech: { online: boolean; error?: string; loaded_model?: string; cache_directory?: string; runtime?: { device?: string; compute_type?: string }; models?: SpeechModel[]; jobs?: Job[] };
  formatting: { online: boolean; error?: string; models?: { name: string }[] };
  pulls: Job[];
};

export function LocalModels({
  settings,
  onSettingsChange,
  onModelReset,
  section = 'both',
}: {
  settings: any;
  onSettingsChange: (patch: any) => void;
  onModelReset?: (patch: any) => void;
  section?: 'speech' | 'formatting' | 'both';
}) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [selected, setSelected] = useState(settings.localSttModel || 'base');
  const [formatting, setFormatting] = useState(settings.localLlmModel || 'llama3.2');
  const [setup, setSetup] = useState<LocalSetupStatus | null>(null);
  const [pendingSelection, setPendingSelection] = useState('');
  const [pendingSetupRevision, setPendingSetupRevision] = useState<number | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [startingServer, setStartingServer] = useState(false);
  const [modelUrl, setModelUrl] = useState('');
  const [importToken, setImportToken] = useState('');
  const mounted = useRef(false);

  const refresh = async (manual = false) => {
    if (manual) { setRefreshing(true); setError(''); setMessage(''); }
    try {
      const [data, nextSetup]: [Catalogue, LocalSetupStatus | null] = await Promise.all([
        (window as any).api.getLocalModels(),
        section === 'formatting' ? Promise.resolve(null) : (window as any).api.getLocalSetup(),
      ]);
      if (mounted.current) {
        setCatalogue(data);
        if (nextSetup) setSetup((previous) => ((previous?.revision ?? 0) > (nextSetup.revision ?? 0) ? previous : nextSetup));
        if (manual && section !== 'speech') {
          if (!data.formatting.online) setError('Ollama is offline. Start Ollama and try again.');
          else {
            const count = new Set(data.formatting.models?.map((m) => m.name)).size;
            setMessage(count ? `${count} local model${count === 1 ? '' : 's'} found.` : 'No Ollama models found yet.');
          }
        }
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Cannot check local models.');
    } finally {
      if (manual && mounted.current) setRefreshing(false);
    }
  };

  const startServer = async () => {
    setStartingServer(true); setError(''); setMessage('');
    try {
      const next: LocalSetupStatus = await (window as any).api.startLocalSetup({
        action: 'check',
        preset: recommendedPreset(selected || 'base', setup?.connectedPreset),
        model: selected || 'base',
      });
      if (mounted.current) { setSetup(next); await refresh(false); }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Could not start local speech server.');
    } finally {
      if (mounted.current) setStartingServer(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => { await refresh(); if (mounted.current) timer = setTimeout(poll, 3000); };
    void poll();
    return () => { mounted.current = false; clearTimeout(timer); };
  }, []);

  useEffect(() => { setSelected(settings.localSttModel || 'base'); }, [settings.localSttModel]);
  useEffect(() => { setFormatting(settings.localLlmModel || 'llama3.2'); }, [settings.localLlmModel]);

  const model = catalogue?.speech.models?.find((m) => m.id === selected);
  const selectedLanguages = documentedModelLanguages(selected) || model?.languages;
  const currentModel = catalogue?.speech.models?.find((m) => m.id === settings.localSttModel);
  const running = setup?.state === 'running' || catalogue?.speech.jobs?.some((job) => ['queued', 'inspecting', 'downloading', 'loading'].includes(job.status));
  const needsRuntime = model?.runtime_ready === false || (['bodhan-flex', 'bark-pro'].includes(selected) && setup?.connectedPreset === 'whisper-cpu');

  useEffect(() => {
    if (pendingSelection && pendingSetupRevision !== null && (setup?.state === 'failed' || setup?.state === 'cancelled')) {
      setPendingSelection(''); setPendingSetupRevision(null); return;
    }
    const setupReady = pendingSetupRevision === null || (!!setup && setup.state === 'ready' && setup.modelInstalled && (setup.revision ?? 0) >= pendingSetupRevision);
    if (pendingSelection && catalogue?.speech.models?.some((item) => item.id === pendingSelection && item.downloaded && item.runtime_ready !== false) && setup?.state !== 'running' && setupReady) {
      onSettingsChange({ localSttModel: pendingSelection });
      setPendingSelection('');
      setPendingSetupRevision(null);
    }
  }, [catalogue, pendingSelection, pendingSetupRevision, setup]);

  const act = async () => {
    setBusy('download'); setError(''); setMessage('');
    try {
      if (selected === 'bodhan-flex' || selected === 'bark-pro' || needsRuntime) {
        const next: LocalSetupStatus = await (window as any).api.startLocalSetup({
          action: 'model',
          language: settings.dictationLanguage,
          preset: recommendedPreset(selected, setup?.connectedPreset || (catalogue?.speech.runtime?.device === 'cuda' ? 'full-cuda' : undefined)),
          model: selected,
          token: accessToken.trim() || undefined,
        });
        if (!mounted.current) return;
        setSetup(next); setPendingSetupRevision(next.revision ?? 0);
        setMessage('Installing required runtime and model…');
      } else {
        setPendingSetupRevision(null);
        await (window as any).api.speechModelAction(selected, 'download');
        setMessage('Downloading model…');
      }
      setAccessToken(''); setPendingSelection(selected); await refresh();
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Model download failed.');
    } finally {
      if (mounted.current) setBusy('');
    }
  };

  const pull = async () => {
    setBusy('pull'); setError('');
    try { await (window as any).api.pullFormattingModel(formatting); if (mounted.current) { setMessage('Model download started.'); await refresh(); } }
    catch (err) { if (mounted.current) setError(err instanceof Error ? err.message : 'Download failed.'); }
    finally { if (mounted.current) setBusy(''); }
  };

  const importModel = async () => {
    setBusy('import'); setError(''); setMessage('');
    try {
      const job = await (window as any).api.importSpeechModel(modelUrl, importToken.trim() || undefined);
      if (mounted.current) {
        setImportToken('');
        setMessage('Checking repository and downloading speech model…');
        await refresh();
        if (job.status === 'ready') setSelected(job.model);
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Could not import this model.');
    } finally {
      if (mounted.current) setBusy('');
    }
  };

  const deleteModel = async (id: string) => {
    if (!id || Boolean(busy) || running) return;
    setBusy('delete'); setError(''); setMessage('');
    try {
      await (window as any).api.deleteSpeechModel(id);
      if (settings.localSttModel === id) {
        setSelected('base');
        (onModelReset || onSettingsChange)({ localSttModel: 'base' });
      } else {
        setSelected(settings.localSttModel || 'base');
      }
      await refresh(false);
      if (mounted.current) setMessage('Model removed.');
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Could not remove model.');
    } finally {
      if (mounted.current) setBusy('');
    }
  };

  const installedModels = [...new Set(catalogue?.formatting.models?.map((m) => m.name) || [])].sort((a, b) => a.localeCompare(b));
  const installedSelection = installedModels.includes(formatting) ? formatting : installedModels.includes(formatting + ':latest') ? formatting + ':latest' : '';
  const speechJobs = catalogue?.speech.jobs?.slice(-1) || [];
  const formattingJobs = catalogue?.pulls.slice(-1) || [];
  const modelName = (id: string) => id === 'bodhan-flex' ? 'Bodhan Flex' : catalogue?.speech.models?.find((m) => m.id === id)?.name || id.replace(/^hf:/, '');

  if (section === 'formatting') {
    return (
      <div className="v2-row-extra" style={{ marginTop: '4px' }}>
        <div className="v2-field">
          <label className="v2-mini-label" htmlFor="installed-formatting-model">Installed Ollama model</label>
          <div className="inline-save-row">
            <select
              id="installed-formatting-model"
              aria-label="Installed Ollama models"
              className="select"
              value={installedSelection}
              disabled={Boolean(busy) || refreshing || !catalogue?.formatting.online || installedModels.length === 0}
              onChange={(event) => {
                setFormatting(event.target.value);
                onSettingsChange({ localLlmModel: event.target.value });
              }}
            >
              <option value="" disabled>
                {!catalogue ? 'Checking Ollama…' : !catalogue.formatting.online ? 'Ollama offline' : installedModels.length ? 'Select installed model' : 'No models installed'}
              </option>
              {installedModels.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="Refresh models" disabled={refreshing} onClick={() => void refresh(true)}>
              {refreshing ? <Loader2 size={14} className="pill-spinner" /> : <RefreshCw size={14} />}
            </button>
          </div>
        </div>
        <div className="v2-field">
          <label className="v2-mini-label" htmlFor="formatting-model">Download another model</label>
          <div className="inline-save-row">
            <input id="formatting-model" className="input" value={formatting} onChange={(event) => setFormatting(event.target.value)} placeholder="e.g. llama3.2, qwen2.5:7b" />
            <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(busy) || !catalogue?.formatting.online || catalogue.pulls.some((job) => job.state === 'running') || !formatting.trim()} onClick={() => void pull()}>
              <Download size={14} /><span>Pull</span>
            </button>
          </div>
        </div>
        {formattingJobs.map((job) => <p key={job.id} className="muted" role="status">{job.model}: {job.error || job.status}</p>)}
        {error && <div className="v2-alert v2-alert-danger" role="alert">{error}</div>}
        {message && <div className="v2-alert v2-alert-ok" role="status">{message}</div>}
      </div>
    );
  }

  return (
    <SettingGroup
      title="Local speech model"
      className="local-models"
      action={
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Refresh model status" disabled={refreshing} onClick={() => void refresh(true)}>
          {refreshing ? <Loader2 size={14} className="pill-spinner" /> : <RefreshCw size={14} />}
          <span>Refresh</span>
        </button>
      }
    >
      <SettingRow
        title={
          <>
            <span>{modelName(settings.localSttModel || 'base')}</span>
            {catalogue?.speech.online && currentModel?.downloaded ? (
              <StatusPill tone="ready" label={catalogue.speech.loaded_model === settings.localSttModel ? 'Ready' : 'Downloaded'} />
            ) : catalogue && !catalogue.speech.online ? (
              <StatusPill tone="warn" label="Server stopped" />
            ) : null}
          </>
        }
        description={modelLanguageSummary(settings.localSttModel, currentModel?.languages)}
        control={
          catalogue?.speech.online ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                id="speech-model"
                aria-label="Speech model"
                className="select select-compact"
                value={selected}
                disabled={Boolean(busy) || running}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelected(id); setMessage(''); setPendingSelection(''); setPendingSetupRevision(null);
                  if (catalogue?.speech.models?.some((item) => item.id === id && item.downloaded && item.runtime_ready !== false) && !(['bodhan-flex', 'bark-pro'].includes(id) && setup?.connectedPreset === 'whisper-cpu')) {
                    onSettingsChange({ localSttModel: id });
                  }
                }}
              >
                {catalogue.speech.models?.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} · {m.downloaded ? 'Downloaded' : 'Download'}</option>
                ))}
              </select>
              {(!model?.downloaded || needsRuntime) && (
                <button type="button" className="btn btn-primary btn-sm" disabled={Boolean(busy) || running || setup?.state === 'running'} onClick={() => void act()}>
                  <Download size={14} /><span>{needsRuntime ? 'Set up' : 'Download'}</span>
                </button>
              )}
              {(model?.downloaded || selected.startsWith('hf:')) && (
                <button type="button" className="btn btn-danger btn-sm" aria-label={selected.startsWith('hf:') ? 'Delete and remove model' : 'Delete model files'} disabled={Boolean(busy) || running} onClick={() => void deleteModel(selected)}>
                  {busy === 'delete' ? <Loader2 size={14} className="pill-spinner" /> : <Trash2 size={14} />}
                </button>
              )}
            </div>
          ) : catalogue ? (
            <button type="button" className="btn btn-primary btn-sm" disabled={startingServer || running} onClick={() => void startServer()}>
              {startingServer ? <Loader2 size={14} className="pill-spinner" /> : <RefreshCw size={14} />}
              <span>{startingServer ? 'Starting…' : 'Start server'}</span>
            </button>
          ) : (
            <span className="muted">Checking…</span>
          )
        }
      >
        {catalogue?.speech.online && model?.downloaded && (
          <p className="muted">
            {((model.bytes || 0) / 1024 / 1024).toFixed(0)} MB on disk
            {catalogue.speech.runtime?.device ? ` · ${catalogue.speech.runtime.device.toUpperCase()} (${catalogue.speech.runtime.compute_type})` : ''}
          </p>
        )}
        {!!selectedLanguages?.length && settings.dictationLanguage !== 'auto' && !modelHasDocumentedLanguage({ id: selected, languages: selectedLanguages }, settings.dictationLanguage) && (
          <div className="v2-alert v2-alert-warn" role="alert">This model does not document support for {languageName(settings.dictationLanguage)}.</div>
        )}
        {selected === 'bodhan-flex' && !model?.downloaded && (
          <input id="model-hf-token" type="password" className="input" value={accessToken} onChange={(event) => setAccessToken(event.target.value)} autoComplete="off" placeholder="Hugging Face read token (required for Bodhan Flex)" />
        )}
        {speechJobs.filter((job) => job.status !== 'ready').map((job) => (
          <div key={job.id} className={job.status === 'failed' ? 'v2-alert v2-alert-danger' : 'muted'} role="status">{modelName(job.model)}: {job.error || job.status}</div>
        ))}
        {setup && ['running', 'failed', 'cancelled'].includes(setup.state) && (
          <SetupProgress status={setup} onCancel={() => void (window as any).api.cancelLocalSetup().then(() => refresh()).catch((err: Error) => setError(err.message))} />
        )}
        {error && <div className="v2-alert v2-alert-danger" role="alert">{error}</div>}
        {message && <div className="v2-alert v2-alert-ok" role="status">{message}</div>}
      </SettingRow>

      {catalogue?.speech.online && (
        <details className="v2-disclosure">
          <summary>
            <div>
              Import custom Hugging Face model
              <span className="v2-disclosure-meta">Add Whisper or Parakeet checkpoints from Hugging Face</span>
            </div>
            <ChevronDown size={16} className="v2-chevron" />
          </summary>
          <div className="v2-disclosure-body">
            <div className="inline-save-row">
              <input id="huggingface-model-url" className="input" type="text" value={modelUrl} onChange={(event) => setModelUrl(event.target.value)} placeholder="https://huggingface.co/owner/speech-model" spellCheck={false} />
              <button type="button" className="btn btn-primary btn-sm" disabled={Boolean(busy) || running || !modelUrl.trim()} onClick={() => void importModel()}>
                {busy === 'import' ? <Loader2 size={14} className="pill-spinner" /> : <Download size={14} />}
                <span>Import</span>
              </button>
            </div>
            <input id="huggingface-model-token" className="input" type="password" value={importToken} onChange={(event) => setImportToken(event.target.value)} autoComplete="off" spellCheck={false} placeholder="Hugging Face token (optional, for private or gated models)" />
            {catalogue.speech.cache_directory && <p className="setup-path">Model folder: {catalogue.speech.cache_directory}</p>}
          </div>
        </details>
      )}
    </SettingGroup>
  );
}
