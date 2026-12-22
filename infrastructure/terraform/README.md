# Terraform — Myanmar E-Mart Network Foundation

Requires Terraform 1.9.0 or later for cross-variable validation.

## Scope

This is the first Infrastructure as Code foundation for the
proposed architecture.

It creates:

- One VPC with DNS support.
- Two public edge subnets.
- Two private application subnets.
- Two isolated data subnets.
- Internet Gateway and public routing.
- Separate application and data route tables.
- Optional one-per-AZ NAT Gateways.
- S3 Gateway VPC Endpoint.
- ALB, application, database and cache security groups.

The foundation also owns VPC Flow Logs, account-wide management-event
CloudTrail, a private audit bucket and encrypted SNS destinations. Check
existing trails and [notification setup](../../docs/architecture/step16-monitoring.md)
before any deployment. The email recipient defaults to null. Review the
AWS provider 6.75.0 minimum for per-resource Regions.

## Evidence status

This is a proposed Terraform reference implementation.
It is not a reconstruction of a currently deployed AWS environment.

The 10.20.0.0/16 CIDR is a new proposed allocation, deliberately
separate from the inconsistent historical 10.0.0.0/16 coursework
network.

## Cost safety

- NAT Gateways are disabled by default.
- No AWS resources are created by running validation.
- Terraform plan is not deployment approval.
- Do not run `terraform apply` until the design, budget and
  required AWS account permissions are reviewed.
- A future deployment may create billable resources.

## Local preparation

From this directory:

1. Copy `terraform.tfvars.example` to `terraform.tfvars`.
2. Select a real AWS Region.
3. Review all subnet CIDRs.
4. Install a supported Terraform version.
5. Run:

```bash
terraform fmt -recursive
terraform init
terraform validate
terraform plan
```

The plan may require AWS credentials and reads account/Region
information. Do not apply it yet.

## State and secrets

- Never commit `terraform.tfstate`.
- Never commit `terraform.tfvars`.
- Never commit access keys, passwords, private keys or tokens.
- Remote state, locking, encryption and access policy must be
  designed before a shared deployment.
- This project intentionally does not configure a backend yet.

## Security model

- No public SSH ingress.
- ALB HTTPS uses the regional AWS-managed CloudFront origin list automatically. A supplied ID must match.
- Application ingress is limited to the ALB security group.
- MySQL and Redis ingress is limited to the application security group.
- Data subnets have no direct internet default route.
- S3 private access uses a Gateway VPC Endpoint.
