#!/usr/bin/env node
/**
 * Writes demo/: a synthetic export for trying the Grafana dashboards and the
 * Power BI template without a Sophos tenant. Every name, ID, host and number
 * in it is made up. It runs the real exporter against a fake Sophos built
 * here, so the files have exactly the shape a real export has.
 *
 *   npm run build && node scripts/make-demo.mjs [--out demo] [--days 45]
 */

import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { buildConfig } from "../dist/config.js";
import { runExport } from "../dist/runner.js";
import { SophosSession } from "../dist/sophos/session.js";

const argv = process.argv.slice(2);
const opt = (name, fallback) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : fallback);
const out = resolve(opt("out", "demo"));
const DAYS = Number(opt("days", "45"));
const NOW = new Date("2026-11-20T22:00:00Z");
const TENANT = "00000000-0000-4000-8000-00000000d3e0";

// Seeded PRNG, so the demo is the same on every machine.
let seed = 20261121;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(rand() * list.length)];
const id = (prefix, n) => `${prefix}${String(n).padStart(12, "0")}`;
const uuid = (n) => `d3e00000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const DETECTORS = [
  ["app:demo:watchlist", "Endpoint Watchlist", 0.45],
  ["app:demo:email", "Email Watchlist", 0.3],
  ["app:demo:tactic", "Tactic Graphs Detector", 0.62],
  ["app:demo:identity", "Identity Risk", 0.7],
  ["app:demo:custom", "Custom Alerts", 0.5],
  ["app:demo:ndr", "Network Anomaly", 0.84],
];
const TECHNIQUES = [
  ["T1059.001", "PowerShell", ["execution"]],
  ["T1078.002", "Domain Accounts", ["persistence", "initial-access"]],
  ["T1021.002", "SMB/Windows Admin Shares", ["lateral-movement"]],
  ["T1566.001", "Spearphishing Attachment", ["initial-access"]],
  ["T1003.001", "LSASS Memory", ["credential-access"]],
  ["T1071.001", "Web Protocols", ["command-and-control"]],
  ["T1082", "System Information Discovery", ["discovery"]],
  ["T1486", "Data Encrypted for Impact", ["impact"]],
];
const SENSORS = ["ENDPOINT_SOPHOS", "SOPHOS_EMAIL", "SOPHOS_SFOS", "MICROSOFT_GRAPH_SIGN_IN", "SOPHOS_NDR"];
const STATUSES = ["OPEN", "OPEN", "OPEN", "OPEN", "TRUE_POSITIVE_BENIGN", "FALSE_POSITIVE", "NOT_ACTIONABLE"];

const detections = [];
for (let d = DAYS; d >= 0; d--) {
  const perDay = 40 + Math.floor(rand() * 60) + (d % 7 === 2 ? 120 : 0);
  for (let i = 0; i < perDay; i++) {
    const created = Math.floor((NOW.getTime() - d * 86_400_000 - rand() * 86_400_000) / 1000);
    if (created * 1000 > NOW.getTime()) continue;
    const [detectorId, detectorName, base] = pick(DETECTORS);
    const severity = Math.max(0.01, Math.min(0.99, base + (rand() - 0.5) * 0.5));
    const techniques = rand() < 0.6 ? [pick(TECHNIQUES)] : rand() < 0.5 ? [pick(TECHNIQUES), pick(TECHNIQUES)] : [];
    detections.push({
      id: `alert://priv:demo:100000:${created}000:${uuid(detections.length)}`,
      status: pick(STATUSES),
      resolution_reason: "",
      attack_technique_ids: techniques.map((t) => t[0]),
      sensor_types: [pick(SENSORS)],
      threat_score: Math.round(rand() * 100) / 10,
      metadata: {
        title: `${detectorName}: demo activity`,
        description: "Synthetic detection for the demo export.",
        severity: Math.round(severity * 100) / 100,
        confidence: Math.round(rand() * 100) / 100,
        created_at: { seconds: created },
        first_seen_at: null,
        creator: { detector: { detector_id: detectorId, detector_name: detectorName } },
      },
      enrichment_details: techniques.map(([technique_id, technique, tactics]) => ({ mitre_attack_info: { technique_id, technique, tactics } })),
      investigation_ids: [],
      source_entities: [{ display_name: `DEMO-PC-${String(Math.floor(rand() * 25)).padStart(2, "0")}`, subtype: "Endpoint" }],
      target_entities: [],
    });
  }
}

const TYPES = [["t-inv", "investigation", "Investigation"], ["t-sec", "security_case", "Security Case"], ["t-mr", "managed_risk", "Managed Risk"]];
const PRIMARY = [["s-new", "new", "New", false], ["s-prog", "in_progress", "In Progress", false], ["s-cust", "customer_action_required", "Customer Action Required", false], ["s-closed", "closed", "Closed", true]];
const VERDICTS = [["v-fp", "false_positive", "False Positive"], ["v-tpb", "true_positive_benign", "True Positive - Benign"], ["v-tpm", "true_positive_malicious", "True Positive - Malicious"], ["v-inc", "inconclusive", "Inconclusive"]];
const cases = Array.from({ length: 48 }, (_, n) => {
  const created = new Date(NOW.getTime() - rand() * DAYS * 86_400_000);
  const status = rand() < 0.55 ? PRIMARY[3] : pick(PRIMARY.slice(0, 3));
  const closed = status[3] ? new Date(Math.min(NOW.getTime(), created.getTime() + rand() * 5 * 86_400_000)) : null;
  const type = pick(TYPES);
  const verdict = closed ? pick(VERDICTS) : null;
  return {
    id: uuid(90000 + n),
    shortId: `D-${String(100 + n).padStart(5, "0")}`,
    title: `Demo case ${n + 1}`,
    severity: pick([2, 4, 6, 6, 8, 8, 8, 10]),
    type: { id: type[0], name: type[1], title: type[2] },
    primaryStatus: { id: status[0], name: status[1], title: status[2], isClosed: status[3] },
    secondaryStatus: null,
    primaryVerdict: verdict ? { id: verdict[0], name: verdict[1], title: verdict[2] } : null,
    secondaryVerdict: null,
    closeReason: null,
    managedBy: rand() < 0.35 ? "PROVIDER" : rand() < 0.9 ? "CUSTOMER" : null,
    isCreatedByMDRProvider: rand() < 0.3,
    isCreatedByPartner: false,
    assigneeId: rand() < 0.5 ? "@demo-soc" : null,
    tenantId: "100000",
    createdAt: created.toISOString(),
    updatedAt: (closed ?? created).toISOString(),
    closedAt: closed ? closed.toISOString() : null,
    archivedAt: null,
    riskScore: Math.round(rand() * 100) / 10,
    source: null,
    tags: [],
    detectionsCount: Math.floor(rand() * 12),
    eventsCount: Math.floor(rand() * 30),
    assetsCount: 1 + Math.floor(rand() * 3),
  };
});

const OS = [["windows", "Windows 11 Enterprise", 10, 0, 26100, "computer"], ["windows", "Windows Server 2022 Standard", 10, 0, 20348, "server"], ["macOS", "macOS Tahoe 26.5", 26, 5, undefined, "computer"], ["linux", "Ubuntu 24.04.4 LTS", 24, 4, undefined, "server"]];
const endpoints = Array.from({ length: 28 }, (_, n) => {
  const [platform, name, majorVersion, minorVersion, build, type] = pick(OS);
  const stale = rand() < 0.12;
  return {
    id: uuid(50000 + n),
    type,
    hostname: `DEMO-${type === "server" ? "SRV" : "PC"}-${String(n).padStart(2, "0")}`,
    health: { overall: stale ? "bad" : rand() < 0.1 ? "suspicious" : "good", threats: { status: "good" }, services: { status: stale ? "bad" : "good" } },
    os: { platform, name, majorVersion, minorVersion, build },
    ipv4Addresses: [`10.20.${Math.floor(n / 10)}.${10 + n}`],
    associatedPerson: { viaLogin: `DEMO\\user${n}` },
    tamperProtectionEnabled: rand() > 0.08,
    tamperProtectionSupported: true,
    assignedProducts: [{ code: "coreAgent", version: pick(["2026.3.0.2103", "2026.3.0.2117", "2026.2.2.1"]), status: "installed" }, { code: "endpointProtection", version: "10.8.11", status: "installed" }],
    lastSeenAt: new Date(NOW.getTime() - (stale ? 9 + rand() * 30 : rand()) * 86_400_000).toISOString(),
    online: !stale,
    mdrManaged: true,
    group: { name: type === "server" ? "Servers" : "Workstations" },
    isolation: { status: "notIsolated" },
    lockdown: { status: "notInstalled" },
    packages: { protection: { name: "MDR", assignedId: "MDR" } },
  };
});

const alerts = Array.from({ length: 30 }, (_, n) => ({
  id: uuid(70000 + n),
  raisedAt: new Date(NOW.getTime() - rand() * 20 * 86_400_000).toISOString(),
  severity: pick(["high", "medium", "medium", "low"]),
  category: pick(["malware", "policy", "updating", "wireless", "integrations"]),
  product: pick(["endpoint", "server", "wireless", "other"]),
  type: "Event::Demo::Alert",
  status: "open",
  description: "Synthetic alert for the demo export.",
  eventCount: 1,
  managedAgent: {},
  tenant: { id: TENANT, name: "Example Corp (demo)" },
}));

const licenses = {
  licenses: [
    { id: "DEMO-0001", product: { code: "MDR-COMPLETE", name: "Sophos MDR Complete - User" }, type: "term", quantity: 30, startDate: "2026-01-01", endDate: "2027-12-31", usage: { current: { count: 26 } } },
    { id: "DEMO-0002", product: { code: "SVRMDR-COMPLETE", name: "Sophos MDR Complete - Server" }, type: "term", quantity: 10, startDate: "2026-01-01", endDate: "2027-12-31", usage: { current: { count: 7 } } },
    { id: "DEMO-0003", product: { code: "CZTNA", name: "Sophos ZTNA" }, type: "trial", quantity: 25, startDate: "2026-11-01", endDate: "2026-12-01", usage: { current: { count: 3 } } },
  ],
  tenant: { id: TENANT },
};

const health = {
  endpoint: {
    protection: { computer: { score: 95, total: 20, notFullyProtected: 1, snoozed: false }, server: { score: 100, total: 8, notFullyProtected: 0, snoozed: false } },
    policy: { computer: { "threat-protection": { score: 80, total: 3, notOnRecommended: 1, snoozed: false } } },
    exclusions: { global: { score: 60, numberOfSecurityRisks: 2, snoozed: false } },
    tamperProtection: { computer: { score: 90, total: 20, disabled: 2, snoozed: false }, server: { score: 100, total: 8, disabled: 0, snoozed: false } },
  },
};

// AI Defense: apps, users, policies and activity. Generated after everything above, so the
// seeded sequence for the other tables is unchanged.
const AI_POLICY = { id: uuid(80001), name: "Example AI standard" };
const AI_APPS = [
  // id, name, provider, risk, sanctioning, weight
  ["microsoft-copilot", "Microsoft Copilot", "Microsoft", "LOW", "APPROVED", 30],
  ["chatgpt", "ChatGPT", "OpenAI", "LOW", "WARNED", 22],
  ["claude", "Claude", "Anthropic", "LOW", "WARNED", 12],
  ["gemini", "Gemini", "Google", "LOW", "WARNED", 10],
  ["perplexity", "Perplexity", "Perplexity AI", "MEDIUM", "WARNED", 6],
  ["deepseek", "DeepSeek", "DeepSeek", "CRITICAL", "BLOCKED", 5],
  ["grok", "Grok", "xAI", "HIGH", "BLOCKED", 4],
  ["demo-notes-ai", "Demo Notes AI", "Example Apps", "MEDIUM", "NOT_COVERED", 3],
];
const AI_USERS = Array.from({ length: 22 }, (_, n) => ({ id: `S-1-5-21-1000000001-1000000002-1000000003-${1100 + n}`, name: `DEMO\\user${n}`, type: "USER" }));
const AI_WEIGHT = AI_APPS.reduce((n, a) => n + a[5], 0);
const pickApp = () => {
  let r = rand() * AI_WEIGHT;
  for (const a of AI_APPS) if ((r -= a[5]) < 0) return a;
  return AI_APPS[0];
};
const aiActivities = [];
for (let d = 30; d >= 0; d--) {
  const perDay = (d % 7 === 0 || d % 7 === 1 ? 8 : 30) + Math.floor(rand() * 25);
  for (let i = 0; i < perDay; i++) {
    const start = NOW.getTime() - d * 86_400_000 - rand() * 86_400_000;
    if (start > NOW.getTime()) continue;
    const [appId, appName, provider, , status] = pickApp();
    const user = AI_USERS[Math.floor(rand() * rand() * AI_USERS.length)];
    const viaFirewall = rand() < 0.35;
    const action = status === "BLOCKED" ? "BLOCKED" : status === "WARNED" ? (rand() < 0.7 ? "WARNED" : "ALLOWED") : "ALLOWED";
    const risk = status === "BLOCKED" ? "CRITICAL" : appId === "perplexity" || appId === "demo-notes-ai" ? "MEDIUM" : "LOW";
    const pc = endpoints[Math.floor(rand() * endpoints.length)];
    aiActivities.push({
      id: `activity://demo:secure-ai.activity:${aiActivities.length + 1}`,
      timestamp: { startTime: new Date(start).toISOString(), endTime: new Date(start + rand() * 600_000).toISOString() },
      actor: user,
      application: { id: appId, name: appName },
      applicationProvider: { name: provider },
      modelProvider: { name: provider },
      model: { name: appName },
      sensors: viaFirewall ? [{ name: "SFOS", type: "FIREWALL" }] : [{ name: "SOPHOS_ENDPOINT", type: "ENDPOINT" }],
      action,
      policyId: status === "NOT_COVERED" ? "" : AI_POLICY.id,
      policy: status === "NOT_COVERED" ? "" : AI_POLICY.name,
      device: viaFirewall ? { id: "C01000DEMO0001", name: "Demo Firewall", type: "UNKNOWN", platform: "UNKNOWN" } : { id: pc.id, name: pc.hostname, type: "COMPUTER", platform: "WINDOWS" },
      risk,
      aggregationCount: 1 + Math.floor(rand() * 40),
      isUnsanctioned: status === "NOT_COVERED" && action === "ALLOWED",
    });
  }
}
aiActivities.sort((a, b) => (a.timestamp.startTime < b.timestamp.startTime ? -1 : 1));
const inRange = (list, range) => list.filter((a) => a.timestamp.startTime >= range.startTime && a.timestamp.startTime <= range.endTime);
function aiApps(range) {
  return AI_APPS.map(([id, name, provider, risk]) => {
    const used = inRange(aiActivities, range).filter((a) => a.application.id === id);
    return { id, name, provider, risk, usage: used.length, uniqueUsers: new Set(used.map((a) => a.actor.id)).size, lastSeen: used.at(-1)?.timestamp.startTime ?? null, unsanctionedCount: used.filter((a) => a.isUnsanctioned).length };
  });
}
function aiUsers(range) {
  const rank = { CRITICAL: 5, HIGH: 4, MEDIUM: 3, LOW: 2 };
  return AI_USERS.map((u) => {
    const used = inRange(aiActivities, range).filter((a) => a.actor.id === u.id);
    if (!used.length) return null;
    const byApp = new Map();
    for (const a of used) byApp.set(a.application.id, [a.application.name, (byApp.get(a.application.id)?.[1] ?? 0) + 1]);
    const [topAppId, [topApp]] = [...byApp].sort((x, y) => y[1][1] - x[1][1])[0];
    return {
      id: u.id,
      name: u.name,
      risk: used.reduce((w, a) => (rank[a.risk] > rank[w] ? a.risk : w), "LOW"),
      appsUsed: byApp.size,
      usage: used.length,
      policyViolations: used.filter((a) => a.action !== "ALLOWED").length,
      topAppId,
      topApp,
      firstSeen: used[0].timestamp.startTime,
      lastSeen: used.at(-1).timestamp.startTime,
      unsanctionedCount: used.filter((a) => a.isUnsanctioned).length,
    };
  }).filter(Boolean);
}
const aiPolicies = [
  { ...AI_POLICY, rank: 1, priority: 0.0005, state: "ENABLED", enforcementStatus: "ENFORCED", origin: "CUSTOM", kind: "TENANT", builtInKey: null, createdAt: "2026-10-20T00:00:00Z", updatedAt: "2026-11-12T03:00:00Z", rules: [{ position: 0, action: "BLOCK" }, { position: 1, action: "WARN" }, { position: 2, action: "ALLOW" }], baseRule: { generativeAiCategoryAction: "WARN", appControlCategoryAction: null }, sensors: { endpoint: { enabled: true }, firewall: { enabled: true }, dns: null, browser: null } },
  { id: uuid(80002), name: "Education and public sector", rank: 2, priority: 0.001, state: "DISABLED", enforcementStatus: "INACTIVE", origin: "BUILT_IN", kind: "TENANT", builtInKey: "education-v1", createdAt: "2026-10-20T00:00:00Z", updatedAt: "2026-10-20T00:00:00Z", rules: [{ position: 0, action: "WARN" }, { position: 1, action: "BLOCK" }], baseRule: { generativeAiCategoryAction: "ALLOW", appControlCategoryAction: null }, sensors: { endpoint: { enabled: true }, firewall: { enabled: false }, dns: null, browser: null } },
];
function aiSummary(range) {
  const apps = aiApps(range).filter((a) => a.usage > 0);
  const users = aiUsers(range);
  const count = (list, risk) => list.filter((x) => x.risk === risk).length;
  return {
    apps: { totalApps: apps.length, criticalRisk: count(apps, "CRITICAL"), highRisk: count(apps, "HIGH"), mediumRisk: count(apps, "MEDIUM"), lowRisk: count(apps, "LOW"), infoRisk: 0, unknownRisk: 0, errorRisk: 0, trainsOnData: 2, unsanctionedCount: apps.filter((a) => a.unsanctionedCount > 0).length },
    users: { totalUsers: users.length, criticalRisk: count(users, "CRITICAL"), highRisk: count(users, "HIGH"), mediumRisk: count(users, "MEDIUM"), lowRisk: count(users, "LOW"), infoRisk: 0, unknownRisk: 0, withViolations: users.filter((u) => u.policyViolations > 0).length, unsanctionedCount: users.filter((u) => u.unsanctionedCount > 0).length },
  };
}
// Sophos ITDR: providers, identities, posture checks and findings, breaches and the daily risk score.
// Generated after AI Defense, so the seeded sequence for the other tables is unchanged.
const ID_ENTRA = uuid(90001);
const ID_AD = uuid(90002);
const idProviders = [
  { id: ID_ENTRA, name: "Example Corp Entra ID", type: "ENTRA", status: "ENABLED", primary: true, createdAt: "2026-03-01T00:00:00Z", updatedAt: "2026-11-19T00:00:00Z", disabledAt: null, expiration: "2027-03-01T00:00:00Z" },
  { id: ID_AD, name: "Example Corp AD", type: "ONPREM_AD", status: "ENABLED", primary: false, createdAt: "2026-03-01T00:00:00Z", updatedAt: "2026-03-01T00:00:00Z", disabledAt: null, expiration: null },
];
const iso = (ms) => new Date(ms).toISOString();
const ago = (days) => NOW.getTime() - days * 86_400_000;
const severityOf = (score) => (score >= 0.8 ? "CRITICAL" : score >= 0.6 ? "HIGH" : score >= 0.4 ? "MEDIUM" : score >= 0.2 ? "LOW" : "INFORMATIONAL");
const identities = [];
const DEPARTMENTS = ["Finance", "Engineering", "Sales", "Operations", "Executive"];
for (let n = 0; n < 24; n++) {
  const admin = n < 3;
  const mfa = rand() < 0.85;
  const score = Math.round(((admin ? 0.35 : 0.05) + rand() * 0.45) * 1000) / 1000;
  const active = ago(rand() < 0.15 ? 60 + rand() * 120 : rand() * 5);
  const person = { displayName: `Demo User ${n}`, emails: [`user${n}@example.com`], title: admin ? "IT Administrator" : "Staff", department: DEPARTMENTS[n % DEPARTMENTS.length] };
  const common = { isAdmin: admin, isGuest: false, employeeType: null, isVip: n === 0, isAgent: false, country: "Australia", createdAt: iso(ago(400 - n)), lastPasswordChangeAt: iso(ago(30 + n * 7)) };
  identities.push({ ...person, ...common, externalId: uuid(91000 + n), provider: { id: ID_ENTRA, type: "ENTRA" }, userNames: [`user${n}@example.com`], status: "ACTIVE", hasMfa: mfa, hasPasswordlessMfa: mfa && rand() < 0.3, primaryMfaMethod: mfa ? pick(["MicrosoftAuthenticatorPush", "Fido2", "SoftwareOTP"]) : "", mfaMethods: mfa ? ["microsoftAuthenticatorPush"] : [], isCompromised: false, isCloudOnly: false, riskScore: score, riskScoreSeverity: severityOf(score), icon: admin ? "ADMIN" : "USER", tags: ["HYBRID", "HUMAN", ...(mfa ? ["MFA_USER"] : [])], usageLocation: "AU", onPremiseDomainName: "corp.example.com", lastActiveAt: iso(active) });
  identities.push({ ...person, ...common, externalId: uuid(92000 + n), provider: { id: ID_AD, type: "ONPREM_AD" }, userNames: [`CORP\\user${n}`], status: active < ago(60) ? "DISABLED" : "ACTIVE", hasMfa: false, hasPasswordlessMfa: false, primaryMfaMethod: "", mfaMethods: [], isCompromised: false, isCloudOnly: false, riskScore: Math.round(score * 900) / 1000, riskScoreSeverity: severityOf(score * 0.9), icon: active < ago(60) ? "DORMANT_ACCOUNT" : "ON_PREM", tags: ["ON_PREM", "HUMAN"], usageLocation: null, onPremiseDomainName: "corp.example.com", lastActiveAt: iso(active) });
}
for (let n = 0; n < 4; n++) {
  identities.push({ externalId: uuid(93000 + n), provider: { id: ID_ENTRA, type: "ENTRA" }, displayName: `Demo Guest ${n}`, userNames: [`guest${n}_partner.example#EXT#@example.onmicrosoft.com`], emails: [`guest${n}@partner.example`], title: null, department: null, status: "ACTIVE", employeeType: null, isAdmin: false, isGuest: true, hasMfa: false, hasPasswordlessMfa: false, primaryMfaMethod: "", mfaMethods: [], isCompromised: false, isVip: false, isCloudOnly: true, isAgent: false, riskScore: 0.1, riskScoreSeverity: "INFORMATIONAL", icon: "GUEST", tags: ["CLOUD_ONLY", "HUMAN"], country: null, usageLocation: null, onPremiseDomainName: null, createdAt: iso(ago(90 + n)), lastActiveAt: rand() < 0.5 ? iso(ago(rand() * 40)) : null, lastPasswordChangeAt: null });
}
for (let n = 0; n < 3; n++) {
  identities.push({ externalId: uuid(94000 + n), provider: { id: ID_AD, type: "ONPREM_AD" }, displayName: `svc-demo-${n}`, userNames: [`CORP\\svc-demo-${n}`], emails: [], title: null, department: "IT", status: "ACTIVE", employeeType: "Service", isAdmin: n === 0, isGuest: false, hasMfa: false, hasPasswordlessMfa: false, primaryMfaMethod: "", mfaMethods: [], isCompromised: false, isVip: false, isCloudOnly: false, isAgent: false, riskScore: n === 0 ? 0.62 : 0.15, riskScoreSeverity: n === 0 ? "HIGH" : "INFORMATIONAL", icon: "ON_PREM", tags: ["ON_PREM"], country: null, usageLocation: null, onPremiseDomainName: "corp.example.com", createdAt: iso(ago(700 + n)), lastActiveAt: iso(ago(rand())), lastPasswordChangeAt: iso(ago(900)) });
}
const CHECKS = [
  // id, title, category, provider type, severity
  [uuid(95001), "Leaked credentials found for a user", "CREDENTIAL_LEAK", "TAEGIS", 0.6],
  [uuid(95002), "Users without multifactor authentication", "CONFIGURATION", "ENTRA", 0.6],
  [uuid(95003), "Conditional Access gap: legacy authentication allowed", "ENTRA_CA_GAPS", "ENTRA", 0.8],
  [uuid(95004), "Application with high privilege permissions", "PRIVILEGE_ESCALATION", "ENTRA", 0.4],
  [uuid(95005), "Guest users can invite other guests", "CONFIGURATION", "ENTRA", 0.2],
  [uuid(95006), "Account inactive for 90 days", "DORMANT_RESOURCE", "ONPREM_AD", 0.4],
  [uuid(95007), "Privileged account can be delegated", "PRIVILEGE_ESCALATION", "ONPREM_AD", 0.6],
  [uuid(95008), "Password never expires on a privileged account", "CONFIGURATION", "ONPREM_AD", 0.6],
];
const idChecks = CHECKS.map(([id, title, category, providerType, severity], n) => ({ id, title, category, providerType, severity, severityLabel: severityOf(severity) === "INFORMATIONAL" ? "INFO" : severityOf(severity), tags: [], enabled: true, ignored: n === 4, autoResolutionDisabled: category === "CREDENTIAL_LEAK", version: "v1.0.0", published: "2026-05-01T00:00:00Z", lastModified: "2026-11-01T00:00:00Z", description: `Synthetic check: ${title.toLowerCase()}.`, risk: "A synthetic risk explanation for the demo.", remediation: "Synthetic remediation steps for the demo." }));
const people = identities.filter((i) => !i.isGuest);
const breachSource = { id: "demo00000000000000000001", source: "EXAMPLE_FEED", title: "Example combolist", description: "A synthetic breach for the demo export.", breachDate: "2026-08-10T00:00:00Z", leakedDate: "2026-08-12T00:00:00Z" };
const idBreaches = [];
for (let n = 0; n < 6; n++) {
  const who = identities.find((i) => i.externalId === uuid(92000 + n * 3));
  const active = n < 4;
  who.isCompromised = active;
  if (active) who.tags.push("COMPROMISED");
  idBreaches.push({ thirdpartyId: `demo${String(n).padStart(60, "0")}`, source: breachSource, domain: "example.com", username: who.emails[0], isActive: active, plaintextPassword: n % 2 === 0, hashPassword: n % 2 === 1, publishDate: "2026-08-20T00:00:00Z", updatedAt: active ? "2026-08-20T00:00:00Z" : "2026-10-01T00:00:00Z", inactiveAt: active ? null : "2026-10-01T00:00:00Z", identity: { externalId: who.externalId, provider: { id: ID_AD } } });
}
const idFindings = [];
for (let n = 0; n < 40; n++) {
  const leak = n < 6;
  const [checkId, title, category, providerType, severity] = leak ? CHECKS[0] : CHECKS[1 + Math.floor(rand() * (CHECKS.length - 1))];
  const subject = leak
    ? { type: "#microsoft.ad.user", id: idBreaches[n].identity.externalId, derivedType: "USER", displayName: identities.find((i) => i.externalId === idBreaches[n].identity.externalId).displayName }
    : category === "PRIVILEGE_ESCALATION" && providerType === "ENTRA"
      ? { type: "microsoft.graph.servicePrincipal", id: uuid(96000 + n), derivedType: "APP", displayName: `Demo App ${n}` }
      : category === "CONFIGURATION" && rand() < 0.3
        ? { type: "microsoft.graph.tenant", id: uuid(97000), derivedType: "TENANT", displayName: "Example Corp" }
        : (() => {
            const who = pick(people.filter((i) => (providerType === "ENTRA" ? i.provider.id === ID_ENTRA : i.provider.id === ID_AD)));
            return { type: providerType === "ENTRA" ? "microsoft.graph.user" : "#microsoft.ad.user", id: who.externalId, derivedType: "USER", displayName: who.displayName };
          })();
  const status = leak ? (n < 4 ? "OPEN" : "RESOLVED") : rand() < 0.6 ? "OPEN" : rand() < 0.8 ? "RESOLVED" : "DISMISSED";
  const first = ago(5 + rand() * 120);
  const modified = status === "OPEN" ? first : first + rand() * (NOW.getTime() - first);
  idFindings.push({ id: uuid(98000 + n), status, severity, severityLabel: idChecks.find((c) => c.id === checkId).severityLabel, confidenceScore: 1, isNew: NOW.getTime() - first < 7 * 86_400_000, check: { id: checkId, title, category, providerType }, source: { type: "IDENTITY_PROVIDER", id: providerType === "ONPREM_AD" ? ID_AD : ID_ENTRA }, primaryReference: subject, otherReferences: leak ? [{ id: breachSource.id, derivedType: "IDENTITY_BREACH" }] : [], firstSeen: iso(first), lastSeen: iso(status === "OPEN" ? ago(rand()) : modified), lastModified: iso(modified), closedAt: status === "RESOLVED" ? iso(modified) : null, statusComments: status === "DISMISSED" ? "Accepted risk (demo)" : null, caseIDs: [], detectionIDs: [`alert://priv:identityfinding:100000:${Math.floor(first)}:${uuid(98000 + n)}`], checkVersion: "v1.0.0" });
}
const idRisk = [];
let tenantRisk = 0.62;
for (let d = DAYS; d >= 0; d--) {
  tenantRisk = Math.min(0.95, Math.max(0.3, tenantRisk + (rand() - 0.55) * 0.02));
  const at = iso(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()) - d * 86_400_000 + 5 * 3_600_000 + Math.floor(rand() * 120_000));
  if (at <= iso(NOW.getTime())) idRisk.push({ intervalStart: at, intervalEnd: at, risk: Math.round(tenantRisk * 1e6) / 1e6, label: tenantRisk >= 0.8 ? "CRITICAL" : tenantRisk >= 0.6 ? "HIGH" : tenantRisk >= 0.4 ? "MEDIUM" : "LOW", findingCount: 20 + Math.round(tenantRisk * 30) });
}
idRisk.reverse();
const report = (providerId, type, description, interval, minutesAgo) => ({ providerId, status: "COMPLETE", definition: { type, description, defaultRunInterval: interval }, metrics: { startTime: iso(NOW.getTime() - minutesAgo * 60_000), endTime: iso(NOW.getTime() - minutesAgo * 60_000 + 40_000), attempts: null, errors: [] } });
const idPostures = {
  [ID_ENTRA]: [report(ID_ENTRA, "ENTRA_TAEGIS_REPORT", "Collect findings from ingested identities.", "2h0m0s", 50), report(ID_ENTRA, "ENTRA_CA_OPTICS_REPORT", "Find gaps in Microsoft Entra Conditional Access policies.", "2h0m0s", 70), report(ID_ENTRA, "IDENTITY_COMPROMISE", "Identifies leaked credentials from third-party breach data.", "24h0m0s", 600)],
  [ID_AD]: [report(ID_AD, "AD_TAEGIS_REPORT", "Collect findings from on-premises Active Directory posture checks.", "24h0m0s", 400), report(ID_AD, "IDENTITY_COMPROMISE", "Identifies leaked credentials from third-party breach data.", "24h0m0s", 610)],
};
const pageOf = (entries, offset, limit) => entries.slice(offset ?? 0, (offset ?? 0) + limit);

const offsetPage = (entries, v) => ({ totalCount: entries.length, offset: v.offset ?? 0, hasNextPage: (v.offset ?? 0) + v.limit < entries.length, entries: entries.slice(v.offset ?? 0, (v.offset ?? 0) + v.limit) });

function window(ql) {
  const m = /EARLIEST='([^']+)' LATEST='([^']+)'/.exec(ql);
  const from = Date.parse(m[1]) / 1000;
  const to = Date.parse(m[2]) / 1000;
  return detections.filter((d) => d.metadata.created_at.seconds >= from && d.metadata.created_at.seconds <= to);
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeFetch(input, init = {}) {
  const url = new URL(input);
  if (url.hostname === "id.sophos.com") return json({ access_token: "demo", token_type: "bearer", expires_in: 3600 });
  if (url.hostname === "api.taegis.sophos.com") {
    const body = JSON.parse(init.body);
    const op = /query\s+(\w+)/.exec(body.query)[1];
    if (op === "ExportCasesPage") return json({ data: { cases: { totalCount: cases.length, pageInfo: { endCursor: null, hasNextPage: false }, cases } } });
    if (op === "ExportCaseReferenceData") {
      return json({ data: {
        caseTypes: { types: TYPES.map(([i, n, t]) => ({ id: i, name: n, title: t, managedBy: null })) },
        casePrimaryStatuses: { primaryStatuses: PRIMARY.map(([i, n, t, c]) => ({ id: i, name: n, title: t, isClosed: c })) },
        caseSecondaryStatuses: { secondaryStatuses: [] },
        casePrimaryVerdicts: { primaryVerdicts: VERDICTS.map(([i, n, t]) => ({ id: i, name: n, title: t })) },
        caseSecondaryVerdicts: { secondaryVerdicts: [] },
      } });
    }
    if (op === "ExportDetectionCount") return json({ data: { detectionCountByTenant: { items: [{ count: window(body.variables.in.ql_query).length, tenant: { id: "100000" } }] } } });
    const v = body.variables ?? {};
    if (op === "ExportAiDefenseOverview") {
      return json({ data: { secureAITenantSettings: { onboarding: { status: "COMPLETED" }, licenseState: "ACTIVE", licenseType: "TERM", licenseExpiryDate: "2027-12-31T23:59:59.999Z", gracePeriodEndsAt: "2028-01-30T23:59:59.999Z", renewalPending: false, refreshedAt: "2026-11-20T01:00:00Z" }, inventorySummary: aiSummary(v.summary.timeRange) } });
    }
    if (op === "ExportAiActivities") {
      const list = inRange(aiActivities, v.filter.timeRange);
      const start = Number(v.after ?? 0);
      const page = list.slice(start, start + Math.min(100, v.first));
      const next = start + page.length;
      return json({ data: { activities: { totalCount: list.length, pageInfo: { hasNextPage: next < list.length, endCursor: next < list.length ? String(next) : null }, activities: page } } });
    }
    if (op === "ExportAiAppInventory") return json({ data: { appInventory: offsetPage(aiApps(v.filter.timeRange), v) } });
    if (op === "ExportAiUserInventory") return json({ data: { userInventory: offsetPage(aiUsers(v.filter.timeRange), v) } });
    if (op === "ExportAiAppSanctioning") {
      const status = new Map(AI_APPS.map((a) => [a[0], a[4]]));
      return json({ data: { appSanctioning: { entries: v.appIds.map((appId) => ({ appId, status: status.get(appId) ?? "NOT_COVERED", enforcementTargets: status.get(appId) === "NOT_COVERED" ? [] : [{ mechanism: "WEB_CONTROL", status: status.get(appId), matchedPolicy: AI_POLICY }] })) } } });
    }
    if (op === "ExportAiPolicies") return json({ data: { policies: { totalCount: aiPolicies.length, pageInfo: { hasNextPage: false, endCursor: null }, policies: aiPolicies } } });
    if (op === "ExportIdentityProviders") return json({ data: { identityProviders: idProviders, identityProviderHealthStatuses: idProviders.map((p) => ({ provider: p.id, health: "HEALTHY" })) } });
    if (op === "ExportIdentityPostures") return json({ data: { identityPostures: idPostures[v.provider] ?? [], lastRanReportTime: idPostures[v.provider]?.map((r) => r.metrics.endTime).sort().at(-1) ?? null } });
    if (op === "ExportIdentities") return json({ data: { identities: { total: identities.length, identities: pageOf(identities, v.input.offset.offset, v.input.offset.limit) } } });
    if (op === "ExportIdentityFindings") return json({ data: { findings: { total: idFindings.length, findings: pageOf(idFindings, v.paging.offset, v.paging.limit) } } });
    if (op === "ExportIdentityChecks") return json({ data: { checks: { total: idChecks.length, checks: pageOf(idChecks, v.paging.offset, v.paging.limit) } } });
    if (op === "ExportIdentityRisk") return json({ data: { findingOverallRiskOverTime: { entries: idRisk.filter((e) => e.intervalStart >= v.timeRange.timeRange.start && e.intervalStart <= v.timeRange.timeRange.end) } } });
    if (op === "ExportIdentityBreaches") return json({ data: { breaches: { total: idBreaches.length, breaches: pageOf(idBreaches, v.paging.offset, v.paging.limit) } } });
    if (op === "ExportDetectionSearch") {
      const list = window(body.variables.in.cql_query).slice(0, body.variables.in.limit);
      return json({ data: { detectionSearch: { status: "OK", reason: "success", alerts: { total_results: list.length, list } } } });
    }
  }
  switch (url.pathname) {
    case "/whoami/v1": return json({ id: TENANT, idType: "tenant", apiHosts: { global: "https://api.central.sophos.com", dataRegion: "https://api-eu01.central.sophos.com" } });
    case "/licenses/v1/licenses": return json(licenses);
    case "/endpoint/v1/endpoints": return json({ items: endpoints, pages: {} });
    case "/account-health-check/v1/health-check": return json(health);
    case "/common/v1/alerts": return json({ items: alerts, pages: {} });
    default: return json({ error: "NotFound" }, 404);
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const config = buildConfig({ outputDir: out, reportTimezone: "Australia/Sydney", tenantName: "Example Corp (demo)" });
const session = await SophosSession.open({ clientId: "demo", clientSecret: "demo", baseFetch: fakeFetch, perMinute: 100 });
const summary = await runExport({ config, mode: "backfill", backfillDays: DAYS, credentials: { clientId: "", clientSecret: "" }, now: NOW, session });
rmSync(resolve(out, "_state"), { recursive: true, force: true });
console.log(`demo written to ${out}: ${Object.entries(summary.tables).map(([t, n]) => `${t} ${n}`).join(", ")}`);
