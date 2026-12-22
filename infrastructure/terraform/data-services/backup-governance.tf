# P5 — Optional AWS Backup Vault Lock.
#
# Governance mode is deliberately selected by omitting changeable_for_days.
# Compliance mode is not implemented because its post-grace-period lock is
# immutable and requires separate legal, retention and recovery approval.
#
# This protects recovery points in the AWS Backup vault only. It does not lock
# RDS automated backups or native ElastiCache Redis snapshots.

resource "aws_backup_vault_lock_configuration" "data" {
  count = var.enable_backup_vault_lock ? 1 : 0

  backup_vault_name  = aws_backup_vault.data.name
  min_retention_days = var.backup_vault_lock_min_retention_days
  max_retention_days = var.backup_vault_lock_max_retention_days

  lifecycle {
    precondition {
      condition     = var.backup_retention_days >= var.backup_vault_lock_min_retention_days
      error_message = "AWS Backup plan retention must be at least the Vault Lock minimum retention."
    }

    precondition {
      condition     = var.backup_retention_days <= var.backup_vault_lock_max_retention_days
      error_message = "AWS Backup plan retention must not exceed the Vault Lock maximum retention."
    }
  }
}
