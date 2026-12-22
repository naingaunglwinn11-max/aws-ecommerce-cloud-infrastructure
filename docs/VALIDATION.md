# Validation and release status

The P14 handover preserves earlier Terraform validation evidence rather than rerunning Terraform. It verifies documentation navigation, package integrity, local contracts and dashboard endpoint bytes. No live cloud resources are verified.

| Evidence class | P14 recorded outcome |
|---|---|
| Package / evidence manifest | 449 / 318 hashes |
| Infrastructure payloads | 57 unchanged |
| P9 observability contracts | 22 synthetic cases |
| P10 release engineering | 49 synthetic cases |
| P11 checkout | 67 offline SQLite and synthetic cases |
| P12 resilience | 70 local fault and contract assertions |
| P13 recovery assurance | 152 local restore and governance assertions |
| Acceptance | 35 prerequisites, 28 blocking gates; 40 overlapping open phase acceptance rows |

These are recorded outcomes of the private P14 archive, not a claim that detached tests can be rerun here. The included simulator has independent Node tests in `simulator/tests/`. This candidate re-runs those deterministic suites, not native Mac Chrome, screen reader or full live AWS acceptance. The simulator is synthetic and its virtual timings are not measurements.

**Production HOLD:** Region/account, approved budget, effective IAM and network connectivity, payment and event integration, real release/rollback, measured RPO/RTO, notification reconciliation and independent acceptance remain outstanding. The cost inputs are unpriced.
