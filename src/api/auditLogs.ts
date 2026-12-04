import { apiClient } from './client';

export interface AuditLogFilterParams {
  from?: string;
  to?: string;
  category?: string;
  entityType?: string;
  action?: string;
  actorType?: string;
  correlationId?: string;
  includeNotifications?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogItem {
  id: string;
  actorAccountId: string | null;
  actorName: string | null;
  actorUsername: string | null;
  actorType: string;
  action: string;
  entityType: string;
  entityId: string;
  entityDisplayName: string | null;
  changes: string;
  reason: string | null;
  source: string;
  ipAddress: string | null;
  correlationId: string | null;
  occurredAt: string;
  recordedAt: string;
  relatedCount: number;
}

export interface AuditLogSummary {
  totalCount: number;
  financeCount: number;
  securityCount: number;
  operationsCount: number;
  systemActorCount: number;
  hiddenNotificationCount: number;
}

export interface PagedAuditLogs {
  items: AuditLogItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  summary?: AuditLogSummary | null;
}

function buildQuery(params: AuditLogFilterParams): Record<string, string | number | boolean> {
  const query: Record<string, string | number | boolean> = {};
  if (params.from) query.from = params.from;
  if (params.to) query.to = params.to;
  if (params.category && params.category !== 'all') query.category = params.category;
  if (params.entityType) query.entityType = params.entityType;
  if (params.action) query.action = params.action;
  if (params.actorType) query.actorType = params.actorType;
  if (params.correlationId) query.correlationId = params.correlationId;
  if (params.includeNotifications !== undefined) query.includeNotifications = params.includeNotifications;
  if (params.search) query.search = params.search;
  if (params.page) query.page = params.page;
  if (params.pageSize) query.pageSize = params.pageSize;
  return query;
}

export const auditLogsApi = {
  async search(params: AuditLogFilterParams): Promise<PagedAuditLogs> {
    return (await apiClient.get<PagedAuditLogs>('/audit-logs', { params: buildQuery(params) })).data;
  },

  async related(correlationId: string): Promise<AuditLogItem[]> {
    const res = await apiClient.get<AuditLogItem[]>('/audit-logs/related', {
      params: { correlationId },
    });
    return res.data;
  },
};
