# Data Recovery Runbook

## Recovery objectives

Use the [H8 targets](../architecture/step16-recovery.md) for isolated drills after approval. Record UTC incident time, selected point, latest verified committed test write recovered and time the application passed all checks. Compute RPO as incident time minus the last recovered write and RTO as verified service time minus incident time. Missing evidence, negative durations, breached targets or failed integrity checks fail the exercise.

Before the drill, assign an incident lead and independent reviewer. Obtain approval for costs, data handling and the isolated private target. Seed timestamped synthetic orders and cache markers. Block outbound payments, email, production writes and public ingress. Preserve the original systems and freeze writes during a real cutover.

- PITR targets 15 minutes of loss and two hours to recovery. Select a timestamp before corruption within the available restorable interval.
- Vault fallback targets 30 hours and four hours. Verify plan, database ARN, completion, expiry and key access. Limit PassRole to rds_restore_role_arn for AWS Backup. Use a new project-environment-restore-* identifier. Native PITR and cache recovery need separate approved operator access.
- Redis targets 30 hours and one hour. Prefer rebuilding from verified durable data when safe. Reject stale sessions, locks and payment state.

- RDS: restore from automated backup or AWS Backup recovery point.
- RDS: use point-in-time recovery within the automated backup window.
- Redis: restore from a retained native snapshot.
- Application: reconnect using the new service endpoints.

## RDS recovery

1. Identify the required recovery timestamp or recovery point.
2. Select the correct encrypted recovery point.
3. Restore to a new RDS DB instance.
4. Confirm subnet group, security groups and KMS configuration.
5. Verify database availability and application schema.
6. Verify managed secret rotation and map the new database resource ID to the restricted application IAM user. Keep secrets out of logs and evidence.
7. Update the application database endpoint through an approved
   configuration release.
8. Run read/write and application smoke tests.
9. Record the recovery point, restore time and outcome.

## Redis recovery

1. Identify the required ElastiCache snapshot.
2. Restore into a new replication group.
3. Reapply TLS, IAM user-group and security-group settings.
4. Verify the primary and reader endpoints.
5. Update application configuration.
6. Test authentication, reads, writes and cache invalidation.
7. Monitor Redis health and application errors.

## Recovery validation

- Database integrity checks.
- Application connectivity.
- Authentication and authorization.
- Backup and restore audit records.
- Recovery time and data-loss window.

## Important

A backup configuration is not proof of successful recovery.
A controlled restore exercise is required before production use.

Do not overwrite the original database or cache during an
unverified recovery.

## Acceptance and rollback

Check encryption, private routes, explicitly restricted security groups, TLS, Multi-AZ placement and fresh backups. Test denied access as well as successful access. Rebind Redis IAM to the new group, keep the default user disabled and verify key restrictions. Compare order totals and inventory to the marker ledger. Replay a synthetic checkout twice with one idempotency key and verify one order and no external charges.

Require separate approval for traffic changes. If verification fails, stop writes, isolate the candidate and retain evidence. Return to the original endpoints only if healthy and after reconciling divergent writes. Otherwise escalate for forward recovery. Record redacted job IDs, alarm delivery, measured times, checks, owner and sign-off. Approve disposal separately and verify retained snapshot and key obligations.


## P5 — Controlled Recovery Rehearsal

Use the [P5 controlled recovery rehearsal runbook](p5-recovery-governance-runbook.md) for the proposed isolated, synthetic-data-only drill. No rehearsal is claimed as completed.
