# Myanmar E-Mart

**AWS Cloud Infrastructure & Resilience Engineering**

Myanmar E-Mart is a three-tier, single-region, Multi-AZ e-commerce reference design. It brings together private application delivery, infrastructure as code, data integrity, security governance and failure recovery in one engineering portfolio.

[![Myanmar E-Mart engineering portfolio — edge and private delivery architecture excerpt](assets/portfolio/emart-hero.png)](architecture/system-architecture.svg)

**AWS · Terraform · Python · SQLite · JavaScript**

[![Engineering validation](https://github.com/naingaunglwinn11-max/aws-ecommerce-cloud-infrastructure/actions/workflows/engineering-validation.yml/badge.svg?branch=main)](https://github.com/naingaunglwinn11-max/aws-ecommerce-cloud-infrastructure/actions/workflows/engineering-validation.yml)

[Quick start](docs/QUICKSTART.md) · [Architecture gallery](architecture/README.md) · [Engineering case study](docs/engineering.md) · [Validation and release status](docs/VALIDATION.md) · [Interactive demonstration](simulator/README.md)

**[Launch Interactive Simulator ↗](https://naingaunglwinn11-max.github.io/aws-ecommerce-cloud-infrastructure/)** — runs in your browser; no installation or AWS account required.

## Project overview

The engineering challenge is to expose a storefront without exposing its application fleet or authoritative data directly, absorb demand changes, and preserve order integrity when requests, events or payment outcomes are uncertain. This portfolio documents the infrastructure source, design trade-offs and offline verification used to investigate those problems.

| Project evidence | Scope |
|---|---|
| Infrastructure as code | Three Terraform roots; 57 preserved payloads |
| Architecture | Nine editable views; 155 resource declarations and 15 data sources |
| Operational demonstrations | 12 synthetic scenarios, 34 variants and 257 steps |
| Local integration | SQLite checkout, release contracts and failure/recovery labs |
| Release status | Offline engineering reference; no AWS deployment |

Counts describe source and local evidence, not provisioned AWS resources.

## Engineering experience

### Private by design

[![Application delivery architecture — source design](assets/portfolio/secure-delivery.png)](architecture/p7-delivery.svg)

Route 53 resolves the viewer endpoint. CloudFront and WAF provide the edge controls; dynamic traffic uses a VPC Origin and internal ALB. The private EC2 fleet and isolated data services have distinct security boundaries. S3 static assets use Origin Access Control.

[Network architecture](architecture/p7-network.svg) · [Application delivery](architecture/p7-delivery.svg)

### Protect the transaction

[![Order processing architecture — proposed integration](assets/portfolio/order-integrity.png)](architecture/p7-orders.svg)

The proposed event-driven design separates the atomic order/outbox commit from event delivery and workflow execution. The local reference exercises duplicate requests, inventory compensation and uncertain payment outcomes. Real payment, broker and notification integrations remain unverified.

[Order processing](architecture/p7-orders.svg) · [Security and governance](architecture/p7-security.svg) · [Offline reference modules](reference-implementation/README.md)

### Design for failure

[![Disaster recovery architecture — source and target design](assets/portfolio/resilience-operations.png)](architecture/p7-recovery.svg)

The target design combines an Auto Scaling fleet, one Multi-AZ MySQL writer endpoint, rebuildable Redis, backup paths and independent operational monitoring. A standby is not a read replica, and availability does not replace recovery from logical corruption. Local fault and restore exercises are not evidence of AWS failover or measured recovery times.

[Disaster recovery](architecture/p7-recovery.svg) · [Observability and FinOps](architecture/p7-observability.svg)

## System architecture

[![Master AWS architecture — full-size view](architecture/system-architecture.png)](architecture/system-architecture.svg)

The diagram's “implemented” labels refer to Terraform or local source, not a deployed service. Proposed integrations and optional controls remain distinct. Explore [all nine views](architecture/README.md), including editable Mermaid source.

| Layer | Responsibility |
|---|---|
| Network foundation | VPC, subnets, routing, endpoints and trust boundaries |
| Application delivery | CloudFront, private origin, ALB, EC2 Auto Scaling and edge controls |
| Data services | RDS MySQL, ElastiCache, encryption, backups and recovery monitoring |
| Proposed commerce integration | RDS Proxy, outbox publication, SQS, dispatcher Lambda and Step Functions |
| Offline verification | Python/SQLite contracts, resilience tests and deterministic browser simulation |

[Terraform source](infrastructure/terraform/) · [Engineering decisions and scope](docs/engineering.md)

## Interactive demonstration

[![Order publication — cropped genuine local synthetic simulator frame](assets/portfolio/workflow-preview.png)](simulator/README.md)

The image above captures the earlier local simulator; the public source uses original neutral service symbols. The simulator is a supplementary engineering demonstration. It exposes request/response paths, order processing, failures, scaling and recovery through selectable synthetic scenarios, not live cloud telemetry. Run the demonstration locally using the instructions below.

[Simulator instructions](simulator/README.md) · [Scenario tests](simulator/tests/)

## Verification and release status

[Automated checks](https://github.com/naingaunglwinn11-max/aws-ecommerce-cloud-infrastructure/actions/workflows/engineering-validation.yml) run source-level checks on GitHub. The workflow does not deploy infrastructure. See [CI scope](docs/CI.md) for what is and is not tested.

**Offline engineering reference. Production release remains on HOLD.**

| Evidence | Recorded scope |
|---|---|
| Terraform preservation | 57/57 payloads match P14; earlier Terraform validation inherited |
| P14 audit | 449 package hashes and 318 evidence hashes verified in handover |
| Checkout | 67 offline SQLite and synthetic identity/payment checks |
| Failure simulation | 70 local fault and contract assertions |
| Recovery assurance | 152 local restore and governance assertions |
| Simulator | 13 deterministic Node test suites; browser and accessibility acceptance separate |

These suites overlap and must not be summed as unique tests or used to claim production reliability. Region, cost, live integration, restore evidence and release authorization remain open.

[Validation details](docs/VALIDATION.md) · [Security and publication boundary](SECURITY.md)

## Documentation and scope

The project is a curated engineering reference, not an approved production application. No live AWS deployment is claimed. See the security and validation notes before using the infrastructure.

## Project history

The original academic case study is preserved in the [historical coursework index](docs/HISTORICAL.md) and Git history. Myanmar E-Mart is the current portfolio. Earlier lab screenshots are not evidence of its deployment.
