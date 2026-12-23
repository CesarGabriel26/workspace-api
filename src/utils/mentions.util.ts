import { User } from '../entities';

function normalizeForMatch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ResolvedMentions {
  userIds: string[];
  usernames: string[];
}

/**
 * Resolve menções `@Nome` a partir de IDs explícitos enviados pelo autocomplete
 * e/ou do texto da mensagem/comentário, suportando nomes compostos (ex.: `@Cesar Gabriel`)
 * sem colidir em primeiro nome quando há homônimos.
 */
export function resolveMentionedUsers(
  text: string,
  explicitUserIds: string[] | undefined,
  activeUsers: Array<Pick<User, 'id' | 'username'>>,
  actorUserId?: string | null,
): ResolvedMentions {
  const byId = new Map<string, Pick<User, 'id' | 'username'>>();
  for (const user of activeUsers) {
    if (user?.id && user?.username) {
      byId.set(user.id, user);
    }
  }

  const matchedIds = new Set<string>();

  // 1) IDs explícitos selecionados via autocomplete no frontend
  if (Array.isArray(explicitUserIds)) {
    for (const id of explicitUserIds) {
      if (id && id !== actorUserId && byId.has(id)) {
        matchedIds.add(id);
      }
    }
  }

  const normalizedText = normalizeForMatch(text || '');
  if (normalizedText.includes('@')) {
    // 2) Match por nome completo (ordenado do mais longo para o mais curto)
    const sorted = [...activeUsers]
      .filter((u) => u?.id && u?.username && u.id !== actorUserId)
      .sort((a, b) => b.username.length - a.username.length);

    let remaining = normalizedText;
    for (const user of sorted) {
      const normalizedName = normalizeForMatch(user.username);
      if (!normalizedName) continue;
      const pattern = new RegExp(
        `(^|[\\s([{"',;:!?])@${escapeRegExp(normalizedName)}(?=$|[\\s)\\]}"',.;:!?])`,
        'g',
      );
      if (pattern.test(remaining)) {
        matchedIds.add(user.id);
        remaining = remaining.replace(pattern, '$1');
      }
    }

    // 3) Fallback por primeiro nome somente se for único entre os usuários ativos
    const firstNameCounts = new Map<string, number>();
    for (const user of activeUsers) {
      const first = normalizeForMatch(user.username).split(/\s+/)[0];
      if (first) firstNameCounts.set(first, (firstNameCounts.get(first) || 0) + 1);
    }

    const tokenMatches = remaining.match(/(?:^|[\s([{"',;:!?])@([a-z0-9._-]{2,})/g) || [];
    for (const rawToken of tokenMatches) {
      const token = rawToken.slice(rawToken.indexOf('@') + 1);
      if (!token) continue;
      if (firstNameCounts.get(token) !== 1) continue;
      const found = sorted.find(
        (u) => normalizeForMatch(u.username).split(/\s+/)[0] === token,
      );
      if (found) matchedIds.add(found.id);
    }
  }

  const userIds = Array.from(matchedIds);
  const usernames = userIds
    .map((id) => byId.get(id)?.username)
    .filter((name): name is string => Boolean(name));

  return { userIds, usernames };
}
