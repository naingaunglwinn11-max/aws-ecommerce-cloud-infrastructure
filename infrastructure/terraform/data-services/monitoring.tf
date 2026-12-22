locals {
  ops_prefix = "${var.project_name}-${var.environment}"
  # Error logs by default. SQL text needs separate privacy review.
  db_log_types = var.enable_database_log_exports ? (var.enable_slow_query_export ? ["error", "slowquery"] : ["error"]) : []
  db_signals = {
    cpu     = { metric = "CPUUtilization", statistic = "Average", comparison = "GreaterThanOrEqualToThreshold", threshold = 80 }
    storage = { metric = "FreeStorageSpace", statistic = "Minimum", comparison = "LessThanThreshold", threshold = 10 * 1024 * 1024 * 1024 }
    memory  = { metric = "FreeableMemory", statistic = "Minimum", comparison = "LessThanThreshold", threshold = 128 * 1024 * 1024 }
  }
  cache_signals = {
    evictions = { metric = "Evictions", statistic = "Sum", threshold = 1 }
    memory    = { metric = "DatabaseMemoryUsagePercentage", statistic = "Maximum", threshold = 85 }
  }
  # Plan-time keys remain stable while member IDs are unknown until creation.
  member_signals = merge([for index in range(var.redis_num_cache_clusters) : {
    for key, signal in local.cache_signals : "${index}-${key}" => merge(signal, { index = index })
  }]...)
}

variable "enable_slow_query_export" {
  description = "Opt into CloudWatch export of potentially sensitive SQL after privacy review."
  type        = bool
  default     = false
  nullable    = false

  validation {
    condition     = !var.enable_slow_query_export || var.enable_database_log_exports
    error_message = "Slow query export requires database log exports."
  }
}

data "aws_sns_topic" "operations" {
  name = "${local.ops_prefix}-operations"
}

resource "aws_cloudwatch_log_group" "mysql" {
  for_each          = toset(local.db_log_types)
  name              = "/aws/rds/instance/${var.project_name}-${var.environment}-mysql/${each.key}"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_cloudwatch_log_group" "redis" {
  name              = "/aws/elasticache/${local.ops_prefix}/engine"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "mysql" {
  for_each            = local.db_signals
  alarm_name          = "${local.ops_prefix}-mysql-${each.key}"
  alarm_description   = "Review MySQL load, storage, connection pools and recent changes."
  namespace           = "AWS/RDS"
  metric_name         = each.value.metric
  dimensions          = { DBInstanceIdentifier = aws_db_instance.mysql.identifier }
  statistic           = each.value.statistic
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  comparison_operator = each.value.comparison
  threshold           = each.value.threshold
  treat_missing_data  = "missing"
  alarm_actions       = [data.aws_sns_topic.operations.arn]
  ok_actions          = [data.aws_sns_topic.operations.arn]
  tags                = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "redis" {
  for_each          = local.member_signals
  alarm_name        = "${local.ops_prefix}-redis-${each.key}"
  alarm_description = "Check cache memory, eviction rate and fallback load on MySQL."
  namespace         = "AWS/ElastiCache"
  metric_name       = each.value.metric
  dimensions = {
    CacheClusterId = sort(tolist(aws_elasticache_replication_group.redis.member_clusters))[each.value.index]
    CacheNodeId    = "0001"
  }
  statistic           = each.value.statistic
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = each.value.threshold
  treat_missing_data  = "missing"
  alarm_actions       = [data.aws_sns_topic.operations.arn]
  ok_actions          = [data.aws_sns_topic.operations.arn]
  tags                = local.common_tags
}

output "data_log_groups" {
  value = {
    mysql  = { for key, group in aws_cloudwatch_log_group.mysql : key => group.name }
    redis  = aws_cloudwatch_log_group.redis.name
    backup = aws_cloudwatch_log_group.backup_events.name
  }
}
