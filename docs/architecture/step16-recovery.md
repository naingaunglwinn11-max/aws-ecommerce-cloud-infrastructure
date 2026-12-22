# H8 · Backup and recovery

**Local configuration only.** The Step 15 audit found concurrent native and vault jobs at 18:00 UTC. The defaults now reserve distinct windows. Review any existing overrides before rollout. The old cron fails the new precondition.

| Source | Daily UTC | Default retention | Freshness limit | Proposed RPO / RTO |
|---|---|---|---|---|
| MySQL automated backups and PITR | 18:00–19:00 | 7 days | 15 min since LatestRestorableTime | 15 min / 2 h |
| AWS Backup, MySQL only | 08:00, budget through 12:00 | 35 days | 30 h since point creation | 30 h / 4 h |
| Redis native snapshots | 03:00–04:00 | 7 days | 30 h since oldest node in latest complete snapshot | 30 h / 1 h |

These provisional targets require business approval and timed drills. The daily allowance includes six hours for scheduling and completion. A vault fallback can lose orders beyond the primary objective. Reconcile payment and order records before enabling writes. Redis is disposable only after checking what the application stores there.

## Evidence in infrastructure/terraform/data-services

- [backup.tf](../../infrastructure/terraform/data-services/backup.tf) lines 50–99 and [recovery-windows.tf](../../infrastructure/terraform/data-services/recovery-windows.tf) lines 1–63 reserve 60 minutes to start plus 180 minutes to complete. The guard checks a full hour of separation on both sides, including midnight. Sunday maintenance defaults to 21:00–22:00 for MySQL and 06:00–07:00 for Redis. One numeric daily UTC cron is supported. Retention accepts whole days only, 7–35 for either native service and 35–36500 for the vault. Longer retention requires cost and privacy review.
- [database.tf](../../infrastructure/terraform/data-services/database.tf) lines 72–86 retains automated backups through expiry, requires a final snapshot and keeps deletion protection. The generated suffix persists in state. Before reuse or replacement, check that the output identifier is free. Advance final_snapshot_generation in a separately reviewed prior change if needed. Do not rely on a simultaneous replacement to rotate the old identifier.
- [restore.tf](../../infrastructure/terraform/data-services/restore.tf) lines 3–80 separates the AWS Backup restore role from the scheduled backup role. Its write target must be private and match the project and environment restore prefix. Snapshot reads span the account and Region. The managed backup policy remains broad. Validate effective IAM, service trust, key grants and restore metadata in isolation. No operator permissions are provisioned.
- [freshness.tf](../../infrastructure/terraform/data-services/freshness.tf) and recovery_freshness.py add a five-minute EventBridge invocation. Lambda reads metadata without VPC access, secrets or restore permissions. It publishes three RecoveryPointFresh metrics. Zero indicates stale, unavailable or unreadable metadata. Two breaching five-minute periods trigger the regional SNS route, with missing data treated as breaching. Inspect invocation errors, throttles and 30-day logs before concluding data loss. Expect initial alarms before the first backups. Confirm a recipient and test alarm and recovery delivery.
- This adds three alarms to the H7 baseline of 15. Failed jobs still have a separate alarm. A fresh point does not establish integrity, decryptability or end-to-end recovery. The vault and data share a key. No independent account, Region, key or Vault Lock is configured. M3 remains open.

## Local verification and release gates

Run python3 scripts/package_recovery_monitor.py --check after any source change. Rebuild without --check when needed. Run scripts/validate_recovery.py, scripts/validate_monitoring.py and scripts/test_recovery.py with Python 3. The latter exercises the real Terraform locals in an empty temporary directory and tests paginated synthetic service responses. No AWS calls are required.

Before production, follow the [recovery runbook](../operations/data-recovery-runbook.md) for each path. Record actual RPO and RTO, denied public restores, operator access, point expiry, key availability and SNS delivery. No drill results exist for H8.

## AWS references

[AWS Backup and RDS](https://docs.aws.amazon.com/aws-backup/latest/devguide/rds-backup.html) · [Scheduling](https://docs.aws.amazon.com/aws-backup/latest/devguide/plan-options-and-configuration.html) · [RDS deletion](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_DeleteInstance.html) · [RDS permissions](https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazonrds.html) · [Vault point filters](https://docs.aws.amazon.com/aws-backup/latest/devguide/API_ListRecoveryPointsByBackupVault.html) · [ElastiCache snapshots](https://docs.aws.amazon.com/AmazonElastiCache/latest/APIReference/API_DescribeSnapshots.html)
