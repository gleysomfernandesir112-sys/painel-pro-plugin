/**
 * Bouquets disponíveis para um Servidor: os vinculados a ele + os globais (sem servidor).
 * Sem servidor escolhido, devolve todos. Bouquets inativos ficam de fora.
 */
export function bouquetsForServer<T extends { server_id?: string | null; status?: string }>(
  bouquets: T[],
  serverId?: string | null,
): T[] {
  const active = (bouquets || []).filter((b) => !b.status || b.status === 'active');
  if (!serverId) return active;
  return active.filter((b) => !b.server_id || String(b.server_id) === String(serverId));
}

/** Mantém o bouquet atual se ele vale para o servidor; senão escolhe o primeiro do servidor (ou ''). */
export function pickBouquetForServer<T extends { id: string; server_id?: string | null; status?: string }>(
  bouquets: T[],
  serverId: string | null | undefined,
  current: string,
): string {
  const list = bouquetsForServer(bouquets, serverId);
  if (current && list.some((b) => String(b.id) === String(current))) return current;
  const own = list.find((b) => serverId && String(b.server_id || '') === String(serverId));
  return String((own || list[0])?.id || '');
}
