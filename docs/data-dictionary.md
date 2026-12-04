# Data dictionary

Schema version 1.2. Generated from `src/schema/tables.ts` by `fusion-export schema`; do not edit by hand.

Every file is UTF-8 CSV with a header row. Every row starts with `tenant_id`. Timestamps are UTC ISO 8601 with `Z`; `*_local_date` and `snapshot_date` are dates in the configured report time zone. Empty means no value. Columns marked personal are empty unless the personal data switch is on.

## dim_tenant

The tenant this credential reads. One row per tenant.

Key: `tenant_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `tenant_name` | string | Display name: the configured tenantName, else the name Sophos returns on alerts, else the tenant ID. |
| `fusion_tenant_id` | string | The tenant's ID in Sophos Fusion GraphQL, as cases report it. Empty for a Classic tenant. |
| `partner_id` | string | Partner that manages the tenant, from the Licenses API. Empty when none. |
| `organization_id` | string | Organization the tenant belongs to, from the Licenses API. Empty when none. |
| `data_region` | string | Sophos Central data region host, for example https://api-eu01.central.sophos.com. |
| `platform` | string | fusion when the tenant answers Sophos Fusion Cases v2, classic when it is still on cases v1. |
| `report_timezone` | string | IANA time zone the *_local_date columns use. |
| `license_codes` | string | License codes the tenant holds, joined with \|. |
| `exported_at` | datetime | When this row was last written. |

## fact_license

Licenses held by the tenant, one snapshot a day.

Key: `tenant_id`, `snapshot_date`, `license_id`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `license_id` | string | Sophos license record ID. |
| `license_code` | string | License code, for example XDR-MSP or CIXAXDR. |
| `generic_code` | string | Sophos generic product code, when sent. |
| `product_name` | string | Product name Sophos gives the license. |
| `license_type` | string | term, trial, usage (MSP monthly) or another value Sophos sends. |
| `quantity` | integer | Licensed quantity. Empty when unlimited. |
| `used` | integer | Current usage count Sophos reports. Empty when it sends none. |
| `unlimited` | boolean | True for an unlimited license. |
| `perpetual` | boolean | True for a perpetual license. |
| `start_date` | date | License start date. |
| `end_date` | date | License end date. Empty for a perpetual license. |
| `days_to_end` | integer | Days from the snapshot date to the end date. Negative once expired. |

## fact_case

Cases, current state, one row per case (Sophos Fusion Cases v2, or cases v1 for a Classic tenant).

Key: `tenant_id`, `case_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `case_id` | string | Case ID. |
| `short_id` | string | Human readable case ID, for example G-01560. |
| `title` | string | Case title. Often names a host or user, so it is personal data. Personal. |
| `severity` | integer | 2 informational, 4 low, 6 medium, 8 high, 10 critical. 0 when not set. |
| `severity_label` | string | Informational, Low, Medium, High, Critical, or Not set. |
| `case_type_id` | string | Case type ID (dim_case_type). |
| `case_type` | string | Case type title. |
| `primary_status_id` | string | Primary status ID (dim_case_status). |
| `primary_status` | string | Primary status title. |
| `secondary_status` | string | Secondary status title, when set. |
| `is_closed` | boolean | True when the primary status is a closed one. |
| `primary_verdict` | string | Primary verdict title, when set. |
| `secondary_verdict` | string | Secondary verdict title, when set. |
| `close_reason` | string | Free text the closer typed, so it is personal data. Personal. |
| `managed_by` | string | PROVIDER (Sophos MDR or the partner), CUSTOMER, or empty when not yet claimed. |
| `created_by_mdr` | boolean | True when the tenant's MDR provider created the case. |
| `created_by_partner` | boolean | True when the tenant's partner created the case. |
| `assignee_id` | string | ID of the assigned user, client or group, or a mention such as @sophos. |
| `created_at` | datetime | When the case was created. |
| `created_local_date` | date | created_at as a date in the report time zone. |
| `created_date_key` | integer | created_local_date as a number, YYYYMMDD, for tools that filter dates numerically. |
| `updated_at` | datetime | When the case last changed. |
| `closed_at` | datetime | When the case was closed. Empty while open. |
| `closed_local_date` | date | closed_at as a date in the report time zone. |
| `closed_date_key` | integer | closed_local_date as a number, YYYYMMDD. |
| `archived_at` | datetime | When the case was archived, if it was. |
| `minutes_to_close` | integer | closed_at minus created_at in minutes. Empty while open. |
| `age_days` | number | Days from created_at to closed_at, or to the export time while open. |
| `risk_score` | number | Case risk score. |
| `source` | string | How the case was generated, when Sophos says. |
| `tags` | string | Case tags joined with \|. |
| `detections_count` | integer | Detections attached to the case. |
| `events_count` | integer | Events attached to the case. |
| `assets_count` | integer | Assets attached to the case. |
| `api_version` | string | v2 (Sophos Fusion) or v1 (cases v1, Classic). |
| `exported_at` | datetime | When this row was last written. |

## dim_case_type

Case types the tenant can use. Fusion builds these from licensed services.

Key: `tenant_id`, `case_type_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `case_type_id` | string | Case type ID. |
| `name` | string | Machine name. |
| `title` | string | Display title. |
| `managed_by` | string | PROVIDER, CUSTOMER or empty. |

## dim_case_status

Primary and secondary case statuses the tenant can use.

Key: `tenant_id`, `status_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `status_id` | string | Status ID. |
| `level` | string | primary or secondary. |
| `name` | string | Machine name. |
| `title` | string | Display title. |
| `is_closed` | boolean | For a primary status: true when it closes the case. |

## dim_case_verdict

Primary and secondary case verdicts the tenant can use.

Key: `tenant_id`, `verdict_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `verdict_id` | string | Verdict ID. |
| `level` | string | primary or secondary. |
| `name` | string | Machine name. |
| `title` | string | Display title. |

## fact_detection

Detections (Sophos Fusion Detections v2), one row per detection. The last detectionTrailingDays are pulled again on every run because status changes after creation.

Key: `tenant_id`, `detection_id`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `detection_id` | string | Detection resource name (alert://...). |
| `created_at` | datetime | When the detection was created. |
| `created_local_date` | date | created_at as a date in the report time zone. |
| `created_date_key` | integer | created_local_date as a number, YYYYMMDD, for tools that filter dates numerically. |
| `first_seen_at` | datetime | When the activity was first seen, when Sophos says. |
| `severity` | number | Severity score, 0 to 1. |
| `severity_band` | string | Critical (0.8 and up), High (0.6), Medium (0.4), Low (0.2) or Info. |
| `severity_rank` | integer | 5 Critical, 4 High, 3 Medium, 2 Low, 1 Info, for sorting. |
| `confidence` | number | Confidence, 0 to 1. |
| `threat_score` | number | Threat score Sophos assigns. |
| `status` | string | OPEN, TRUE_POSITIVE_BENIGN, TRUE_POSITIVE_MALICIOUS, FALSE_POSITIVE, NOT_ACTIONABLE, OTHER, SUPPRESSED, AUTO_CLOSE or DISMISSED. |
| `resolution_reason` | string | Resolution reason, when set. |
| `detector_id` | string | Detector ID (dim_detector). |
| `title` | string | Detection title. |
| `description` | string | Detection description. Can quote command lines, hosts and users, so it is personal data. Personal. |
| `technique_count` | integer | MITRE ATT&CK techniques the detection names. |
| `sensor_count` | integer | Sensor types that contributed. |
| `case_count` | integer | Cases (investigations) the detection is attached to. |
| `case_ids` | string | Those case IDs joined with \|. |
| `exported_at` | datetime | When this row was last written. |

## bridge_detection_technique

MITRE ATT&CK techniques and tactics per detection. One row per detection, technique and tactic; tactic is empty when no enrichment gives one.

Key: `tenant_id`, `detection_id`, `technique_id`, `tactic`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `detection_id` | string | Detection resource name. |
| `technique_id` | string | ATT&CK technique ID, for example T1078.002. |
| `tactic` | string | ATT&CK tactic short name, for example lateral-movement. |

## bridge_detection_sensor

Sensor types per detection.

Key: `tenant_id`, `detection_id`, `sensor_type`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `detection_id` | string | Detection resource name. |
| `sensor_type` | string | Sensor type code (dim_sensor_type). |

## bridge_detection_entity

Source and target entities per detection (hosts, users, IP addresses, processes). Written only with the personal data switch on.

Key: `tenant_id`, `detection_id`, `role`, `subtype`, `display_name`. The re-read window is replaced on every run. Rows before it are settled. Written only with the personal data switch on.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `detection_id` | string | Detection resource name. |
| `role` | string | source or target. |
| `subtype` | string | Entity kind, for example Endpoint, User or IpAddress. |
| `display_name` | string | Entity name. Personal. |

## dim_detector

Detectors seen in detections.

Key: `tenant_id`, `detector_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `detector_id` | string | Detector ID. |
| `detector_name` | string | Detector name. |

## dim_mitre_technique

MITRE ATT&CK techniques seen in detections.

Key: `tenant_id`, `technique_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `technique_id` | string | Technique ID. |
| `technique_name` | string | Technique name, when an enrichment gives it. |
| `tactics` | string | Tactics joined with \|. |

## dim_sensor_type

Sensor types seen in detections, with a readable label.

Key: `tenant_id`, `sensor_type`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `sensor_type` | string | Sensor type code, for example ENDPOINT_SOPHOS. |
| `label` | string | Readable label, for example Endpoint. |

## fact_detection_daily

Detection counts by day, severity band and detector. Kept after detection detail is pruned, so long trends survive Sophos's retention.

Key: `tenant_id`, `local_date`, `severity_band`, `detector_id`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `local_date` | date | Day in the report time zone. |
| `date_key` | integer | local_date as a number, YYYYMMDD, for tools that filter dates numerically. |
| `severity_band` | string | Critical, High, Medium, Low or Info. |
| `severity_rank` | integer | 5 Critical down to 1 Info. |
| `detector_id` | string | Detector ID. |
| `detections` | integer | Detections created that day. |
| `open_detections` | integer | Of those, detections still OPEN at export time. |
| `detector_name` | string | Detector name, repeated here for tools that can't join to dim_detector. |

## fact_technique_daily

Detection counts by day, MITRE ATT&CK technique and tactic. Kept after detection detail is pruned.

Key: `tenant_id`, `local_date`, `technique_id`, `tactic`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `local_date` | date | Day in the report time zone. |
| `date_key` | integer | local_date as a number, YYYYMMDD, for tools that filter dates numerically. |
| `technique_id` | string | ATT&CK technique ID. |
| `tactic` | string | ATT&CK tactic short name; empty when no enrichment gives one. |
| `detections` | integer | Detections created that day naming the technique. |
| `technique_name` | string | Technique name, when an enrichment gives it, repeated for tools that can't join. |

## fact_sensor_daily

Detection counts by day and sensor type. Kept after detection detail is pruned.

Key: `tenant_id`, `local_date`, `sensor_type`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `local_date` | date | Day in the report time zone. |
| `date_key` | integer | local_date as a number, YYYYMMDD, for tools that filter dates numerically. |
| `sensor_type` | string | Sensor type code (dim_sensor_type). |
| `detections` | integer | Detections created that day with this sensor type. |
| `sensor_label` | string | Readable sensor label, repeated for tools that can't join to dim_sensor_type. |

## fact_endpoint_snapshot

Endpoint health and coverage, one snapshot a day per endpoint (Endpoint API).

Key: `tenant_id`, `snapshot_date`, `endpoint_id`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `endpoint_id` | string | Endpoint ID. Equals host_id in the Sophos Data Lake. |
| `endpoint_type` | string | computer, server or securityVm. |
| `hostname` | string | Hostname. Personal. |
| `os_platform` | string | windows, macOS or linux. |
| `os_name` | string | Operating system name. |
| `os_build` | string | major.minor.build. |
| `health_overall` | string | good, suspicious, bad or unknown. |
| `health_threats` | string | Threat health. |
| `health_services` | string | Service health. |
| `last_seen_at` | datetime | When the endpoint last checked in. |
| `days_since_seen` | number | Days from last_seen_at to the snapshot time. |
| `online` | boolean | Online at snapshot time, when Sophos says. |
| `tamper_protection_enabled` | boolean | Tamper protection on. |
| `tamper_protection_supported` | boolean | Tamper protection supported on this endpoint. |
| `isolation_status` | string | isolated or notIsolated. |
| `lockdown_status` | string | Server lockdown status. |
| `group_name` | string | Endpoint group. |
| `mdr_managed` | boolean | Managed by Sophos MDR, when Sophos says. |
| `protection_package` | string | Assigned protection package, for example XDR or MDR. |
| `core_agent_version` | string | Core agent version. |
| `products` | string | Installed product codes joined with \|. |
| `ipv4_addresses` | string | IPv4 addresses joined with \|. Personal. |
| `associated_person` | string | Associated person. Personal. |

## fact_health_check_snapshot

Account Health Check scores, one snapshot a day per check.

Key: `tenant_id`, `snapshot_date`, `area`, `scope`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `area` | string | protection, policy, exclusions or tamperProtection. |
| `scope` | string | What the score covers, for example computer, server, policy.computer.threat-protection or global. |
| `score` | number | Score, 0 to 100. |
| `total` | integer | Items checked, when Sophos says. |
| `issue_count` | integer | Items failing the check (not fully protected, not on recommended settings, risky exclusions, tamper protection off). |
| `snoozed` | boolean | The check is snoozed. |

## fact_alert

Sophos Central product alerts (Common API), current state per alert. Useful for tenants without XDR or MDR. An alert leaves the API once acknowledged, but stays in this table.

Key: `tenant_id`, `alert_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `alert_id` | string | Alert ID. |
| `raised_at` | datetime | When the alert was raised. |
| `raised_local_date` | date | raised_at as a date in the report time zone. |
| `raised_date_key` | integer | raised_local_date as a number, YYYYMMDD. |
| `severity` | string | high, medium or low. |
| `category` | string | Alert category, for example malware or wireless. |
| `product` | string | Product that raised the alert. |
| `alert_type` | string | Alert type code. |
| `status` | string | Alert status Sophos reports. |
| `managed_agent_id` | string | Endpoint or device the alert is about, when any. |
| `managed_agent_type` | string | Kind of that device. |
| `event_count` | integer | Events correlated into the alert. |
| `description` | string | Alert text. Often names hosts and users, so it is personal data. Personal. |
| `last_seen_open_at` | datetime | Last export run that still saw the alert in the API. |

## fact_ai_defense_snapshot

Sophos AI Defense status and Sophos's own inventory totals, one snapshot a day. The totals cover the inventory window (aiDefense.inventoryDays) ending at the export.

Key: `tenant_id`, `snapshot_date`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `license_state` | string | ACTIVE, GRACE_PERIOD or EXPIRED. Empty when the tenant has no AI Defense settings record (no AI Defense). |
| `license_type` | string | License type Sophos reports, for example TERM or TRIAL. |
| `license_expiry_date` | date | When the AI Defense license ends. |
| `grace_period_ends_at` | datetime | When the grace period after expiry ends. |
| `renewal_pending` | boolean | A renewal Sophos has detected and nobody has acknowledged yet. |
| `onboarding_status` | string | NOT_STARTED, IN_PROGRESS or COMPLETED. |
| `license_refreshed_at` | datetime | When Sophos last read the license. |
| `window_days` | integer | Days the inventory totals cover. |
| `apps` | integer | AI applications in the inventory window. |
| `apps_critical` | integer | Of those, critical risk. |
| `apps_high` | integer | High risk. |
| `apps_medium` | integer | Medium risk. |
| `apps_low` | integer | Low risk. |
| `apps_info` | integer | Informational risk. |
| `apps_unknown` | integer | Risk not classified. |
| `apps_error` | integer | Risk lookup failed. |
| `apps_train_on_data` | integer | Apps known to train on user data, including those that do by default with an opt out. Empty when Sophos sends none. |
| `apps_unsanctioned` | integer | Apps used with no policy covering them. |
| `users` | integer | Users seen using AI applications in the window. |
| `users_critical` | integer | Users whose worst activity was critical risk. |
| `users_high` | integer | High risk. |
| `users_medium` | integer | Medium risk. |
| `users_low` | integer | Low risk. |
| `users_info` | integer | Informational risk. |
| `users_unknown` | integer | Risk not classified. |
| `users_with_violations` | integer | Users with at least one blocked, warned or modified activity. |
| `users_unsanctioned` | integer | Users of apps no policy covers. |

## fact_ai_activity

Sophos AI Defense activity, one row per activity (Sophos folds related telemetry into one activity). The last aiDefense.trailingDays are read again on every run.

Key: `tenant_id`, `activity_id`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `activity_id` | string | Activity ID. |
| `start_time` | datetime | When the activity started. |
| `end_time` | datetime | When the activity ended. |
| `start_local_date` | date | start_time as a date in the report time zone. |
| `start_date_key` | integer | start_local_date as a number, YYYYMMDD. |
| `action` | string | ALLOWED, BLOCKED, WARNED, MODIFIED or UNKNOWN. Empty when the sensor reported none. |
| `risk` | string | CRITICAL, HIGH, MEDIUM, LOW, INFO, UNKNOWN or ERROR. |
| `risk_rank` | integer | 5 CRITICAL, 4 HIGH, 3 MEDIUM, 2 LOW, 1 INFO, 0 otherwise, for sorting. |
| `application_id` | string | AI application ID (dim_ai_app), for example chatgpt. |
| `application_name` | string | AI application name. |
| `provider` | string | Company behind the application, when Sophos knows it. |
| `model_provider` | string | Company providing the model used, when Sophos knows it. |
| `model` | string | Model used, when Sophos knows it. |
| `user_key` | string | A one-way hash of the tenant and Sophos's actor ID, always written, so activity joins to users without naming them. Pseudonymous, not anonymous. |
| `actor_type` | string | USER, SYSTEM, SERVICE, PROCESS, NETWORK_ENTITY or UNKNOWN. |
| `actor_id` | string | Sophos's actor ID: a user SID, or an ID made from the actor's name. Can be an IP address, so it is personal data. Personal. |
| `actor_name` | string | User or actor name. Personal. |
| `device_id` | string | Device ID: the Sophos endpoint ID, or the firewall's ID for firewall traffic. |
| `device_name` | string | Device name. Personal. |
| `device_type` | string | COMPUTER, SERVER, SECURITY_VM or UNKNOWN. |
| `device_platform` | string | WINDOWS, MACOS, LINUX, IOS, ANDROID or UNKNOWN. |
| `sensor_types` | string | Sensor types that saw the activity, joined with \|, for example ENDPOINT\|FIREWALL. |
| `sensors` | string | Sensor names joined with \|, for example SFOS\|SOPHOS_ENDPOINT. |
| `policy_id` | string | AI Defense policy that set the action (dim_ai_policy). Empty when none was recorded. |
| `policy_name` | string | That policy's name when the activity was recorded. |
| `unsanctioned` | boolean | Allowed, for an app no policy covers. |
| `records` | integer | Telemetry records folded into the activity. At least 1. |
| `exported_at` | datetime | When this row was last written. |

## fact_ai_activity_daily

AI Defense activity counts by day, application, action and risk. Kept after activity detail is pruned.

Key: `tenant_id`, `local_date`, `application_id`, `action`, `risk`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `local_date` | date | Day in the report time zone. |
| `date_key` | integer | local_date as a number, YYYYMMDD. |
| `application_id` | string | AI application ID (dim_ai_app). |
| `action` | string | ALLOWED, BLOCKED, WARNED, MODIFIED, UNKNOWN, or empty when none was reported. |
| `risk` | string | Activity risk. |
| `risk_rank` | integer | 5 CRITICAL down to 1 INFO, 0 otherwise. |
| `activities` | integer | Activities that started that day. |
| `records` | integer | Telemetry records in those activities. |
| `unsanctioned_activities` | integer | Of the activities, those allowed for an app no policy covers. |
| `application_name` | string | Application name, repeated for tools that can't join to dim_ai_app. |

## dim_ai_app

AI applications seen in activity or the inventory, with the sanctioning status the tenant's policies give each one now.

Key: `tenant_id`, `application_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `application_id` | string | AI application ID. |
| `application_name` | string | Application name. |
| `provider` | string | Company behind the application. |
| `risk` | string | Application risk Sophos assigns. |
| `risk_rank` | integer | 5 CRITICAL down to 1 INFO, 0 otherwise. |
| `sanctioning_status` | string | APPROVED, BLOCKED, WARNED or NOT_COVERED, from the tenant's policies at the last export. Empty when not read. |
| `sanctioning_policies` | string | Policies that set the status, joined with \|. |
| `last_seen_at` | datetime | Latest activity the exporter has seen for the application. |
| `updated_at` | datetime | When this row was last written. |

## fact_ai_app_snapshot

The AI application inventory, one snapshot a day: use, users and sanctioning per application over the inventory window.

Key: `tenant_id`, `snapshot_date`, `application_id`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `application_id` | string | AI application ID (dim_ai_app). |
| `application_name` | string | Application name. |
| `provider` | string | Company behind the application. |
| `risk` | string | Application risk. |
| `risk_rank` | integer | 5 CRITICAL down to 1 INFO, 0 otherwise. |
| `sanctioning_status` | string | APPROVED, BLOCKED, WARNED or NOT_COVERED, at the snapshot. |
| `window_days` | integer | Days the counts cover, ending at the export. |
| `activities` | integer | Activities for the application in the window. |
| `unique_users` | integer | Distinct users of the application in the window. |
| `unsanctioned_activities` | integer | Activities allowed with no policy covering the application. |
| `last_seen_at` | datetime | Latest activity in the window. Empty for a catalog entry with no activity. |

## fact_ai_user_snapshot

The AI user inventory, one snapshot a day: each user's AI use and risk over the inventory window. Names and Sophos's actor IDs are written only with the personal data switch on.

Key: `tenant_id`, `snapshot_date`, `user_key`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `user_key` | string | A one-way hash of the tenant and Sophos's actor ID (as in fact_ai_activity). Pseudonymous, not anonymous. |
| `user_id` | string | Sophos's actor ID. Personal. |
| `user_name` | string | User name. Personal. |
| `risk` | string | Worst activity risk for the user in the window. |
| `risk_rank` | integer | 5 CRITICAL down to 1 INFO, 0 otherwise. |
| `apps_used` | integer | Distinct AI applications the user used. |
| `activities` | integer | The user's activities in the window. |
| `policy_violations` | integer | Activities blocked, warned or modified. |
| `unsanctioned_activities` | integer | Activities allowed for apps no policy covers. |
| `top_app_id` | string | The application the user used most (dim_ai_app). |
| `top_app_name` | string | Its name. |
| `first_seen_at` | datetime | First activity in the window. |
| `last_seen_at` | datetime | Latest activity in the window. |
| `window_days` | integer | Days the counts cover, ending at the export. |

## dim_ai_policy

AI Defense policies, in the order Sophos checks them. The current list, replaced on every run.

Key: `tenant_id`, `policy_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `policy_id` | string | Policy ID. |
| `policy_name` | string | Policy name. |
| `rank` | integer | 1 is checked first. |
| `state` | string | ENABLED or DISABLED. |
| `enforcement_status` | string | INACTIVE, PENDING, ENFORCED or FAILED. |
| `origin` | string | CUSTOM, BUILT_IN or PARTNER. |
| `kind` | string | TENANT or TENANT_BASE. |
| `built_in_key` | string | Template a built-in policy came from. |
| `rules` | integer | Rules in the policy. |
| `block_rules` | integer | Rules that block. |
| `warn_rules` | integer | Rules that warn. |
| `allow_rules` | integer | Rules that allow. |
| `generative_ai_category_action` | string | BLOCK, WARN or ALLOW for Generative AI web traffic no rule matched. |
| `app_control_category_action` | string | The same for application control, when set. |
| `endpoint_enabled` | boolean | The policy applies through Sophos Endpoint. |
| `firewall_enabled` | boolean | Through Sophos Firewall. |
| `dns_enabled` | boolean | Through Sophos DNS Protection. |
| `browser_enabled` | boolean | Through the browser extension. |
| `created_at` | datetime | When the policy was created. |
| `updated_at` | datetime | When the policy last changed. |

## dim_identity_provider

Identity providers Sophos ITDR reads (Microsoft Entra ID, on-premises Active Directory), with their health. The current list, replaced on every run.

Key: `tenant_id`, `provider_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `provider_id` | string | Identity provider ID. |
| `provider_name` | string | Name the provider has in Sophos Central. |
| `provider_type` | string | ENTRA (Microsoft Entra ID) or ONPREM_AD (on-premises Active Directory). |
| `status` | string | ENABLED, DISABLED or PROVISIONING. |
| `health` | string | HEALTHY, UNHEALTHY, PENDING or PROVISIONING_FAILED. Empty when Sophos reports none. |
| `is_primary` | boolean | The tenant's primary identity provider. |
| `created_at` | datetime | When the provider was added. |
| `updated_at` | datetime | When the provider last changed. |
| `disabled_at` | datetime | When the provider was disabled, if it was. |
| `credential_expires_at` | datetime | When the credential Sophos reads the provider with expires, for one that can. |
| `last_report_at` | datetime | When a posture report last ran for the provider. Empty when none has. |

## fact_identity_snapshot

Identities from the tenant's identity providers, one snapshot a day: risk score, MFA, admin, guest, compromised and VIP flags, and activity. Names, user names, emails and job titles are written only with the personal data switch on.

Key: `tenant_id`, `snapshot_date`, `provider_id`, `external_id`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `provider_id` | string | Identity provider ID (dim_identity_provider). |
| `external_id` | string | The identity's ID at its provider, for example the Microsoft Entra ID object ID. Findings and breaches name identities by it. |
| `provider_type` | string | ENTRA or ONPREM_AD, repeated for tools that can't join. |
| `display_name` | string | Display name. Personal. |
| `user_names` | string | User names, such as the user principal name, joined with \|. Personal. |
| `emails` | string | Email addresses joined with \|. Personal. |
| `title` | string | Job title. It can single a person out, so it is personal data. Personal. |
| `department` | string | Department, when the provider has one. |
| `status` | string | ACTIVE, DISABLED, LOCKED, DELETED or UNKNOWN. |
| `employee_type` | string | Employee type from the provider, when set. |
| `is_admin` | boolean | Holds an admin role. |
| `is_guest` | boolean | A guest account. |
| `has_mfa` | boolean | Has multifactor authentication. |
| `has_passwordless_mfa` | boolean | Has passwordless multifactor authentication. |
| `primary_mfa_method` | string | Primary MFA method, for example Fido2 or SoftwareOTP. Empty when none. |
| `mfa_methods` | string | MFA methods registered, joined with \|. |
| `is_compromised` | boolean | Sophos holds leaked credentials for the identity. |
| `is_vip` | boolean | Tagged VIP for dark web monitoring. |
| `is_cloud_only` | boolean | A cloud-only account, not synced from on premises. |
| `is_agent` | boolean | An AI agent identity. |
| `risk_score` | number | Identity risk score, 0 to 1. Empty when Sophos has none. |
| `risk_severity` | string | INFORMATIONAL (under 0.2), LOW, MEDIUM, HIGH, CRITICAL (0.8 and up) or UNKNOWN. |
| `risk_rank` | integer | 5 CRITICAL down to 1 INFORMATIONAL, 0 otherwise, for sorting. |
| `icon` | string | Sophos's main tag for the identity, for example ADMIN, VIP or DORMANT_ACCOUNT. |
| `tags` | string | Sophos's tags for the identity joined with \|, for example HUMAN\|HYBRID\|MFA_USER. |
| `country` | string | Country from the provider, when set. |
| `usage_location` | string | Usage location country code, for Microsoft Entra ID. |
| `on_premises_domain` | string | Active Directory domain, for an identity from or synced from on premises. |
| `created_at` | datetime | When the identity was created at its provider. |
| `last_active_at` | datetime | Latest sign-in Sophos saw. Can be inaccurate. |
| `days_since_active` | number | Days from last_active_at to the snapshot time. Empty when never seen active. |
| `last_password_change_at` | datetime | When the password last changed, when the provider says. |
| `open_findings` | integer | Open identity findings about this identity (fact_identity_finding). |
| `active_breaches` | integer | Active leaked credentials linked to this identity (fact_identity_breach). |

## fact_identity_finding

Identity findings: what the identity posture checks and dark web monitoring found, current state, one row per finding in any status. Never includes the leaked password a credential leak finding carries.

Key: `tenant_id`, `finding_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `finding_id` | string | Finding ID. |
| `status` | string | OPEN, RESOLVED or DISMISSED. |
| `severity` | number | Severity, 0 to 1. |
| `severity_label` | string | INFO (under 0.2), LOW, MEDIUM, HIGH or CRITICAL (0.8 and up). |
| `severity_rank` | integer | 5 CRITICAL down to 1 INFO, for sorting. |
| `confidence` | number | Confidence, 0 to 1. |
| `is_new` | boolean | Found in the last 7 days by a check that had run before. |
| `check_id` | string | Check that found it (dim_identity_check). |
| `check_title` | string | The check's title, repeated for tools that can't join. |
| `category` | string | Check category, for example CONFIGURATION, CREDENTIAL_LEAK, PRIVILEGE_ESCALATION or DORMANT_RESOURCE. |
| `check_provider_type` | string | What the check examines: ENTRA, ONPREM_AD or TAEGIS (Sophos's own data, such as dark web monitoring). |
| `provider_id` | string | Identity provider the finding came from (dim_identity_provider). Empty when Sophos names none. |
| `subject_type` | string | What the finding is about: USER, APP, GROUP, DEVICE, TENANT, DOMAIN, AGENT, IDENTITY_BREACH or UNKNOWN. |
| `subject_object_type` | string | Sophos's object type for the subject, for example microsoft.graph.user or #microsoft.ad.grouppolicy. |
| `subject_id` | string | ID of the subject. For a user, the identity's external_id in fact_identity_snapshot. |
| `subject_name` | string | Name of the subject. Often a person's name, so it is personal data. Personal. |
| `first_seen_at` | datetime | When the finding was first found. |
| `first_seen_local_date` | date | first_seen_at as a date in the report time zone. |
| `first_seen_date_key` | integer | first_seen_local_date as a number, YYYYMMDD. |
| `last_seen_at` | datetime | When a check last found it. |
| `last_modified_at` | datetime | When its state last changed. |
| `closed_at` | datetime | When it was closed, if Sophos records it. |
| `status_comment` | string | Comment left when it was dismissed. Free text, so it is personal data. Personal. |
| `case_ids` | string | Cases it is attached to, joined with \|. |
| `detection_ids` | string | Detections it raised, joined with \|. |
| `breach_source_ids` | string | Breach sources a credential leak finding names (fact_identity_breach.source_id), joined with \|. |
| `check_version` | string | Version of the check that produced it. |
| `exported_at` | datetime | When this row was last written. |

## dim_identity_check

The identity posture checks Sophos ITDR runs, with whether this tenant ignores each one and how many findings it has. The current list, replaced on every run.

Key: `tenant_id`, `check_id`. The current list, replaced on every run.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `check_id` | string | Check ID. |
| `title` | string | Check title. |
| `category` | string | Check category, for example CONFIGURATION or CREDENTIAL_LEAK. |
| `provider_type` | string | What the check examines: ENTRA, ONPREM_AD or TAEGIS. |
| `severity` | number | Severity of a finding from this check, 0 to 1. |
| `severity_label` | string | INFO, LOW, MEDIUM, HIGH or CRITICAL. |
| `severity_rank` | integer | 5 CRITICAL down to 1 INFO, for sorting. |
| `tags` | string | Tags joined with \|, for example a community benchmark reference. |
| `enabled` | boolean | Sophos runs the check. |
| `ignored` | boolean | This tenant ignores the check, so Sophos hides its findings and makes no new ones. |
| `auto_resolution_disabled` | boolean | Its findings stay open until someone resolves them, even when a later scan no longer finds them. |
| `version` | string | Version of the check. |
| `published_at` | datetime | When Sophos published the check. |
| `last_modified_at` | datetime | When Sophos last changed the check. |
| `findings` | integer | Findings of this check on the tenant, in any status, at the run. |
| `open_findings` | integer | Of those, open ones. |
| `description` | string | What the check looks for. |
| `risk` | string | Why it matters. |
| `remediation` | string | How to fix what it finds. |

## fact_identity_risk_daily

The tenant's identity risk score, one row a day. Sophos calculates it about once a day from the open identity findings.

Key: `tenant_id`, `local_date`. The re-read window is replaced on every run. Rows before it are settled.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `local_date` | date | Day of the calculation in the report time zone. |
| `date_key` | integer | local_date as a number, YYYYMMDD. |
| `calculated_at` | datetime | When Sophos calculated the score. The day's latest calculation when there is more than one. |
| `risk` | number | Identity risk score, 0 to 1. |
| `risk_label` | string | LOW, MEDIUM, HIGH or CRITICAL. |
| `risk_rank` | integer | 5 CRITICAL down to 2 LOW, for sorting. |
| `finding_count` | integer | Findings the score was calculated from. |

## fact_identity_breach

Leaked credentials Sophos found for the tenant's domains (dark web monitoring), current state, one row per leaked account record. Whether the leak held a password is exported; the password, masked or not, never is.

Key: `tenant_id`, `breach_id`. Upsert on the key. Rows are replaced, never removed.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `breach_id` | string | Sophos's ID for the breach record. |
| `source_id` | string | Breach source ID. Credential leak findings name it. |
| `source` | string | The feed Sophos got the breach data from. |
| `source_title` | string | Title of the breach source. |
| `source_description` | string | What the source says about the breach. |
| `breach_date` | datetime | When the breach happened, when known. |
| `leaked_date` | datetime | When the credentials leaked, when known. |
| `published_at` | datetime | When the breach was published. |
| `published_local_date` | date | published_at as a date in the report time zone. |
| `published_date_key` | integer | published_local_date as a number, YYYYMMDD. |
| `domain` | string | Domain of the leaked account, for example example.com. |
| `username` | string | The leaked user name, usually an email address. Personal. |
| `is_active` | boolean | Sophos still counts the breach as active. |
| `has_plaintext_password` | boolean | The leak held the password in plain text. |
| `has_password_hash` | boolean | The leak held a hash of the password. |
| `updated_at` | datetime | When Sophos last changed the record. |
| `inactive_at` | datetime | When the breach became inactive, if it has. |
| `provider_id` | string | Provider of the identity the breach is linked to (dim_identity_provider). Empty when Sophos linked none. |
| `external_id` | string | That identity's external_id (fact_identity_snapshot). |
| `exported_at` | datetime | When this row was last written. |

## fact_identity_posture_snapshot

Identity posture report status per identity provider and report type, one snapshot a day. Sophos's posture API gives each report's status and last run, not its results; the results are the findings.

Key: `tenant_id`, `snapshot_date`, `provider_id`, `report_type`. One snapshot a day. A rerun the same day replaces that day's rows.

| Column | Type | Description |
| --- | --- | --- |
| `tenant_id` | string | Sophos Central tenant ID (a UUID). |
| `snapshot_date` | date | Day of the snapshot in the report time zone. |
| `provider_id` | string | Identity provider ID (dim_identity_provider). |
| `report_type` | string | Report type, for example ENTRA_CA_OPTICS_REPORT, AD_TAEGIS_REPORT or IDENTITY_COMPROMISE. |
| `report_description` | string | What the report does. |
| `status` | string | COMPLETE, RUNNING (with earlier results), FIRST_RUN or NEVER_RAN. |
| `run_interval` | string | How often Sophos runs it, for example 24h0m0s. |
| `started_at` | datetime | When the latest run started. |
| `ended_at` | datetime | When the latest run ended. |
| `attempts` | integer | Attempts the latest run took, when Sophos says. |
| `error_count` | integer | Non-fatal errors in the latest run. |

