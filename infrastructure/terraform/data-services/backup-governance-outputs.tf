output "backup_vault_lock_mode" {
  description = "Optional AWS Backup Vault Lock mode. Governance mode is configured only when explicitly enabled; compliance mode is not implemented."
  value       = var.enable_backup_vault_lock ? "governance" : "disabled"
}
