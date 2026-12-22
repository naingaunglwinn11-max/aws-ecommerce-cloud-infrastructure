# Explicit metadata handoff. No cross-root state access.
output "integration_contract" {
  value = {
    account_id                    = data.aws_caller_identity.current.account_id
    aws_region                    = var.aws_region
    project_name                  = var.project_name
    environment                   = var.environment
    vpc_id                        = var.vpc_id
    application_subnet_ids        = var.application_subnet_ids
    operations_topic_arn          = data.aws_sns_topic.operations.arn
    data_subnet_ids               = var.data_subnet_ids
    application_security_group_id = var.application_security_group_id
    database_security_group_id    = var.database_security_group_id
    cache_security_group_id       = var.cache_security_group_id
    application_iam_role_name     = var.application_iam_role_name
    policy_role                   = aws_iam_role_policy.application_data_access.role
    interface_services            = sort(keys(aws_vpc_endpoint.interface))
    runtime = {
      aws_region                 = var.aws_region
      rds_endpoint               = aws_db_instance.mysql.address
      rds_port                   = aws_db_instance.mysql.port
      rds_resource_id            = aws_db_instance.mysql.resource_id
      database_name              = aws_db_instance.mysql.db_name
      application_db_username    = var.application_db_username
      mysql_tls                  = "VERIFY_IDENTITY"
      redis_primary_endpoint     = aws_elasticache_replication_group.redis.primary_endpoint_address
      redis_reader_endpoint      = aws_elasticache_replication_group.redis.reader_endpoint_address
      redis_port                 = aws_elasticache_replication_group.redis.port
      redis_replication_group_id = aws_elasticache_replication_group.redis.id
      redis_username             = aws_elasticache_user.application.user_name
      redis_tls                  = "verify-full"
    }
  }
}
