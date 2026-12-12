export {
  DB_PATH,
  getDb,
  getCachedStatement,
  clearStatementCache,
  closeDbAndClearCache,
} from './db/client';
export type {
  DbEmpresaDashboardRow,
  DbControlDashboardRow,
  DbCheckDashboardRow,
  DbNotaDashboardRow,
} from './db/client';

export { getSetting, setSetting } from './db/settings';

export {
  logAudit,
  getRecentAuditLogs,
  getEmpresaAuditLogs,
} from './db/audit';

export {
  getAllConvenios,
  getConvenioById,
  createConvenio,
  updateConvenio,
  deleteConvenio,
  addConvenioControl,
  updateConvenioControl,
  reorderConvenioControls,
  deleteConvenioControl,
} from './db/convenios';

export {
  getEmpresaById,
  getAllEmpresas,
  validateForeignKeysForEmpresa,
  createEmpresa,
  updateEmpresa,
  bulkUpdateEmpresas,
  deleteEmpresa,
  importEmpresasBulk,
  clearAllEmpresasAndLogs,
} from './db/empresas';
export type { ImportEmpresaRow } from './db/empresas';

export {
  isPeriodoCerrado,
  getPeriodChecksum,
  getDashboardMensual,
  toggleControlMensual,
  toggleEmpresaCompletaMensual,
  toggleBatchControlMensual,
  saveNotaMensual,
  cerrarPeriodoMensual,
  reabrirPeriodoMensual,
} from './db/controles-mensuales';

export {
  createConsistentBackup,
  createEncryptedBackup,
  decryptBackupBuffer,
  getDbDiagnostics,
  optimizeDatabase,
  restoreDatabaseFromFile,
} from './db/backups';
