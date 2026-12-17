// Các thành phần giao diện nhỏ dùng chung
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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

/** Khung xương hiện trong lúc tải, giữ đúng bố cục để nội dung không bị nhảy. */
export const Skeleton = ({ className = '', style }: { className?: string; style?: CSSProperties }) => (
  <span className={`skeleton ${className}`} style={style} aria-hidden="true" />
);

/** Danh sách skeleton: "cards" cho lưới bác sĩ, "rows" cho lịch hẹn / bảng. */
export const SkeletonList = ({
  variant = 'rows',
  count = 3,
  label = 'Đang tải…'
}: {
  variant?: 'cards' | 'rows';
  count?: number;
  label?: string;
}) => (
  <div className={`skeleton-group skeleton-${variant}`} role="status" aria-live="polite" aria-label={label}>
    {Array.from({ length: count }, (_, i) =>
      variant === 'cards' ? (
        <div key={i} className="skeleton-card">
          <Skeleton style={{ aspectRatio: '4 / 4.2', borderRadius: 0 }} />
          <div className="skeleton-card-body">
            <Skeleton style={{ width: '35%', height: 10 }} />
            <Skeleton style={{ width: '80%', height: 18 }} />
            <Skeleton style={{ width: '55%', height: 12 }} />
            <Skeleton style={{ height: 40, marginTop: 8 }} />
          </div>
        </div>
      ) : (
        <div key={i} className="skeleton-row">
          <Skeleton className="skeleton-circle" style={{ width: 44, height: 44, flex: 'none' }} />
          <div className="skeleton-row-lines">
            <Skeleton style={{ width: `${60 - (i % 3) * 10}%`, height: 14 }} />
            <Skeleton style={{ width: `${35 + (i % 2) * 10}%`, height: 11 }} />
          </div>
          <Skeleton style={{ width: 84, height: 32, flex: 'none' }} />
        </div>
      )
    )}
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

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Chạy hiệu ứng "rời đi" (class is-leaving) rồi mới gọi onClose thật,
 * để hộp thoại / thông báo không biến mất cái rụp.
 */
const useLeave = (onClose: () => void, duration: number) => {
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const leave = useCallback(() => {
    if (prefersReducedMotion()) {
      closeRef.current();
      return;
    }
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      closeRef.current();
      // Nếu nơi gọi không gỡ thành phần (từ chối đóng) thì hiện lại bình thường
      leavingRef.current = false;
      setLeaving(false);
    }, duration);
  }, [duration]);

  const reset = useCallback(() => {
    window.clearTimeout(timer.current);
    leavingRef.current = false;
    setLeaving(false);
  }, []);

  return { leaving, leave, reset };
};

/** Thông báo nổi tự ẩn. */
export const Toast = ({ notice, onClose, duration = 5000 }: { notice: Notice; onClose: () => void; duration?: number }) => {
  const { leaving, leave, reset } = useLeave(onClose, 200);

  useEffect(() => {
    reset(); // thông báo mới thay thế thông báo đang rời đi
    if (!notice) return undefined;
    const t = window.setTimeout(leave, duration);
    return () => window.clearTimeout(t);
  }, [notice, duration, leave, reset]);

  if (!notice) return null;
  return (
    <div className={`toast tone-${notice.tone}${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <span>{notice.text}</span>
      <button type="button" className="icon-btn" onClick={leave} aria-label="Đóng thông báo">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
};

export const Alert = ({
  tone = 'danger',
  children
}: {
  tone?: 'danger' | 'success' | 'info' | 'warning';
  children: ReactNode;
}) => (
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
  wide = false,
  closable = true
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** false: tạm khoá đóng (vd. đang chuyển sang cổng thanh toán) */
  closable?: boolean;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [titleId] = useState(() => `modal-${Math.random().toString(36).slice(2, 8)}`);
  // leave luôn ổn định và gọi onClose mới nhất, nên effect không chạy lại (tránh focus nhảy khi đang gõ)
  const { leaving, leave: leaveNow } = useLeave(onClose, 160);
  const closableRef = useRef(closable);
  closableRef.current = closable;
  const leave = useCallback(() => {
    if (closableRef.current) leaveNow();
  }, [leaveNow]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      prev?.focus?.();
    };
  }, [leave]);

  return (
    <div className={`overlay${leaving ? ' is-leaving' : ''}`} onMouseDown={leave}>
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
          <button type="button" className="icon-btn" onClick={leave} aria-label="Đóng">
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
