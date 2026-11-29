import React, { useEffect, useState } from 'react';
import type { HistoryItem } from '../main/store';

export const canCorrect = (item: HistoryItem) =>
  item.deliveryStatus === 'inserted' && !item.isInstruct && !item.isMeeting && item.formattedText.length <= 5000;

export function HistoryCorrection({
  item,
  open: controlled,
  onOpenChange,
}: {
  item: HistoryItem;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const open = controlled ?? own;
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwn(next));

  useEffect(() => {
    if (controlled) {
      setDraft(item.editedText || item.formattedText);
      setMessage('');
    }
  }, [controlled]);

  if (!canCorrect(item)) return null;
  if (controlled !== undefined && !open && !message) return null;

  return (
    <div className="history-correction">
      {!open ? (
        controlled === undefined && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setDraft(item.editedText || item.formattedText);
              setMessage('');
              setOpen(true);
            }}
          >
            Correct this dictation
          </button>
        )
      ) : (
        <form
          className="v2-subcard"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setMessage('');
            try {
              const result = await (window as any).api.correctDictation(item.id, draft);
              setMessage(
                result.added
                  ? `Saved correction and learned ${result.added} spelling${result.added === 1 ? '' : 's'}.`
                  : result.pending
                    ? `Saved correction. Review ${result.pending} spelling suggestion${result.pending === 1 ? '' : 's'} in Dictionary.`
                    : 'Saved correction.'
              );
              setOpen(false);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : 'Could not save the correction.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="v2-field">
            <label className="v2-mini-label" htmlFor={`correct-${item.id}`}>Corrected version</label>
            <textarea
              id={`correct-${item.id}`}
              className="input"
              maxLength={5000}
              rows={3}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              required
            />
          </div>
          <p className="muted" style={{ fontSize: 'var(--text-xs)' }}>
            Updates history and teaches spellings when learning is enabled. Does not edit text already pasted in another app.
          </p>
          <div className="memory-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !draft.trim()}>
              {busy ? 'Saving…' : 'Save correction'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {message && (
        <div className="v2-alert v2-alert-ok" role="status" style={{ marginTop: '6px' }}>
          {message}
        </div>
      )}
    </div>
  );
}
