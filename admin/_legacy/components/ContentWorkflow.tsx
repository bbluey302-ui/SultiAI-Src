import React from 'react';
import { Eye, Globe, FileEdit, X } from 'lucide-react';

export type PublicationStatus = 'published' | 'draft';

const STATUS_STYLES: Record<PublicationStatus, string> = {
  published:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  draft: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
};

export function PublicationBadge({ status }: { status: PublicationStatus }) {
  const Icon = status === 'published' ? Globe : FileEdit;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${STATUS_STYLES[status]}`}
    >
      <Icon className="w-3 h-3" />
      {status}
    </span>
  );
}

export function PublicationSelect({
  status,
  onChange,
}: {
  status: PublicationStatus;
  onChange: (next: PublicationStatus) => void;
}) {
  return (
    <select
      value={status}
      onChange={(event) => onChange(event.target.value as PublicationStatus)}
      className="px-2 py-1 rounded-lg text-[10px] font-bold bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
      title="Draft items are hidden from active learners until published"
    >
      <option value="published">Published</option>
      <option value="draft">Draft</option>
    </select>
  );
}

export function PreviewButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
    >
      <Eye className="w-3.5 h-3.5" />
      Preview
    </button>
  );
}

export function ContentPreviewModal({
  title,
  subtitle,
  status,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  status: PublicationStatus;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#11222D] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 dark:border-white/10 space-y-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-teal-600">Learner Preview</span>
            <h3 className="text-base font-bold text-stone-900 dark:text-white mt-0.5">{title}</h3>
            {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            <PublicationBadge status={status} />
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        {status === 'draft' && (
          <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
            This item is a draft — learners will not see it until it is published.
          </p>
        )}
        <div className="text-xs text-stone-700 dark:text-stone-300 space-y-2">{children}</div>
      </div>
    </div>
  );
}
