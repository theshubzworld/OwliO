import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { SPEECH_LANGUAGES, languageName } from '../shared/speechLanguages';
import type { LearnedWord, WritingPreference } from '../main/store';
import { SettingGroup, ToggleSwitch } from './ui';

type Memory = { preferences: WritingPreference[]; vocabulary: LearnedWord[] };

export function WritingMemory({ view }: { view: 'preferences' | 'vocabulary' }) {
  const [memory, setMemory] = useState<Memory>({ preferences: [], vocabulary: [] });
  const [rule, setRule] = useState('');
  const [app, setApp] = useState('all');
  const [language, setLanguage] = useState('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const api = (window as any).api;

  useEffect(() => {
    let disposed = false;
    const refresh = () => api.getWritingMemory().then((value: Memory) => { if (!disposed) setMemory(value); }).catch(() => {});
    void refresh();
    const cleanup = api.onWritingMemoryUpdated(refresh);
    return () => { disposed = true; cleanup(); };
  }, []);

  const run = async (action: () => Promise<Memory>) => {
    setBusy(true);
    setError('');
    try {
      setMemory(await action());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save writing memory.');
    } finally {
      setBusy(false);
    }
  };

  const changePreference = (id: string, remove: boolean) =>
    run(async () => {
      const current: Memory = await api.getWritingMemory();
      const preferences = remove
        ? current.preferences.filter((item) => item.id !== id)
        : current.preferences.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item));
      return api.setWritingPreferences(preferences);
    });

  const items = view === 'preferences' ? memory.preferences : memory.vocabulary;

  if (view === 'vocabulary' && items.length === 0) {
    return null;
  }

  return (
    <SettingGroup
      title={view === 'preferences' ? 'Custom writing rules' : 'Learned spellings'}
      hint={
        view === 'preferences'
          ? 'Applied automatically when Gemini or OpenAI cleanup is active.'
          : 'Accepted spellings automatically fix future dictations.'
      }
      className="writing-memory"
    >
      {view === 'preferences' && (
        <form
          className="memory-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || !rule.trim()) return;
            if (app !== 'all' && !app.trim()) {
              setError('Enter an app name.');
              return;
            }
            void run(async () => {
              const current: Memory = await api.getWritingMemory();
              const result = await api.setWritingPreferences([
                ...current.preferences,
                { id: crypto.randomUUID(), text: rule.trim(), app: app.trim() || 'all', language, enabled: true },
              ]);
              setRule('');
              return result;
            });
          }}
        >
          <input
            className="input"
            aria-label="Writing rule"
            maxLength={300}
            value={rule}
            onChange={(event) => setRule(event.target.value)}
            placeholder="Add a rule (e.g. Avoid em dashes, Keep Slack replies brief…)"
            required
          />
          <div className="memory-scopes">
            <select
              className="select"
              aria-label="Rule app scope"
              value={app === 'all' ? 'all' : 'specific'}
              onChange={(event) => setApp(event.target.value === 'all' ? 'all' : '')}
            >
              <option value="all">All apps</option>
              <option value="specific">Specific app…</option>
            </select>
            {app !== 'all' && (
              <input
                className="input"
                aria-label="Rule app name"
                maxLength={100}
                value={app}
                onChange={(event) => setApp(event.target.value)}
                placeholder="Process name (e.g. slack, notepad)"
                required
              />
            )}
            <select
              className="select"
              aria-label="Rule spoken language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="all">All languages</option>
              {SPEECH_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary" disabled={busy || !rule.trim()}>
              <Plus size={15} />
              <span>Add rule</span>
            </button>
          </div>
        </form>
      )}

      {items.map((item) => (
        <div className="memory-row" key={item.id}>
          <div style={{ minWidth: 0, flex: 1 }}>
            {'text' in item ? (
              <>
                <div className="v2-row-title">{item.text}</div>
                <div className="v2-row-desc">
                  {item.app === 'all' ? 'Every app' : item.app} · {item.language === 'all' ? 'All languages' : languageName(item.language)}
                </div>
              </>
            ) : (
              <>
                <div className="v2-row-title">
                  <span>{item.word}</span>
                  <span className="v2-chip" style={{ pointerEvents: 'none', minHeight: '22px', fontSize: '11px' }}>
                    {item.status === 'learned' ? 'Learned' : 'Review'}
                  </span>
                </div>
                <div className="v2-row-desc">Corrected from “{item.observedSource}”</div>
              </>
            )}
          </div>
          <div className="memory-actions">
            {'text' in item && (
              <ToggleSwitch
                checked={item.enabled}
                disabled={busy}
                ariaLabel={`Toggle rule ${item.text}`}
                onChange={() => void changePreference(item.id, false)}
              />
            )}
            {'status' in item && item.status === 'pending' && (
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void run(() => api.reviewLearnedWord(item.id, 'accept'))}>
                <Check size={14} />
                <span>Accept</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busy}
              aria-label={`${'text' in item ? 'Delete rule' : 'Forget spelling'} ${'text' in item ? item.text : item.word}`}
              onClick={() => void ('text' in item ? changePreference(item.id, true) : run(() => api.reviewLearnedWord(item.id, 'forget')))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}

      {view === 'preferences' && items.length === 0 && (
        <div className="v2-row">
          <p className="muted">No writing rules yet. Add a rule above to guide AI formatting.</p>
        </div>
      )}
      {error && (
        <div className="v2-row">
          <div className="v2-alert v2-alert-danger" role="alert">{error}</div>
        </div>
      )}
    </SettingGroup>
  );
}
