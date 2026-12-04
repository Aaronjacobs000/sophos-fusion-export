/**
 * Sophos ITDR (Identity Threat Detection and Response), from the Identity,
 * Identity Findings, Identity Posture and Dark Web Intelligence GraphQL APIs
 * v1 (documented on developer.sophos.com since 03/12/2026), on the same Sophos
 * Fusion GraphQL endpoint as cases and detections.
 *
 * Each run reads:
 *   - the identity providers and their health. None means no Sophos ITDR on
 *     the tenant, and that one request is all the run spends;
 *   - each provider's posture report status and last run;
 *   - every identity, every finding (any status), the posture checks and every
 *     breach record, as today's snapshot or the current state;
 *   - the tenant's identity risk score per day, from local midnight 30 days ago
 *     (or the last read, after a gap); a backfill reads backfillDays of it.
 *
 * What the live endpoint did on 05/12/2026: a tenant without ITDR answers an
 * empty provider list, empty identities, findings and breaches, and still the
 * full list of checks. identityPostures needs a provider ID ("missing identity
 * provider id" without one), although the schema has it optional. The risk
 * score is calculated about once a day (05:00 UTC), with intervalStart and
 * intervalEnd both the calculation time; a range of up to 400 days comes back
 * in one request. findingOverallRisk is not read: on a tenant with no findings
 * it is an error rather than an empty answer, and the daily entries carry the
 * same score.
 *
 * Leaked passwords: no request selects a breach's maskedPassword, a finding's
 * result (a credential leak finding's result holds match.masked_password) or
 * the finding history (whose first entry repeats it). The mappers below copy
 * named fields only, so a field Sophos adds to an answer can't reach a file.
 *
 * Identity names, user names, emails and job titles, the subject names of
 * findings, dismissal comments and leaked user names are personal data: they
 * are written only with the personal data switch on. external_id, the
 * provider's object ID for an identity, is always written so findings and
 * breaches join to identities.
 */

import { IDENTITIES, IDENTITY_BREACHES, IDENTITY_CHECKS, IDENTITY_FINDINGS, IDENTITY_POSTURES, IDENTITY_PROVIDERS, IDENTITY_RISK } from "../sophos/documents.js";
import { isForbidden, isNotOnFusion } from "../sophos/session.js";
import type { Row } from "../store/csv.js";
import { dateKey, daysBetween, isoSeconds, localDate, localDaysAgo, startOfLocalDay, toDate } from "../time.js";
import { store, type Dataset, type RunContext } from "./context.js";

/** Identities and findings a request reads. The live API answered 1000 of each in one request on 05/12/2026. */
export const IDENTITY_PAGE_SIZE = 1000;
/** Breaches a request reads, the documented maximum. */
export const BREACH_PAGE_SIZE = 500;
/** Days of the identity risk score a run reads again. */
export const IDENTITY_RISK_TRAILING_DAYS = 30;
const MAX_PAGES = 100;
const MAX_RISK_DAYS = 400;

type Raw = Record<string, unknown>;

function record(value: unknown): Raw {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
}

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function bool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

/** Strings joined with |, in the order Sophos sent them, without blanks or repeats. */
function joined(value: unknown): string | null {
  const items = [...new Set((Array.isArray(value) ? value : []).map(text).filter((v): v is string => !!v))];
  return items.length ? items.join("|") : null;
}

const RANK: Readonly<Record<string, number>> = { CRITICAL: 5, HIGH: 4, MEDIUM: 3, LOW: 2, INFO: 1, INFORMATIONAL: 1 };

/** 5 CRITICAL, 4 HIGH, 3 MEDIUM, 2 LOW, 1 INFO or INFORMATIONAL, 0 otherwise. */
export function identityRank(label: unknown): number {
  return typeof label === "string" ? (RANK[label.toUpperCase()] ?? 0) : 0;
}

// ---------------------------------------------------------------- mappers

export function mapIdentityProvider(raw: Raw, health: ReadonlyMap<string, string>, lastReportAt: unknown, tenantId: string): Row {
  const id = text(raw.id);
  return {
    tenant_id: tenantId,
    provider_id: id,
    provider_name: text(raw.name),
    provider_type: text(raw.type),
    status: text(raw.status),
    health: (id && health.get(id)) || null,
    is_primary: bool(raw.primary),
    created_at: isoSeconds(raw.createdAt),
    updated_at: isoSeconds(raw.updatedAt),
    disabled_at: isoSeconds(raw.disabledAt),
    credential_expires_at: isoSeconds(raw.expiration),
    last_report_at: isoSeconds(lastReportAt),
  };
}

export function mapPostureReport(raw: Raw, providerId: string, tenantId: string, snapshotDate: string): Row {
  const definition = record(raw.definition);
  const metrics = record(raw.metrics);
  return {
    tenant_id: tenantId,
    snapshot_date: snapshotDate,
    provider_id: text(raw.providerId) ?? providerId,
    report_type: text(definition.type),
    report_description: text(definition.description),
    status: text(raw.status),
    run_interval: text(definition.defaultRunInterval),
    started_at: isoSeconds(metrics.startTime),
    ended_at: isoSeconds(metrics.endTime),
    attempts: num(metrics.attempts),
    error_count: Array.isArray(metrics.errors) ? metrics.errors.length : 0,
  };
}

export interface IdentityCounts {
  /** Open findings per subject ID. */
  openFindings: Map<string, number>;
  /** Active breaches per external ID of the linked identity. */
  activeBreaches: Map<string, number>;
}

const pair = (provider: string | null, id: string | null) => `${provider ?? ""}\u0001${id ?? ""}`;
const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

/**
 * Open findings and active breaches per identity, from this run's findings and
 * breaches, matched on the identity's external ID alone: a credential leak
 * finding about an on-premises account can come from the Microsoft Entra ID
 * provider (measured 05/12/2026), and external IDs are provider object IDs
 * (UUIDs), so they don't collide across providers.
 */
export function identityCounts(findings: readonly Raw[], breaches: readonly Raw[]): IdentityCounts {
  const openFindings = new Map<string, number>();
  for (const f of findings) {
    const id = text(record(f.primaryReference).id);
    if (id && text(f.status) === "OPEN") bump(openFindings, id);
  }
  const activeBreaches = new Map<string, number>();
  for (const b of breaches) {
    const id = text(record(b.identity).externalId);
    if (id && b.isActive === true) bump(activeBreaches, id);
  }
  return { openFindings, activeBreaches };
}

export function mapIdentity(raw: Raw, counts: IdentityCounts, tenantId: string, snapshotDate: string, now: Date): Row {
  const provider = record(raw.provider);
  const providerId = text(provider.id);
  const externalId = text(raw.externalId);
  const lastActive = toDate(raw.lastActiveAt);
  return {
    tenant_id: tenantId,
    snapshot_date: snapshotDate,
    provider_id: providerId,
    external_id: externalId,
    provider_type: text(provider.type),
    display_name: text(raw.displayName),
    user_names: joined(raw.userNames),
    emails: joined(raw.emails),
    title: text(raw.title),
    department: text(raw.department),
    status: text(raw.status),
    employee_type: text(raw.employeeType),
    is_admin: bool(raw.isAdmin),
    is_guest: bool(raw.isGuest),
    has_mfa: bool(raw.hasMfa),
    has_passwordless_mfa: bool(raw.hasPasswordlessMfa),
    primary_mfa_method: text(raw.primaryMfaMethod),
    mfa_methods: joined(raw.mfaMethods),
    is_compromised: bool(raw.isCompromised),
    is_vip: bool(raw.isVip),
    is_cloud_only: bool(raw.isCloudOnly),
    is_agent: bool(raw.isAgent),
    risk_score: num(raw.riskScore),
    risk_severity: text(raw.riskScoreSeverity),
    risk_rank: identityRank(raw.riskScoreSeverity),
    icon: text(raw.icon),
    tags: joined(raw.tags),
    country: text(raw.country),
    usage_location: text(raw.usageLocation),
    on_premises_domain: text(raw.onPremiseDomainName),
    created_at: isoSeconds(raw.createdAt),
    last_active_at: isoSeconds(raw.lastActiveAt),
    days_since_active: lastActive ? Math.max(0, daysBetween(lastActive, now)) : null,
    last_password_change_at: isoSeconds(raw.lastPasswordChangeAt),
    open_findings: (externalId && counts.openFindings.get(externalId)) || 0,
    active_breaches: (externalId && counts.activeBreaches.get(externalId)) || 0,
  };
}

export function mapIdentityFinding(raw: Raw, tenantId: string, timeZone: string, now: Date): Row {
  const check = record(raw.check);
  const subject = record(raw.primaryReference);
  const firstSeen = localDate(raw.firstSeen, timeZone);
  const breachSources = list(raw.otherReferences).filter((r) => r.derivedType === "IDENTITY_BREACH").map((r) => r.id);
  return {
    tenant_id: tenantId,
    finding_id: text(raw.id),
    status: text(raw.status),
    severity: num(raw.severity),
    severity_label: text(raw.severityLabel),
    severity_rank: identityRank(raw.severityLabel),
    confidence: num(raw.confidenceScore),
    is_new: bool(raw.isNew),
    check_id: text(check.id),
    check_title: text(check.title),
    category: text(check.category),
    check_provider_type: text(check.providerType),
    provider_id: text(record(raw.source).id),
    subject_type: text(subject.derivedType),
    subject_object_type: text(subject.type),
    subject_id: text(subject.id),
    subject_name: text(subject.displayName),
    first_seen_at: isoSeconds(raw.firstSeen),
    first_seen_local_date: firstSeen,
    first_seen_date_key: dateKey(firstSeen),
    last_seen_at: isoSeconds(raw.lastSeen),
    last_modified_at: isoSeconds(raw.lastModified),
    closed_at: isoSeconds(raw.closedAt),
    status_comment: text(raw.statusComments),
    case_ids: joined(raw.caseIDs),
    detection_ids: joined(raw.detectionIDs),
    breach_source_ids: joined(breachSources),
    check_version: text(raw.checkVersion),
    exported_at: isoSeconds(now),
  };
}

/** Findings and open findings per check ID, from mapped finding rows. */
export function findingsByCheck(findings: readonly Row[]): Map<string, { findings: number; open: number }> {
  const out = new Map<string, { findings: number; open: number }>();
  for (const f of findings) {
    if (!f.check_id) continue;
    const c = out.get(String(f.check_id)) ?? { findings: 0, open: 0 };
    c.findings++;
    if (f.status === "OPEN") c.open++;
    out.set(String(f.check_id), c);
  }
  return out;
}

export function mapIdentityCheck(raw: Raw, counts: ReadonlyMap<string, { findings: number; open: number }>, tenantId: string): Row {
  const id = text(raw.id);
  const own = (id && counts.get(id)) || { findings: 0, open: 0 };
  return {
    tenant_id: tenantId,
    check_id: id,
    title: text(raw.title),
    category: text(raw.category),
    provider_type: text(raw.providerType),
    severity: num(raw.severity),
    severity_label: text(raw.severityLabel),
    severity_rank: identityRank(raw.severityLabel),
    tags: joined(raw.tags),
    enabled: bool(raw.enabled),
    ignored: bool(raw.ignored),
    auto_resolution_disabled: bool(raw.autoResolutionDisabled),
    version: text(raw.version),
    published_at: isoSeconds(raw.published),
    last_modified_at: isoSeconds(raw.lastModified),
    findings: own.findings,
    open_findings: own.open,
    description: text(raw.description),
    risk: text(raw.risk),
    remediation: text(raw.remediation),
  };
}

/** One row per local day: the day's latest calculation. */
export function identityRiskDaily(entries: readonly Raw[], tenantId: string, timeZone: string): Row[] {
  const byDay = new Map<string, Row>();
  for (const e of entries) {
    const at = isoSeconds(e.intervalStart);
    const day = localDate(e.intervalStart, timeZone);
    if (!at || !day) continue;
    const prior = byDay.get(day);
    if (prior && String(prior.calculated_at) >= at) continue;
    byDay.set(day, {
      tenant_id: tenantId,
      local_date: day,
      date_key: dateKey(day),
      calculated_at: at,
      risk: num(e.risk),
      risk_label: text(e.label),
      risk_rank: identityRank(e.label),
      finding_count: num(e.findingCount),
    });
  }
  return [...byDay.values()];
}

export function mapIdentityBreach(raw: Raw, tenantId: string, timeZone: string, now: Date): Row {
  const source = record(raw.source);
  const identity = record(raw.identity);
  const published = localDate(raw.publishDate, timeZone);
  return {
    tenant_id: tenantId,
    breach_id: text(raw.thirdpartyId),
    source_id: text(source.id),
    source: text(source.source),
    source_title: text(source.title),
    source_description: text(source.description),
    breach_date: isoSeconds(source.breachDate),
    leaked_date: isoSeconds(source.leakedDate),
    published_at: isoSeconds(raw.publishDate),
    published_local_date: published,
    published_date_key: dateKey(published),
    domain: text(raw.domain),
    username: text(raw.username),
    is_active: bool(raw.isActive),
    has_plaintext_password: bool(raw.plaintextPassword),
    has_password_hash: bool(raw.hashPassword),
    updated_at: isoSeconds(raw.updatedAt),
    inactive_at: isoSeconds(raw.inactiveAt),
    provider_id: text(record(identity.provider).id),
    external_id: text(identity.externalId),
    exported_at: isoSeconds(now),
  };
}

/** One entry per key, the last one read winning. */
export function uniqueBy(entries: readonly Raw[], key: (r: Raw) => string | null): Raw[] {
  const out = new Map<string, Raw>();
  for (const e of entries) {
    const k = key(e);
    if (k) out.set(k, e);
  }
  return [...out.values()];
}

const identityKey = (r: Raw) => {
  const id = text(r.externalId);
  return id ? pair(text(record(r.provider).id), id) : null;
};

// ---------------------------------------------------------------- reads

async function query<T extends object>(ctx: RunContext, document: string, variables: Record<string, unknown> = {}): Promise<T> {
  const { data, warnings } = await ctx.session.graphql<T>(document, variables);
  for (const w of warnings) ctx.warn(`Identity partial response: ${w}`);
  return data;
}

/** Offset pages until Sophos's total is reached or a page comes back short. */
async function readPages(ctx: RunContext, what: string, pageSize: number, read: (offset: number) => Promise<{ total: number | null; entries: Raw[] }>): Promise<{ list: Raw[]; total: number }> {
  const out: Raw[] = [];
  let total = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await read(page * pageSize);
    if (page === 0) total = result.total ?? 0;
    out.push(...result.entries);
    if (result.entries.length < pageSize || out.length >= total) return { list: out, total };
  }
  ctx.warn(`Stopped reading ${what} after ${MAX_PAGES} pages (${out.length} read).`);
  return { list: out, total };
}

function checkTotal(ctx: RunContext, what: string, expected: number, got: number): void {
  if (got !== expected) ctx.warn(`Sophos said ${expected} ${what}; the pages returned ${got}.`);
}

/** The first local day of the risk window this run reads. */
export function riskWindowStart(ctx: RunContext): string {
  const { now, timeZone, mode, backfillDays } = ctx.options;
  if (mode === "backfill") return localDaysAgo(now, Math.min(backfillDays, MAX_RISK_DAYS), timeZone);
  let day = localDaysAgo(now, IDENTITY_RISK_TRAILING_DAYS, timeZone);
  // A run after a gap reads from the day of the last read, up to the cap.
  const readTo = localDate(ctx.watermarks.get(ctx.tenantId).identityRiskReadTo, timeZone);
  if (readTo && readTo < day) day = readTo;
  const cap = localDaysAgo(now, MAX_RISK_DAYS, timeZone);
  return day < cap ? cap : day;
}

export const IDENTITY_TABLES = [
  "dim_identity_provider",
  "fact_identity_snapshot",
  "fact_identity_finding",
  "dim_identity_check",
  "fact_identity_risk_daily",
  "fact_identity_breach",
  "fact_identity_posture_snapshot",
] as const;

export const identityDataset: Dataset = {
  name: "identity",
  description: "Sophos ITDR: identity providers, identities, findings, posture checks and reports, the daily identity risk score and leaked credentials.",
  async run(ctx: RunContext) {
    const { now, timeZone } = ctx.options;
    const tenantId = ctx.tenantId;
    const snapshotDate = localDate(now, timeZone)!;
    const none = (note: string) => ({ rows: Object.fromEntries(IDENTITY_TABLES.map((t) => [t, 0])), notes: [note] });
    const ofTenant = (r: Row) => r.tenant_id === tenantId;
    const onSnapshot = (r: Row) => r.tenant_id === tenantId && r.snapshot_date === snapshotDate;

    let overview: Raw;
    try {
      overview = await query<Raw>(ctx, IDENTITY_PROVIDERS);
    } catch (error) {
      if (isNotOnFusion(error)) return none("The tenant is not on Sophos Fusion, so there is no identity data.");
      if (isForbidden(error)) {
        ctx.warn("Sophos refused the identity APIs for this credential, so the identity tables were not updated. Give the credential a role that can read Sophos ITDR, or leave identity out of datasets.");
        return none("Sophos refused the identity APIs for this credential.");
      }
      throw error;
    }
    const providers = list(overview.identityProviders).filter((p) => text(p.id));
    if (!providers.length) {
      store(ctx, "dim_identity_provider").remove(ofTenant);
      store(ctx, "dim_identity_check").remove(ofTenant);
      store(ctx, "fact_identity_snapshot").remove(onSnapshot);
      store(ctx, "fact_identity_posture_snapshot").remove(onSnapshot);
      return none("No Sophos ITDR on this tenant: Sophos holds no identity provider for it.");
    }
    const health = new Map<string, string>();
    for (const h of list(overview.identityProviderHealthStatuses)) {
      const id = text(h.provider);
      const status = text(h.health);
      if (id && status) health.set(id, status);
    }

    // Posture report status per provider. One provider failing is a warning, not a failed data set.
    const postureRows: Row[] = [];
    const lastReport = new Map<string, unknown>();
    for (const p of providers) {
      const providerId = text(p.id)!;
      try {
        const data = await query<Raw>(ctx, IDENTITY_POSTURES, { provider: providerId });
        lastReport.set(providerId, data.lastRanReportTime);
        for (const r of list(data.identityPostures)) {
          const row = mapPostureReport(r, providerId, tenantId, snapshotDate);
          if (row.report_type) postureRows.push(row);
        }
      } catch (error) {
        ctx.warn(`Sophos did not return the posture reports for identity provider ${providerId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    const identities = await readPages(ctx, "identities", IDENTITY_PAGE_SIZE, async (offset) => {
      const page = record((await query<Raw>(ctx, IDENTITIES, { input: { offset: { offset, limit: IDENTITY_PAGE_SIZE }, sortBy: "CREATED_AT", sortOrder: "ASC" } })).identities);
      return { total: num(page.total), entries: list(page.identities) };
    });
    const findings = await readPages(ctx, "identity findings", IDENTITY_PAGE_SIZE, async (offset) => {
      const page = record((await query<Raw>(ctx, IDENTITY_FINDINGS, { paging: { limit: IDENTITY_PAGE_SIZE, offset } })).findings);
      return { total: num(page.total), entries: list(page.findings) };
    });
    const checks = await readPages(ctx, "identity checks", IDENTITY_PAGE_SIZE, async (offset) => {
      const page = record((await query<Raw>(ctx, IDENTITY_CHECKS, { paging: { limit: IDENTITY_PAGE_SIZE, offset } })).checks);
      return { total: num(page.total), entries: list(page.checks) };
    });
    const breaches = await readPages(ctx, "breach records", BREACH_PAGE_SIZE, async (offset) => {
      const page = record((await query<Raw>(ctx, IDENTITY_BREACHES, { paging: { limit: BREACH_PAGE_SIZE, offset } })).breaches);
      return { total: num(page.total), entries: list(page.breaches) };
    });
    const firstDay = riskWindowStart(ctx);
    const from = startOfLocalDay(firstDay, timeZone);
    const risk = record(
      (await query<Raw>(ctx, IDENTITY_RISK, { timeRange: { windowUnit: "DAY", windowSize: 1, timeRange: { start: from.toISOString(), end: now.toISOString() } } })).findingOverallRiskOverTime
    );

    const identityList = uniqueBy(identities.list, identityKey);
    const findingList = uniqueBy(findings.list, (f) => text(f.id));
    const breachList = uniqueBy(breaches.list, (b) => text(b.thirdpartyId));
    checkTotal(ctx, "identities", identities.total, identityList.length);
    checkTotal(ctx, "identity findings", findings.total, findingList.length);
    checkTotal(ctx, "breach records", breaches.total, breachList.length);

    const providerRows = providers.map((p) => mapIdentityProvider(p, health, lastReport.get(text(p.id)!), tenantId));
    const counts = identityCounts(findingList, breachList);
    const identityRows = identityList.map((i) => mapIdentity(i, counts, tenantId, snapshotDate, now)).filter((r) => r.external_id);
    const findingRows = findingList.map((f) => mapIdentityFinding(f, tenantId, timeZone, now)).filter((r) => r.finding_id);
    const perCheck = findingsByCheck(findingRows);
    const checkRows = uniqueBy(checks.list, (c) => text(c.id)).map((c) => mapIdentityCheck(c, perCheck, tenantId));
    const riskRows = identityRiskDaily(list(risk.entries), tenantId, timeZone).filter((r) => String(r.local_date) >= firstDay);
    const breachRows = breachList.map((b) => mapIdentityBreach(b, tenantId, timeZone, now)).filter((r) => r.breach_id);

    store(ctx, "dim_identity_provider").replace(ofTenant, providerRows);
    store(ctx, "fact_identity_snapshot").replace(onSnapshot, identityRows);
    store(ctx, "fact_identity_finding").upsert(findingRows);
    store(ctx, "dim_identity_check").replace(ofTenant, checkRows);
    store(ctx, "fact_identity_risk_daily").replace((r) => r.tenant_id === tenantId && String(r.local_date ?? "") >= firstDay, riskRows);
    store(ctx, "fact_identity_breach").upsert(breachRows);
    store(ctx, "fact_identity_posture_snapshot").replace(onSnapshot, postureRows);
    ctx.watermarks.set(tenantId, { identityRiskReadTo: isoSeconds(now)! });
    ctx.log(`  ${identityRows.length} identities, ${findingRows.length} findings and ${breachRows.length} breach records read.`);

    return {
      rows: {
        dim_identity_provider: providerRows.length,
        fact_identity_snapshot: identityRows.length,
        fact_identity_finding: findingRows.length,
        dim_identity_check: checkRows.length,
        fact_identity_risk_daily: riskRows.length,
        fact_identity_breach: breachRows.length,
        fact_identity_posture_snapshot: postureRows.length,
      },
      notes: riskRows.length ? [] : [`No identity risk score from ${firstDay}; Sophos calculates one once the tenant has findings.`],
    };
  },
};
