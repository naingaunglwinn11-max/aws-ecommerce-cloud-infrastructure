# Engineering decisions and evidence

This curated overview is based on P14; original source and historical evidence remain in the accepted private archive.

- Network: CloudFront VPC Origin to an internal ALB; private EC2 fleet in two Availability Zones, isolated data subnets, NAT disabled by default. DNS resolution is not a payload hop.
- Data: one Multi-AZ MySQL writer endpoint with synchronous standby (not a read replica), rebuildable Redis, private S3 with Origin Access Control.
- Commerce: proposed RDS Proxy, transactional outbox, EventBridge, SQS and dispatcher Lambda to Step Functions. Local SQLite tests exercise idempotency, uncertain payment, compensation and durable notification intent. No payment-provider or AWS broker integration is claimed.
- Governance: opt-in GuardDuty, Security Hub, Config, Inspector and managed ACM; recovery controls remain disabled unless approved.
- Operations: proposed ADOT/Application Signals, canaries and spend alerts. No measured performance or priced estimate.
- Delivery: immutable AMI promotion design using the existing ASG deployment controller; real image verification and rollout remain untested.
- Recovery: local restore and failure lab only. Actual AWS restore, measured RPO/RTO and external reconciliation are unverified.

## Evidence

P14 records 57 unchanged Terraform payloads, 155 resource declarations and 15 data sources across three roots. Counts describe source, not deployed resources. P9–P13 local assertions reported 22, 49, 67, 70 and 152 respectively; these are distinct checks, not a production certification. P14 records 75 overlapping prerequisite/acceptance rows; 40 phase acceptance rows remain open. Region, pricing and independent release approval remain pending. Terraform validation is inherited from earlier milestones.

## Release boundary

Production HOLD. No live deployment, account verification, cost estimate, or public-release approval.
