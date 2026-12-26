import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Tiêu đề khối theo kiểu cổng thông tin phòng khám: nhãn nhỏ, tiêu đề in hoa, vạch màu bên dưới. */
const SectionHeading = ({
  eyebrow,
  title,
  lead,
  align = 'center',
  tone = 'light',
  id
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: 'center' | 'left';
  tone?: 'light' | 'dark';
  id?: string;
}) => (
  <div className={cn('mb-10 lg:mb-12', align === 'center' && 'mx-auto max-w-2xl text-center')}>
    {eyebrow && (
      <p className={cn('mb-2 text-sm font-semibold uppercase tracking-[0.16em]', tone === 'dark' ? 'text-white/75' : 'text-care')}>
        {eyebrow}
      </p>
    )}
    <h2
      id={id}
      className={cn(
        'text-[clamp(1.6rem,3vw,2.25rem)] font-bold uppercase leading-tight tracking-tight',
        tone === 'dark' ? 'text-white' : 'text-brand'
      )}
    >
      {title}
    </h2>
    <span
      aria-hidden="true"
      className={cn('mt-4 flex h-1 w-20 overflow-hidden rounded-full', align === 'center' && 'mx-auto')}
    >
      <span className="w-2/3 bg-care" />
      <span className={cn('w-1/3', tone === 'dark' ? 'bg-white' : 'bg-brand')} />
    </span>
    {lead && (
      <p className={cn('mt-5 text-base leading-relaxed', tone === 'dark' ? 'text-white/80' : 'text-muted-foreground')}>{lead}</p>
    )}
  </div>
);

export default SectionHeading;
