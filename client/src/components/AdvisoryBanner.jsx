import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const ADVISORY_TEXT =
  'Advisory simulation only. Fictional priority categories are not medically validated triage. All patients and results are synthetic.';

export default function AdvisoryBanner({ compact = false, text = ADVISORY_TEXT }) {
  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'
      }`}
    >
      <ShieldAlert className={`${compact ? 'h-4 w-4' : 'h-5 w-5'} mt-0.5 flex-shrink-0 text-amber-600`} aria-hidden="true" />
      <p className="leading-relaxed">
        <strong className="font-semibold">Advisory &amp; Fictional Data:</strong> {text}
      </p>
    </div>
  );
}
