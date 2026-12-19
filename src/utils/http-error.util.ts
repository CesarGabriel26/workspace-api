export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function httpError(status: number, message: string, code: string): HttpError {
  return new HttpError(status, message, code);
}

export function isSupervisorOrAdmin(role?: string | null): boolean {
  const normalized = (role || '').trim().toLowerCase();
  return normalized === 'admin' || normalized === 'supervisor';
}

export function requireSupervisorOrAdmin(role?: string | null): void {
  if (!isSupervisorOrAdmin(role)) {
    throw httpError(403, 'Permissão insuficiente para executar esta ação.', 'FORBIDDEN');
  }
}
