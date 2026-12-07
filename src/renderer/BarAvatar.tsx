import React, { useEffect, useId, useState } from 'react';
import { isCompactBarDesign, normalizeBarDesign, type BarDesign, type BarState } from '../shared/barDesigns';
import { OwlAvatar } from './OwlAvatar';

type Props = { design?: BarDesign; state?: BarState; awake?: boolean; volume?: number };

// Presentation only: every design fits the floating bar and uses the same controls.
export function BarAvatar({ design = 'owl', state = 'idle', awake = false, volume = 0 }: Props) {
  const gradient = useId();
  const selected = normalizeBarDesign(design);
  const isCompact = isCompactBarDesign(selected);
  const [phase, setPhase] = useState(0);

  // Only tick a lightweight animation phase while a Minimal audio bar is actively listening/processing.
  useEffect(() => {
    if (!isCompact || (state !== 'listening' && state !== 'processing')) return;
    const timer = setInterval(() => setPhase((p) => (p + 1) % 600), 110);
    return () => clearInterval(timer);
  }, [isCompact, state]);

  const level = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
  const v = state === 'listening' ? level : 0.12;
  const resting = state === 'idle' && !awake;
  const idle = state === 'idle';
  const listening = state === 'listening';
  const processing = state === 'processing' || state === 'starting';
  const pasted = state === 'pasted';
  const errored = state === 'error';
  const accent = errored ? '#E49883' : pasted ? '#99CDAE' : '#7CAFA7';

  if (selected === 'owl') return <OwlAvatar state={state} awake={awake} />;

  // =========================================================================
  // MINIMAL AUDIO INDICATOR BARS (48x32 native capsule viewBox)
  // =========================================================================
  if (isCompact) {
    const t = phase * 0.55;
    const renderFlowContent = () => {
      if (selected === 'sound_capsule') {
        const hShell = resting ? 14 : 24;
        const yShell = (32 - hShell) / 2;
        const scales = [0.42, 0.82, 1.0, 0.78, 0.42];
        return (
          <>
            <rect x="4" y={yShell} width="40" height={hShell} rx={hShell / 2} fill="#181624" stroke={errored ? 'rgba(246,184,132,0.55)' : listening ? 'rgba(167,139,250,0.48)' : 'rgba(255,255,255,0.2)'} strokeWidth="1.1" />
            {pasted ? (
              <path d="M19 16.5l3.2 3.2 6.8-7" fill="none" stroke="#6EE7B7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5.2m0 3.2v.1" stroke="#F6B884" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              scales.map((s, i) => {
                const wave = listening ? Math.max(0.2, s * (0.45 + level * 0.75 + 0.25 * Math.sin(t * 1.4 + i * 1.1))) : 0;
                const bh = resting ? 2.6 : processing ? 3.5 : listening ? Math.min(15, 3 + wave * 12) : 4 + s * 4;
                const col = listening ? '#F5F3FF' : '#A1A1AA';
                return (
                  <rect
                    key={i}
                    className={`flow-bar${processing ? ` flow-shimmer-${i + 1}` : ''}`}
                    x={12.5 + i * 5.2}
                    y={16 - bh / 2}
                    width="2.6"
                    height={bh}
                    rx="1.3"
                    fill={col}
                  />
                );
              })
            )}
          </>
        );
      }

      if (selected === 'sonic_dots') {
        const hShell = resting ? 16 : 24;
        const yShell = (32 - hShell) / 2;
        return (
          <>
            <rect x="4" y={yShell} width="40" height={hShell} rx={hShell / 2} fill="#14141B" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.2)'} strokeWidth="1.1" />
            {pasted ? (
              <path d="M19 16.5l3.2 3.2 6.8-7" fill="none" stroke="#6EE7B7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5.2m0 3.2v.1" stroke="#F6B884" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              [0, 1, 2, 3, 4].map((i) => {
                const dy = listening ? Math.sin(t * 1.35 + i * 0.95) * (2.5 + level * 4.5) : 0;
                const r = resting ? 1.5 : listening ? 1.8 + level * 0.5 : 1.7;
                const col = listening ? '#F8FAFC' : '#9CA3AF';
                return (
                  <circle
                    key={i}
                    className={`flow-dot${processing ? ` flow-shimmer-${i + 1}` : ''}`}
                    cx={12 + i * 6}
                    cy={16 + dy}
                    r={r}
                    fill={col}
                  />
                );
              })
            )}
          </>
        );
      }

      if (selected === 'liquid_wave') {
        const hShell = resting ? 16 : 24;
        const yShell = (32 - hShell) / 2;
        const amp = listening ? 2.5 + level * 6.5 : processing ? 2.2 : resting ? 0.35 : 1.4;
        const pts: string[] = [];
        for (let i = 0; i <= 14; i++) {
          const x = 10 + (i / 14) * 28;
          const env = Math.sin((i / 14) * Math.PI);
          const y = 16 + Math.sin(t * 1.4 + i * 0.7) * amp * env;
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
        const col = listening ? '#E2E8F0' : processing ? '#C4B5FD' : '#71717A';
        return (
          <>
            <rect x="4" y={yShell} width="40" height={hShell} rx={hShell / 2} fill="#111118" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.2)'} strokeWidth="1.1" />
            {pasted ? (
              <path d="M19 16.5l3.2 3.2 6.8-7" fill="none" stroke="#6EE7B7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5.2m0 3.2v.1" stroke="#F6B884" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              <polyline points={pts.join(' ')} fill="none" stroke={col} strokeWidth={listening ? 2 : 1.6} strokeLinecap="round" strokeLinejoin="round" />
            )}
          </>
        );
      }

      if (selected === 'prism_spectrum') {
        const hShell = resting ? 16 : 24;
        const yShell = (32 - hShell) / 2;
        const colors = ['#A78BFA', '#818CF8', '#60A5FA', '#38BDF8', '#60A5FA', '#818CF8', '#A78BFA'];
        const scales = [0.35, 0.65, 0.9, 1.0, 0.88, 0.62, 0.35];
        return (
          <>
            <rect x="4" y={yShell} width="40" height={hShell} rx={hShell / 2} fill="#12121B" stroke={errored ? 'rgba(246,184,132,0.55)' : listening ? 'rgba(129,140,248,0.55)' : 'rgba(255,255,255,0.18)'} strokeWidth="1.1" />
            {pasted ? (
              <path d="M19 16.5l3.2 3.2 6.8-7" fill="none" stroke="#6EE7B7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5.2m0 3.2v.1" stroke="#F6B884" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              scales.map((s, i) => {
                const wave = listening ? Math.max(0.18, s * (0.4 + level * 0.8 + 0.25 * Math.cos(t * 1.5 + i * 0.8))) : 0;
                const bh = resting ? 3 : processing ? 4 : listening ? Math.min(15, 3 + wave * 12) : 4 + s * 5;
                return (
                  <rect
                    key={i}
                    className={`flow-bar${processing ? ` flow-shimmer-${(i % 5) + 1}` : ''}`}
                    x={10.8 + i * 4.1}
                    y={16 - bh / 2}
                    width="2.1"
                    height={bh}
                    rx="1.05"
                    fill={resting ? '#71717A' : colors[i]}
                  />
                );
              })
            )}
          </>
        );
      }

      if (selected === 'pulse_core') {
        const r = resting ? 9.5 : 13;
        const col = pasted ? '#34D399' : errored ? '#F6B884' : listening ? '#FFFFFF' : processing ? '#C4B5FD' : '#94A3B8';
        return (
          <>
            <circle cx="24" cy="16" r={r} fill="#14141C" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.22)'} strokeWidth="1.1" />
            {listening && <circle cx="24" cy="16" r={6.5 + level * 4.5} fill="none" stroke="#FFFFFF" strokeWidth="1.2" opacity={0.2 + level * 0.45} />}
            {processing ? (
              <path className="flow-orbit-arc" d="M24 8a8 8 0 0 1 8 8" fill="none" stroke="#C4B5FD" strokeWidth="2" strokeLinecap="round" />
            ) : pasted ? (
              <path d="M20 16.3l2.6 2.6 5.4-5.6" fill="none" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5m0 3v.1" stroke="#F6B884" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <circle className={resting ? 'flow-breathe' : ''} cx="24" cy="16" r={resting ? 3.2 : 3.6 + level * 2.4} fill={col} />
            )}
          </>
        );
      }

      if (selected === 'stealth_bar') {
        const hShell = resting ? 8 : 22;
        const yShell = (32 - hShell) / 2;
        const wShell = resting ? 34 : 40;
        const xShell = (48 - wShell) / 2;
        return (
          <>
            <rect x={xShell} y={yShell} width={wShell} height={hShell} rx={hShell / 2} fill="#14141A" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.22)'} strokeWidth="1" />
            {resting ? (
              <rect x="19" y="15" width="10" height="2" rx="1" fill="#A1A1AA" opacity="0.75" />
            ) : pasted ? (
              <path d="M19.5 16.4l3 3 6-6.2" fill="none" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5m0 3v.1" stroke="#F6B884" strokeWidth="2" strokeLinecap="round" />
            ) : processing ? (
              <>
                <circle className="flow-shimmer-1" cx="18" cy="16" r="1.6" fill="#E4E4E7" />
                <circle className="flow-shimmer-2" cx="24" cy="16" r="1.6" fill="#E4E4E7" />
                <circle className="flow-shimmer-3" cx="30" cy="16" r="1.6" fill="#E4E4E7" />
              </>
            ) : (
              [0.65, 1.0, 0.65].map((s, i) => {
                const bh = listening ? Math.min(13, 3 + (0.35 + level * 0.75 + 0.2 * Math.sin(t * 1.4 + i)) * 9 * s) : 4 + s * 4;
                return <rect key={i} className="flow-bar" x={18.5 + i * 4.5} y={16 - bh / 2} width="2.2" height={bh} rx="1.1" fill="#FAFAFA" />;
              })
            )}
          </>
        );
      }

      if (selected === 'studio_vu') {
        const hShell = resting ? 16 : 24;
        const yShell = (32 - hShell) / 2;
        const segColors = ['#4ADE80', '#4ADE80', '#4ADE80', '#FACC15', '#FB923C', '#F87171'];
        const activeCount = resting ? 1 : processing ? ((Math.floor(phase / 2) % 6) + 1) : listening ? Math.max(1, Math.min(6, Math.round(level * 6.5))) : 2;
        return (
          <>
            <rect x="4" y={yShell} width="40" height={hShell} rx="7" fill="#14141A" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.2)'} strokeWidth="1.1" />
            {pasted ? (
              <path d="M19 16.5l3.2 3.2 6.8-7" fill="none" stroke="#4ADE80" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            ) : errored ? (
              <path d="M24 11.5v5.2m0 3.2v.1" stroke="#F6B884" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              segColors.map((col, i) => {
                const lit = i < activeCount;
                return <rect key={i} x={10.5 + i * 4.6} y="11.5" width="3" height="9" rx="1" fill={lit ? col : '#2A2A36'} opacity={resting && lit ? 0.45 : 1} />;
              })
            )}
          </>
        );
      }

      // halo_orbit
      const haloCol = pasted ? '#34D399' : errored ? '#F6B884' : listening ? '#38BDF8' : processing ? '#A78BFA' : '#94A3B8';
      return (
        <>
          <circle cx="24" cy="16" r="12.5" fill="#13131B" stroke={errored ? 'rgba(246,184,132,0.55)' : 'rgba(255,255,255,0.18)'} strokeWidth="1.1" />
          <circle cx="24" cy="16" r={resting ? 6 : 6.5 + level * 3.5} fill="none" stroke={haloCol} strokeWidth="1.8" opacity={resting ? 0.45 : 0.85} />
          {processing && <path className="flow-orbit-arc" d="M24 7.5a8.5 8.5 0 0 1 8.5 8.5" fill="none" stroke="#E9D5FF" strokeWidth="2.2" strokeLinecap="round" />}
          {pasted ? (
            <path d="M20.2 16.3l2.6 2.6 5.2-5.4" fill="none" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          ) : errored ? (
            <path d="M24 11.8v4.8m0 2.8v.1" stroke="#F6B884" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <circle cx="24" cy="16" r={resting ? 2.2 : 2.4 + level * 1.4} fill={haloCol} />
          )}
        </>
      );
    };

    return (
      <svg
        className={`bar-avatar is-flow design-${selected} ${state}${awake ? ' awake' : ''}`}
        viewBox="0 0 48 32"
        aria-hidden="true"
        focusable="false"
        style={{ '--voice': level } as React.CSSProperties}
      >
        {renderFlowContent()}
      </svg>
    );
  }

  // =========================================================================
  // CHARACTER & LISTENING ICON COMPANIONS (40x40 viewBox)
  // =========================================================================
  const eyes = (left: number, right: number, y: number, color = '#493947') =>
    resting ? (
      <path d={`M${left - 2} ${y}q2 2 4 0m${right - left - 4} 0q2 2 4 0`} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    ) : pasted ? (
      <path d={`M${left - 2} ${y + 0.5}q2 -2 4 0m${right - left - 4} 0q2 -2 4 0`} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    ) : (
      <g className="companion-eyes">
        <circle cx={left} cy={y} r="1.9" fill={color} />
        <circle cx={right} cy={y} r="1.9" fill={color} />
      </g>
    );

  return (
    <svg
      className={`bar-avatar design-${selected} ${state}${awake ? ' awake' : ''}`}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      style={{ '--voice': level } as React.CSSProperties}
    >
      {/* Existing Companions */}
      {selected === 'cat' && (
        <>
          <ellipse cx="20" cy="36" rx="13" ry="1.3" fill="#5C3E3C" opacity=".14" />
          <g className="cat-body">
            <ellipse cx="21" cy="27" rx="14" ry="8.5" fill="#D5B297" stroke="#745A50" strokeWidth="1.2" />
            <path d="M29 24c9 0 9 10 0 10H19" fill="none" stroke="#AB8070" strokeWidth="4.5" strokeLinecap="round" />
            <path className="cat-ears" d="m8 19-1-9 8 5h7l7-5-1 10" fill="#D5B297" stroke="#745A50" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="m10 15-1-3 4 3m11 0 3-3-1 4" fill="#E5A8A4" />
            <ellipse cx="18" cy="22" rx="12" ry="9" fill="#E8CBB0" stroke="#745A50" strokeWidth="1.2" />
            {eyes(13, 23, 21)}
            <path d="m16.5 24 1.5 1.6 1.5-1.6" fill="#B3777D" />
            <path className="cat-whiskers" d="m6 23 5 1m-5 2 5-1m14-1 5-1m-5 2 5 1" stroke="#947161" strokeWidth="1" strokeLinecap="round" />
            <path d="M16 27q2 1 4 0" fill="none" stroke="#947161" strokeWidth="1" strokeLinecap="round" />
          </g>
        </>
      )}

      {selected === 'cloud' && (
        <g className="cloud-body">
          <path d="M10 31C1 31 2 18 10 18c-1-10 13-13 17-4 10-2 14 16 3 17Z" fill="#E1EBF3" stroke="#8399AD" strokeWidth="1.3" />
          {eyes(15, 25, 23)}
          <path d="M18 27q2 2 4 0" fill="none" stroke="#72879B" strokeWidth="1.3" strokeLinecap="round" />
          <ellipse cx="11" cy="26" rx="2" ry="1" fill="#EDBFCC" />
          <ellipse cx="29" cy="26" rx="2" ry="1" fill="#EDBFCC" />
          {state === 'processing' && (
            <g className="cloud-dots" fill="#8399AD">
              <circle cx="15" cy="35" r="1" />
              <circle cx="20" cy="35" r="1" />
              <circle cx="25" cy="35" r="1" />
            </g>
          )}
        </g>
      )}

      {selected === 'robot' && (
        <>
          <path d="M20 9V5" stroke="#608F8B" strokeWidth="2" />
          <circle className="robot-light" cx="20" cy="4" r="2.3" fill="#E4B37C" />
          <rect x="3" y="18" width="4" height="10" rx="2" fill="#83B0A7" />
          <rect x="33" y="18" width="4" height="10" rx="2" fill="#83B0A7" />
          <rect x="6" y="10" width="28" height="25" rx="8" fill="#BBD9CD" stroke="#608F8B" strokeWidth="1.3" />
          <rect x="10" y="15" width="20" height="16" rx="5" fill="#EAF2E8" />
          {eyes(15, 25, 21)}
          <rect className="robot-mouth" x="16" y={26 - (listening ? level * 1.5 : 0)} width="8" height={listening ? 2 + level * 3 : 2} rx="1" fill="#608F8B" />
        </>
      )}

      {selected === 'waveform' && (
        <>
          <rect x="2" y="11" width="36" height="18" rx="9" fill="#294A47" stroke="#759C93" strokeWidth="1" />
          {[0.4, 0.75, 1, 0.7, 0.35].map((scale, index) => {
            const height = listening ? 4 + level * 12 * scale : resting ? 3 + scale * 2 : 4 + scale * 9;
            return (
              <rect
                className="mini-wave"
                key={index}
                x={10 + index * 4.5}
                y={20 - height / 2}
                width="2.5"
                height={height}
                rx="1.25"
                fill={listening ? '#B4DED1' : accent}
                style={{ animationDelay: `${index * 100}ms` }}
              />
            );
          })}
        </>
      )}

      {selected === 'pebble' && (
        <>
          <defs>
            <radialGradient id={gradient}>
              <stop offset="0%" stopColor="#F0E8FF" />
              <stop offset="55%" stopColor="#BCA8D6" />
              <stop offset="100%" stopColor="#725C94" />
            </radialGradient>
          </defs>
          <ellipse className="pebble-glow" cx="20" cy="22" rx={16 + level * 2} ry={10 + level * 2} fill="#C2ADDE" opacity={listening ? 0.2 + level * 0.5 : 0.16} />
          <ellipse className="pebble-body" cx="20" cy="22" rx="14" ry="8" fill={`url(#${gradient})`} stroke="#78608F" strokeWidth="1" />
          <path d="M12 19q6-4 13-1" fill="none" stroke="#FFF8FF" strokeWidth="1.3" strokeLinecap="round" opacity=".65" />
        </>
      )}

      {selected === 'firefly' && (
        <>
          <defs>
            <radialGradient id={gradient}>
              <stop offset="0%" stopColor="#F8D882" stopOpacity=".7" />
              <stop offset="100%" stopColor="#F8D882" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="firefly-glow" cx="20" cy="26" r="13" fill={`url(#${gradient})`} opacity={resting ? 0.3 : 0.7 + level * 0.3} />
          <g className="firefly-body">
            <g transform="rotate(-28 11 20)">
              <ellipse className="firefly-wing left" cx="11" cy="20" rx="7" ry="4" fill="#E2ECE0" stroke="#92AAA1" strokeWidth="1" />
            </g>
            <g transform="rotate(28 29 20)">
              <ellipse className="firefly-wing right" cx="29" cy="20" rx="7" ry="4" fill="#E2ECE0" stroke="#92AAA1" strokeWidth="1" />
            </g>
            <ellipse cx="20" cy="26" rx="6" ry="8" fill={resting ? '#C4AD70' : '#ECCD77'} stroke="#8A784D" strokeWidth="1.2" />
            <path d="M16 26h8m-7 4h6m-6-16-3-5m9 5 3-5" fill="none" stroke="#8A784D" strokeWidth="1" strokeLinecap="round" />
            <circle cx="20" cy="16" r="6" fill="#BACAC1" stroke="#748D81" strokeWidth="1.2" />
            {eyes(18, 22, 16)}
          </g>
        </>
      )}

      {/* New Listening-First Companions */}
      {selected === 'fennec' && (
        <>
          <ellipse cx="20" cy="36" rx="11" ry="1.3" fill="#7A5A3E" opacity=".15" />
          <path d="M5 9c-2 2.5-2 5.5 0 8M35 9c2 2.5 2 5.5 0 8" fill="none" stroke="#E0A56B" strokeWidth="1.4" strokeLinecap="round" opacity={listening ? 0.35 + level * 0.55 : 0} />
          <g className="ear-smooth" transform={`rotate(${(resting ? -26 : -4 - v * 10).toFixed(1)} 13 21)`}>
            <path d="M13 20 3 6c6 0 11 4 13 11Z" fill="#F0C795" stroke="#8C6239" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M12.2 18 6.2 9.5c3.5 0.5 6.5 3 7.5 7Z" fill="#F5B8B4" />
          </g>
          <g className="ear-smooth" transform={`rotate(${(resting ? 26 : 4 + v * 10).toFixed(1)} 27 21)`}>
            <path d="M27 20 37 6c-6 0-11 4-13 11Z" fill="#F0C795" stroke="#8C6239" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M27.8 18 33.8 9.5c-3.5 0.5-6.5 3-7.5 7Z" fill="#F5B8B4" />
          </g>
          <path d="M10 23c0-6 4.5-9.5 10-9.5s10 3.5 10 9.5c0 5.5-4.5 10.5-10 10.5S10 28.5 10 23Z" fill="#F5D5AC" stroke="#8C6239" strokeWidth="1.2" />
          <path d="M13 26c1.5 4.5 4 7 7 7s5.5-2.5 7-7c-2.5 0-4.5-1.2-7-1.2S15.5 26 13 26Z" fill="#FFF7EB" />
          {eyes(15.2, 24.8, 22.5, '#4F3622')}
          <path d="M18.4 26.2h3.2L20 28Z" fill="#4F3622" />
          <path d="M18 29.2q2 1.4 4 0" fill="none" stroke="#8C6239" strokeWidth="1.1" strokeLinecap="round" />
        </>
      )}

      {selected === 'studio_owl' && (
        <>
          <ellipse cx="20" cy="36.5" rx="11" ry="1.3" fill="#4A3B47" opacity=".18" />
          <path d="M8 21a12 12 0 0 1 24 0" fill="none" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M11 10.5a11 11 0 0 1 18 0" fill="none" stroke="#94A3B8" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
          <ellipse cx="20" cy="23.5" rx="11.5" ry="11.5" fill="#C9A88A" stroke="#6B5142" strokeWidth="1.2" />
          <ellipse cx="20" cy="28" rx="7" ry="6" fill="#F2E4D5" />
          <circle cx="15" cy="20.5" r="4.5" fill="#FFF8F0" stroke="#8A6C58" strokeWidth="1" />
          <circle cx="25" cy="20.5" r="4.5" fill="#FFF8F0" stroke="#8A6C58" strokeWidth="1" />
          {eyes(15, 25, 20.5, '#3F2D27')}
          <path d="M18.5 23.2h3L20 25.6Z" fill="#E89A4C" stroke="#8A5422" strokeWidth="0.8" strokeLinejoin="round" />
          <rect x="4.5" y="16.5" width="5.2" height="11" rx="2.6" fill="#2B3040" stroke="#64748B" strokeWidth="1.1" />
          <rect x="30.3" y="16.5" width="5.2" height="11" rx="2.6" fill="#2B3040" stroke="#64748B" strokeWidth="1.1" />
          <rect
            className="mini-wave"
            x="6"
            y={21.5 - v * 3}
            width="2.2"
            height={3 + v * 5}
            rx="1.1"
            fill={listening ? '#7DD3FC' : processing ? '#FBBF24' : pasted ? '#6EE7B7' : errored ? '#F6B884' : '#94A3B8'}
          />
          <rect
            className="mini-wave"
            x="31.8"
            y={21.5 - v * 3}
            width="2.2"
            height={3 + v * 5}
            rx="1.1"
            fill={listening ? '#7DD3FC' : processing ? '#FBBF24' : pasted ? '#6EE7B7' : errored ? '#F6B884' : '#94A3B8'}
          />
        </>
      )}

      {selected === 'bunny' && (
        <>
          <ellipse cx="20" cy="36.5" rx="11" ry="1.3" fill="#6E5A68" opacity=".15" />
          <g className="ear-smooth" transform={`rotate(${(resting ? -66 : -8 - v * 8).toFixed(1)} 14 19)`}>
            <ellipse cx="14" cy="11" rx="3.4" ry="8.5" fill="#F7F1F5" stroke="#8F7D8A" strokeWidth="1.2" />
            <ellipse cx="14" cy="11.5" rx="1.6" ry="5.5" fill="#F5C2D1" />
          </g>
          <g className="ear-smooth" transform={`rotate(${(resting ? 66 : 8 + v * 8).toFixed(1)} 26 19)`}>
            <ellipse cx="26" cy="11" rx="3.4" ry="8.5" fill="#F7F1F5" stroke="#8F7D8A" strokeWidth="1.2" />
            <ellipse cx="26" cy="11.5" rx="1.6" ry="5.5" fill="#F5C2D1" />
          </g>
          <ellipse cx="20" cy="25.5" rx="11.5" ry="9.5" fill="#FCF9FB" stroke="#8F7D8A" strokeWidth="1.2" />
          {eyes(15.5, 24.5, 24.5, '#4E3D4B')}
          <ellipse cx="12.5" cy="27" rx="1.8" ry="1" fill="#F4AFC4" opacity="0.75" />
          <ellipse cx="27.5" cy="27" rx="1.8" ry="1" fill="#F4AFC4" opacity="0.75" />
          <path d="M18.8 27h2.4L20 28.4Z" fill="#DF8CA6" />
          <path d="M18 29.5q2 1.4 4 0" fill="none" stroke="#8F7D8A" strokeWidth="1.1" strokeLinecap="round" />
        </>
      )}

      {selected === 'headphones' && (
        <>
          <path d="M8 22a12 12 0 0 1 24 0" fill="none" stroke="#6D5E8C" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M11 11.5a11 11 0 0 1 18 0" fill="none" stroke="#C4B5FD" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="4" y="18" width="7" height="14" rx="3.5" fill="#8B7BB5" stroke="#4D416B" strokeWidth="1.2" />
          <rect x="29" y="18" width="7" height="14" rx="3.5" fill="#8B7BB5" stroke="#4D416B" strokeWidth="1.2" />
          <rect x="9.5" y="19.5" width="2.4" height="11" rx="1.2" fill="#E9D5FF" />
          <rect x="28.1" y="19.5" width="2.4" height="11" rx="1.2" fill="#E9D5FF" />
          {[0.45, 0.95, 0.65].map((m, i) => {
            const h = resting ? 3.5 : listening ? 4 + level * 12 * m : 4 + m * 6;
            const fill = listening ? '#F472B6' : processing ? '#FBBF24' : pasted ? '#34D399' : errored ? '#F6B884' : '#94A3B8';
            return <rect key={i} className="mini-wave" x={15.5 + i * 3.8} y={25 - h / 2} width="2.2" height={h} rx="1.1" fill={fill} />;
          })}
        </>
      )}

      {selected === 'mic' && (
        <>
          {listening && (
            <>
              <path d="M9 11c-3 3.5-3 8.5 0 12M31 11c3 3.5 3 8.5 0 12" fill="none" stroke="#FB7185" strokeWidth="1.5" strokeLinecap="round" opacity={0.4 + level * 0.55} />
              <path d="M5.5 8.5c-4 5-4 12 0 17M34.5 8.5c4 5 4 12 0 17" fill="none" stroke="#FB7185" strokeWidth="1.2" strokeLinecap="round" opacity={level * 0.5} />
            </>
          )}
          <rect x="13.5" y="6.5" width="13" height="19" rx="6.5" fill="#323747" stroke="#94A3B8" strokeWidth="1.3" />
          <rect x="16" y="10" width="8" height="2" rx="1" fill={listening ? '#FB7185' : processing ? '#FBBF24' : pasted ? '#34D399' : '#94A3B8'} opacity={resting ? 0.4 : 0.95} />
          <rect x="16" y="14" width="8" height="2" rx="1" fill={listening ? '#FB7185' : processing ? '#FBBF24' : pasted ? '#34D399' : '#94A3B8'} opacity={resting ? 0.35 : 0.5 + v * 0.5} />
          <rect x="16" y="18" width="8" height="2" rx="1" fill={listening ? '#FB7185' : processing ? '#FBBF24' : pasted ? '#34D399' : '#94A3B8'} opacity={resting ? 0.3 : 0.9} />
          <path d="M10.5 19a9.5 9.5 0 0 0 19 0" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <path d="M20 28.5v5.5M14.5 34h11" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {selected === 'vinyl' && (
        <>
          <rect x="4" y="6" width="32" height="28" rx="6" fill="#E8DCC8" stroke="#8C7860" strokeWidth="1.2" />
          <g className={listening || processing ? 'vinyl-disc spinning' : 'vinyl-disc'}>
            <circle cx="17.5" cy="20" r="10.5" fill="#23222B" stroke="#474654" strokeWidth="1" />
            <circle cx="17.5" cy="20" r="7" fill="none" stroke="#3F3E4D" strokeWidth="0.9" />
            <circle cx="17.5" cy="20" r="4" fill="#E88B72" />
            <circle cx="17.5" cy="20" r="1.2" fill="#23222B" />
            <path d="M17.5 16.5v1.5" stroke="#FFF4E6" strokeWidth="1.2" strokeLinecap="round" />
          </g>
          <g className="ear-smooth" transform={`rotate(${resting ? -24 : 2} 31 11)`}>
            <circle cx="31" cy="11" r="2.2" fill="#8C7860" />
            <path d="M31 11 26 23l-2.2 1.8" fill="none" stroke="#695845" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <circle cx="31.5" cy="29.5" r="1.6" fill={listening ? '#EF4444' : pasted ? '#22C55E' : processing ? '#FBBF24' : '#94A3B8'} />
        </>
      )}

      {selected === 'radar' && (
        <>
          {!resting && (
            <>
              <path d="M23 11a7 7 0 0 1 6 6" fill="none" stroke={listening ? '#38BDF8' : processing ? '#C084FC' : '#94A3B8'} strokeWidth="1.8" strokeLinecap="round" opacity={0.45 + v * 0.55} />
              <path d="M24 6.5a11.5 11.5 0 0 1 9.5 9.5" fill="none" stroke={listening ? '#38BDF8' : processing ? '#C084FC' : '#94A3B8'} strokeWidth="1.5" strokeLinecap="round" opacity={v * 0.75} />
            </>
          )}
          <path d="M10 15c-2 8 4 15 13 13L10 15Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M10 15 23 28" stroke="#64748B" strokeWidth="1.3" />
          <path d="M17 21.5 23.5 15" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="24" cy="14.5" r="2.3" fill={listening ? '#38BDF8' : processing ? '#C084FC' : '#94A3B8'} stroke="#334155" strokeWidth="1" />
          <path d="M13 28.5 10 35h11l-3-6.5" fill="#94A3B8" stroke="#475569" strokeWidth="1.2" strokeLinejoin="round" />
        </>
      )}

      {selected === 'parrot' && (
        <>
          <ellipse cx="20" cy="36" rx="10" ry="1.3" fill="#42634F" opacity=".15" />
          <g className={listening ? 'parrot-body listening' : 'parrot-body'}>
            <g transform={`translate(0, ${resting ? 0 : (-v * 2).toFixed(1)})`}>
              <path d="M17 11c-1-4 2-6 4-5 1-3 4-3 4 0 2-1 3 1 2 4Z" fill="#FACC15" stroke="#A16207" strokeWidth="1" strokeLinejoin="round" />
            </g>
            <ellipse cx="20" cy="23" rx="11.5" ry="12" fill="#86EFAC" stroke="#3D7A56" strokeWidth="1.2" />
            <ellipse cx="20" cy="27.5" rx="7.5" ry="6.5" fill="#DCFCE7" />
            <circle cx="12.5" cy="22.5" r="2.6" fill="#FDA4AF" opacity="0.8" />
            <circle cx="27.5" cy="22.5" r="2.6" fill="#FDA4AF" opacity="0.8" />
            {eyes(15.2, 24.8, 19.5, '#1E3A2A')}
            <path d="M17.5 22.5c1.5-1 3.5-1 5 0L20 26Z" fill="#FB923C" stroke="#9A3412" strokeWidth="1" strokeLinejoin="round" />
          </g>
        </>
      )}

      {selected === 'shell' && (
        <>
          <circle cx="20" cy="21" r={13 + v * 4} fill="#FBCFE8" opacity={listening ? 0.25 + level * 0.45 : 0.08} />
          <g className={listening ? 'shell-body listening' : 'shell-body'}>
            <path d="M20 8c9 0 14 7 13 15s-7 11-13 11c-7 0-12-5-12-11 0-8 5-15 12-15Z" fill="#FDE4EC" stroke="#B06D87" strokeWidth="1.25" />
            <path d="M20 13c5.5 0 8.5 4.2 8 9-.5 4.2-4 6.5-8 6.5-4.5 0-7-3-7-6.5 0-3 2.5-5.2 5.2-5.2 2.5 0 4.2 1.8 4 4-.2 1.6-1.5 2.6-3 2.6" fill="none" stroke="#C97F9C" strokeWidth="1.5" strokeLinecap="round" />
            {listening && <circle cx="19.5" cy="20.5" r={1.4 + level * 1.4} fill="#EC4899" opacity="0.8" />}
          </g>
        </>
      )}

      {selected === 'ripple' && (
        <>
          {listening && <circle className="ripple-ring" cx="20" cy="20" r="14" fill="none" stroke="#38BDF8" strokeWidth="1.5" />}
          <circle cx="20" cy="20" r={11 + v * 4.5} fill="none" stroke={listening ? '#38BDF8' : processing ? '#C084FC' : pasted ? '#34D399' : '#94A3B8'} strokeWidth="1.4" opacity={resting ? 0.25 : 0.5} />
          <circle cx="20" cy="20" r={7.5 + v * 3} fill="none" stroke={listening ? '#38BDF8' : processing ? '#C084FC' : pasted ? '#34D399' : '#94A3B8'} strokeWidth="1.8" opacity={resting ? 0.45 : 0.8} />
          <circle cx="20" cy="20" r={4 + v * 1.6} fill={listening ? '#38BDF8' : processing ? '#C084FC' : pasted ? '#34D399' : '#94A3B8'} />
          {processing && <path className="flow-orbit-arc" d="M20 7a13 13 0 0 1 13 13" fill="none" stroke="#C084FC" strokeWidth="2.2" strokeLinecap="round" />}
        </>
      )}

      {!idle && (
        <g className="companion-status">
          <circle cx="33" cy="31" r="5.5" fill={listening ? '#EDA4A1' : pasted ? '#AED7BB' : '#F3D09A'} stroke="#59404E" strokeWidth="1" />
          {listening ? (
            <circle className="companion-record-dot" cx="33" cy="31" r="2" fill="#7C4053" />
          ) : processing ? (
            <path className="companion-thinking" d="M33 28a3 3 0 0 1 3 3" fill="none" stroke="#715048" strokeWidth="1.6" strokeLinecap="round" />
          ) : pasted ? (
            <path d="m30.5 31 1.7 1.7 3.6-3.6" fill="none" stroke="#3F6650" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M33 28.5v2.8m0 2v.1" stroke="#8D4D3E" strokeWidth="1.7" strokeLinecap="round" />
          )}
        </g>
      )}
    </svg>
  );
}
