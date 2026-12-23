import { DevelopmentStatus, DevRequestStatus } from '../entities';

export const DEV_REQUEST_STATUS_LABELS: Record<DevRequestStatus, string> = {
  nova: 'Nova',
  em_analise: 'Em análise',
  aguardando_cliente: 'Aguardando cliente',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  concluida: 'Concluída',
};

export const VALID_DEV_STATUSES: DevelopmentStatus[] = [
  'backlog',
  'backlog_refinado',
  'em_progresso',
  'pausado',
  'a_testar',
  'em_teste',
  'a_liberar',
  'em_producao',
  'conferido',
  'entregas_versoes',
];

export const DONE_DEV_STATUSES = new Set<DevelopmentStatus>([
  'em_producao',
  'conferido',
  'entregas_versoes',
]);

export const DEV_STATUS_LABELS: Record<DevelopmentStatus, string> = {
  backlog: 'Backlog',
  backlog_refinado: 'Backlog Refinado',
  em_progresso: 'Em progresso - Ongoing',
  pausado: 'Pausado',
  a_testar: 'A Testar',
  em_teste: 'Em teste - In test',
  a_liberar: 'A liberar - Deploy / Revisar Manuais',
  em_producao: 'Em Produção - Done',
  conferido: 'Conferido',
  entregas_versoes: 'Entregas / Versões',
};
