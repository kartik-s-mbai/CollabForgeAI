import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import type { BusinessBrief } from '../core/types';
import {
  getBusinessSizeLabel,
  getBusinessSizeShortLabel,
  hasOptionalResourceInputs,
} from '../core/businessProfile';
import { formatPartnerPreferenceSummary } from '../core/partnerPreference';

interface AutoGrowTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

export function AutoGrowTextarea({
  value,
  minRows = 1,
  className = '',
  onChange,
  ...rest
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => {
        const el = e.currentTarget;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
        onChange?.(e);
      }}
      className={`resize-none overflow-hidden ${className}`}
      {...rest}
    />
  );
}

interface WorkflowStageHeaderProps {
  stageLabel: string;
  title: string;
  description: string;
  nextActionHint?: string;
  rightControls?: React.ReactNode;
}

export function WorkflowStageHeader({
  stageLabel,
  title,
  description,
  nextActionHint,
  rightControls,
}: WorkflowStageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cf-border)] pb-4">
      <div className="space-y-1.5 max-w-2xl min-w-0">
        <span className="text-[11px] uppercase tracking-[0.18em] text-[var(--cf-gold-text)] font-medium">
          {stageLabel}
        </span>
        <h1
          style={{ textWrap: 'balance' }}
          className="font-serif text-3xl sm:text-4xl font-medium leading-tight text-[var(--cf-text)]"
        >
          {title}
        </h1>
        <p className="text-xs sm:text-sm leading-relaxed text-[var(--cf-text-secondary)]">
          {description}
        </p>
        {nextActionHint && (
          <p className="text-xs text-[var(--cf-text)]">
            <span className="text-[var(--cf-gold-text)] font-semibold">Next:</span>{' '}
            {nextActionHint}
          </p>
        )}
      </div>

      {rightControls && (
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">{rightControls}</div>
      )}
    </header>
  );
}

interface BriefContextStripProps {
  brief: BusinessBrief;
  onEditBrief?: () => void;
  extraRight?: React.ReactNode;
}

export function BriefContextStrip({
  brief,
  onEditBrief,
  extraRight,
}: BriefContextStripProps) {
  const [showSnapshot, setShowSnapshot] = useState(false);

  if (!brief.primaryBrand && !brief.businessObjective) return null;

  const partnerSummary = formatPartnerPreferenceSummary(brief);
  const businessSizeShort = getBusinessSizeShortLabel(brief.businessSize);
  const businessSizeFull = getBusinessSizeLabel(brief.businessSize);
  const hasResourceDetails = hasOptionalResourceInputs(brief);

  return (
    <div className="border-b border-[var(--cf-border)] pb-3 space-y-2.5 text-xs text-[var(--cf-text-secondary)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span className="text-[var(--cf-gold-text)] font-semibold whitespace-nowrap">
            {brief.primaryBrand || 'Unspecified Brand'}
          </span>
          {businessSizeShort && (
            <>
              <span aria-hidden="true" className="text-[var(--cf-border)]">
                ·
              </span>
              <span
                data-testid="brief-strip-business-size"
                className="text-[var(--cf-text-muted)] whitespace-nowrap"
              >
                {businessSizeShort}
              </span>
            </>
          )}
          {partnerSummary.activePartner && (
            <>
              <span aria-hidden="true" className="text-[var(--cf-border)]">
                ×
              </span>
              <span
                data-testid="brief-strip-partner"
                className="text-[var(--cf-gold-soft-text)] whitespace-nowrap"
              >
                <strong className="font-semibold text-[var(--cf-text)]">
                  {partnerSummary.activePartner}
                </strong>{' '}
                <span className="text-[var(--cf-text-muted)]">
                  ({partnerSummary.shortLabel})
                </span>
              </span>
            </>
          )}
          {brief.businessObjective && (
            <>
              <span aria-hidden="true" className="text-[var(--cf-border)]">
                ·
              </span>
              <span className="truncate max-w-xl text-[var(--cf-text)]">
                {brief.businessObjective}
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-[var(--cf-border)]">
            ·
          </span>
          <span className="text-[var(--cf-gold-soft-text)] capitalize whitespace-nowrap">
            {brief.riskTolerance} risk
          </span>
          {brief.timeRequirements && (
            <>
              <span aria-hidden="true" className="text-[var(--cf-border)] hidden sm:inline">
                ·
              </span>
              <span className="text-[var(--cf-text-muted)] hidden sm:inline whitespace-nowrap">
                Timeline: {brief.timeRequirements}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {extraRight}
          <button
            type="button"
            data-testid="brief-snapshot-toggle"
            onClick={() => setShowSnapshot((v) => !v)}
            aria-expanded={showSnapshot}
            className="text-xs text-[var(--cf-text-secondary)] hover:text-[var(--cf-gold-text)] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            {showSnapshot ? 'Hide Brief Snapshot' : 'Brief Snapshot'}
          </button>
          {onEditBrief && (
            <button
              type="button"
              onClick={onEditBrief}
              className="text-xs text-[var(--cf-text-secondary)] hover:text-[var(--cf-gold-text)] underline underline-offset-4 transition-colors whitespace-nowrap"
            >
              Edit Brief
            </button>
          )}
        </div>
      </div>

      {showSnapshot && (
        <div
          data-testid="brief-snapshot-panel"
          className="border border-[var(--cf-border)] bg-[var(--cf-surface-subtle)] p-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-[11px]"
        >
          <div>
            <span className="text-[var(--cf-text-muted)] block">Preferred Partner</span>
            <span className="text-[var(--cf-text)]">{partnerSummary.label}</span>
          </div>
          <div>
            <span className="text-[var(--cf-text-muted)] block">Target Audience</span>
            <span className="text-[var(--cf-text)]">
              {brief.targetAudienceUnknown ? 'Unknown (researching)' : brief.targetAudience || 'Not specified'}
            </span>
          </div>
          <div>
            <span className="text-[var(--cf-text-muted)] block">Market & Budget</span>
            <span className="text-[var(--cf-text)]">
              {brief.geographicMarketUnknown ? 'Open geography' : brief.geographicMarket || 'Not specified'} ·{' '}
              {brief.budgetRange || 'Budget unknown'} ({brief.budgetFlexibility})
            </span>
          </div>
          <div>
            <span className="text-[var(--cf-text-muted)] block">Timeline & Constraints</span>
            <span className="text-[var(--cf-text)]">
              {brief.timeRequirements || 'Flexible timeline'}
              {brief.brandValuesAndConstraints ? ` · ${brief.brandValuesAndConstraints}` : ''}
            </span>
          </div>
          {hasResourceDetails && (
            <>
              {businessSizeFull && (
                <div>
                  <span className="text-[var(--cf-text-muted)] block">Business Size</span>
                  <span className="text-[var(--cf-text)]">{businessSizeFull}</span>
                </div>
              )}
              {brief.availableResources?.trim() && (
                <div>
                  <span className="text-[var(--cf-text-muted)] block">Available Resources</span>
                  <span className="text-[var(--cf-text)]">{brief.availableResources}</span>
                </div>
              )}
              {brief.operationalConstraints?.trim() && (
                <div>
                  <span className="text-[var(--cf-text-muted)] block">Operational Constraints</span>
                  <span className="text-[var(--cf-text)]">{brief.operationalConstraints}</span>
                </div>
              )}
              {brief.manualBusinessOverview?.trim() && (
                <div className="sm:col-span-2 lg:col-span-4 border-t border-[var(--cf-border)]/60 pt-2">
                  <span className="text-[var(--cf-gold-soft-text)] block">
                    User-Provided Business Context
                  </span>
                  <span className="text-[var(--cf-text)]">{brief.manualBusinessOverview}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface WorkflowFooterNavProps {
  backLabel?: string;
  onBack?: () => void;
  continueLabel?: string;
  onContinue?: () => void;
  continueDisabled?: boolean;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  helperText?: string;
}

export function WorkflowFooterNav({
  backLabel,
  onBack,
  continueLabel,
  onContinue,
  continueDisabled = false,
  secondaryAction,
  helperText,
}: WorkflowFooterNavProps) {
  return (
    <nav
      aria-label="Stage navigation"
      className="no-print border-t border-[var(--cf-border)] pt-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        {onBack && backLabel && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[var(--cf-text-muted)]" />
            {backLabel}
          </button>
        )}
        {helperText && (
          <span className="hidden md:inline text-xs text-[var(--cf-text-muted)]">
            {helperText}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 ml-auto">
        {secondaryAction && (
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3.5 py-2 text-xs text-[var(--cf-text)] hover:border-[var(--cf-gold)] transition-colors whitespace-nowrap"
          >
            {secondaryAction.label}
          </button>
        )}
        {onContinue && continueLabel && (
          <button
            type="button"
            onClick={onContinue}
            disabled={continueDisabled}
            className="inline-flex items-center gap-2 bg-[var(--cf-gold)] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--cf-gold-on-bg)] hover:bg-[var(--cf-gold-hover)] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {continueLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </nav>
  );
}

interface ExpandablePanelProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  rightSummary?: React.ReactNode;
  children: React.ReactNode;
}

export function ExpandablePanel({
  title,
  subtitle,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  rightSummary,
  children,
}: ExpandablePanelProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !open;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <div className="border border-[var(--cf-border)] bg-[var(--cf-surface)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={handleToggle}
        className="w-full px-4 py-3 flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-x-4 gap-y-1.5 text-left hover:bg-[var(--cf-surface-subtle)] transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-[var(--cf-text)] leading-snug">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5 leading-snug break-words">
              {subtitle}
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2.5 shrink-0 sm:max-w-[48%] ml-auto">
          {rightSummary && (
            <div className="flex flex-wrap items-center justify-end gap-1.5 text-right">
              {rightSummary}
            </div>
          )}
          {open ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
          )}
        </div>
      </button>
      {open && (
        <div className="border-t border-[var(--cf-border)] p-4 sm:p-5">{children}</div>
      )}
    </div>
  );
}

interface ContextualHintProps {
  label: string;
  detail: string;
}

export function ContextualHint({ label, detail }: ContextualHintProps) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        aria-label={label}
        aria-expanded={open}
        title={detail}
        className="inline-flex items-center justify-center p-0.5 text-[var(--cf-text-muted)] hover:text-[var(--cf-gold-text)] transition-colors"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-full z-40 mt-1.5 w-72 border border-[var(--cf-gold)]/70 bg-[var(--cf-surface)] p-3 text-[11px] leading-relaxed text-[var(--cf-text)] shadow-lg"
        >
          {detail}
        </span>
      )}
    </span>
  );
}
