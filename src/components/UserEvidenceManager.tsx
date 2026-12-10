import { useState } from 'react';
import { ExternalLink, FilePlus2, Trash2 } from 'lucide-react';
import type { UserEvidenceItem } from '../core/types';

interface UserEvidenceManagerProps {
  items: UserEvidenceItem[];
  onChange: (items: UserEvidenceItem[]) => void;
  heading?: string;
  subheading?: string;
  readOnly?: boolean;
  compact?: boolean;
}

const INSIGHT_TYPE_LABELS: Record<UserEvidenceItem['insightType'], string> = {
  'user-research': 'User Research',
  'user-source': 'User Source URL',
  'strategic-insight': 'Strategic Insight',
};

export function UserEvidenceManager({
  items,
  onChange,
  heading = 'User-Provided Evidence, Sources & Strategic Insights',
  subheading = 'Supplied directly by strategist. Kept distinct from independently retrieved web search sources.',
  readOnly = false,
  compact = false,
}: UserEvidenceManagerProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [insightType, setInsightType] =
    useState<UserEvidenceItem['insightType']>('user-research');
  const [adding, setAdding] = useState(false);

  const handleAdd = () => {
    if (!title.trim() || !summary.trim()) return;
    const nextItem: UserEvidenceItem = {
      id: `ue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      url: url.trim() || undefined,
      summary: summary.trim(),
      insightType,
      addedAt: new Date().toISOString(),
    };
    onChange([...items, nextItem]);
    setTitle('');
    setUrl('');
    setSummary('');
    setAdding(false);
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((i) => i.id !== id));
  };

  return (
    <div
      className={`border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-xs uppercase tracking-wider text-[var(--cf-gold-text)] font-medium">
            {heading} ({items.length})
          </h3>
          <p className="text-[11px] text-[var(--cf-text-muted)]">{subheading}</p>
        </div>

        {!readOnly && !adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
            Add Evidence / Insight
          </button>
        )}
      </div>

      {!readOnly && adding && (
        <div className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--cf-text-secondary)] font-medium">
                Evidence Type
              </label>
              <select
                value={insightType}
                onChange={(e) =>
                  setInsightType(e.target.value as UserEvidenceItem['insightType'])
                }
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
              >
                <option value="user-research">User Research</option>
                <option value="user-source">Supporting Source URL</option>
                <option value="strategic-insight">Strategic Insight</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] text-[var(--cf-text-secondary)] font-medium">
                Title / Claim Label *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Internal Customer Survey Q3 or Partner Sustainability Report"
                className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-[var(--cf-text-secondary)] font-medium">
              Source URL (Optional)
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-[var(--cf-text-secondary)] font-medium">
              Evidence Summary or Strategic Insight *
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Key finding, quantitative cue, or operational fact..."
              className="w-full border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--cf-text)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="border border-[var(--cf-border)] px-3 py-1.5 text-xs text-[var(--cf-text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAdd}
              disabled={!title.trim() || !summary.trim()}
              className="bg-[var(--cf-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--cf-gold-on-bg)] disabled:opacity-40"
            >
              Save User Evidence
            </button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-[var(--cf-text-muted)]">
          No user-provided research, source URLs, or strategic insights added yet.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 flex items-start justify-between gap-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--cf-gold-text)]">
                    {INSIGHT_TYPE_LABELS[item.insightType]} · User-Provided
                  </span>
                  <span className="font-medium text-[var(--cf-text)]">{item.title}</span>
                </div>
                <p className="text-[var(--cf-text-secondary)] leading-relaxed">{item.summary}</p>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--cf-gold-soft-text)] hover:text-[var(--cf-gold-text)] underline underline-offset-2 break-all"
                  >
                    <span>{item.url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                )}
              </div>

              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remove ${item.title}`}
                  className="p-1 text-[var(--cf-text-muted)] hover:text-[var(--cf-danger-text)] shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
