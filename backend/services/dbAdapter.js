import fs from 'fs';
import path from 'path';
import { isCloudStorageConfigured } from '../cloud_storage.js';

const POSTGIS_SCHEMA_REL_PATH = 'scripts/migrate_to_postgres.sql';

function isValidPostgresUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  return /^postgres(ql)?:\/\/.+/i.test(trimmed);
}

/**
 * Safely parses scripts/migrate_to_postgres.sql to count tables, indexes,
 * PostGIS spatial indexes, extensions, and Row-Level Security policies.
 */
export function parsePostgresSchemaMetadata() {
  const schemaPath = path.resolve(POSTGIS_SCHEMA_REL_PATH);
  if (!fs.existsSync(schemaPath)) {
    return {
      available: false,
      schemaPath: POSTGIS_SCHEMA_REL_PATH,
      extensions: [],
      tableCount: 0,
      tables: [],
      indexCount: 0,
      spatialIndexCount: 0,
      rlsEnabledTableCount: 0,
      rlsPolicyCount: 0
    };
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');
  const extensions = [];
  const extMatches = sql.matchAll(/CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)/gi);
  for (const m of extMatches) {
    extensions.push(m[1].toLowerCase());
  }

  const tables = [];
  const tableMatches = sql.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)/gi);
  for (const m of tableMatches) {
    tables.push(m[1].toLowerCase());
  }

  const indexMatches = Array.from(sql.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)/gi));
  const spatialIndexMatches = Array.from(sql.matchAll(/USING\s+GIST\s*\(/gi));
  const rlsEnableMatches = Array.from(sql.matchAll(/ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi));
  const rlsPolicyMatches = Array.from(sql.matchAll(/CREATE\s+POLICY\s+([a-zA-Z0-9_]+)/gi));

  return {
    available: true,
    schemaPath: POSTGIS_SCHEMA_REL_PATH,
    extensions,
    tableCount: tables.length,
    tables,
    indexCount: indexMatches.length,
    spatialIndexCount: spatialIndexMatches.length,
    rlsEnabledTableCount: rlsEnableMatches.length,
    rlsPolicyCount: rlsPolicyMatches.length
  };
}

/**
 * ADR-002 Database Adapter status helper.
 * Reports current runtime persistence engine and PostgreSQL/PostGIS readiness
 * without exposing sensitive connection strings or credentials.
 */
export function getDbAdapterStatus() {
  const rawDbUrl = process.env.DATABASE_URL || '';
  const hasDatabaseUrl = Boolean(rawDbUrl.trim());
  const validDatabaseUrl = isValidPostgresUrl(rawDbUrl);
  const schema = parsePostgresSchemaMetadata();

  return {
    adr: 'ADR-002',
    storageEngine: validDatabaseUrl ? 'postgresql_postgis' : 'vercel_blob_or_local_json',
    engine: hasDatabaseUrl ? 'postgres-ready' : 'json-blob',
    activePersistence: validDatabaseUrl
      ? 'postgresql-postgis'
      : (isCloudStorageConfigured() ? 'vercel-blob' : 'local-json'),
    postgresConfigured: hasDatabaseUrl,
    databaseUrlValid: validDatabaseUrl,
    postgisSchemaPath: POSTGIS_SCHEMA_REL_PATH,
    postgisSchemaAvailable: schema.available,
    schema
  };
}

/**
 * Safe, non-destructive PostgreSQL migration dry-run inspector.
 * Returns exact row counts from the active in-memory/blob store ready for cutover.
 */
export function runMigrationDryRun(store) {
  const s = store && typeof store === 'object' ? store : {};
  const arrLen = key => (Array.isArray(s[key]) ? s[key].length : 0);

  const rowCounts = {
    tenants: arrLen('tenants'),
    sso_configs: arrLen('sso_configs'),
    users: arrLen('users'),
    agents: arrLen('agents'),
    batches: arrLen('batches'),
    chillers: arrLen('chillers'),
    assignments: arrLen('assignments'),
    forms: arrLen('forms'),
    form_responses: arrLen('form_responses'),
    orders: arrLen('orders'),
    tickets: arrLen('tickets'),
    workflows: arrLen('workflow_rules') + arrLen('approval_requests') + arrLen('delegations'),
    procurement: arrLen('procurement_requisitions'),
    inventory: arrLen('inventory_parts') + arrLen('warehouse_transfers'),
    finance: arrLen('credit_accounts') + arrLen('collections'),
    promotions: arrLen('promotions'),
    iot_telemetry: arrLen('iot_telemetry'),
    saved_reports: arrLen('saved_reports'),
    report_schedules: arrLen('report_schedules'),
    webhooks: arrLen('webhooks'),
    erp_sync_logs: arrLen('erp_sync_logs'),
    lake_bronze: arrLen('lake_bronze')
  };

  const totalRows = Object.values(rowCounts).reduce((acc, n) => acc + n, 0);
  const status = getDbAdapterStatus();

  return {
    executedAt: new Date().toISOString(),
    dryRun: true,
    sourceEngine: status.storageEngine,
    targetEngine: 'postgresql_postgis',
    postgresConfigured: status.postgresConfigured,
    databaseUrlValid: status.databaseUrlValid,
    schemaAvailable: status.postgisSchemaAvailable,
    rowCounts,
    totalRows,
    estimatedCutoverSeconds: Math.max(1, Math.ceil(totalRows / 500)),
    readyForCutover: status.postgisSchemaAvailable && rowCounts.tenants > 0
  };
}
