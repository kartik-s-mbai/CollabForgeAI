import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import type { BusinessBrief } from '../core/types';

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
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C2A27] pb-4">
      <div className="space-y-1.5 max-w-2xl">
        <span className="text-[11px] uppercase tracking-[0.18em] text-[#C6A66B]">
          {stageLabel}
        </span>
        <h1
          style={{ textWrap: 'balance' }}
          className="font-serif text-3xl sm:text-4xl font-medium leading-tight text-[#F3F0E9]"
        >
          {title}
        </h1>
        <p className="text-xs sm:text-sm leading-relaxed text-[#A09D96]">{description}</p>
        {nextActionHint && (
          <p className="text-xs text-[#E4D4B5]">
            <span className="text-[#C6A66B] font-medium">Next:</span>{' '}
            {nextActionHint}
          </p>
        )}
      </div>

      {rightControls && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{rightControls}</div>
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
  if (!brief.primaryBrand && !brief.businessObjective) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2A27]/70 pb-3 text-xs text-[#A09D96]">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
        <span className="text-[#C6A66B] font-medium whitespace-nowrap">
          {brief.primaryBrand || 'Unspecified Brand'}
        </span>
        {brief.businessObjective && (
          <>
            <span aria-hidden="true" className="text-[#2C2A27]">
              ·
            </span>
            <span className="truncate max-w-2xl">{brief.businessObjective}</span>
          </>
        )}
        <span aria-hidden="true" className="text-[#2C2A27]">
          ·
        </span>
        <span className="text-[#E4D4B5] capitalize whitespace-nowrap">
          {brief.riskTolerance} risk
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {extraRight}
        {onEditBrief && (
          <button
            type="button"
            onClick={onEditBrief}
            className="text-xs text-[#A09D96] hover:text-[#E4D4B5] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Edit Brief
          </button>
        )}
      </div>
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
      className="no-print border-t border-[#2C2A27] pt-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        {onBack && backLabel && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 border border-[#2C2A27] bg-[#141414] px-3.5 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#A09D96]" />
            {backLabel}
          </button>
        )}
        {helperText && (
          <span className="hidden md:inline text-xs text-[#A09D96]">
            {helperText}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 ml-auto">
        {secondaryAction && (
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="border border-[#2C2A27] bg-[#141414] px-3.5 py-2 text-xs text-[#E4D4B5] hover:border-[#C6A66B] transition-colors whitespace-nowrap"
          >
            {secondaryAction.label}
          </button>
        )}
        {onContinue && continueLabel && (
          <button
            type="button"
            onClick={onContinue}
            disabled={continueDisabled}
            className="inline-flex items-center gap-2 bg-[#C6A66B] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#101010] hover:bg-[#E4D4B5] disabled:opacity-40 transition-colors whitespace-nowrap"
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
    <div className="border border-[#2C2A27] bg-[#161616]">
      <button
        type="button"
        aria-expanded={open}
        onClick={handleToggle}
        className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#1E1D1B] transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#E4D4B5]">{title}</div>
          {subtitle && (
            <div className="text-[11px] text-[#A09D96] mt-0.5 truncate">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {rightSummary}
          {open ? (
            <ChevronUp className="h-4 w-4 text-[#A09D96]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#A09D96]" />
          )}
        </div>
      </button>
      {open && (
        <div className="border-t border-[#2C2A27] p-4 sm:p-5">{children}</div>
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
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        aria-label={label}
        aria-expanded={open}
        title={detail}
        className="inline-flex items-center justify-center p-0.5 text-[#A09D96] hover:text-[#C6A66B] transition-colors"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-full z-30 mt-1.5 w-64 border border-[#C6A66B]/60 bg-[#101010] p-3 text-[11px] leading-relaxed text-[#E4D4B5] shadow-lg"
        >
          {detail}
        </span>
      )}
    </span>
  );
}
