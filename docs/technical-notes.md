# AWS lab evidence and design decisions

## Traffic and boundaries

The coursework report records an internet-facing Application Load Balancer mapped to two public subnets. A target group checks EC2 health and provides the application entry point. Route tables and security groups govern access between the public entry point, compute and private data tier.

## Evidence from the archived report

| Topic | Documented lab evidence | Verification limit |
| --- | --- | --- |
| VPC and route associations | Separate public and private subnet mappings and ingress adjustments | No current network probes |
| EC2 and load balancing | Console setup, launch template, target definition and health checks | No new or archived load test results asserted |
| Scaling | Fixed desired capacity and minimum and maximum bounds | No dynamic scaling run verified |
| Persistence and monitoring | RDS, S3, KMS, CloudWatch and CloudTrail configuration described | No recovery drill or failover verification |

The publication contains an independent diagram and summary and three cropped console panels from the implementation report. The full report and uncropped captures remain private. No AWS account or live platform was contacted.
