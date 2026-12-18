import { AlertTriangle, CheckCircle2, Info, MinusCircle, XCircle } from 'lucide-react';

interface StatusTextProps {
  status: string;
}

export function StatusText({ status }: StatusTextProps) {
  const normalized = status.toUpperCase();

  if (normalized === 'SUCCESS' || normalized === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{normalized}</span>
      </span>
    );
  }

  if (normalized === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{normalized}</span>
      </span>
    );
  }

  if (normalized === 'PASS WITH WARNINGS' || normalized === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{normalized}</span>
      </span>
    );
  }

  if (normalized === 'INFO') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
        <Info className="w-3.5 h-3.5 shrink-0" />
        <span>{normalized}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{normalized}</span>
    </span>
  );
}
