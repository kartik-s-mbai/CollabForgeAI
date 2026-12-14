export type DossierSectionKey =
  | 'brief'
  | 'brand'
  | 'portfolio'
  | 'evaluation'
  | 'critique'
  | 'versions'
  | 'prototype'
  | 'sources';

export interface NumberedReportSection {
  key: DossierSectionKey;
  number: number;
  numberLabel: string;
  anchorId: string;
  shortLabel: string;
  jumpLabel: string;
}

export interface ReportSectionFlags {
  hasBrandProfile: boolean;
  hasEvaluation: boolean;
  hasCritique: boolean;
  hasMultipleVersions: boolean;
  hasPrototype: boolean;
}

/**
 * Generates strictly consecutive section numbering (01, 02, 03...) across all
 * actually displayed dossier sections so skipped numbers (e.g. 04 -> 07) never occur.
 */
export function buildConsecutiveReportSections(
  flags: ReportSectionFlags
): {
  sections: NumberedReportSection[];
  numberByKey: Partial<Record<DossierSectionKey, string>>;
} {
  const candidates: Array<{
    key: DossierSectionKey;
    anchorId: string;
    shortLabel: string;
    include: boolean;
  }> = [
    { key: 'brief', anchorId: 'brief-section', shortLabel: 'Brief', include: true },
    {
      key: 'brand',
      anchorId: 'brand-section',
      shortLabel: 'Brand Profile',
      include: flags.hasBrandProfile,
    },
    { key: 'portfolio', anchorId: 'portfolio-section', shortLabel: 'Portfolio', include: true },
    {
      key: 'evaluation',
      anchorId: 'eval-section',
      shortLabel: 'Evaluation',
      include: flags.hasEvaluation,
    },
    {
      key: 'critique',
      anchorId: 'critique-section',
      shortLabel: 'Critique',
      include: flags.hasCritique,
    },
    {
      key: 'versions',
      anchorId: 'versions-section',
      shortLabel: 'Versions',
      include: flags.hasMultipleVersions,
    },
    {
      key: 'prototype',
      anchorId: 'proto-section',
      shortLabel: 'Prototype',
      include: flags.hasPrototype,
    },
    {
      key: 'sources',
      anchorId: 'sources-section',
      shortLabel: 'Sources & Limits',
      include: true,
    },
  ];

  const sections: NumberedReportSection[] = [];
  const numberByKey: Partial<Record<DossierSectionKey, string>> = {};

  for (const item of candidates) {
    if (!item.include) continue;
    const number = sections.length + 1;
    const numberLabel = String(number).padStart(2, '0');
    sections.push({
      key: item.key,
      number,
      numberLabel,
      anchorId: item.anchorId,
      shortLabel: item.shortLabel,
      jumpLabel: `${numberLabel} ${item.shortLabel}`,
    });
    numberByKey[item.key] = numberLabel;
  }

  return { sections, numberByKey };
}
