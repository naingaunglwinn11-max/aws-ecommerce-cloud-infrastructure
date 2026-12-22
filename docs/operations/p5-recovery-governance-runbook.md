# P5 — Controlled Recovery Rehearsal Runbook

**Status:** Procedure proposed; rehearsal not executed.

## 1. Authorization gate

Before any live rehearsal, obtain written approval from the system owner and data owner. Approve the test window, isolated target account/VPC, recovery source, cost ceiling, data handling, named operators and cleanup owner.

Do not run this procedure against a live customer environment without a separately approved change.

## 2. Safety boundaries

- Use synthetic orders, inventory and cache markers only.
- Isolate the restored target in private subnets with no public IP.
- Disable payment-provider calls, customer notifications and external side effects.
- Keep original resources and endpoints intact.
- Do not cut over production DNS or application traffic.
- Do not delete restored resources, snapshots or source recovery points until a separate reviewer approves cleanup.

## 3. Record the baseline

Record incident time in UTC, chosen recovery path, recovery-point identifier and timestamp, backup plan/vault, database identifier, Redis snapshot timestamp, KMS key identifiers and approved target configuration.

## 4. Restore to a new target

Restore the selected RDS recovery point to a new private DB instance. Verify the destination subnet group, security groups, parameter and option groups, encryption key, TLS configuration and restore IAM role. Do not overwrite the source database.

For Redis, restore the selected native snapshot using the service-specific procedure and keep the recovered cache isolated. Rebuild disposable cache state from the authoritative database where appropriate.

## 5. Verify data and application behavior

- Verify KMS decryption and private network placement.
- Verify database and cache TLS connections and least-privilege application identity.
- Compare synthetic order counts, totals, inventory markers and the last committed transaction timestamp.
- Replay a checkout using the same idempotency key.
- Require exactly one order and **zero external charges**.
- Verify cache invalidation/repopulation and stale session or lock handling.
- Confirm application readiness and a successful synthetic transaction.

## 6. Measure objectives

- RPO = incident timestamp minus timestamp of the latest verified recovered write.
- RTO = elapsed time from incident declaration to verified application service and successful synthetic transaction.

Compare results with the proposed objective matrix. A missing timestamp, failed integrity check or unsafe side effect fails the rehearsal regardless of elapsed time.

## 7. Review, cutover and cleanup

Document evidence, deviations, costs, reviewer names and pass/fail decision. Cutover and cleanup require separate explicit approvals. If the test fails, isolate the candidate, preserve evidence, reconcile any test writes and leave the original service untouched.

## 8. Current project status

This runbook is a design artifact. No AWS restore, cutover, payment replay, production-data access or recovery drill has been performed by the local portfolio workflow.
