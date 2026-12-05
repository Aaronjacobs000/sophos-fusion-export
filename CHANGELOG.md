# Changelog

## 0.2.0 (05/12/2026)

- Power BI templates for both paths, `powerbi/csv/FusionExport.pbit` and `powerbi/direct/FusionDirect.pbit`, built from the PBIP projects with every parameter blank. The README says how to fill them in and how to rebuild them.
- `npm run check:pbit` compares each `.pbit` template with its PBIP project (tables, columns, measures, Power Query, parameters and page names) and lists the differences, so a model change that still needs a template export shows up.
- `npm run check:pbit` exits 3 when a template's parameter holds a value, in the model or in unapplied Power Query edits, so a client secret or client id typed in before an export can't ship. It names the parameter and never prints the value.
- `npm run check:pbit` exits 3 when a template still carries the `SecurityBindings` part Desktop adds on export, or a `[Content_Types].xml` line naming it, so a re-export that skipped the README's strip step can't ship. It names what it found and never prints the part.

- Sophos ITDR, from the identity GraphQL APIs Sophos documented on 03/12/2026 (Identity, Identity Findings, Identity Posture and Dark Web Intelligence): identity providers with their health, a daily identity snapshot, findings, the posture checks, the daily identity risk score, leaked credential records and posture report status, in seven new tables (schema 1.2). The posture API gives report status only, so the check results are the findings. Names, emails, job titles and leaked user names are personal columns. No part of a leaked password is exported, and a test checks every file a run writes for it. A tenant without ITDR costs one call. The Power BI and Grafana templates don't show the new tables yet.

## 0.1.0 (22/11/2026)

First release.

- Exporter for one tenant credential: licenses, cases (Sophos Fusion Cases v2, cases v1 for a tenant not yet on Sophos Fusion), detections with MITRE ATT&CK, endpoint health, Account Health Check scores and product alerts, from documented APIs only.
- Star schema CSV with `tenant_id` on every row, `_schema.json`, watermarks in `_state/`, and reruns that write the same files for the same data.
- Detections are read in time slices of at most 10,000, since offset paging past 10,000 repeats rows.
- Commands: `doctor`, `run`, `backfill`, `schema`.
- Personal data switch, off by default.
- Call budget of 60 a minute and 900 an hour, under Sophos's 100 a minute per credential.
- Upload to SharePoint or OneDrive through Microsoft Graph, sending only changed files.
- Power BI projects for the CSV path and the direct path, and a script that publishes them through the Fabric REST API.
- Grafana dashboards, provisioning, a read-only CSV server and a Docker Compose file.
- Synthetic demo data.
- The Sophos Fusion 503 for a tenant Sophos Fusion does not hold is sent once, not retried twice (NotFusion fix `5e335a4`).
- A 429 whose Retry-After is an HTTP date pauses the credential until that date, not for the 30 s default.
- Sophos AI Defense, from the documented AI Defense Activity and Policy GraphQL APIs: license and inventory totals, activity with daily counts, applications with their sanctioning status, users and policies, in seven new tables (schema 1.1). User and device names are personal columns; a hashed `user_key` joins activity to users.
- An AI Defense dashboard in Grafana and an AI Defense page in the Power BI CSV path report.
- Runs in Azure with no machine: a container image (`ghcr.io/aaronjacobs000/sophos-fusion-export`, non-root, built by a workflow), and a Bicep template with a Deploy to Azure button for a scheduled Azure Container Apps job, its manual backfill job, Key Vault, an Azure Files share for the output folder, Log Analytics and the role assignments. See `docs/azure.md`.
- The Sophos credential can come from Key Vault (`SOPHOS_KEY_VAULT_URL`) and the SharePoint upload can sign in with the host's managed identity (`sharepoint.auth: "managedIdentity"`). The config can come from `FUSION_EXPORT_CONFIG_JSON`. All three are off unless set.
