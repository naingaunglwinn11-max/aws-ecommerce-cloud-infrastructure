resource "aws_elasticache_subnet_group" "redis" {
  name        = "${var.project_name}-${var.environment}-redis-subnets"
  description = "Isolated data subnets for Redis."
  subnet_ids  = var.data_subnet_ids

  tags = local.common_tags
}

# IAM authentication avoids a long-lived Redis password in Terraform.
# The application IAM role receives elasticache:Connect permissions below.

resource "aws_elasticache_user" "application" {
  user_id       = var.redis_user_id
  user_name     = var.redis_user_id
  engine        = "redis"
  access_string = "on ~emart:* -@all +auth +hello +ping +get +set +del +expire +ttl"

  authentication_mode {
    type = "iam"
  }

  tags = local.common_tags
}

resource "aws_elasticache_user_group" "application" {
  engine        = "redis"
  user_group_id = var.redis_user_group_id

  # Replace the built-in permissive default identity in the same membership change.
  user_ids = [
    aws_elasticache_user.disabled_default.user_id,
    aws_elasticache_user.application.user_id
  ]
}

resource "aws_elasticache_replication_group" "redis" {
  replication_group_id = "${var.project_name}-${var.environment}-redis"
  description          = "Private Multi-AZ Redis cache for Myanmar E-Mart."

  engine         = "redis"
  engine_version = join(".", slice(split(".", var.redis_engine_version), 0, 2))
  node_type      = var.redis_node_type

  num_cache_clusters         = var.redis_num_cache_clusters
  automatic_failover_enabled = true
  multi_az_enabled           = true

  port                 = 6379
  parameter_group_name = "default.redis7"

  subnet_group_name  = aws_elasticache_subnet_group.redis.name
  security_group_ids = [var.cache_security_group_id]

  at_rest_encryption_enabled = true
  kms_key_id                 = aws_kms_key.data.arn

  transit_encryption_enabled = true
  transit_encryption_mode    = "required"

  user_group_ids = [
    aws_elasticache_user_group.application.id
  ]

  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis.name
    destination_type = "cloudwatch-logs"
    log_format       = "json"
    log_type         = "engine-log"
  }

  snapshot_retention_limit = var.redis_snapshot_retention_days
  snapshot_window          = var.redis_snapshot_window
  maintenance_window       = var.redis_maintenance_window

  auto_minor_version_upgrade = true
  apply_immediately          = false

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-redis"
    Tier = "PrivateData"
  })

  depends_on = [
    aws_kms_alias.data,
    aws_elasticache_user_group.application
  ]
}

# Redis OSS requires a user named default. This replacement cannot log in
# and has no commands. Do not enable it or include it in the EC2 IAM grant.
resource "aws_elasticache_user" "disabled_default" {
  user_id       = "disabled-${var.redis_user_id}"
  user_name     = "default"
  engine        = "redis"
  access_string = "off -@all"

  authentication_mode {
    type = "no-password-required"
  }

  tags = local.common_tags
}
