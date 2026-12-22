# Step 16 | CloudFront, WAF and ALB origin verification

**H5 implemented in local configuration.** No WAF, header or listener was deployed. The Step 15 register and earlier Step 16 reports describe prior snapshots. Paths below are relative to infrastructure/terraform/application-delivery.

## What protects each path

| Layer | Control | Evidence |
|---|---|---|
| Network | The ALB security group permits TCP 443 from the AWS-managed CloudFront origin-facing IPv4 list. The list covers more than one distribution. | ../security.tf:16–25 |
| Edge | The CloudFront distribution always references a Web ACL. A null web_acl_arn creates a CLOUDFRONT ACL via the us-east-1 provider. A supplied global WAFv2 ARN replaces the baseline. | versions.tf:16–20, variables.tf:158–167, edge-security.tf:1–82, main.tf:252–257 |
| Dynamic origin | CloudFront injects the active private header on its HTTPS ALB origin. The existing origin request policy uses the origin hostname. The listener forwards only on a matching host **and** header. Its default is HTTP 403. | main.tf:55–71,259–274, edge-security.tf:84–107 |
| Static origin | The private S3 path keeps signed OAC access without the ALB verification header. Both viewer paths are inspected by the Web ACL. | main.tf:276–285,304–314 |
| Ordering | The ASG and distribution depend on the forwarding rule so targets are attached to an associated target group. | main.tf:185,328 |

The header proves possession of shared material. It does not cryptographically attest a distribution ID. Use a unique pair per distribution. See [AWS guidance for restricting ALB access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html).

## Baseline WAF policy

1. Priority 0 blocks elevated traffic per viewer IP over a rolling 300 seconds. The proposed starting threshold is 2,000 requests per IP across all paths. It is configurable and approximate. Test asset-heavy pages and shared addresses before release. This is not a checkout-specific quota. See [AWS rate controls](https://docs.aws.amazon.com/waf/latest/APIReference/API_RateBasedStatement.html).
2. Priorities 10, 20 and 30 apply AWS Common, Known Bad Inputs and SQL injection groups with native actions. Unmatched requests are allowed. Test legitimate checkout JSON, cookies, search terms and uploads. The Common group can block bodies over 8 KiB. Review [baseline rules](https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-baseline.html) and [SQL injection rules](https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-use-case.html).
3. ACL and rule metrics are enabled. Raw request sampling is disabled to minimize exposure. Full logging, redaction and alerts remain H7 work. Budget for the ACL, rules and inspected requests.
4. For an external ACL, Terraform validates ARN shape only. Confirm account ownership, availability, equivalent rules and metrics separately. The local rate setting does not configure an external ACL. Review any ownership transition before removing a previously managed ACL.

## Required protected input and rotation

The required sensitive origin_verification object contains name_suffix (32 random lowercase hex characters), active (64 random lowercase hex characters) and optional overlap (a different 64-character value). Format checks do not verify randomness. Provide independent values through a protected deployment secret source. No usable credential is included in code, examples or outputs.

**Block deployment until state and plans are protected.** Sensitive redaction does not remove values from Terraform state, plan files or service configuration. Use encrypted, locked, access-controlled state. Restrict configuration reads, CI artifacts, diagnostics and backups. The ALB can pass the header to targets. Strip it at the application boundary and prevent logging, tracing or echoing it. See [HashiCorp sensitive data guidance](https://developer.hashicorp.com/terraform/language/manage-sensitive-data).

For a later authorized rotation, keep the name suffix stable. First add the new value as overlap while the current active value remains unchanged. Confirm both are accepted. Then switch active and overlap. Wait for CloudFront propagation and verify successful requests before clearing overlap. Reversing the swap during the overlap window allows rollback without opening the listener. A suffix change requires a separate staged listener migration.

## Release gates and tests

For an existing distribution, stage the CloudFront custom header and validate propagation before enforcing the default 403. The final-state configuration alone does not automate a zero-downtime migration from the previous open listener. Review sequencing separately. Confirm approved storefront and asset traffic succeeds, ordinary direct connections are blocked at the SG, and requests reaching the listener with an absent or wrong header or host return 403. Check WAF actions and false positives under representative traffic in an authorized test environment.

Local evidence includes recursive formatting, three Terraform validations, four static validators, 36 synthetic edge expression cases, the prior 50 expression cases and 19 temporary configuration regressions. Run `python3 scripts/test_edge_security.py` for the provider-free expression checks. These tests establish the configured contracts only. No live request, WAF evaluation, credential lookup, Terraform plan or AWS deployment occurred.
