locals {
  freshness_name = "${local.ops_prefix}-recovery-freshness"
  # Provisional age budgets for the active instance and daily recovery points.
  freshness_seconds = {
    MySQLPITR     = 15 * 60
    VaultSnapshot = 30 * 3600
    RedisSnapshot = 30 * 3600
  }
}

resource "aws_cloudwatch_log_group" "freshness" {
  name              = "/aws/lambda/${local.freshness_name}"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_iam_role" "freshness" {
  name = local.freshness_name
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
  tags = local.common_tags
}

resource "aws_iam_role_policy" "freshness" {
  name = "read-recovery-metadata"
  role = aws_iam_role.freshness.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "backup:ListRecoveryPointsByBackupVault"
        Resource = aws_backup_vault.data.arn
      },
      {
        Effect   = "Allow"
        Action   = "rds:DescribeDBInstances"
        Resource = aws_db_instance.mysql.arn
      },
      {
        Effect    = "Allow"
        Action    = "elasticache:DescribeSnapshots"
        Resource  = "*"
        Condition = { StringEquals = { "aws:RequestedRegion" = var.aws_region } }
      },
      {
        Effect    = "Allow"
        Action    = "cloudwatch:PutMetricData"
        Resource  = "*"
        Condition = { StringEquals = { "cloudwatch:namespace" = "EMart/${local.ops_prefix}" } }
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.freshness.arn}:*"
      }
    ]
  })
}

resource "aws_lambda_function" "freshness" {
  function_name    = local.freshness_name
  role             = aws_iam_role.freshness.arn
  filename         = "${path.module}/recovery_freshness.zip"
  source_code_hash = filebase64sha256("${path.module}/recovery_freshness.zip")
  handler          = "recovery_freshness.handler"
  runtime          = "python3.13"
  timeout          = 90
  memory_size      = 128

  environment {
    variables = merge({
      VAULT            = aws_backup_vault.data.name
      PLAN_ID          = aws_backup_plan.data.id
      DATABASE_ID      = aws_db_instance.mysql.identifier
      DATABASE_ARN     = aws_db_instance.mysql.arn
      CACHE_ID         = aws_elasticache_replication_group.redis.id
      METRIC_NAMESPACE = "EMart/${local.ops_prefix}"
    }, { for source, seconds in local.freshness_seconds : "LIMIT_${source}" => tostring(seconds) })
  }

  depends_on = [aws_iam_role_policy.freshness]
  tags       = local.common_tags
}

resource "aws_cloudwatch_event_rule" "freshness" {
  name                = local.freshness_name
  schedule_expression = "rate(5 minutes)"
  tags                = local.common_tags
}

resource "aws_lambda_permission" "freshness" {
  statement_id  = "AllowScheduledRecoveryChecks"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.freshness.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.freshness.arn
}

resource "aws_cloudwatch_event_target" "freshness" {
  rule       = aws_cloudwatch_event_rule.freshness.name
  arn        = aws_lambda_function.freshness.arn
  depends_on = [aws_lambda_permission.freshness]
}

resource "aws_cloudwatch_metric_alarm" "freshness" {
  for_each            = local.freshness_seconds
  alarm_name          = "${local.ops_prefix}-freshness-${each.key}"
  alarm_description   = "Check ${each.key} age against ${each.value}s and verify monitor delivery before declaring data loss."
  namespace           = "EMart/${local.ops_prefix}"
  metric_name         = "RecoveryPointFresh"
  dimensions          = { Source = each.key }
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  comparison_operator = "LessThanThreshold"
  threshold           = 1
  treat_missing_data  = "breaching"
  alarm_actions       = [data.aws_sns_topic.operations.arn]
  ok_actions          = [data.aws_sns_topic.operations.arn]
  tags                = local.common_tags
}

output "recovery_age_limits_seconds" {
  value = local.freshness_seconds
}
