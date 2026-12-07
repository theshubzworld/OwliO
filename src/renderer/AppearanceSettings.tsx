import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, Monitor, Moon, Sun } from 'lucide-react';
import { BAR_CATEGORIES, BAR_DESIGNS, normalizeBarDesign, type BarCategory, type BarDesign } from '../shared/barDesigns';
import {
  DEFAULT_FLOATING_BAR_POSITION,
  FLOATING_BAR_POSITIONS,
  getFloatingBarPositionMeta,
  normalizeFloatingBarPosition,
  type FloatingBarPosition,
  type FloatingBarVisibility,
} from '../shared/floatingBar';
import { BarAvatar } from './BarAvatar';
import { SegmentedControl, SettingGroup, SettingRow } from './ui';

type PreviewState = 'idle' | 'listening' | 'processing';

const BOOP_LINES: Record<BarDesign, string[]> = {
  owl: ['Hoot! Ready to type!', 'All ears!', 'Whoo-hoo!'],
  studio_owl: ['Headphones on! Ready!', 'Sound check — hoot!', 'Studio mode live!'],
  fennec: ['Ears wide open!', 'I heard that!', 'Crystal clear!'],
  bunny: ['Ears up & listening!', 'Hop to it!', 'Catching every word!'],
  parrot: ['Loud & clear!', 'Say the word!', 'Right back at you!'],
  cat: ['Purr~ listening!', 'Mrrp! Ready!', 'All ears~'],
  cloud: ['Floating by~', 'Soft & clear!', 'Breezy!'],
  robot: ['Beep boop!', 'Mic online!', 'Systems go!'],
  waveform: ['Loud & clear!', 'Audio crisp!', 'Synced!'],
  pebble: ['Glowing bright!', 'Warm & steady~', 'Zen mode!'],
  firefly: ['Sparkle!', 'Lit & ready!', 'Buzzing by~'],
  headphones: ['Tuned in!', 'Studio crisp!', 'Ready to record!'],
  mic: ['On air!', 'Testing 1-2-3!', 'Broadcast ready!'],
  vinyl: ['Needle dropped!', 'Spinning smooth~', 'Analog vibes!'],
  radar: ['Signal locked!', 'Picking up clear!', 'Locked on voice!'],
  shell: ['Listening close~', 'Ocean clear!', 'Soft & steady~'],
  ripple: ['Waves ready!', 'Voice synced!', 'Smooth signal!'],
  sound_capsule: ['Capsule ready.', 'Listening cleanly.', 'Quiet & sharp.'],
  sonic_dots: ['Dots synced.', 'Smooth cadence.', 'Ready to speak.'],
  liquid_wave: ['Fluid & ready.', 'Voice ribbon live.', 'Smooth signal.'],
  prism_spectrum: ['Spectrum live.', 'Tuned across bands.', 'Crisp levels.'],
  pulse_core: ['Lens active.', 'Focused on voice.', 'Standing by.'],
  stealth_bar: ['Stealth mode.', 'Quietly listening.', 'Zero clutter.'],
  studio_vu: ['Levels green.', 'Studio meter live.', 'Gain set.'],
  halo_orbit: ['Halo synced.', 'Ready on cue.', 'Clean & calm.'],
};

const SPARKLE_STARS = [
  { left: '19%', top: '16%', size: 11, delay: '0s', kind: 'sparkle', color: '#FDE68A' },
  { left: '33%', top: '12%', size: 8, delay: '1.4s', kind: 'sparkle', color: '#E9D5FF' },
  { left: '65%', top: '13%', size: 10, delay: '0.6s', kind: 'sparkle', color: '#FDE68A' },
  { left: '84%', top: '34%', size: 9, delay: '2.1s', kind: 'sparkle', color: '#C4B5FD' },
  { left: '14%', top: '42%', size: 7, delay: '1.9s', kind: 'sparkle', color: '#BAE6FD' },
  { left: '27%', top: '32%', size: 3, delay: '0.4s', kind: 'dot', color: '#E4DCFF' },
  { left: '43%', top: '18%', size: 2.5, delay: '2.4s', kind: 'dot', color: '#FDE68A' },
  { left: '57%', top: '10%', size: 3, delay: '1.1s', kind: 'dot', color: '#E4DCFF' },
  { left: '72%', top: '26%', size: 2.5, delay: '1.7s', kind: 'dot', color: '#FBCFE8' },
  { left: '91%', top: '20%', size: 3, delay: '2.8s', kind: 'dot', color: '#FDE68A' },
  { left: '7%', top: '26%', size: 2.5, delay: '0.9s', kind: 'dot', color: '#C4B5FD' },
  { left: '76%', top: '46%', size: 2.5, delay: '2.2s', kind: 'dot', color: '#E4DCFF' },
];

export function AppearanceSettings({
  design,
  onSaved,
  theme,
  onThemeChange,
  onShowBar,
  floatingBarVisibility = 'always',
  onVisibilityChange,
  floatingBarPosition = DEFAULT_FLOATING_BAR_POSITION,
  onPositionChange,
}: {
  design: BarDesign;
  onSaved: (design: BarDesign) => void;
  theme?: 'system' | 'light' | 'dark';
  onThemeChange?: (theme: 'system' | 'light' | 'dark') => void;
  onShowBar?: () => void;
  floatingBarVisibility?: FloatingBarVisibility;
  onVisibilityChange?: (visibility: FloatingBarVisibility) => void;
  floatingBarPosition?: FloatingBarPosition;
  onPositionChange?: (position: FloatingBarPosition) => void;
}) {
  const [hoverDesign, setHoverDesign] = useState<BarDesign | null>(null);
  const [activeCategory, setActiveCategory] = useState<'all' | BarCategory>('all');
  const [stageState, setStageState] = useState<PreviewState>('listening');
  const [liveVolume, setLiveVolume] = useState(0.55);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [boopText, setBoopText] = useState('');
  const [boopTick, setBoopTick] = useState(0);
  const boopCountRef = useRef(0);
  const boopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selected = normalizeBarDesign(design);
  const activeDesign = hoverDesign || selected;
  const activeInfo = BAR_DESIGNS.find((item) => item.id === activeDesign) || BAR_DESIGNS[0];
  const visibleDesigns = activeCategory === 'all'
    ? BAR_DESIGNS
    : BAR_DESIGNS.filter((item) => item.category === activeCategory);
  const selectedPosition = normalizeFloatingBarPosition(floatingBarPosition);
  const selectedPositionMeta = getFloatingBarPositionMeta(selectedPosition);

  useEffect(() => {
    if (stageState !== 'listening') {
      setLiveVolume(0.12);
      return;
    }
    let frame = 0;
    const timer = setInterval(() => {
      frame += 1;
      const wave =
        0.52 +
        0.26 * Math.sin(frame * 0.65) +
        0.16 * Math.sin(frame * 1.45 + 0.8);
      setLiveVolume(Math.max(0.2, Math.min(0.95, wave)));
    }, 140);
    return () => clearInterval(timer);
  }, [stageState]);

  useEffect(() => {
    return () => {
      if (boopTimerRef.current) clearTimeout(boopTimerRef.current);
    };
  }, []);

  const triggerBoop = (targetDesign: BarDesign, customText?: string) => {
    const lines = BOOP_LINES[targetDesign] || BOOP_LINES.owl;
    const text = customText ?? lines[boopCountRef.current % lines.length];
    boopCountRef.current += 1;
    setBoopText(text);
    setBoopTick((n) => n + 1);
    if (boopTimerRef.current) clearTimeout(boopTimerRef.current);
    boopTimerRef.current = setTimeout(() => setBoopText(''), 1700);
  };

  const choose = (next: BarDesign) => {
    if (next !== selected) {
      onSaved(next);
      triggerBoop(next);
    }
  };

  const handleStageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({ x: Math.max(-1, Math.min(1, nx)) * 6, y: Math.max(-1, Math.min(1, ny)) * 4 });
  };

  return (
    <>
      {/* Living Companion Diorama Stage Wrapper (allows top-edge peeking owlie!) */}
      <div className="appearance-stage-wrap">
        {/* Curious Owlio owl peeking over the top edge of the stage */}
        <div className="stage-roof-peeker" aria-hidden="true">
          <BarAvatar design="owl" state="idle" awake />
        </div>

        <div
          className={`appearance-stage stage-${stageState}`}
          aria-label="Floating bar live preview"
          onMouseMove={handleStageMove}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        >
          {/* Cozy Pastel Cosmos Sky Layer */}
          <div className="stage-sky" aria-hidden="true">
            {/* Soft shooting star streak (Dark mode) */}
            <span className="stage-shooting-star" />

            {/* Twinkling 4-point sparkles & star dots */}
            {SPARKLE_STARS.map((s, idx) =>
              s.kind === 'sparkle' ? (
                <svg
                  key={idx}
                  className="stage-sparkle"
                  viewBox="0 0 16 16"
                  style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay, color: s.color }}
                >
                  <path
                    d="M8 0.5C8.5 5 11 7.5 15.5 8C11 8.5 8.5 11 8 15.5C7.5 11 5 8.5 0.5 8C5 7.5 7.5 5 8 0.5Z"
                    fill="currentColor"
                  />
                </svg>
              ) : (
                <span
                  key={idx}
                  className="stage-star"
                  style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay, background: s.color }}
                />
              )
            )}

            {/* Cute Glowing Ringed Pastel Planet (upper-left) */}
            <svg className="stage-planet stage-planet-saturn" viewBox="0 0 64 44" fill="none">
              <defs>
                <radialGradient id="owlio-saturn-orb" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#DDD6FE" />
                  <stop offset="55%" stopColor="#A78BFA" />
                  <stop offset="100%" stopColor="#6D4AFF" />
                </radialGradient>
                <linearGradient id="owlio-saturn-ring" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#FEF3C7" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.4" />
                </linearGradient>
              </defs>
              <ellipse cx="32" cy="22" rx="26" ry="7.5" transform="rotate(-16 32 22)" stroke="url(#owlio-saturn-ring)" strokeWidth="2.6" opacity="0.5" />
              <circle cx="32" cy="22" r="12.5" fill="url(#owlio-saturn-orb)" />
              <ellipse cx="28" cy="17" rx="4" ry="2.2" transform="rotate(-24 28 17)" fill="#FFFFFF" opacity="0.35" />
              <path d="M9.5 29.2C16.2 31.8 25.4 31 35 28.2C44.5 25.4 52.6 20.6 55.6 15.8" stroke="url(#owlio-saturn-ring)" strokeWidth="2.8" strokeLinecap="round" />
            </svg>

            {/* Cute Warm Peach Mini-Planet (upper-right) */}
            <svg className="stage-planet stage-planet-peach" viewBox="0 0 32 32" fill="none">
              <defs>
                <radialGradient id="owlio-peach-orb" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="55%" stopColor="#FDBA74" />
                  <stop offset="100%" stopColor="#F472B6" />
                </radialGradient>
              </defs>
              <circle cx="16" cy="16" r="10" fill="url(#owlio-peach-orb)" />
              <circle cx="12.5" cy="12" r="2.6" fill="#FFFFFF" opacity="0.4" />
              <circle cx="19" cy="19.5" r="1.5" fill="#FB7185" opacity="0.35" />
            </svg>

            {/* Cute Crescent Moon (Dark) / Soft Morning Sun (Light) */}
            <svg className="stage-planet stage-celestial-moon" viewBox="0 0 28 28" fill="none">
              <path
                d="M19.8 16.9A8.5 8.5 0 0 1 11.1 8.2a8.5 8.5 0 1 0 8.7 8.7Z"
                fill="#FEF08A"
              />
            </svg>
            <svg className="stage-planet stage-celestial-sun" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="13" fill="#FDE68A" opacity="0.35" />
              <circle cx="18" cy="18" r="8.5" fill="#FBBF24" />
              <circle cx="15.5" cy="15.5" r="2.2" fill="#FEF9C3" opacity="0.65" />
            </svg>

            {/* Gentle Drifting Cloud & Firefly */}
            <div className="stage-actor stage-actor-cloud">
              <BarAvatar design="cloud" state="idle" awake={stageState === 'listening'} volume={0.35} />
            </div>
            <div className="stage-actor stage-actor-firefly">
              <BarAvatar design="firefly" state="idle" awake volume={liveVolume} />
            </div>
          </div>

          {/* Ambient Ground Actors: Side-peeking Owlie, Waddling Owlie, Sleepy corner Cat */}
          <div className="stage-horizon" aria-hidden="true">
            <div className="stage-actor stage-actor-side-peeker">
              <BarAvatar design="owl" state="idle" awake />
            </div>

            <div className="stage-actor stage-actor-walker">
              <div className="stage-walker-body">
                <BarAvatar design="owl" state="idle" awake />
              </div>
            </div>

            <div className={`stage-actor stage-actor-napper${stageState === 'listening' ? ' perked' : ''}`}>
              {stageState === 'idle' && (
                <span className="stage-zzz" aria-hidden="true">
                  <span>z</span>
                  <span>z</span>
                </span>
              )}
              <BarAvatar
                design="cat"
                state="idle"
                awake={stageState !== 'idle'}
                volume={liveVolume * 0.7}
              />
            </div>
          </div>

          {/* Center Interactive Floating Pill */}
          <div className="stage-center">
            {boopText && (
              <div key={boopTick} className="stage-bubble" role="status" aria-live="polite">
                {boopText}
              </div>
            )}
            <button
              type="button"
              className={`appearance-stage-pill${boopText ? ' booping' : ''}`}
              style={{ transform: `translate3d(${tilt.x.toFixed(1)}px, ${tilt.y.toFixed(1)}px, 0)` }}
              onClick={() => triggerBoop(activeDesign)}
              title="Click to say hi!"
            >
              {boopTick > 0 && <span key={boopTick} className="stage-boop-ring" aria-hidden="true" />}
              <BarAvatar
                design={activeDesign}
                state={stageState}
                awake={stageState !== 'idle' || Boolean(boopText)}
                volume={stageState === 'listening' ? liveVolume : 0.12}
              />
              <span className="appearance-stage-label">
                {activeInfo.name} · {stageState === 'idle' ? 'Resting' : stageState === 'listening' ? 'Listening…' : 'Polishing text…'}
              </span>
            </button>
          </div>

          {/* Stage State Switcher */}
          <div className="stage-controls">
            <SegmentedControl<PreviewState>
              size="sm"
              ariaLabel="Preview bar state"
              value={stageState}
              onChange={setStageState}
              options={[
                { value: 'idle', label: 'Idle' },
                { value: 'listening', label: 'Listening' },
                { value: 'processing', label: 'Processing' },
              ]}
            />
            <span className="stage-hint">Click the buddy to say hi</span>
          </div>
        </div>
      </div>

      {/* Uniform Companion Gallery */}
      <section className="v2-group appearance-settings" aria-labelledby="appearance-heading">
        <div className="v2-group-header appearance-gallery-header">
          <div>
            <h2 id="appearance-heading" className="v2-group-title">Floating bar companion</h2>
            <span className="muted" style={{ fontSize: 'var(--text-xs)' }}>Hover any companion to preview above</span>
          </div>
          <SegmentedControl<'all' | BarCategory>
            size="sm"
            ariaLabel="Filter companion category"
            value={activeCategory}
            onChange={setActiveCategory}
            options={BAR_CATEGORIES.map((cat) => ({
              value: cat.id,
              label: cat.id === 'all' ? `${cat.label} (${BAR_DESIGNS.length})` : cat.label,
            }))}
          />
        </div>
        <div className="appearance-gallery" role="group" aria-label="Bar design">
          {visibleDesigns.map((item) => {
            const isSelected = selected === item.id;
            const isHovered = hoverDesign === item.id;
            return (
              <label
                key={item.id}
                className={`appearance-tile${isSelected ? ' selected' : ''}`}
                onMouseEnter={() => setHoverDesign(item.id)}
                onMouseLeave={() => setHoverDesign(null)}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="bar-design"
                  value={item.id}
                  checked={isSelected}
                  onChange={() => choose(item.id)}
                  onFocus={() => setHoverDesign(item.id)}
                  onBlur={() => setHoverDesign(null)}
                />
                <span className="appearance-tile-preview">
                  <BarAvatar
                    design={item.id}
                    state={isHovered ? 'listening' : 'idle'}
                    awake={isHovered || isSelected}
                    volume={isHovered ? liveVolume : 0.35}
                  />
                </span>
                <span className="appearance-tile-title">
                  <span>{item.name}</span>
                  {isSelected && <Check size={15} aria-hidden="true" />}
                </span>
                <span className="appearance-tile-desc">{item.description}</span>
              </label>
            );
          })}
          {onShowBar && (
            <button type="button" className="appearance-tile appearance-tile-action" onClick={onShowBar}>
              <span className="appearance-tile-preview appearance-tile-preview-accent">
                <Mic size={24} />
              </span>
              <span className="appearance-tile-title">
                <span>Test live bar</span>
              </span>
              <span className="appearance-tile-desc">Bring the floating bar to your desktop now.</span>
            </button>
          )}
        </div>
      </section>

      {/* Floating Bar Visibility & Position */}
      {onVisibilityChange && (
        <SettingGroup title="Floating bar">
          <SettingRow
            title="Visibility"
            description={
              floatingBarVisibility === 'hidden'
                ? 'Hidden from your desktop. Use your keyboard shortcut to dictate invisibly.'
                : floatingBarVisibility === 'while_dictating'
                  ? 'Hidden while idle and appears automatically while dictating.'
                  : 'Always visible on your desktop. Right-click the companion anytime for quick options.'
            }
            control={
              <SegmentedControl<'always' | 'while_dictating' | 'hidden'>
                ariaLabel="Floating bar visibility"
                value={floatingBarVisibility}
                onChange={onVisibilityChange}
                options={[
                  { value: 'always', label: 'Always' },
                  { value: 'while_dictating', label: 'While dictating' },
                  { value: 'hidden', label: 'Hidden' },
                ]}
              />
            }
          />
          {onPositionChange && (
            <SettingRow
              title="Screen position"
              description={`Anchored at ${selectedPositionMeta.label}. Choose a fixed spot on your screen — or right-click the companion anytime.`}
              control={
                <div className="bar-position-picker" role="radiogroup" aria-label="Floating bar screen position">
                  <div className="bar-position-screen">
                    {FLOATING_BAR_POSITIONS.map((slot) => {
                      const active = selectedPosition === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={slot.label}
                          title={slot.label}
                          className={`bar-position-slot slot-${slot.align} slot-${slot.edge}${active ? ' active' : ''}`}
                          onClick={() => {
                            if (!active) onPositionChange(slot.id);
                          }}
                        >
                          <span className="bar-position-pill" aria-hidden="true" />
                        </button>
                      );
                    })}
                    <span className="bar-position-taskbar" aria-hidden="true" />
                  </div>
                </div>
              }
            />
          )}
        </SettingGroup>
      )}

      {/* Theme Selector */}
      {onThemeChange && (
        <SettingGroup title="Interface theme">
          <SettingRow
            title="Color mode"
            description="Follow Windows automatically or lock to Light or Obsidian Dark."
            control={
              <SegmentedControl<'system' | 'light' | 'dark'>
                ariaLabel="Interface theme"
                value={theme || 'system'}
                onChange={onThemeChange}
                options={[
                  { value: 'system', label: 'Auto', icon: <Monitor size={14} /> },
                  { value: 'light', label: 'Light', icon: <Sun size={14} /> },
                  { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
                ]}
              />
            }
          />
        </SettingGroup>
      )}
    </>
  );
}
