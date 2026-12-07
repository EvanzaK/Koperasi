import React, { useEffect } from 'react';

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  accent = 'primary',
  maxWidth = 'max-w-2xl',
  children,
  footer,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const accentBar =
    accent === 'danger'
      ? 'bg-stat-red'
      : accent === 'warning'
      ? 'bg-stat-orange'
      : accent === 'success'
      ? 'bg-stat-green'
      : 'bg-primary';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 overflow-y-auto no-print">
      <div
        className={`bg-surface-white w-full ${maxWidth} rounded shadow-[0_10px_25px_rgba(0,0,0,0.25)] overflow-hidden my-auto max-h-[92vh] flex flex-col`}
      >
        <div className={`h-[3px] w-full ${accentBar}`} />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border-neutral bg-surface-white shrink-0">
          <div>
            <h3 className="text-base font-bold text-text-primary leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary p-1 rounded hover:bg-surface-container-low transition"
            aria-label="Tutup"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-5 py-3 border-t border-border-neutral bg-canvas-bg flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
