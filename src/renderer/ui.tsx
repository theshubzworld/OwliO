import React from 'react';
import { formatShortcut } from '../shared/shortcuts';

export function SettingGroup({
  title,
  hint,
  action,
  children,
  className = '',
}: {
  title?: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`v2-group ${className}`.trim()}>
      {(title || action) && (
        <div className="v2-group-header">
          {title && <h2 className="v2-group-title">{title}</h2>}
          {action}
        </div>
      )}
      <div className="v2-panel">{children}</div>
      {hint && <p className="v2-group-hint">{hint}</p>}
    </section>
  );
}

export function SettingRow({
  title,
  description,
  control,
  children,
  htmlFor,
  className = '',
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  control?: React.ReactNode;
  children?: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={`v2-row ${className}`.trim()}>
      <div className="v2-row-main">
        <div className="v2-row-text">
          {htmlFor ? (
            <label className="v2-row-title" htmlFor={htmlFor}>
              {title}
            </label>
          ) : (
            <div className="v2-row-title">{title}</div>
          )}
          {description && <div className="v2-row-desc">{description}</div>}
        </div>
        {control && <div className="v2-row-control">{control}</div>}
      </div>
      {children && <div className="v2-row-extra">{children}</div>}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  size = 'md',
}: {
  options: { value: T; label: string; icon?: React.ReactNode; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={`v2-segmented v2-segmented-${size}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || opt.disabled}
            className={`v2-seg-btn${active ? ' active' : ''}`}
            onClick={() => {
              if (!active) onChange(opt.value);
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  id,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <input
      id={id}
      type="checkbox"
      role="switch"
      className="v2-switch"
      aria-label={ariaLabel}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

export function KeycapCombo({ shortcut, size = 'md' }: { shortcut: string; size?: 'sm' | 'md' }) {
  const formatted = formatShortcut(shortcut || 'Ctrl+Alt');
  const parts = formatted
    .split(/\s*\+\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <span className={`v2-keycaps v2-keycaps-${size}`}>
      {parts.map((part, idx) => (
        <React.Fragment key={`${part}-${idx}`}>
          {idx > 0 && <span className="v2-keycap-plus">+</span>}
          <kbd className="v2-keycap">{part}</kbd>
        </React.Fragment>
      ))}
    </span>
  );
}

export function StatusPill({
  tone = 'muted',
  label,
  pulse = false,
  onClick,
}: {
  tone?: 'ready' | 'warn' | 'accent' | 'muted' | 'danger';
  label: string;
  pulse?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className={`v2-dot${pulse ? ' pulse' : ''}`} aria-hidden="true" />
      <span>{label}</span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`v2-status-pill v2-pill-${tone} interactive`} onClick={onClick}>
        {content}
      </button>
    );
  }
  return <span className={`v2-status-pill v2-pill-${tone}`}>{content}</span>;
}
