variable "enable_backup_vault_lock" {
  description = "Opt in to AWS Backup Vault Lock in governance mode. Disabled until retention policy and recovery ownership are approved."
  type        = bool
  default     = false
  nullable    = false
}

variable "backup_vault_lock_min_retention_days" {
  description = "Minimum retention enforced by the optional governance-mode vault lock."
  type        = number
  default     = 35
  nullable    = false

  validation {
    condition     = floor(var.backup_vault_lock_min_retention_days) == var.backup_vault_lock_min_retention_days && var.backup_vault_lock_min_retention_days >= 1 && var.backup_vault_lock_min_retention_days <= 36500
    error_message = "Vault Lock minimum retention must be a whole number from 1 to 36500 days."
  }
}

variable "backup_vault_lock_max_retention_days" {
  description = "Maximum retention enforced by the optional governance-mode vault lock. The default one-year cap must be reviewed against the approved retention policy."
  type        = number
  default     = 365
  nullable    = false

  validation {
    condition     = floor(var.backup_vault_lock_max_retention_days) == var.backup_vault_lock_max_retention_days && var.backup_vault_lock_max_retention_days >= var.backup_vault_lock_min_retention_days && var.backup_vault_lock_max_retention_days <= 36500
    error_message = "Vault Lock maximum retention must be a whole number at least as large as the minimum and no greater than 36500 days."
  }
}
