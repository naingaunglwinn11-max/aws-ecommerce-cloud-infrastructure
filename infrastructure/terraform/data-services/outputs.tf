output "kms_key_arn" {
  description = "Customer-managed encryption key."
  value       = aws_kms_key.data.arn
}

output "rds_identifier" {
  value = aws_db_instance.mysql.identifier
}

output "rds_endpoint" {
  description = "Private MySQL endpoint."
  value       = aws_db_instance.mysql.address
}

output "rds_port" {
  value = aws_db_instance.mysql.port
}

output "rds_master_secret_arn" {
  description = "Administrative reference only. Never inject this ARN into the application."
  value       = aws_db_instance.mysql.master_user_secret[0].secret_arn
}

output "redis_replication_group_id" {
  value = aws_elasticache_replication_group.redis.id
}

output "redis_primary_endpoint" {
  value = aws_elasticache_replication_group.redis.primary_endpoint_address
}

output "redis_reader_endpoint" {
  value = aws_elasticache_replication_group.redis.reader_endpoint_address
}

output "redis_port" {
  value = aws_elasticache_replication_group.redis.port
}

output "redis_iam_user_arn" {
  value = aws_elasticache_user.application.arn
}

output "redis_user_group_id" {
  value = aws_elasticache_user_group.application.id
}

output "backup_vault_arn" {
  value = aws_backup_vault.data.arn
}

output "backup_plan_id" {
  value = aws_backup_plan.data.id
}

output "application_data_policy_id" {
  value = aws_iam_role_policy.application_data_access.id
}

output "interface_endpoint_ids" {
  description = "Created interface endpoint IDs; empty when disabled."
  value       = { for name, endpoint in aws_vpc_endpoint.interface : name => endpoint.id }
}

output "application_db_username" {
  description = "Non-admin IAM login name for the application runtime."
  value       = var.application_db_username
}

output "application_db_bootstrap_sql" {
  description = "Review-only SQL for an authorized migration. Terraform never connects to MySQL or executes this output."
  value = join("\n", concat(
    ["CREATE USER '${var.application_db_username}'@'%' IDENTIFIED WITH AWSAuthenticationPlugin AS 'RDS' REQUIRE SSL;"],
    [for table_name, privileges in var.application_table_grants :
      "GRANT ${join(", ", sort(tolist(privileges)))} ON `${var.database_name}`.`${table_name}` TO '${var.application_db_username}'@'%';"
    ]
  ))
}
