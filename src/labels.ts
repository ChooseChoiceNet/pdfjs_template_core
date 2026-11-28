/** Display labels of parts, sections, shapes, line anchors and arrow heads, per locale */
import {
  ANCHOR_LABELS,
  ANCHOR_LABELS_EN,
  ARROW_LABELS,
  ARROW_LABELS_EN,
  PART_LABELS,
  PART_LABELS_EN,
  SECTION_LABELS,
  SECTION_LABELS_EN,
  type Locale,
} from './model'
import { SHAPE_LABELS, SHAPE_LABELS_EN } from './shapes'

export interface TemplateLabels {
  part: typeof PART_LABELS
  section: typeof SECTION_LABELS
  shape: typeof SHAPE_LABELS
  anchor: typeof ANCHOR_LABELS
  arrow: typeof ARROW_LABELS
}

const LABELS: Record<Locale, TemplateLabels> = {
  ja: { part: PART_LABELS, section: SECTION_LABELS, shape: SHAPE_LABELS, anchor: ANCHOR_LABELS, arrow: ARROW_LABELS },
  en: { part: PART_LABELS_EN, section: SECTION_LABELS_EN, shape: SHAPE_LABELS_EN, anchor: ANCHOR_LABELS_EN, arrow: ARROW_LABELS_EN },
}

/** Labels for a locale (unknown locales fall back to Japanese) */
export function labels(locale: Locale = 'ja'): TemplateLabels {
  return LABELS[locale] ?? LABELS.ja
}
