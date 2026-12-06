'use client';

import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface CccCopyButtonProps {
  ccc: string;
  className?: string;
  showText?: boolean;
}

export function CccCopyButton({ ccc, className = '', showText = false }: CccCopyButtonProps) {
  const [copied, setCopied] = useState(false);

  if (!ccc) return null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      // Copy without spaces for direct SILTRA/TGSS compatibility
      const clean = ccc.replace(/\s+/g, '');
      await navigator.clipboard.writeText(clean);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fallback
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? '¡CCC copiado sin espacios!' : 'Copiar CCC para SILTRA / TGSS'}
      className={`inline-flex items-center gap-1 p-1 rounded-md transition-all cursor-pointer ${
        copied
          ? 'bg-emerald-100 text-emerald-700'
          : 'text-slate-400 hover:text-sky-600 hover:bg-slate-100'
      } ${className}`}
    >
      {copied ? (
        <>
          <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
          {showText && <span className="text-[10px] font-bold text-emerald-700">Copiado</span>}
        </>
      ) : (
        <>
          <Copy className="w-3 h-3" />
          {showText && <span className="text-[10px] text-slate-500">Copiar</span>}
        </>
      )}
    </button>
  );
}
