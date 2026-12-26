import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Crumb {
  label: string;
  to?: string;
}

/** Dải tiêu đề cho trang con: nền xanh, tiêu đề và đường dẫn (breadcrumb). */
const PageBanner = ({ title, lead, crumbs = [] }: { title: string; lead?: ReactNode; crumbs?: Crumb[] }) => (
  <section className="relative isolate overflow-hidden bg-brand-deep text-white">
    <img
      src="/images/clinic-hero.jpg"
      alt=""
      aria-hidden="true"
      className="absolute inset-0 -z-10 h-full w-full object-cover opacity-20"
    />
    <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,var(--color-brand-deep)_30%,rgb(11_61_107/0.6))]" />
    <div className="container py-12 lg:py-16">
      <nav aria-label="Đường dẫn" className="mb-3 text-sm text-white/75">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link to="/" className="text-white/75 hover:text-white">
              Trang chủ
            </Link>
          </li>
          {crumbs.map((c) => (
            <li key={c.label} className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5" aria-hidden="true" />
              {c.to ? (
                <Link to={c.to} className="text-white/75 hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-white">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h1 className="text-3xl font-bold uppercase tracking-tight text-white lg:text-4xl">{title}</h1>
      {lead && <p className="mt-3 max-w-2xl text-base text-white/80">{lead}</p>}
    </div>
  </section>
);

export default PageBanner;
