import React, { useEffect, useRef, useState } from 'react';
import { Check, Keyboard, Radio } from 'lucide-react';
import { formatShortcut, normalizeShortcut } from '../shared/shortcuts';
import { KeycapCombo, SegmentedControl, SettingGroup, SettingRow } from './ui';

type Props = {
  shortcut: string;
  mode: 'push_to_talk' | 'toggle';
  onShortcutChange: (shortcut: string) => void;
  onModeChange: (mode: 'push_to_talk' | 'toggle') => void;
};

export function ShortcutSettings({ shortcut, mode, onShortcutChange, onModeChange }: Props) {
  const [activity, setActivity] = useState<'capture' | 'test' | null>(null);
  const [feedback, setFeedback] = useState('');
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  const onChangeRef = useRef(onShortcutChange);
  useEffect(() => { onChangeRef.current = onShortcutChange; }, [onShortcutChange]);
  useEffect(() => { setVerified(false); setFeedback(''); setError(''); }, [shortcut, mode]);

  useEffect(() => {
    const api = (window as any).api;
    const cleanup = api.onShortcutFeedback((message: any) => {
      switch (message.name) {
        case 'shortcut_candidate':
          setFeedback(message.shortcut ? formatShortcut(message.shortcut) : 'Press your shortcut…');
          break;
        case 'shortcut_captured':
          onChangeRef.current(message.shortcut);
          setActivity(null);
          setFeedback('');
          setError('');
          break;
        case 'shortcut_test_progress':
          setFeedback(message.message);
          break;
        case 'shortcut_tested':
          setActivity(null);
          setVerified(true);
          setFeedback(message.mode === 'toggle' ? 'Verified: both presses detected.' : 'Verified: press and release detected.');
          break;
        case 'shortcut_cancelled':
          setActivity(null);
          setFeedback('');
          if (message.message !== 'Cancelled') setError(message.message);
          break;
      }
    });
    return () => {
      cleanup();
      void api.cancelShortcut().catch(() => {});
    };
  }, []);

  const start = async (type: 'capture' | 'test') => {
    setError('');
    setVerified(false);
    setActivity(type);
    setFeedback(
      type === 'capture'
        ? 'Press your shortcut, then release. Esc cancels.'
        : mode === 'toggle'
          ? 'Press your shortcut twice. Esc cancels.'
          : 'Hold your shortcut, then release. Esc cancels.'
    );
    try {
      if (type === 'capture') await (window as any).api.beginShortcutCapture();
      else await (window as any).api.beginShortcutTest(normalizeShortcut(shortcut), mode);
    } catch (failure) {
      setActivity(null);
      setFeedback('');
      setError(failure instanceof Error ? failure.message : 'Could not start shortcut verification.');
    }
  };

  return (
    <SettingGroup title="Dictation shortcut" className="shortcut-card">
      <SettingRow
        title="Trigger key"
        description="Global hotkey to start speaking from any Windows app."
        control={
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <KeycapCombo shortcut={shortcut} />
            <input
              id="dictation-shortcut"
              className="sr-only"
              value={shortcut}
              onChange={(e) => onShortcutChange(e.target.value)}
              aria-label="Dictation shortcut"
            />
            {activity ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  void (window as any).api.cancelShortcut().catch((failure: Error) => {
                    setActivity(null);
                    setError(failure.message);
                  })
                }
              >
                Cancel
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void start('capture')}>
                  <Keyboard size={14} />
                  <span>Change</span>
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void start('test')}>
                  {verified ? <Check size={14} /> : <Radio size={14} />}
                  <span>Test</span>
                </button>
              </>
            )}
          </div>
        }
      >
        <div className="chip-row" aria-label="Suggested shortcuts">
          {['Ctrl+Alt', 'Ctrl+Win', 'Ctrl+Shift+Space', 'F8', 'RALT'].map((value) => {
            let isActive = false;
            try { isActive = normalizeShortcut(shortcut) === normalizeShortcut(value); } catch { isActive = false; }
            return (
              <button
                key={value}
                type="button"
                className={`v2-chip${isActive ? ' active' : ''}`}
                disabled={activity !== null}
                onClick={() => onShortcutChange(value)}
              >
                {formatShortcut(value)}
              </button>
            );
          })}
        </div>
        {(feedback || error) && (
          <div
            className={error ? 'v2-alert v2-alert-danger' : verified ? 'v2-alert v2-alert-ok' : 'muted'}
            role={error ? 'alert' : 'status'}
          >
            {error || feedback}
          </div>
        )}
      </SettingRow>

      <SettingRow
        title="Activation mode"
        description={mode === 'toggle' ? 'Press once to start speaking, press again to finish.' : 'Hold while speaking and release to transcribe.'}
        control={
          <SegmentedControl
            ariaLabel="How the shortcut works"
            value={mode}
            disabled={activity !== null}
            onChange={onModeChange}
            options={[
              { value: 'push_to_talk', label: 'Hold to speak' },
              { value: 'toggle', label: 'Press to toggle' },
            ]}
          />
        }
      />
    </SettingGroup>
  );
}
