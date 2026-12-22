# Explicit job failures only. A missing scheduled recovery point needs a
# separate freshness check, even when there is no failure event.
resource "aws_cloudwatch_event_rule" "backup_failure" {
  name = "${local.ops_prefix}-backup-failure"
  event_pattern = jsonencode({
    source        = ["aws.backup"]
    "detail-type" = ["Backup Job State Change"]
    detail = {
      backupVaultArn = [aws_backup_vault.data.arn]
      state          = ["FAILED", "ABORTED", "EXPIRED", "PARTIAL"]
    }
  })
  tags = local.common_tags
}

resource "aws_cloudwatch_log_group" "backup_events" {
  name              = "/aws/events/${local.ops_prefix}-backup-failure"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_cloudwatch_log_resource_policy" "backup_events" {
  policy_name = "${local.ops_prefix}-backup-events"
  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = ["events.amazonaws.com", "delivery.logs.amazonaws.com"] }
      Action    = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource  = "${aws_cloudwatch_log_group.backup_events.arn}:*"
    }]
  })
}

resource "aws_cloudwatch_event_target" "backup_failure" {
  rule = aws_cloudwatch_event_rule.backup_failure.name
  arn  = aws_cloudwatch_log_group.backup_events.arn
  input_transformer {
    input_paths    = { timestamp = "$.time", job = "$.detail.backupJobId", state = "$.detail.state" }
    input_template = <<-JSON
      {"timestamp": <timestamp>, "message": "BackupJobFailure <job> <state>"}
    JSON
  }
  depends_on = [aws_cloudwatch_log_resource_policy.backup_events, aws_cloudwatch_log_metric_filter.backup_failure]
}

resource "aws_cloudwatch_log_metric_filter" "backup_failure" {
  name           = "BackupJobFailure"
  pattern        = "BackupJobFailure"
  log_group_name = aws_cloudwatch_log_group.backup_events.name
  metric_transformation {
    name      = "FailedBackupJobs"
    namespace = "EMart/${local.ops_prefix}"
    value     = "1"
  }
}

resource "aws_cloudwatch_metric_alarm" "backup_failure" {
  alarm_name          = "${local.ops_prefix}-backup-failure"
  alarm_description   = "Inspect the failed job and verify the newest usable RDS recovery point."
  namespace           = "EMart/${local.ops_prefix}"
  metric_name         = "FailedBackupJobs"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [data.aws_sns_topic.operations.arn]
  tags                = local.common_tags
}
