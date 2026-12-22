# Step 16 | Database and cache access

**H3 and H4 have local Terraform controls. Deployment remains on hold.** No MySQL account, grants or cache users were created. The SQL migration and application clients still need separate engineering and authorization. Prior Step 15 and Step 16 reports describe earlier snapshots. All file references below are relative to infrastructure/terraform/data-services.

## H3 · Separate administration from checkout

- iam.tf:1–40 grants rds-db:connect for one immutable database resource ID and one application username. The EC2 role explicitly denies GetSecretValue on the RDS-managed master secret. The previous application decrypt and secret metadata permissions are removed. The backup role is separate. Review all other policies attached to the supplied role before release.
- database.tf:14–18,41–57 enables IAM authentication and requires secure transport for **every** MySQL connection. RDS still manages the master credential using KMS. Use a verified CA and hostname, the RDS endpoint and the matching Region to sign a fresh token for each new connection. Never put tokens in Terraform, user data, telemetry or logs.
- variables.tf:272–302 defaults to emart_runtime and an empty grant map. outputs.tf:65–78 exports a username and review-only bootstrap SQL. The application receives only its username and connection metadata. Neither the SQL nor the administrative ARN belongs in application configuration.
- No application tables were present in the repository. The bootstrap defaults to CREATE USER with the RDS IAM plugin and REQUIRE SSL, with **zero table privileges**. Only explicitly reviewed tables can receive SELECT, INSERT or UPDATE. Deletion, DDL, wildcard grants and delegation are excluded. Review privileges against real checkout queries before granting any access.

## H4 · Replace the open Redis default

- cache.tf:12–34,84–96 replaces the built-in default member with a distinct user ID, username default and ACL `off -@all`. The no-password-required mode applies solely to this disabled, commandless user. Never turn it on. EC2 can connect only as the IAM application user on the specified replication group.
- The application ACL starts with no commands and permits AUTH, HELLO, PING, GET, SET, DEL, EXPIRE and TTL. Key operations are confined to `emart:*`. This is a minimal proposed client contract. Verify the real client does not require additional startup or data commands. No category-wide grants, INFO, SCAN, administrative commands or cross-namespace access are intended.
- TLS remains mandatory. Use IAM tokens with the matching Redis username and refresh or reconnect before session expiry. Replacing the original default user can disconnect existing clients.

## Release gates for a separately authorized environment

1. Inventory existing database connections, Redis clients and other role policies. Confirm IAM support and memory headroom on the selected RDS class. AWS recommends 300–1000 MiB of additional memory for IAM authentication. The current db.t4g.micro needs a capacity review. Use a connection pool. No sizing change was made.
2. Stage the database settings, TLS-capable clients and user migration before switching the EC2 policy. The current roots do not orchestrate this sequence. A single uncoordinated rollout could interrupt checkout. Use a separate controlled administrator path, never the application instance profile.
3. Review the rendered SQL against the target schema. Execute only in an approved migration with stop-on-error. If the account exists, stop and inspect its plugin, roles, grants and host entries. The output is a creation script. It does not reconcile grants or revoke privileges removed from the map. Use reviewed explicit revocations for changes.
4. Verify a signed login, permitted checkout queries, denied DDL and unrelated tables, denial of plaintext and master-secret reads. Check the effective grants and rotate any previously exposed administrative credentials under a separate approved procedure.
5. Verify Redis IAM login, scoped reads, writes and expiry. Reject unauthenticated requests, default-user access, other prefixes and privileged commands. Test reconnect and failover. Roll back only to a compatible restricted client or pause traffic. Do not restore master access or open Redis defaults.

## Validation evidence

Terraform formatting and validation passed locally for all three roots with existing provider locks. The four static validators passed. The new scripts/test_data_access.py exercised 25 synthetic cases using actual Terraform expressions, including exact IAM resources, invalid identifiers, attempted extra privileges and SQL rendering. All 14 intentional temporary-copy regressions were rejected. The prior 25 expression tests also passed. No MySQL statements or Redis commands were executed. No AWS deployment, plan or live permission test occurred.

## AWS references

- [RDS IAM policy resource format](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.IAMPolicy.html) and [database account bootstrap](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.DBAccounts.html)
- [RDS IAM resource overhead](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html) and [MySQL transport enforcement](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/mysql-ssl-connections.require-ssl.html)
- [ElastiCache default-user replacement](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Clusters.RBAC.html) and [IAM authentication](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/auth-iam.html)
