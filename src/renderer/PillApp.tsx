import React, { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { CircleDot, ChevronUp, X } from 'lucide-react';
import { formatShortcut } from '../shared/shortcuts';
import { AudioRecorder } from './audioRecorder';
import { BarAvatar } from './BarAvatar';
import { normalizeBarDesign, type BarDesign } from '../shared/barDesigns';

export const PillApp: React.FC = () => {
  const [state, setState] = useState<'idle' | 'starting' | 'listening' | 'processing' | 'pasted' | 'error'>('idle');
  const [targetApp, setTargetApp] = useState<string>('');
  const [transcription, setTranscription] = useState<string>('');
  const [volume, setVolume] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isInstruct, setIsInstruct] = useState<boolean>(false);
  const [hotkey, setHotkey] = useState('F8');
  const [microphoneLabel, setMicrophoneLabel] = useState('');
  const [barDesign, setBarDesign] = useState<BarDesign>('owl');

  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [tooltip, setTooltip] = useState('');
  const collapseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
  });
  const suppressClickRef = useRef(false);

  const recorderRef = useRef<AudioRecorder | null>(null);
  const timerRef = useRef<any>(null);
  const timeoutRef = useRef<any>(null);
  const sessionRef = useRef<number | null>(null);
  const [mode, setMode] = useState('push_to_talk');
  const [meetingNotesEnabled, setMeetingNotesEnabled] = useState(false);

  useEffect(() => {
    const cleanup = (window as any).api.onPillHover((hit: boolean) => {
      if (collapseRef.current) clearTimeout(collapseRef.current);
      collapseRef.current = null;
      setHovered(hit);
      if (hit) setExpanded(true);
      else {
        setTooltip('');
        // Keep the native window large enough for the closing animation to finish.
        const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
        collapseRef.current = setTimeout(() => { setExpanded(false); collapseRef.current = null; }, delay);
      }
    });
    return () => { cleanup(); if (collapseRef.current) clearTimeout(collapseRef.current); };
  }, []);

  useLayoutEffect(() => {
    (window as any).api.setPillLayout(expanded, state !== 'idle');
    const update = () => {
      const element = document.querySelector('.pill-rest, .pill-controls');
      if (!element) return;
      const { x, y, width, height } = element.getBoundingClientRect();
      (window as any).api.setPillHitArea({ x, y, width, height });
    };
    update();
    const frame = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', update); };
  }, [expanded, state, meetingNotesEnabled]);

  useEffect(() => {
    const api = (window as any).api;
    let disposed = false;
    let requestedState = 'idle';
    let recordingSessionId: number | null = null;
    let microphoneDeviceId = '';
    let micNoiseSuppression = true;
    let micAutoGainControl = true;
    let micEchoCancellation = true;
    let microphoneRevision = 0;
    let appearanceRevision = 0;
    let meetingNotesRevision = 0;
    const recorder = new AudioRecorder();
    recorderRef.current = recorder;
    void recorder.prepare().catch(() => {}); // Start retries if background preparation fails.
    const settingsReady = api.getSettings().then((settings: any) => {
      if (!disposed) {
        setHotkey(settings.hotkey); setMode(settings.mode);
        if (!appearanceRevision) setBarDesign(normalizeBarDesign(settings.barDesign));
        if (!meetingNotesRevision) setMeetingNotesEnabled(Boolean(settings.meetingNotesEnabled));
        if (!microphoneRevision) {
          microphoneDeviceId = settings.microphoneDeviceId || '';
          micNoiseSuppression = settings.micNoiseSuppression !== false;
          micAutoGainControl = settings.micAutoGainControl !== false;
          micEchoCancellation = settings.micEchoCancellation !== false;
        }
      }
    }).catch(() => {});
    let revision = -1;
    const applyState = async (msg: any, snapshot = false) => {
      snapshot = snapshot || msg.snapshot === true;
      if (disposed || (typeof msg.revision === 'number' && msg.revision <= revision)) return;
      if (typeof msg.revision === 'number') revision = msg.revision;
      if (msg.hotkey) setHotkey(msg.hotkey);
      if (msg.mode) setMode(msg.mode);
      if (typeof msg.barDesign === 'string') { setBarDesign(normalizeBarDesign(msg.barDesign)); appearanceRevision++; }
      if (typeof msg.meetingNotesEnabled === 'boolean') { setMeetingNotesEnabled(msg.meetingNotesEnabled); meetingNotesRevision++; }
      if (typeof msg.microphoneDeviceId === 'string') { microphoneDeviceId = msg.microphoneDeviceId; microphoneRevision++; }
      if (typeof msg.micNoiseSuppression === 'boolean') { micNoiseSuppression = msg.micNoiseSuppression; microphoneRevision++; }
      if (typeof msg.micAutoGainControl === 'boolean') { micAutoGainControl = msg.micAutoGainControl; microphoneRevision++; }
      if (typeof msg.micEchoCancellation === 'boolean') { micEchoCancellation = msg.micEchoCancellation; microphoneRevision++; }
      if (!msg.state) return;
      if (!snapshot && msg.state !== 'listening' && msg.sessionId !== undefined && msg.sessionId !== sessionRef.current) return;
      if (snapshot && msg.state === 'processing') sessionRef.current = msg.sessionId;
      clearTimeout(timeoutRef.current);
      clearInterval(timerRef.current);
      requestedState = msg.state;
      setState(msg.state === 'listening' ? 'starting' : msg.state);
      setTargetApp(msg.targetApp || '');
      setTranscription(msg.transcription || '');
      setErrorMessage(msg.errorMessage || '');
      setIsInstruct(Boolean(msg.isInstruct));

      if (msg.state === 'listening') {
        sessionRef.current = msg.sessionId;
        const sessionId = msg.sessionId;
        recordingSessionId = sessionId;
        setMicrophoneLabel('');
        recorder.onVolumeChange = (vol) => {
          if (!disposed && sessionRef.current === sessionId) setVolume(vol);
        };
        recorder.onMicrophoneChange = label => { if (!disposed && sessionRef.current === sessionId) setMicrophoneLabel(label); };
        recorder.onInputEnded = () => {
          if (!disposed && sessionRef.current === sessionId) api.recordingFailed({ sessionId, errorMessage: 'Microphone disconnected during recording. Retry dictation to use the current microphone.' });
        };
        recorder.onDurationLimit = () => {
          if (!disposed && sessionRef.current === sessionId && requestedState === 'listening') api.toggleDictation();
        };
        setDuration(0);
        void (async () => {
          try {
            await settingsReady;
            if (disposed || sessionRef.current !== sessionId || requestedState !== 'listening') return;
            await recorder.start({
              deviceId: microphoneDeviceId,
              noiseSuppression: micNoiseSuppression,
              autoGainControl: micAutoGainControl,
              echoCancellation: micEchoCancellation,
            });
            if (disposed || sessionRef.current !== sessionId || requestedState !== 'listening') return;
            setState('listening');
            timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
          } catch (error: any) {
            if (!disposed && sessionRef.current === sessionId && requestedState === 'listening') {
              api.recordingFailed({ sessionId, errorMessage: 'Microphone: ' + (error.message || 'Cannot start recording') });
            }
          }
        })();
      } else if (msg.state === 'processing') {
        const sessionId = msg.sessionId;
        // A restored processing snapshot belongs to audio already submitted by the old renderer.
        if (recordingSessionId !== sessionId) return;
        recordingSessionId = null;
        try {
          // Release cancels pending mic acquisition immediately; it must not start late.
          const result = await recorder.stop();
          if (disposed || sessionRef.current !== sessionId) return;
          if (!result?.buffer.byteLength || result.isTooShort) {
            api.recordingFailed({ sessionId, errorMessage: 'No audio captured. Wait for Listening before speaking, then hold the key while you speak.' });
          } else {
            api.submitRecordedAudio({ buffer: result.buffer, sessionId, durationSeconds: result.durationSeconds });
          }
        } catch (error: any) {
          if (!disposed && sessionRef.current === sessionId) api.recordingFailed({ sessionId, errorMessage: 'Microphone: ' + (error.message || 'Cannot finish recording') });
        }
      } else {
        recordingSessionId = null;
        sessionRef.current = null;
        void recorderRef.current?.stop().catch(() => {});
        setVolume(0);
        if (msg.state === 'pasted' || msg.state === 'error') timeoutRef.current = setTimeout(() => setState('idle'), msg.state === 'error' ? 6000 : 2500);
      }
    };
    const cleanup = api.onPillStateChange((message: any) => { void applyState(message); });
    void api.getPillState().then((message: any) => applyState(message, true)).catch(() => {});
    return () => {
      disposed = true;
      cleanup();
      sessionRef.current = null;
      clearInterval(timerRef.current);
      clearTimeout(timeoutRef.current);
      void recorder.dispose().catch(() => {});
    };
  }, []);

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (state === 'error') { (window as any).api.openDashboard('dictation'); return; }
    if (state !== 'processing') (window as any).api.toggleDictation();
  };

  const handleDragPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.pill-meeting, .pill-settings, .pill-cancel')) return;
    const captureEl = containerRef.current || event.currentTarget;
    const pointerId = event.pointerId;
    try { captureEl.setPointerCapture?.(pointerId); } catch {}
    dragStateRef.current = { active: true, moved: false, startX: event.screenX, startY: event.screenY };
    const onMove = (moveEvent: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active || ds.moved) return;
      if (Math.hypot(moveEvent.screenX - ds.startX, moveEvent.screenY - ds.startY) < 4) return;
      ds.moved = true;
      suppressClickRef.current = true;
      setDragging(true);
      setTooltip('');
      (window as any).api.startPillDrag?.();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
      captureEl.removeEventListener('lostpointercapture', onUp);
      try { if (captureEl.hasPointerCapture?.(pointerId)) captureEl.releasePointerCapture(pointerId); } catch {}
      const ds = dragStateRef.current;
      if (!ds.active) return;
      ds.active = false;
      if (ds.moved) {
        setDragging(false);
        (window as any).api.endPillDrag?.();
        setTimeout(() => { suppressClickRef.current = false; }, 120);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    captureEl.addEventListener('lostpointercapture', onUp);
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    (window as any).api.showPillContextMenu?.();
  };

  const getBarHeight = (multiplier: number) => {
    const minH = 4;
    const maxH = 22;
    const h = minH + volume * (maxH - minH) * multiplier;
    return `${Math.min(maxH, Math.max(minH, h))}px`;
  };

  const shortcutLabel = formatShortcut(hotkey);
  const busy = state === 'starting' || state === 'listening' || state === 'processing';
  const dictateTip = state === 'starting' ? 'Starting microphone…' : state === 'listening' ? `Stop dictation${microphoneLabel ? ' · ' + microphoneLabel : ''}` : `Dictate · ${shortcutLabel}`;
  const statusTip = state === 'error' ? errorMessage : state === 'pasted' ? transcription : state === 'processing' ? 'Transcribing and formatting…' : dictateTip;

  return (
    <div ref={containerRef} className={`pill-container${dragging ? ' dragging' : ''}`} data-bar-design={barDesign} onContextMenu={handleContextMenu}>
      {hovered && !dragging && (tooltip || statusTip) && <div className="pill-tooltip" role="tooltip">{tooltip || statusTip}</div>}
      {state === 'idle' && !expanded ? (
        <button className="pill-rest" data-pill-hit aria-label={`Dictate ${shortcutLabel}`}
          title={`${mode === 'toggle' ? 'Press' : 'Hold'} ${shortcutLabel} · Click to dictate · Drag to move · Right-click for options`}
          onPointerDown={handleDragPointerDown}
          onClick={handleClick}><BarAvatar design={barDesign} /></button>
      ) : (
        <div className={`pill-controls ${state}${state === 'idle' && !hovered ? ' closing' : ''}`} data-pill-hit onPointerDown={handleDragPointerDown} onClick={state === 'listening' || state === 'starting' ? handleClick : undefined}>
          <button className={`pill-mic ${state}`} data-pill-hit onClick={(event) => { event.stopPropagation(); handleClick(); }}
            disabled={state === 'processing'} aria-label={state === 'error' ? 'View dictation failure' : state === 'listening' || state === 'starting' ? 'Stop dictation' : 'Start dictation'}
            onMouseEnter={() => setTooltip(statusTip)} title={statusTip}>
            <BarAvatar design={barDesign} state={state} awake={hovered} volume={volume} />
          </button>
          {state === 'listening' ? (
            <div className="pill-live" aria-live="polite">
              <div className="waveform-bars">{[0.6, 1.1, 1.4, 0.9, 0.5].map((scale, index) => <span key={index} className="wave-bar" style={{ height: getBarHeight(scale) }} />)}</div>
              <span aria-label={`Listening, ${duration} seconds`}>{duration}s</span>
            </div>
          ) : state !== 'idle' ? (
            <span className="pill-status" aria-live="polite">{state === 'starting' ? 'Starting…' : state === 'processing' ? 'Working…' : state === 'pasted' ? isInstruct ? 'Rewritten' : 'Inserted' : /microphone|audio|speech/i.test(errorMessage) ? 'Check mic' : 'Not inserted'}</span>
          ) : (
            <>
              {meetingNotesEnabled && (
                <button className="pill-meeting" data-pill-hit aria-label="Meeting notes" title="Meeting notes"
                  onMouseEnter={() => setTooltip('Meeting notes')} onClick={() => (window as any).api.openDashboard('notetaker')}>
                  <CircleDot size={18} />
                </button>
              )}
              <button className="pill-settings" data-pill-hit aria-label="Open shortcut settings" title="Shortcut settings"
                onMouseEnter={() => setTooltip('Shortcuts & settings')} onClick={() => (window as any).api.openDashboard('settings')}>
                <ChevronUp size={14} />
              </button>
            </>
          )}
          {busy && <span className="sr-only">Dictating into {targetApp || 'selected window'}</span>}
          {state === 'processing' && <button className="pill-cancel" data-pill-hit aria-label="Cancel dictation processing" title="Cancel processing" onMouseEnter={() => setTooltip('Cancel processing')} onMouseLeave={() => setTooltip('')} onClick={() => (window as any).api.cancelDictation()}><X size={15}/></button>}
        </div>
      )}
    </div>
  );
};
