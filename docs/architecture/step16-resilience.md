# Step 16 | EC2 resilience and application readiness

**H6 implemented in Terraform. Runtime acceptance is pending.** This repository contains infrastructure code and no storefront source or tested AMI. The settings below are proposed starting values. Paths refer to infrastructure/terraform/application-delivery.

## Capacity and placement

| Control | Default and operational effect | Source |
|---|---|---|
| Fleet size | Minimum 2, initial 2, maximum 4. Whole counts only. Maximum must exceed minimum. | variables.tf:81–107, main.tf:150–155 |
| Placement | Look up both tiers. Require distinct subnet IDs, matching AZ sets, one subnet per tier in each zone, the selected VPC, no automatic app public IPs and a floor covering all zones. | resilience.tf:1–26, main.tf:165–188 |
| Scaling | Target 60% group average CPU with scale-in enabled. Terraform ignores later changes to desired capacity so a routine reconciliation cannot undo scale-out. Minimum and maximum remain managed. | resilience.tf:28–41, main.tf:181–188 |
| Startup | 300 seconds of ELB grace, group warmup and refresh warmup. Initial creation waits up to 15 minutes for the minimum healthy target count. | main.tf:159–179 |
| Refresh | Numeric launch-template version, rolling refresh, 100% minimum healthy, 150% maximum healthy, skip matching and request automatic rollback on failure. | main.tf:169–194 |

Balanced best effort allows fallback when one AZ cannot launch instances. It cannot guarantee one healthy target in each zone. Check subnet routes, per-zone capacity, available addresses and EC2 quotas. Subnet lookups need DescribeSubnets permission. Confirm the selected AMI exists, is trusted and matches the EC2 architecture. Only the AMI ID format is validated offline.

The CPU target needs load testing against checkout latency, throughput, CPU credits and data-tier capacity. Budget for two running instances, scaling to four and temporary replacement overlap. Monitor refresh completion separately. A successful Terraform invocation alone does not prove a healthy rollout. Preserve the previous AMI and numeric template version. On failure, verify the actual running versions, stop promotion and reconcile the source configuration with the last known good release before any retry.

## Application contract

The ALB checks HTTP port 80, path /readyz, expecting exactly 200 within five seconds. Interval 30 seconds, healthy threshold two and unhealthy threshold three (main.tf:32–52). Grace affects Auto Scaling replacement decisions. It does not hold back ALB traffic. The target must be safe to serve on its first 200.

1. Bake the application, dependencies and service startup into the reviewed AMI, or use a reviewed offline bootstrap. NAT remains off. The optional user data must contain no credentials. A placeholder page is insufficient.
2. Implement /readyz on the application's default virtual host. Respond without login, host redirect, CloudFront header or private details. Return 503 while local initialization is incomplete or the process is draining. Make shutdown respect the 30-second deregistration window.
3. Keep the instance check independent of shared database and cache availability. Restarting every EC2 instance cannot fix a shared outage. Return a safe 503 for unavailable transactions, retry dependency initialization with bounded backoff and never acknowledge an uncommitted order. Test this explicitly because the [ALB can fail open](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html) when all targets are unhealthy.
4. In an authorized image test, run `python3 scripts/check_instance_readiness.py` on the instance after startup. Use --path for a matching override. It checks loopback twice 30 seconds apart without following redirects or displaying bodies. Verify the service also binds the private interface and accepts the ALB's private-IP Host. A loopback pass alone cannot establish routing or checkout readiness.

## Release sequence

- For an existing deployment, first ship the dedicated endpoint to the current fleet and verify it before changing the target-group path. Applying the new path to an old image can mark the whole fleet unhealthy. Replace old explicit min_size = 1 and health_check_path = "/" overrides. Preserve the [H5 header migration](step16-edge-security.md).
- The application stack creates the instance role before Data Services can attach its policy. Initial EC2 boot must pass local checks without waiting for that later stack. CloudFront creation waits for the ASG creation gate, not a completed data migration. Use an isolated staging domain and withhold production promotion until the [H3/H4 migration](step16-data-access.md) and application integration pass. The roots do not automate this approval.
- In an authorized environment, verify healthy targets in both zones, a real isolated checkout, denial during incomplete startup, target replacement, CPU scale-out and recovery, a failed-image rollback and a zone interruption. Capture timings, error rates and costs. A four-instance ceiling must be measured against expected peak load.

## Local evidence

Three Terraform validations, recursive formatting and four static validators passed. The H6 test suite at scripts/test_application_resilience.py passed 41 expression cases and eight simulated HTTP checks. Temporary copies rejected 19 deliberate regressions. The existing 86 synthetic cases passed. No live HTTP application, AMI boot, AWS metadata lookup, scaling event, failover or rollback was exercised.

References include the [locked provider's ASG behavior](https://registry.terraform.io/providers/hashicorp/aws/6.75.0/docs/resources/autoscaling_group), [AWS instance refresh](https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-overview.html) and [rollback limitations](https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-rollback.html).
