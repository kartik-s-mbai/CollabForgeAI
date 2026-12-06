import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import type { ApiClientError } from '../services/apiClient';

interface ErrorBannerProps {
  error: ApiClientError | Error | string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({ error, onRetry, onDismiss }: ErrorBannerProps) {
  if (!error) return null;

  const message = typeof error === 'string' ? error : error.message;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? (error as ApiClientError).code
      : undefined;
  const retryable =
    typeof error === 'object' && error !== null && 'retryable' in error
      ? (error as ApiClientError).retryable
      : true;

  return (
    <div
      role="alert"
      className="border border-[#8B3A3A] bg-[#1F1515] px-5 py-4 text-[#F3F0E9]"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E07A7A]" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E4D4B5]">
              <span>AI Request Failed</span>
              {code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{code}</span>
                </>
              )}
            </div>
            <p className="text-sm leading-relaxed text-[#F3F0E9]">{message}</p>
            <p className="text-xs text-[#A09D96]">
              Your inputs and session state have been preserved.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && retryable && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 border border-[#C6A66B] bg-[#C6A66B]/10 px-3 py-1.5 text-xs font-medium text-[#E4D4B5] transition-colors hover:bg-[#C6A66B]/20 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="p-1.5 text-[#A09D96] transition-colors hover:text-[#F3F0E9]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface AiLoadingPanelProps {
  title: string;
  stageDescription: string;
  substeps?: string[];
}

export function AiLoadingPanel({
  title,
  stageDescription,
  substeps = [],
}: AiLoadingPanelProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="border border-[#2C2A27] bg-[#1B1B1B] p-6 space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#2C2A27] border-t-[#C6A66B]" />
        <div>
          <h3 className="font-serif text-xl font-medium text-[#F3F0E9]">
            {title}
          </h3>
          <p className="text-sm text-[#A09D96]">{stageDescription}</p>
        </div>
      </div>
      {substeps.length > 0 && (
        <div className="border-t border-[#2C2A27] pt-3 grid gap-2 sm:grid-cols-2">
          {substeps.map((step, i) => (
            <div key={i} className="text-xs text-[#A09D96] flex items-center gap-2">
              <span className="font-mono text-[#C6A66B]">0{i + 1}.</span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
