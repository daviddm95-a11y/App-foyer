import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Member, Rec } from '../lib/types';
import { useRecords } from '../lib/store';

export function Sheet({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        {children}
        {actions && <div className="sheet-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, group = false }: { label: string; children: ReactNode; group?: boolean }) {
  // `group` : pour des boutons (choix de membres, jours…), un <label> déclencherait le premier bouton au toucher du titre.
  if (group)
    return (
      <div className="field" role="group" aria-label={label} style={{ marginBottom: 12 }}>
        <span className="small muted" style={{ display: 'block', marginBottom: 4 }}>
          {label}
        </span>
        {children}
      </div>
    );
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Check({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      className={'check' + (on ? ' on' : '')}
      onClick={(e) => {
        e.stopPropagation();
        if (navigator.vibrate) navigator.vibrate(8);
        onClick();
      }}
      aria-label={label}
      aria-pressed={on}
    >
      ✓
    </button>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

// ---- Membres ----

export const COLORS = ['#2f6f5e', '#c0563f', '#3b6fb6', '#a35ca8', '#d39b2a', '#2f8f9d', '#7a8b2f', '#b5487a'];

export function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '?') + (p[1]?.[0] ?? '')).toUpperCase();
}

export function useMembers(): Rec<Member>[] {
  return useRecords<Member>('member').sort((a, b) => a.data.name.localeCompare(b.data.name, 'fr'));
}

export function Avatar({ m, size = 28 }: { m?: Rec<Member>; size?: number }) {
  if (!m) return null;
  return (
    <span className="avatar" style={{ background: m.data.color, width: size, height: size, fontSize: size * 0.4 }} title={m.data.name}>
      {initials(m.data.name)}
    </span>
  );
}

export function MemberPicker({ value, onChange, multiple = false, allowNone = true }: { value: string[]; onChange: (v: string[]) => void; multiple?: boolean; allowNone?: boolean }) {
  const members = useMembers();
  if (!members.length) return <p className="small muted">Ajoutez les membres de la famille dans « Plus → Famille ».</p>;
  return (
    <div className="chips">
      {allowNone && !multiple && (
        <button type="button" className={'chip' + (value.length === 0 ? ' on' : '')} onClick={() => onChange([])}>
          Personne
        </button>
      )}
      {members.map((m) => {
        const on = value.includes(m.id);
        return (
          <button
            type="button"
            key={m.id}
            className={'chip' + (on ? ' on' : '')}
            onClick={() => {
              if (multiple) onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id]);
              else onChange(on && allowNone ? [] : [m.id]);
            }}
          >
            <span className="dot" style={{ background: m.data.color }} /> {m.data.name}
          </button>
        );
      })}
    </div>
  );
}

// ---- Toast global (avec « Annuler ») ----

type ToastState = { text: string; undo?: () => void; id: number } | null;
let toast: ToastState = null;
const toastListeners = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function showToast(text: string, undo?: () => void) {
  toast = { text, undo, id: Date.now() };
  for (const l of toastListeners) l();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast = null;
    for (const l of toastListeners) l();
  }, 4500);
}

export function Toaster() {
  const t = useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toast,
  );
  if (!t) return null;
  return (
    <div className="toast" role="status">
      <span>{t.text}</span>
      {t.undo && (
        <button
          onClick={() => {
            t.undo?.();
            toast = null;
            for (const l of toastListeners) l();
          }}
        >
          Annuler
        </button>
      )}
    </div>
  );
}

export function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export function confirmAsk(text: string): boolean {
  return window.confirm(text);
}
