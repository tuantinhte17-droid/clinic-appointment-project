// Các thành phần giao diện nhỏ dùng chung
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppointmentStatus } from '../types';
import { STATUS_LABEL } from '../utils/appointments';
import { initialOf } from '../utils/datetime';
import Icon from './Icon';

export const Loading = ({ message = 'Đang tải…' }: { message?: string }) => (
  <div className="loading" role="status" aria-live="polite">
    <span className="spinner" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

export const StatusTag = ({ status }: { status: AppointmentStatus }) => (
  <span className={`status-tag tone-${status.toLowerCase()}`}>{STATUS_LABEL[status] ?? status}</span>
);

export const Avatar = ({
  name,
  photo,
  size = 48,
  className = ''
}: {
  name?: string | null;
  photo?: string | null;
  size?: number;
  className?: string;
}) =>
  photo ? (
    <img src={photo} alt="" width={size} height={size} className={`avatar ${className}`} loading="lazy" />
  ) : (
    <span className={`avatar avatar-initial ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {initialOf(name)}
    </span>
  );

export type Notice = { tone: 'success' | 'danger' | 'info'; text: string } | null;

/** Thông báo nổi tự ẩn. */
export const Toast = ({ notice, onClose, duration = 5000 }: { notice: Notice; onClose: () => void; duration?: number }) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!notice) return undefined;
    const t = window.setTimeout(() => closeRef.current(), duration);
    return () => window.clearTimeout(t);
  }, [notice, duration]);

  if (!notice) return null;
  return (
    <div className={`toast tone-${notice.tone}`} role="status" aria-live="polite">
      <span>{notice.text}</span>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng thông báo">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
};

export const Alert = ({ tone = 'danger', children }: { tone?: 'danger' | 'success' | 'info' | 'warning'; children: ReactNode }) => (
  <div className={`alert tone-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
    {children}
  </div>
);

/** Hộp thoại: đóng bằng Esc hoặc bấm ra ngoài, tự focus vào hộp thoại khi mở. */
export const Modal = ({
  title,
  onClose,
  children,
  footer,
  wide = false
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [titleId] = useState(() => `modal-${Math.random().toString(36).slice(2, 8)}`);
  // Giữ onClose mới nhất mà không chạy lại effect (tránh focus nhảy khi đang gõ)
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      prev?.focus?.();
    };
  }, []);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        ref={ref}
        className={`dialog ${wide ? 'dialog-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </div>
  );
};

/** Ô nhập có nhãn */
export const Field = ({
  label,
  htmlFor,
  hint,
  children
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div className="field">
    <label htmlFor={htmlFor}>{label}</label>
    {children}
    {hint && <small className="field-hint">{hint}</small>}
  </div>
);
