import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AppSettings } from '../main/store';
import type { LocalSetupStatus } from '../shared/localSetup';
import { LocalModels } from './LocalModels';
import { LocalSetupPanel } from './LocalSetup';
import { SettingGroup } from './ui';

export function LocalSpeechSettings({
  settings,
  currentModel,
  onChange,
  onConnected,
  onOpenWizard,
  serverUrlControl,
}: {
  settings: AppSettings;
  currentModel?: string;
  onChange: (patch: Partial<AppSettings>) => void;
  onConnected: (patch: Partial<AppSettings>) => void;
  onOpenWizard: () => void;
  serverUrlControl?: React.ReactNode;
}) {
  const [status, setStatus] = useState<LocalSetupStatus | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const accept = (next: LocalSetupStatus) => {
      if (alive) setStatus((previous) => ((previous?.revision || 0) > (next.revision || 0) ? previous : next));
    };
    const api = (window as any).api;
    const off = api.onLocalSetupStatus(accept);
    void api.getLocalSetup().then(accept).catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; off(); };
  }, []);

  if (error) return <div className="v2-alert v2-alert-danger" role="alert">{error}</div>;
  if (!status) return <p className="muted" role="status">Checking local speech…</p>;

  const setup = (
    <LocalSetupPanel
      hideProgress={status.runtimeConfigured}
      flat={status.runtimeConfigured}
      initialModel={settings.localSttModel}
      initialLanguage={settings.dictationLanguage}
      currentModel={currentModel}
      onConnected={onConnected}
      onOpenWizard={onOpenWizard}
    />
  );

  if (!status.runtimeConfigured) {
    return <SettingGroup title="Local speech installation"><div className="v2-row">{setup}</div></SettingGroup>;
  }

  return (
    <>
      <LocalModels section="speech" settings={settings} onSettingsChange={onChange} onModelReset={onConnected} />
      <SettingGroup title="Maintenance & storage">
        <details className="v2-disclosure">
          <summary>
            <div>
              Troubleshooting &amp; storage
              <span className="v2-disclosure-meta">Repair speech package, change download folder, or rerun guided setup</span>
            </div>
            <ChevronDown size={16} className="v2-chevron" />
          </summary>
          <div className="v2-disclosure-body">{setup}</div>
        </details>
        {serverUrlControl}
      </SettingGroup>
    </>
  );
}
