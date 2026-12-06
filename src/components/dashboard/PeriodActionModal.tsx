import React from 'react';
import { ConfirmModal } from '@/components/Modal';
import { MESES } from '@/lib/constants';

interface PeriodActionModalProps {
  action: 'cerrar' | 'reabrir' | null;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
  anio: number;
  mes: number;
}

export function PeriodActionModal({
  action,
  onClose,
  onConfirm,
  loading,
  anio,
  mes,
}: PeriodActionModalProps) {
  if (!action) return null;

  return (
    <ConfirmModal
      open={Boolean(action)}
      onClose={onClose}
      onConfirm={onConfirm}
      loading={loading}
      danger={action === 'reabrir'}
      title={
        action === 'cerrar'
          ? `Cerrar ${MESES[mes - 1]} ${anio}`
          : `Reabrir ${MESES[mes - 1]} ${anio}`
      }
      message={
        action === 'cerrar'
          ? `Al cerrar el mes se congelará la foto exacta de todas las empresas, trabajadoras asignadas y controles actuales. Los cambios futuros en convenios o bajas no alterarán este mes.`
          : `Al reabrir el mes se volverá a permitir marcar o desmarcar controles y editar notas de este periodo.`
      }
      confirmLabel={action === 'cerrar' ? 'Cerrar e Inmovilizar Mes' : 'Reabrir Mes'}
    />
  );
}
