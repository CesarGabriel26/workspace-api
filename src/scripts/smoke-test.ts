import assert from 'assert';
import { Request, Response } from 'express';
import { connectDatabase, disconnectDatabase } from '../infra/database';
import { getPool } from '@raymondfox/lite-orm';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import { workspaceScheduler } from '../services/scheduler/workspace-scheduler.service';
import DevelopmentUseCase from '../usecases/dev-workflow/developmentUseCase';
import { normalizeDistilledMeeting } from '../usecases/meetings/meeting-distillation.service';
import MeetingsUseCase from '../usecases/meetings/meetingsUseCase';
import SearchInternalMessagesUseCase from '../usecases/internal-chat/searchInternalMessagesUseCase/searchInternalMessagesUseCase';
import InternalGroupsUseCase from '../usecases/internal-groups/internalGroupsUseCase';
import SearchMessagesUseCase from '../usecases/message/searchMessagesUseCase/searchMessagesUseCase';
import ReleasePackageUseCase from '../usecases/releases/releasePackageUseCase';

interface CheckResult {
  name: string;
  ok: boolean;
  detail?: string;
}

const results: CheckResult[] = [];

async function runCheck(name: string, fn: () => Promise<string | void> | string | void) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail || undefined });
    console.log(`  [OK] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err: any) {
    results.push({ name, ok: false, detail: err?.message || String(err) });
    console.error(`  [FAIL] ${name} — ${err?.message || err}`);
  }
}

async function main() {
  console.log('\nSunny Workspace API — Smoke Test Suite\n');

  // 1. Unit: Rate Limiter
  await runCheck('Rate limiter blocks after max requests with HTTP 429', () => {
    const limiter = createRateLimiter({ windowMs: 10_000, max: 2, keyPrefix: 'smoke' });
    let nextCalls = 0;
    let statusCode = 200;
    const headers: Record<string, string> = {};
    let jsonPayload: any = null;

    const req = {
      headers: { 'x-forwarded-for': '127.0.0.99' },
      ip: '127.0.0.99',
      socket: { remoteAddress: '127.0.0.99' },
    } as unknown as Request;

    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        jsonPayload = body;
        return this;
      },
    } as unknown as Response;

    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });

    assert.strictEqual(nextCalls, 2, 'Should allow first 2 requests');
    assert.strictEqual(statusCode, 429, '3rd request must return 429');
    assert.strictEqual(jsonPayload?.code, 'RATE_LIMIT_EXCEEDED');
    assert.ok(Number(headers['Retry-After']) >= 1, 'Retry-After header required');
    return '2 allowed, 3rd blocked (429 + Retry-After)';
  });

  // 2. Unit: Whisperflow Meeting Distillation Normalizer
  await runCheck('Meeting distillation normalizer maps owners, systems & filters noise', () => {
    const normalized = normalizeDistilledMeeting(
      {
        executiveSummary: '• Alinhado ajuste fiscal NFC-e',
        topics: [
          { title: 'NFC-e', summary: 'Corrigir desconto no item', startSeconds: 12.6, endSeconds: 48.2 },
          { title: '   ', summary: 'vazio' },
        ],
        decisions: ['Liberar patch ainda hoje', ''],
        actionItems: [
          {
            title: 'Corrigir cálculo de desconto',
            description: 'Ajustar arredondamento',
            suggestedType: 'dev_request',
            suggestedOwnerName: 'cesar',
            suggestedSystemName: 'erp',
            suggestedDueDate: '2026-12-30',
          },
          { title: '' },
        ],
        filteredOutCount: 3,
        filteredOutNotes: '3 trechos paralelos ignorados',
      },
      {
        users: [{ id: 'u-1', username: 'Cesar Gabriel' }],
        systems: [{ id: 's-1', name: 'Sunny ERP' }],
        defaultSystemId: null,
      },
    );

    assert.strictEqual(normalized.topics.length, 1);
    assert.strictEqual(normalized.topics[0].startSeconds, 13);
    assert.strictEqual(normalized.decisions.length, 1);
    assert.strictEqual(normalized.actionItems.length, 1);
    assert.strictEqual(normalized.actionItems[0].suggestedType, 'dev_request');
    assert.strictEqual(normalized.actionItems[0].suggestedOwnerId, 'u-1');
    assert.strictEqual(normalized.actionItems[0].suggestedSystemId, 's-1');
    assert.strictEqual(normalized.filteredOutCount, 3);
    return 'owner=u-1, system=s-1, filteredOut=3';
  });

  // Connect DB for integration checks
  await connectDatabase();
  const db = getPool();

  try {
    // 3. DB Schema Integrity (Migrations 000–011)
    await runCheck('PostgreSQL core schema & migrations 000–011', async () => {
      const requiredTables = [
        'users',
        'companies',
        'departments',
        'tickets',
        'messages',
        'kb_articles',
        'kb_media',
        'systems',
        'system_versions',
        'release_packages',
        'dev_requests',
        'developments',
        'development_relations',
        'work_item_watchers',
        'workspace_notifications',
        'meetings',
        'meeting_action_items',
        'internal_groups',
        'internal_group_channels',
        'internal_group_messages',
        'internal_group_channel_reads',
      ];
      const res = await db.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [requiredTables],
      );
      const found = new Set(res.rows.map((r) => r.table_name));
      const missing = requiredTables.filter((t) => !found.has(t));
      assert.strictEqual(missing.length, 0, `Missing tables: ${missing.join(', ')}`);
      return `${found.size}/${requiredTables.length} tables verified`;
    });

    // 4. Full-Text Message Search UseCase (Atendimento + Chat Interno)
    await runCheck('SearchMessagesUseCase executes full-text query cleanly', async () => {
      const res = await new SearchMessagesUseCase().execute({
        q: 'sistema',
        page: 1,
        pageSize: 5,
      });
      assert.ok(Array.isArray(res.items), 'items must be an array');
      assert.strictEqual(typeof res.pagination.totalItems, 'number');
      return `${res.pagination.totalItems} matches found`;
    });

    await runCheck('SearchInternalMessagesUseCase executes scoped search cleanly', async () => {
      const userRes = await db.query<{ id: string }>(`SELECT id FROM users LIMIT 1`);
      const viewerId = userRes.rows[0]?.id || '00000000-0000-0000-0000-000000000000';
      const res = await new SearchInternalMessagesUseCase().execute(viewerId, {
        q: 'a',
        page: 1,
        pageSize: 5,
      });
      assert.ok(Array.isArray(res.items), 'items must be an array');
      assert.strictEqual(typeof res.pagination.totalItems, 'number');
      return `${res.pagination.totalItems} internal DM matches found`;
    });

    await runCheck('InternalGroupsUseCase lists public servers, channels & searches cleanly', async () => {
      const userRes = await db.query<{ id: string; username: string; department: string; role: string }>(
        `SELECT id, username, department, role FROM users LIMIT 1`,
      );
      const u = userRes.rows[0];
      const actor = {
        userId: u?.id || '00000000-0000-0000-0000-000000000000',
        username: u?.username || 'smoke',
        department: u?.department || 'Suporte',
        role: u?.role || 'admin',
      };
      const uc = new InternalGroupsUseCase();
      const groups = await uc.listGroups(actor.userId, actor.role === 'admin');
      assert.ok(Array.isArray(groups) && groups.length > 0, 'Expected seeded public servers');
      const searchRes = await uc.searchMessages(actor, { q: 'a', page: 1, pageSize: 5 });
      assert.ok(Array.isArray(searchRes.items));
      return `${groups.length} servers, ${groups.reduce((s: number, g: any) => s + g.channels.length, 0)} channels`;
    });

    // 5. Refactored DevelopmentUseCase.list
    await runCheck('DevelopmentUseCase.list (with watchers & Jira relations)', async () => {
      const list = await new DevelopmentUseCase().list();
      assert.ok(Array.isArray(list), 'list must be an array');
      return `${list.length} developments loaded`;
    });

    // 6. Refactored ReleasePackageUseCase.listPackages & listImpactedClients
    await runCheck('ReleasePackageUseCase.listPackages & listImpactedClients', async () => {
      const uc = new ReleasePackageUseCase();
      const pkgs = await uc.listPackages();
      assert.ok(Array.isArray(pkgs), 'packages must be an array');
      if (pkgs.length > 0) {
        const impacted = await uc.listImpactedClients(pkgs[0].id);
        assert.ok(Array.isArray(impacted.items));
        return `${pkgs.length} packages, latest impacted=${impacted.items.length}`;
      }
      return '0 packages (query valid)';
    });

    // 7. Refactored MeetingsUseCase.list
    await runCheck('MeetingsUseCase.list executes cleanly', async () => {
      const userRes = await db.query<{ id: string }>(`SELECT id FROM users LIMIT 1`);
      const viewerId = userRes.rows[0]?.id || '00000000-0000-0000-0000-000000000000';
      const meetings = await new MeetingsUseCase().list(viewerId);
      assert.ok(Array.isArray(meetings));
      return `${meetings.length} meetings accessible`;
    });

    // 8. Scheduler status & safe cleanup pass
    await runCheck('WorkspaceSchedulerService status & orphan/session sweep', async () => {
      const status = workspaceScheduler.getStatus();
      assert.ok(status.status === 'UP' || status.status === 'DOWN');
      await workspaceScheduler.cleanupOrphansAndSessions();
      return `status=${status.status}, cleanup executed cleanly`;
    });
  } finally {
    await disconnectDatabase();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nResumo: ${results.length - failed.length}/${results.length} checks aprovados.\n`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
