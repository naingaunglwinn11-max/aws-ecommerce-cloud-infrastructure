# AWS E-commerce Cloud Infrastructure

Archived academic infrastructure implementation for Myanmar E-Mart, a modeled retailer whose on-premises setup was struggling to keep up with customer and order growth.

## Architecture

```text
Clients -> internet-facing Application Load Balancer
              | Public subnets in two Availability Zones
              v
          EC2 target group and Auto Scaling group
              |
              v
          Private data tier with RDS
```

The implementation report documents configuring a VPC, two Availability Zones, public and private subnets, route tables, an internet gateway, IAM roles and security groups. It also walks through EC2 launch templates, ALB health checks, an Auto Scaling group, RDS, S3, KMS, CloudWatch alarms, CloudTrail logging and backup planning. The documented Auto Scaling group used a fixed desired capacity with minimum and maximum bounds. The report did not establish a load-responsive scaling policy or a tested failover and restore exercise.

## Implementation decisions

- Subnet and route associations governed reachability. The public/private boundary also depended on explicit security-group permissions between tiers.
- The report describes diagnosing missing ingress rules and manually correcting access during setup. A repeatable deployment would benefit from explicit traffic-flow checks and reviewed infrastructure as code.
- RDS and S3 were documented as separate persistence services. RDS stores relational data and S3 stores objects and certain logs.
- Load balancers, running databases, networking and retained logs can continue to incur costs after a lab exercise. Budgets, lifecycle rules and teardown checks belong in a repeatable workflow.

## Verification

The repo contains an independently written case study based on the archived implementation and design reports. No AWS resources were provisioned or contacted for this review. Historical console work is evidence of lab configuration, with no current service availability, load test results or production cost estimate asserted.

## Technical walkthrough

![Architecture and verification diagram](docs/architecture.png)

[Read the implementation and verification notes](docs/technical-notes.md).

## Historical configuration evidence

These cropped captures come from the archived lab walkthrough. They show configuration choices at the time of the coursework.

| Archive evidence | Configuration visible |
| --- | --- |
| [Load-balancer target group](docs/lab-target-type.png) | Instance targets for the application tier |
| [Auto Scaling group](docs/lab-scaling-capacity.png) | Desired capacity of two, with a minimum of one and maximum of four |
| [RDS authentication](docs/lab-database-authentication.png) | Password and IAM database authentication selected |

## Academic report excerpts

The [selected original report pages](docs/academic-report-excerpts.pdf) include the lab context, subnet planning challenges and the discussion of performance and disaster recovery. They are historical coursework evidence.
