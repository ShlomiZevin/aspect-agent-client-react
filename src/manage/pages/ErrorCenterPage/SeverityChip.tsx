/** A severity as a small coloured chip, in its Hebrew name from the server's registry (#1046). */

import type { ErrorCenterResponse, ErrorSeverity } from '../../../types/manage';
import e from './ErrorCenterPage.module.css';

const SEVERITY_CLASS: Record<ErrorSeverity, string> = {
  critical: e.sevCritical, high: e.sevHigh, medium: e.sevMedium, low: e.sevLow,
};

export function SeverityChip({ id, data, title }: { id: ErrorSeverity; data: ErrorCenterResponse; title?: string }) {
  const name = data.severities.find(s => s.id === id)?.name ?? id;
  return <span className={`${e.sev} ${SEVERITY_CLASS[id]}`} title={title}>{name}</span>;
}
