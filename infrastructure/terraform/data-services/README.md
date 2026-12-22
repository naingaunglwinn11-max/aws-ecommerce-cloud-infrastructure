# Data Services — Myanmar E-Mart

Requires Terraform 1.9.0 or later for cross-variable validation.

## Scope

This is the third independent Terraform stack.

It adds the private data services layer without modifying
the network foundation or application delivery stacks.

## Architecture components

### Amazon RDS MySQL

- Multi-AZ DB instance deployment.
- Private isolated data subnets.
- No public accessibility.
- Encrypted gp3 storage.
- Customer-managed KMS key.
- RDS-managed master password in AWS Secrets Manager.
- Slow-query logging parameter group.
- Seven-day automated backup baseline.
- Deletion protection and final snapshot.

### ElastiCache Redis OSS

- Redis 7.x replication group.
- Two cache nodes: primary and replica.
- Automatic failover and Multi-AZ.
- TLS required for client connections.
- KMS encryption at rest.
- IAM-based Redis authentication.
- Explicit command allowlist for emart:* and a disabled replacement default user.
- Seven-day automatic snapshot retention.

IAM authentication requires a Redis-compatible client that
can generate and refresh ElastiCache IAM authentication tokens.

### AWS KMS

One customer-managed key is used for:

- RDS storage.
- RDS-managed master credential secret.
- Redis at-rest encryption.
- AWS Backup vault encryption.

Automatic key rotation is enabled.

### AWS Secrets Manager

RDS manages the master database password directly.
Terraform does not create a plaintext database password or
a manually managed secret version.

The EC2 role explicitly denies master-secret reads and has no decrypt grant in this policy.
RDS IAM authentication and secure transport are enabled. Review the generated
application_db_bootstrap_sql separately. It grants no table access by default.
See the [migration gates](../../../docs/architecture/step16-data-access.md).

### AWS Backup

- Encrypted backup vault.
- Daily scheduled backup plan.
- 35-day recovery-point retention.
- RDS DB instance selection.
- Dedicated backup role and separate private MySQL restore role.

Redis uses its native automatic snapshots in this baseline.
It is not included in the AWS Backup selection.

### Private VPC interface endpoints

Secrets Manager, SSM and SSM Messages use private DNS interface endpoints
by default. The app SG can connect on TCP 443. KMS and Logs endpoints
remain opt-in. The network root supplies the S3 gateway endpoint.

Budget three interface services across two AZs plus data processing.
NAT remains off. An explicit enable_interface_endpoints = false overrides
the default and requires another verified path for these APIs.

## Integration prerequisites

The network foundation must already provide:

- VPC ID.
- Two isolated data subnet IDs.
- Two private application subnet IDs.
- Application security group.
- Database security group.
- Cache security group.

The application delivery stack creates the EC2 IAM role and
instance profile. Obtain its `application_iam_role_name` output
and supply that value to this stack. This stack then attaches
the MySQL and Redis IAM connection policy to the existing role.

The network security groups already contain application-to-MySQL
and application-to-Redis traffic rules.

## Authentication model

RDS:
- RDS-managed master password.
- AWS Secrets Manager integration.
- KMS-encrypted secret.

Redis:
- Select a Redis OSS 7.x release line, default 7.0. Confirm the effective patch is at least 7.0.5. Legacy patch inputs such as 7.0.7 select 7.0 without pinning a patch.
- TLS required.
- IAM-enabled ElastiCache user.
- `elasticache:Connect` permission on the cache and user.
- Key access restricted to `emart:*`.

The application must use an IAM-capable Redis client and
refresh its short-lived authentication token.

## State security

Terraform state can contain infrastructure metadata and
sensitive resource attributes.

Before any future deployment:
- Configure encrypted remote state.
- Enable state locking.
- Restrict state access.
- Never commit state files.
- Never commit real tfvars files.
- Never expose secret values in CI logs.

Sensitive output marking alone does not encrypt Terraform state.

## Cost controls

This module can create billable resources if applied.

The following options are deliberately selected:
- Three interface services enabled by default across both application subnets.
- Small example instance classes.
- Two-node Redis HA baseline.
- Multi-AZ RDS baseline.
- RDS error logs and Redis engine events exported with 30-day retention.
- Slow-query export disabled by default. Review existing overrides and SQL privacy.
- [Operations alarms](../../../docs/architecture/step16-monitoring.md) use the network root's regional SNS topic. [H8](../../../docs/architecture/step16-recovery.md) adds independent five-minute freshness checks. Verify the packaged source with `python3 scripts/package_recovery_monitor.py --check` from the repository root.

RDS Multi-AZ and Redis replicas still have recurring costs.
The design is not a free-tier deployment.

## Local validation

```bash
terraform fmt -recursive
terraform init -backend=false
terraform validate
```

No Terraform plan or apply is part of this portfolio workflow.

## Deployment status

PROPOSED TERRAFORM IMPLEMENTATION.
NOT DEPLOYED.
NOT LIVE-TESTED.

## MySQL version baseline

The example uses MySQL 8.4.5, matching the version reported
in the original coursework. Confirm that the exact engine version
is still available in the selected AWS Region before deployment.
The parameter group family is `mysql8.4`.
