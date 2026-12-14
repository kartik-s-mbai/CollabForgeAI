import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, PlayCircle, RefreshCw, X } from 'lucide-react';
import {
  estimateWorkflowApiCalls,
  type EstimatedWorkflowAction,
} from '../core/apiUsage';
import type { ApiClientError } from '../services/apiClient';

interface ErrorBannerProps {
  error: ApiClientError | Error | string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
  onLoadDemoSession?: () => void;
}

export function ErrorBanner({
  error,
  onRetry,
  onDismiss,
  onLoadDemoSession,
}: ErrorBannerProps) {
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
  const retryAfterSec =
    typeof error === 'object' && error !== null && 'retryAfterSec' in error
      ? (error as ApiClientError).retryAfterSec
      : undefined;

  const isRateLimited = code === 'RATE_LIMITED';
  const isQuotaExceeded =
    code === 'QUOTA_EXCEEDED' ||
    (!isRateLimited && /quota|resource_exhausted|daily limit/i.test(message));
  const isBillingOrKeyError =
    code === 'BILLING_ERROR' || code === 'INVALID_API_KEY';
  const showDemoOption =
    Boolean(onLoadDemoSession) &&
    (isQuotaExceeded || isRateLimited || isBillingOrKeyError);

  const heading = isQuotaExceeded
    ? 'Gemini API Quota Exhausted'
    : isRateLimited
      ? 'Temporary API Rate Limit'
      : isBillingOrKeyError
        ? 'Gemini API Configuration Required'
        : 'AI Request Failed';

  const canRetry = Boolean(onRetry) && retryable && !isQuotaExceeded && !isBillingOrKeyError;

  return (
    <div
      role="alert"
      className="border border-[var(--cf-danger-border)] bg-[var(--cf-danger-bg)] px-5 py-4 text-[var(--cf-text)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-danger-text)]" />
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cf-danger-text)] font-medium">
              <span>{heading}</span>
              {code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{code}</span>
                </>
              )}
              {isRateLimited && typeof retryAfterSec === 'number' && retryAfterSec > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Wait ~{retryAfterSec}s before retrying</span>
                </>
              )}
            </div>
            <p className="text-sm leading-relaxed text-[var(--cf-text)]">{message}</p>
            <p className="text-xs text-[var(--cf-text-secondary)]">
              Your existing inputs, concepts, evaluations, and session state have been preserved intact.
              {isQuotaExceeded
                ? ' Automatic retries were stopped to avoid wasting requests. Wait for quota reset, verify your Gemini API billing or project quota, or inspect the Saved Demonstration Session offline.'
                : isRateLimited
                  ? ' This appears to be a temporary rate limit. Wait briefly before retrying manually.'
                  : showDemoOption
                    ? ' You may also open the Saved Demonstration Session offline while resolving live API access.'
                    : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {showDemoOption && onLoadDemoSession && (
            <button
              type="button"
              onClick={onLoadDemoSession}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-1.5 text-xs font-medium text-[var(--cf-text)] transition-colors hover:border-[var(--cf-gold)] whitespace-nowrap shrink-0"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
              Load Saved Demonstration Session
            </button>
          )}
          {canRetry && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 border border-[var(--cf-gold)] bg-[var(--cf-gold-soft-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cf-text)] transition-colors hover:bg-[var(--cf-gold)]/25 whitespace-nowrap shrink-0"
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
              className="p-1.5 text-[var(--cf-text-muted)] transition-colors hover:text-[var(--cf-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ApiEstimateNoticeProps {
  action: EstimatedWorkflowAction;
  groundedResearch?: boolean;
  repeatCount?: number;
  compact?: boolean;
  className?: string;
}

export function ApiEstimateNotice({
  action,
  groundedResearch = true,
  repeatCount = 1,
  compact = false,
  className = '',
}: ApiEstimateNoticeProps) {
  const estimate = estimateWorkflowApiCalls(action, {
    groundedResearch,
    repeatCount,
  });

  if (compact) {
    return (
      <span
        title={`${estimate.breakdown} ${estimate.disclaimer}`}
        className={`text-[11px] text-[var(--cf-text-muted)] ${className}`}
      >
        <span className="font-mono text-[var(--cf-gold-soft-text)]">
          {estimate.label}
        </span>{' '}
        ({estimate.breakdown})
      </span>
    );
  }

  return (
    <div
      className={`border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-3.5 py-2 text-[11px] text-[var(--cf-text-secondary)] flex flex-wrap items-center justify-between gap-2 ${className}`}
    >
      <div>
        <span className="font-mono font-medium text-[var(--cf-gold-text)]">
          {estimate.label}
        </span>{' '}
        <span>({estimate.breakdown})</span>
      </div>
      <span className="text-[10px] text-[var(--cf-text-muted)]">
        {estimate.disclaimer}
      </span>
    </div>
  );
}

interface AiLoadingPanelProps {
  title: string;
  stageDescription: string;
  substeps?: string[];
  /**
   * Only provide confirmedCompletedCount when the client genuinely knows how many
   * sequential server requests have returned (e.g., batch repeat 1 of 3 completed).
   * Never pass simulated timer-based progress.
   */
  confirmedCompletedCount?: number;
  activeStepIndex?: number;
}

export function AiLoadingPanel({
  title,
  stageDescription,
  substeps = [],
  confirmedCompletedCount,
  activeStepIndex,
}: AiLoadingPanelProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [title, stageDescription]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const hasConfirmedSteps =
    typeof confirmedCompletedCount === 'number' ||
    typeof activeStepIndex === 'number';
  const completedThreshold =
    typeof confirmedCompletedCount === 'number'
      ? confirmedCompletedCount
      : typeof activeStepIndex === 'number'
        ? activeStepIndex
        : -1;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border border-[var(--cf-gold)]/60 bg-[var(--cf-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--cf-border)] border-t-[var(--cf-gold)] shrink-0" />
          <div>
            <h3 className="font-serif text-xl font-medium text-[var(--cf-text)]">
              {title}
            </h3>
            <p className="text-sm text-[var(--cf-text-secondary)]">
              {stageDescription}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] px-2.5 py-1 font-mono text-xs tabular-nums text-[var(--cf-gold-text)] shrink-0">
          <Clock className="h-3.5 w-3.5" />
          Elapsed {mins}:{secs}
        </span>
      </div>

      {substeps.length > 0 && (
        <div className="border-t border-[var(--cf-border)] pt-3 space-y-2">
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--cf-text-muted)]">
            {hasConfirmedSteps
              ? 'Confirmed Workflow Stages'
              : 'Planned Server Workflow Scope'}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {substeps.map((step, i) => {
              const isCompleted = hasConfirmedSteps && i < completedThreshold;
              const isActive =
                hasConfirmedSteps &&
                typeof activeStepIndex === 'number' &&
                i === activeStepIndex;
              return (
                <div
                  key={i}
                  className={`text-xs flex items-center gap-2 ${
                    isCompleted
                      ? 'text-[var(--cf-ok-text)]'
                      : isActive
                        ? 'text-[var(--cf-text)] font-medium'
                        : 'text-[var(--cf-text-secondary)]'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--cf-ok-text)]" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="text-[var(--cf-gold-text)] shrink-0"
                    >
                      ·
                    </span>
                  )}
                  <span>{step}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-[11px] text-[var(--cf-text-muted)]">
        Server request in progress. Elapsed time reflects actual request duration; individual internal server substeps are not streamed until the response completes.
      </p>
    </div>
  );
}
