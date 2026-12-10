import React from 'react';

interface PageBannerProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  meta?: string;
  actions?: React.ReactNode;
}

export const PageBanner: React.FC<PageBannerProps> = ({
  title,
  subtitle,
  eyebrow,
  meta,
  actions,
}) => {
  return (
    <section className="command-sub-banner rounded-xl border border-slate-800/80 px-5 py-5 text-white shadow-sm sm:px-6">
      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5 min-w-0">
          {eyebrow && (
            <div className="text-xs font-medium tracking-wide text-teal-300">
              {eyebrow}
            </div>
          )}
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {title}
            </h1>
            {meta && (
              <span className="font-mono text-xs tabular-nums text-slate-300">
                {meta}
              </span>
            )}
          </div>
          <p className="max-w-2xl text-sm text-slate-300 leading-relaxed">
            {subtitle}
          </p>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
};
