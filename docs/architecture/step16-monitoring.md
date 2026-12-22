# Step 16 | Monitoring, logging and auditing

**H7 is configured locally. There is no live telemetry or confirmed recipient.** The local dashboard shows design defaults. No state, account or metrics were queried. File paths below start at infrastructure/terraform. N is the network root, A is application-delivery and D is data-services.

## What is captured

| Producer | Destination and retention | Scope and evidence |
|---|---|---|
| CloudTrail | Dedicated private S3 bucket, SSE-S3, versioning, 365-day current-object expiry plus 30 days for noncurrent versions | N/audit.tf:6–123. All read and write management events across Regions, including global services. Log file validation enabled. No S3 object data events, Insights or immutable vault. |
| VPC | CloudWatch Logs, 30 days | N/flow-logs.tf:1–55. Accepted and rejected network metadata with 600-second maximum aggregation. Delivery role trust is constrained by Region and account. Stream writes are scoped to the group. |
| ALB | Separate regional private S3 bucket, SSE-S3, 30-day expiry | A/access-logs.tf:4–77 and main.tf:27–33. Only the log delivery service receives a bucket policy write grant to the account prefix. URLs and client addresses can still be present. |
| CloudFront | Standard logging v2 to CloudWatch Logs in us-east-1, 30 days | A/edge-logs.tf:3–37. Ten selected fields include status, latency and request ID. No raw path, query, viewer IP, referrer, cookie or request headers selected. |
| WAF | Blocked requests only, us-east-1 CloudWatch Logs, 30 days | A/edge-logs.tf:40–71 and edge-security.tf:22–45. URI path redaction and substitution for request bodies, query strings and selected headers. Sampling remains off. The built-in ACL alone gets this configuration. |
| RDS | Error log group, 30 days | D/database.tf:80 and monitoring.tf:1–42. Slow SQL export requires an explicit opt-in after review. MySQL still writes slow queries locally. |
| Redis | Engine events in JSON, 30 days | D/cache.tf:64–69 and monitoring.tf:44–49. No slow command export. Test delivery timing with maintenance settings before rollout. |
| AWS Backup | EventBridge to CloudWatch Logs, 30 days | D/backup-alerts.tf:3–72. This vault's failed, aborted, expired and partial jobs produce a reduced message containing job ID and status. No free-text service error is forwarded. |

The two S3 destinations deny insecure transport and block public access. S3 lifecycle expiration is asynchronous. CloudWatch groups use service encryption at rest and skip destruction. Retained groups may require adoption before recreation. This is not a guarantee of immutable evidence. Keep tokens and customer data out of URLs, object names, tags and error messages. Restrict read, export and deletion permissions. WAF redaction does not cover arbitrary headers, IP metadata or every application field.

## Alarm thresholds

Default total **15 operator alarms** with two Redis nodes and the built-in ACL. Target-tracking service alarms are separate. Thresholds are engineering starting points, pending traffic and failure tests. All comparisons use matching periods within the stated evaluation window.

| Signal | Alarm condition | First response |
|---|---|---|
| ASG in service | Minimum below fleet floor in 3 of 5 one-minute periods | Inspect launches, capacity and refresh history by AZ. |
| ALB healthy hosts | Minimum below fleet floor in 2 of 3 one-minute periods | Check target reasons and /readyz before replacing instances. |
| ALB and target 5xx, separately | At least 5 per minute in 2 of 3 periods | Separate load balancer errors from application responses. |
| Target latency | Average over 2 seconds in 2 of 3 one-minute periods | Compare saturation, connection pools and slow requests. |
| CloudFront | Average 5xx rate at least 1% in 2 of 3 five-minute periods | Correlate edge request IDs with origin errors. |
| Managed WAF | At least 100 blocks in each of 2 consecutive five-minute periods | Review rule IDs and legitimate checkout failures before tuning. |
| MySQL | Average CPU at least 80%, minimum free storage under 10 GiB, or minimum free memory under 128 MiB, each in 2 of 3 five-minute periods | Check database load, available capacity and connection churn. |
| Each Redis member | At least one eviction or peak memory usage at least 85% in 2 of 3 five-minute periods | Review TTLs, cache churn, failover and database fallback load. |
| Backup failures | At least one matching event in five minutes | Inspect the job and prove a recent usable recovery point exists. |

A/alarms.tf, D/monitoring.tf and D/backup-alerts.tf define the alarms. Missing fleet and healthy-host data counts as breaching. Missing RDS and Redis samples remain unknown. Sparse request and failure series treat gaps as nonbreaching. Verify every dimension against emitted metrics. An absent series can mask a broken alarm. Event-driven backup failures do not detect missed schedules or prove restoration. Retain the H8 freshness and restore gates.

## Notification handoff

- N/notifications.tf:1–96 owns one SNS topic and rotating customer-managed KMS key per distinct workload and edge Region. A workload already in us-east-1 shares one. A and D resolve the project and environment topic by name. Keep account, Region, project and environment consistent and verify operations_topic_arns before rollout.
- Alarm publishing is scoped to the project alarm prefix and account. Regional alarms publish locally. CloudFront and managed WAF use us-east-1. All except backup also emit recovery notifications. Recovery of an event counter does not mean a failed backup succeeded.
- No recipient is configured by default. A separately approved operations_email would request an email subscription for each distinct Region at deployment. Protect state and plan files containing recipient details. Confirm each subscription and verify actual end-to-end alarm and recovery delivery. Do not put personal details or request payloads into notifications.
- With an external ACL the owner must supply equivalent logging, redaction and alarms. This stack deliberately leaves that configuration alone. EC2 application logs and custom memory metrics need a reviewed application image, agent configuration, scoped identity and network path. Those are not present in this repository.

## Acceptance before deployment and production use

1. Check existing account or organization trails, logging destinations, quotas, retention requirements, data residency and budget. This trail covers the whole account. Avoid duplicate management-event charges. Confirm ownership of pre-existing log groups and any distribution delivery source.
2. Review provider compatibility and delivery permissions. All roots now require the tested AWS provider baseline 6.75.0 or later below 7. The three existing lock files are unchanged. Version 6 supports per-resource Regions. Keep the encrypted state and access controls from H5 in place.
3. In a separately authorized environment, exercise known traffic and a controlled failure. Check actual S3 objects, digest validation, delivery timestamps, metric dimensions, missing-data behavior and payload redaction. Test SNS in each Region. Inspect subscription health, failed deliveries and audit continuity independently.
4. Cost drivers include 15 default alarms, custom backup and ASG metrics, log ingestion, searches, retention, S3 storage, trail copies, WAF processing, SNS and KMS. Review these before enabling additional exports. No budget or cost amount is inferred here.

## Local evidence

Terraform formatting and validation passed for all three roots. Five static validators passed. The new monitoring tests evaluated 26 Terraform cases with synthetic values. Temporary-copy checks rejected 23 intentionally weakened configurations. Prior suites passed 135 expression and simulated probe cases. No live service delivery, permission evaluation or alarm transition was tested.

See [CloudTrail bucket policy guidance](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/create-s3-bucket-policy-for-cloudtrail.html), [ALB log encryption requirements](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/enable-access-logging.html), [CloudFront standard logging](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/standard-logging.html), [WAF field protection](https://docs.aws.amazon.com/waf/latest/APIReference/API_FieldToProtect.html), [SNS encryption](https://docs.aws.amazon.com/sns/latest/dg/sns-enable-encryption-for-topic.html) and [AWS Backup events](https://docs.aws.amazon.com/aws-backup/latest/devguide/eventbridge.html).
