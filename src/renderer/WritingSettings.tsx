import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { AppSettings } from '../main/store';
import { usesHindiConversion } from '../shared/speechLanguages';
import { LocalModels } from './LocalModels';
import { WritingMemory } from './WritingMemory';
import { SegmentedControl, SettingGroup, SettingRow, ToggleSwitch } from './ui';

const tones: { id: AppSettings['writingStyle']; title: string; description: string; example: string }[] = [
  { id: 'auto', title: 'Natural', description: 'Keep your own voice and wording.', example: 'Hey Rahul, please send the report before tomorrow’s meeting.' },
  { id: 'professional', title: 'Professional', description: 'Polished phrasing and complete punctuation.', example: 'Hi Rahul, please send the report before tomorrow’s meeting.' },
  { id: 'casual', title: 'Casual', description: 'Relaxed, conversational phrasing.', example: 'Hey Rahul, send the report before tomorrow’s meeting.' },
  { id: 'code', title: 'Technical', description: 'Preserves identifiers and symbols in editors.', example: 'Pass userId to fetchUserProfile, then check the response.' },
];

export function WritingSettings({
  settings,
  onChange,
  onSaveSecret,
  secretDirty,
  saving,
}: {
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>, immediate?: boolean) => void;
  onSaveSecret?: (keys: (keyof AppSettings)[]) => void;
  secretDirty?: (key: keyof AppSettings) => boolean;
  saving?: boolean;
}) {
  const writer = (settings.writingProvider || 'off') as 'off' | 'gemini' | 'local';
  const [localReady, setLocalReady] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    setLocalReady(false);
    const check = async () => {
      try {
        const data = await (window as any).api.getLocalModels();
        if (alive) {
          setLocalReady(
            data.formatting.online &&
              data.formatting.models?.some(
                (model: { name: string }) =>
                  model.name === settings.localLlmModel || model.name === settings.localLlmModel + ':latest'
              )
          );
        }
      } catch {
        if (alive) setLocalReady(false);
      }
      if (alive) timer = setTimeout(check, 3000);
    };
    if (writer === 'local') void check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [writer, settings.localLlmModel, settings.localLlmUrl]);

  const geminiKeyDirty = Boolean(secretDirty?.('geminiApiKey'));
  const ready = writer === 'gemini' ? Boolean(settings.geminiApiKey.trim()) && !geminiKeyDirty : writer === 'local' && localReady;
  const gemini = settings.formattingProvider !== 'basic' && writer === 'gemini' && ready;
  const hindiActive = usesHindiConversion(settings.dictationLanguage);

  const chooseWriter = (writingProvider: 'off' | 'gemini' | 'local') =>
    onChange({ writingProvider, formattingProvider: 'basic', instructModeEnabled: false }, true);

  return (
    <>
      <SettingGroup title="Writing AI">
        <SettingRow
          title="AI provider"
          description="Gemini powers AI cleanup, voice rewrites, and meeting summaries. Ollama runs locally."
          control={
            <SegmentedControl<'off' | 'gemini' | 'local'>
              ariaLabel="Writing AI provider"
              value={writer}
              onChange={chooseWriter}
              options={[
                { value: 'off', label: 'Off' },
                { value: 'gemini', label: 'Gemini' },
                { value: 'local', label: 'Ollama' },
              ]}
            />
          }
        >
          {(writer === 'gemini' || settings.romanizationProvider === 'gemini') && (
            <div className="v2-field">
              <label className="v2-mini-label" htmlFor="gemini-api-key">Gemini Vertex API key</label>
              <div className="inline-save-row">
                <input
                  id="gemini-api-key"
                  aria-label="Gemini Vertex API key"
                  className="input"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Paste your Gemini Vertex API key…"
                  value={settings.geminiApiKey}
                  onChange={(event) => onChange({ geminiApiKey: event.target.value }, false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && onSaveSecret) onSaveSecret(['geminiApiKey']);
                  }}
                />
                {onSaveSecret && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving || !geminiKeyDirty}
                    onClick={() => onSaveSecret(['geminiApiKey'])}
                  >
                    Save key
                  </button>
                )}
              </div>
              {geminiKeyDirty && settings.geminiApiKey.trim() && (
                <p className="muted" style={{ fontSize: 'var(--text-xs)' }}>Click Save key to enable Gemini AI cleanup and voice rewrites.</p>
              )}
            </div>
          )}

          {writer === 'local' && (
            <>
              <div className="v2-field">
                <label className="v2-mini-label" htmlFor="local-llm-url">Ollama server address</label>
                <div className="inline-save-row">
                  <input
                    id="local-llm-url"
                    aria-label="Ollama server address"
                    className="input"
                    value={settings.localLlmUrl}
                    onChange={(event) => onChange({ localLlmUrl: event.target.value }, false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && onSaveSecret) onSaveSecret(['localLlmUrl']);
                    }}
                  />
                  {onSaveSecret && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={saving || (secretDirty ? !secretDirty('localLlmUrl') : false)}
                      onClick={() => onSaveSecret(['localLlmUrl'])}
                    >
                      Save URL
                    </button>
                  )}
                </div>
              </div>
              <LocalModels section="formatting" settings={settings} onSettingsChange={(patch) => onChange(patch, true)} />
            </>
          )}
        </SettingRow>

        <SettingRow
          title="Text cleanup"
          description={settings.formattingProvider === 'basic' ? 'Offline capitalization and punctuation.' : 'Polishes wording in your chosen tone while keeping meaning.'}
          control={
            <SegmentedControl<'basic' | 'ai'>
              ariaLabel="Text cleanup"
              value={settings.formattingProvider === 'basic' ? 'basic' : 'ai'}
              onChange={(val) => onChange({ formattingProvider: val }, true)}
              options={[
                { value: 'basic', label: 'Basic' },
                { value: 'ai', label: 'Gemini AI', disabled: writer !== 'gemini' || !ready },
              ]}
            />
          }
        />

        <SettingRow
          title="Voice rewrites"
          description="Select any text and speak a command like “make this shorter.”"
          control={
            <ToggleSwitch
              ariaLabel="Rewrite text with voice commands"
              checked={settings.instructModeEnabled}
              disabled={!ready && !settings.instructModeEnabled}
              onChange={(checked) => onChange({ instructModeEnabled: checked }, true)}
            />
          }
        />

        {hindiActive && (
          <SettingRow
            title="Hindi output script"
            description="Choose whether Hindi words paste in original script or Roman letters."
            control={
              <SegmentedControl<'off' | 'gemini'>
                ariaLabel="How Hindi words are written"
                value={settings.romanizationProvider === 'gemini' ? 'gemini' : 'off'}
                onChange={(val) => onChange({ romanizationProvider: val }, true)}
                options={[
                  { value: 'off', label: 'Original script' },
                  { value: 'gemini', label: 'English letters' },
                ]}
              />
            }
          />
        )}
      </SettingGroup>

      {/* Uniform 2x2 Tone Gallery */}
      <section className="v2-group" aria-labelledby="tone-heading">
        <div className="v2-group-header">
          <h2 id="tone-heading" className="v2-group-title">Writing tone</h2>
          {!gemini && <span className="muted" style={{ fontSize: 'var(--text-xs)' }}>Connect Gemini above for full wording rewrites</span>}
        </div>
        <div className="tone-grid" role="group" aria-label="Writing tone">
          {tones.map((tone) => {
            const selected = settings.writingStyle === tone.id;
            return (
              <button
                type="button"
                key={tone.id}
                data-style={tone.id}
                aria-pressed={selected}
                className={`tone-tile${selected ? ' selected' : ''}`}
                onClick={() => onChange({ writingStyle: tone.id }, true)}
              >
                <span className="tone-tile-head">
                  <span>{tone.title}</span>
                  {selected && <Check size={16} className="tone-tile-check" aria-hidden="true" />}
                </span>
                <span className="tone-tile-desc">{tone.description}</span>
                <span className="tone-tile-example">{tone.example}</span>
              </button>
            );
          })}
        </div>
      </section>

      <SettingGroup title="Punctuation & learning">
        <SettingRow
          title="Organize lists & steps"
          description="Automatically format spoken lists into bullets or numbered steps."
          control={
            <ToggleSwitch
              id="gemini-structured-formatting"
              ariaLabel="Automatically organize lists and steps"
              checked={settings.geminiStructuredFormatting !== false}
              disabled={!gemini}
              onChange={(checked) => onChange({ geminiStructuredFormatting: checked }, true)}
            />
          }
        />
        <SettingRow
          title="Match surrounding text"
          description="Adjust spacing and capitalization using text next to your cursor."
          control={
            <ToggleSwitch
              id="context-aware-punctuation"
              ariaLabel="Match surrounding text"
              checked={settings.contextAwarePunctuation !== false}
              onChange={(checked) => onChange({ contextAwarePunctuation: checked }, true)}
            />
          }
        />
        <SettingRow
          title="Sentence endings"
          description="Controls trailing periods in short chats and messages."
          control={
            <SegmentedControl<'auto' | 'full' | 'minimal'>
              size="sm"
              ariaLabel="Sentence endings"
              value={(settings.punctuationMode || 'auto') as 'auto' | 'full' | 'minimal'}
              disabled={settings.contextAwarePunctuation === false}
              onChange={(val) => onChange({ punctuationMode: val }, true)}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'full', label: 'Standard' },
                { value: 'minimal', label: 'Minimal' },
              ]}
            />
          }
        />
        <SettingRow
          title="Learn spellings from edits"
          description="Detects recurring fixes you type after pasting and suggests them in Dictionary."
          control={
            <ToggleSwitch
              ariaLabel="Learn spellings from my edits"
              checked={settings.autoLearnCorrections !== false}
              onChange={(checked) => onChange({ autoLearnCorrections: checked }, true)}
            />
          }
        />
      </SettingGroup>

      <WritingMemory view="preferences" />
    </>
  );
}
