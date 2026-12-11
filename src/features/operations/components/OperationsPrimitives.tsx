import type { CSSProperties, ReactNode } from 'react';

// Shared UI primitives used by the admin/feature pages.
// Recreated as a generic UI kit after the Operations page was removed.
// These are plain page/card/button helpers, not the Operations feature.

export const OPS = {
  text: '#e8eaf0',
  dim: '#9aa3b2',
  blue: '#00b8f5',
  green: '#00dc85',
  red: '#ff5c5c',
  purple: '#a78bfa',
  yellow: '#ffbe00',
  orange: '#ff9f43',
  border: 'rgba(255,255,255,0.14)',
  card: 'rgba(255,255,255,0.04)',
  bg: '#0b1220',
  muted: '#6b7280',
};

export const fieldStyle: CSSProperties = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: 8,
  padding: '8px 10px',
  fontSize: 12,
  color: OPS.text,
  width: '100%',
  outline: 'none',
  boxSizing: 'border-box',
};

type OpsPageProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  style?: CSSProperties;
};

export function OpsPage({ title, subtitle, actions, children, style }: OpsPageProps) {
  return (
    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12, ...style }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, color: OPS.text }}>{title}</h1>
          {subtitle ? <div style={{ fontSize: 12, color: OPS.dim, marginTop: 4 }}>{subtitle}</div> : null}
        </div>
        {actions ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

type OpsCardProps = {
  children?: ReactNode;
  style?: CSSProperties;
};

export function OpsCard({ children, style }: OpsCardProps) {
  return (
    <div style={{ background: OPS.card, border: `1px solid ${OPS.border}`, borderRadius: 12, padding: 12, ...style }}>
      {children}
    </div>
  );
}

type OpsButtonTone = 'dim' | 'green' | 'red' | 'purple' | 'blue' | 'yellow';

type OpsButtonProps = {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: OpsButtonTone;
  style?: CSSProperties;
  type?: 'button' | 'submit' | 'reset';
};

function toneStyle(tone: OpsButtonTone | undefined, disabled: boolean | undefined): CSSProperties {
  const base: CSSProperties = {
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: 8,
    padding: '8px 12px',
    fontSize: 12,
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1,
    background: 'rgba(255,255,255,0.08)',
    color: OPS.text,
  };
  if (tone === 'green') return { ...base, background: '#00dc85', borderColor: '#00dc85', color: '#06281a' };
  if (tone === 'red') return { ...base, background: '#ff5c5c', borderColor: '#ff5c5c', color: '#ffffff' };
  if (tone === 'purple') return { ...base, background: '#a78bfa', borderColor: '#a78bfa', color: '#1e1033' };
  if (tone === 'blue') return { ...base, background: '#00b8f5', borderColor: '#00b8f5', color: '#06222e' };
  if (tone === 'yellow') return { ...base, background: '#ffbe00', borderColor: '#ffbe00', color: '#2b1d00' };
  return base;
}

export function OpsButton({ children, onClick, disabled, tone, style, type }: OpsButtonProps) {
  return (
    <button type={type ?? 'button'} onClick={onClick} disabled={disabled} style={{ ...toneStyle(tone, disabled), ...style }}>
      {children}
    </button>
  );
}

export function OpsEmpty({ children }: { children?: ReactNode }) {
  return <div style={{ color: OPS.dim, fontSize: 12, textAlign: 'center', padding: 16 }}>{children}</div>;
}

export function OpsError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div style={{ background: 'rgba(255,92,92,0.12)', border: '1px solid rgba(255,92,92,0.45)', color: '#ffb4b4', borderRadius: 8, padding: '8px 10px', fontSize: 12 }}>
      {message}
    </div>
  );
}
