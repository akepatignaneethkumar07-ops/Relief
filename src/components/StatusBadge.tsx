import React from 'react';

type Tone = 'red' | 'amber' | 'green' | 'teal' | 'gray' | 'navy';

const TONE_MAP: Record<Tone, string> = {
  red: 'bg-red-50 text-red-700 border-red-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  gray: 'bg-slate-100 text-slate-600 border-slate-200',
  navy: 'bg-slate-800 text-white border-slate-700',
};

export function resolveTone(value: string): Tone {
  switch (value) {
    case 'Critical':
    case 'Blocked':
    case 'Closed':
    case 'Expired':
    case 'Unavailable':
    case 'Warning':
    case 'Failed':
    case 'Cancelled':
      return 'red';
    case 'High':
    case 'Caution':
    case 'Delayed':
    case 'Limited':
    case 'Low':
    case 'Watch':
    case 'Advisory':
    case 'Maintenance':
    case 'Proposed':
    case 'Planning':
      return 'amber';
    case 'Open':
    case 'Available':
    case 'Operational':
    case 'Delivered':
    case 'Fulfilled':
    case 'Approved':
    case 'Success':
    case 'Passed':
    case 'Normal':
      return 'green';
    case 'In Transit':
    case 'Picked Up':
    case 'Assigned':
    case 'New':
    case 'Pending':
      return 'teal';
    default:
      return 'gray';
  }
}

interface StatusBadgeProps {
  label: string;
  tone?: Tone;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ label, tone }) => {
  const resolved = tone ?? resolveTone(label);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${TONE_MAP[resolved]}`}
    >
      {label}
    </span>
  );
};
