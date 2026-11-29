import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { DocEvidenceItem } from './doc-evidence';

/**
 * A page's finding data, read from the repo's assignment.json: the single record per page.
 *
 * Before this, the Notepad note, the doc evidence and the level-2 flag were three TypeScript tables
 * in each repo's actions file, next to the status/findings/links already kept in assignment.json,
 * and the review tooling scraped them back out of the source with regexes. Now they sit on the page:
 *
 *   "pages": [{ "id": "a2ui", "status": "❌", "findings": [4], "links": [...],
 *               "finding": { "level": 1,
 *                            "evidence": [{ "text": "...", "caption": "...", "clickTab": "..." }],
 *                            "note": ["doc says ...", "asked for ...", "why ..."] } }]
 *
 * - `level`: 1 = full finding clip (doc evidence + Notepad); 2 = already reported (KNOWN_ISSUE:
 *   doc → ide → demo, no highlight, no Notepad). Default 1.
 * - `evidence[].text` must be on the RENDERED doc page (CI holds the page otherwise).
 * - `note`: the Notepad lines, written plainly (humanizeNote() gives the hurried style).
 * - `page`: the recorder page id, only when it differs from the assignment page's `id`. A page
 *   filmed in several clips puts a `finding` on each `links[]` entry instead, each with its `page`.
 *
 * An actions file keeps its old export names, so the rest of the recorder and the tools are unchanged:
 *   export const { FINDING_NOTES, FINDING_EVIDENCE, KNOWN_ISSUE } = loadFindings();
 */
export interface FindingRecord {
  level?: 1 | 2;
  evidence?: DocEvidenceItem[];
  note?: string[] | string;
  page?: string;
}

export interface Findings {
  FINDING_NOTES: Record<string, string>;
  FINDING_EVIDENCE: Record<string, DocEvidenceItem[]>;
  KNOWN_ISSUE: Set<string>;
}

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

export function loadFindings(file = path.join(REPO_ROOT, 'assignment.json')): Findings {
  const out: Findings = { FINDING_NOTES: {}, FINDING_EVIDENCE: {}, KNOWN_ISSUE: new Set() };
  if (!existsSync(file)) return out;
  const pages: any[] = JSON.parse(readFileSync(file, 'utf8')).pages ?? [];
  const take = (id: string, f: FindingRecord | undefined) => {
    if (!f) return;
    const key = f.page ?? id;
    const note = Array.isArray(f.note) ? f.note.join('\n') : f.note;
    if (note) out.FINDING_NOTES[key] = note;
    if (f.evidence?.length) out.FINDING_EVIDENCE[key] = f.evidence;
    if (f.level === 2) out.KNOWN_ISSUE.add(key);
  };
  for (const p of pages) {
    take(p.id, p.finding);
    for (const link of p.links ?? []) take(p.id, link.finding);
  }
  return out;
}
