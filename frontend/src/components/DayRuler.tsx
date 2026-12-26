import { AFTERNOON_SLOTS, MORNING_SLOTS, isSlotPast } from '../utils/datetime';
import type { CSSProperties } from 'react';
import type { AppointmentStatus } from '../types';

/** Một lịch hẹn đặt lên thước (dùng cho lịch hôm nay của bác sĩ). */
export interface RulerMark {
  label: string;
  title: string;
  tone: AppointmentStatus;
}

interface DayRulerProps {
  date: string;
  /** Khung giờ đang chọn (chế độ chọn giờ) */
  value?: string;
  onSelect?: (time: string) => void;
  /** Lịch đã có theo giờ (chế độ xem) */
  marks?: Record<string, RulerMark>;
  disabled?: boolean;
  label?: string;
}

/**
 * "Thước giờ khám": một ngày khám vẽ thành trục thời gian
 * gồm ca sáng – nghỉ trưa – ca chiều. Dùng để chọn giờ hoặc xem lịch trong ngày.
 */
const DayRuler = ({ date, value, onSelect, marks, disabled = false, label = 'Chọn khung giờ khám' }: DayRulerProps) => {
  const selectable = Boolean(onSelect);

  const renderSlot = (slot: string, index: number, offset = 0) => {
    const past = isSlotPast(date, slot);
    const mark = marks?.[slot];
    const selected = value === slot;
    const cls = [
      'ruler-slot',
      selected && 'is-selected',
      past && 'is-past',
      mark && `has-mark tone-${mark.tone.toLowerCase()}`,
      slot.endsWith(':00') && 'is-hour'
    ]
      .filter(Boolean)
      .join(' ');

    const content = (
      <>
        <span className="ruler-marker" aria-hidden="true">
          {mark ? mark.label : null}
        </span>
        <span className="ruler-tick" aria-hidden="true" />
        <span className="ruler-time">{slot}</span>
      </>
    );

    if (!selectable) {
      return (
        <div key={slot} className={cls} title={mark?.title}>
          {content}
          {mark && <span className="sr-only">{mark.title}</span>}
        </div>
      );
    }

    return (
      <button
        key={slot}
        type="button"
        className={cls}
        style={{ '--i': index + offset } as CSSProperties}
        aria-pressed={selected}
        disabled={disabled || past}
        title={past ? 'Khung giờ này đã qua' : undefined}
        onClick={() => onSelect?.(slot)}
      >
        {content}
      </button>
    );
  };

  return (
    <div className={`ruler ${selectable ? 'ruler-pick' : 'ruler-view'}`} role="group" aria-label={label}>
      <div className="ruler-session">
        <span className="ruler-session-name">Ca sáng</span>
        <div className="ruler-track">{MORNING_SLOTS.map((s, i) => renderSlot(s, i))}</div>
      </div>
      <div className="ruler-break" aria-hidden="true">
        <span>Nghỉ trưa</span>
      </div>
      <div className="ruler-session">
        <span className="ruler-session-name">Ca chiều</span>
        <div className="ruler-track">{AFTERNOON_SLOTS.map((s, i) => renderSlot(s, i, MORNING_SLOTS.length))}</div>
      </div>
    </div>
  );
};

export default DayRuler;
