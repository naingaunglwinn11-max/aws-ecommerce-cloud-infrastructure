# Application Delivery — Myanmar E-Mart

Requires Terraform 1.9.0 or later for cross-variable validation.

## Purpose

This is a separate Terraform configuration for the proposed
application delivery layer.

It does not modify the network foundation stack.

## CloudFront behavior

The default ALB path uses Managed-CachingDisabled and Managed-AllViewerExceptHostHeader.
The private S3 origin serves public /assets/* objects with Managed-CachingOptimized.
Named lookups and storefront policy checks live in cloudfront-policies.tf.

## Edge security

Supply the sensitive origin_verification object through a protected deployment
input. Keep header material out of tracked files. Secure state and plans before
any rollout. The managed default ACL uses three AWS rule groups and a tunable
per-IP rate rule. See the [H5 guide](../../../docs/architecture/step16-edge-security.md)
for rotation, existing-distribution migration and traffic tests.

## Resilience and readiness

The default fleet starts at two and scales between two and four against
60% average CPU. A new launch-template version starts a rolling refresh.
Supply a pinned image serving /readyz on HTTP port 80. Verify HTTP 200
without dependencies on the later data stack. Keep production checkout
closed until runtime integration passes. Review the [readiness and migration guide](../../../docs/architecture/step16-resilience.md).

## Components

- Internet-facing Application Load Balancer.
- HTTPS listener and target group.
- EC2 Launch Template.
- Auto Scaling Group in private application subnets.
- Encrypted and versioned private S3 static bucket.
- CloudFront distribution with two origins.
- S3 Origin Access Control.
- Route 53 alias records.
- CloudFront WAFv2 baseline or a supplied global ACL.
- HTTPS listener with origin host and private header checks, otherwise 403.

## Architecture

Customer → Route 53 → CloudFront

- Dynamic requests → HTTPS ALB → private EC2 Auto Scaling.
- `/assets/*` → CloudFront OAC → private S3.

## Prerequisites

The following must already exist:

1. VPC and public/application subnets.
2. ALB and application security groups from the network foundation.
3. Permission to create the workload role and instance profile in this stack.
4. A reviewed, boot-tested application AMI and permissions to inspect subnet metadata.
5. Public Route 53 hosted zone.
6. Regional ACM certificate covering the ALB origin hostname.
7. ACM viewer certificate in us-east-1 covering CloudFront aliases.
8. Globally unique static bucket name.
9. CloudFront origin-facing prefix list configured on the ALB SG.

The custom ALB origin hostname must resolve to the ALB and
must match its regional ACM certificate.

The CloudFront certificate must be in us-east-1.

## Security

- EC2 instances are deployed in private application subnets.
- No public IP is assigned by the Launch Template.
- IMDSv2 is required.
- Root EBS volumes use encrypted gp3.
- The ALB listener uses HTTPS.
- CloudFront uses HTTPS-only origin communication.
- Viewer HTTP traffic is redirected to HTTPS.
- S3 blocks all public access.
- S3 access is limited to the CloudFront distribution through OAC.
- The module does not create SSH ingress.

## Existing network foundation integration

Pass the following outputs from the network stack:

- `vpc_id`
- `public_subnet_ids`
- `application_subnet_ids`
- `security_group_ids.alb`
- `security_group_ids.app`

The network root resolves the CloudFront origin-facing prefix list and restricts ALB ingress to that list on TCP 443. Verify the supplied ALB SG is the network output.

## Operational monitoring

The [H7 controls](../../../docs/architecture/step16-monitoring.md) cover ALB access logs,
selected CloudFront fields, blocked managed WAF requests and alarms for
edge errors, target health and fleet capacity. The network root supplies
the named SNS topics. Review externally managed ACL coverage separately.

## Cost safety

This configuration can create billable resources if applied.

Potential charges include:
- ALB hourly and capacity-unit charges.
- EC2 instance and EBS costs.
- Temporary EC2 and EBS capacity during rolling replacement.
- S3 storage and requests.
- CloudFront data transfer and requests.
- AWS WAF ACL, rules and request inspection.
- Route 53 hosted-zone and query costs.

No plan or apply is performed during this portfolio workflow.

## Local validation

```bash
terraform fmt -recursive
terraform init -backend=false
terraform validate
```

Do not run `terraform apply` as part of this documentation workflow.

## Limitations

- No application source code is supplied by this module.
- No AMI is selected automatically.
- No certificates or hosted zones are created.
- A supplied external ACL replaces the baseline. Its rules require separate review.
- No live AWS deployment is claimed.


## EC2 workload identity

This stack creates its own EC2 IAM role and instance profile.

- EC2 trust policy.
- AmazonSSMManagedInstanceCore attachment.
- Instance profile referenced by the Launch Template.
- Role name exported as `application_iam_role_name`.

The data-services stack attaches a scoped MySQL IAM login and Redis IAM permissions to this same role.

SSM access requires working network connectivity to the
Systems Manager endpoints or an approved NAT egress path.
The role policy alone does not provide network connectivity.
