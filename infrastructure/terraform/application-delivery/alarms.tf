locals {
  ops_prefix = "${var.project_name}-${var.environment}"
  alb_signals = {
    healthy-floor = {
      metric     = "HealthyHostCount", statistic = "Minimum", threshold = var.min_size
      comparison = "LessThanThreshold", missing = "breaching", target = true
    }
    target-errors = {
      metric     = "HTTPCode_Target_5XX_Count", statistic = "Sum", threshold = 5
      comparison = "GreaterThanOrEqualToThreshold", missing = "notBreaching", target = true
    }
    alb-errors = {
      metric     = "HTTPCode_ELB_5XX_Count", statistic = "Sum", threshold = 5
      comparison = "GreaterThanOrEqualToThreshold", missing = "notBreaching", target = false
    }
    slow-targets = {
      metric     = "TargetResponseTime", statistic = "Average", threshold = 2
      comparison = "GreaterThanThreshold", missing = "notBreaching", target = true
    }
  }
}

data "aws_sns_topic" "operations" {
  name = "${local.ops_prefix}-operations"
}

data "aws_sns_topic" "edge" {
  provider = aws.edge
  name     = "${local.ops_prefix}-operations"
}

resource "aws_cloudwatch_metric_alarm" "alb" {
  for_each            = local.alb_signals
  alarm_name          = "${local.ops_prefix}-${each.key}"
  alarm_description   = "Check target health, rollout activity and application logs."
  namespace           = "AWS/ApplicationELB"
  metric_name         = each.value.metric
  statistic           = each.value.statistic
  period              = 60
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  comparison_operator = each.value.comparison
  threshold           = each.value.threshold
  treat_missing_data  = each.value.missing
  dimensions = merge(
    { LoadBalancer = aws_lb.app.arn_suffix },
    each.value.target ? { TargetGroup = aws_lb_target_group.app.arn_suffix } : {}
  )
  alarm_actions = [data.aws_sns_topic.operations.arn]
  ok_actions    = [data.aws_sns_topic.operations.arn]
  tags          = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "edge_errors" {
  provider            = aws.edge
  alarm_name          = "${local.ops_prefix}-edge-5xx"
  alarm_description   = "Inspect distribution errors and compare origin and ALB metrics."
  namespace           = "AWS/CloudFront"
  metric_name         = "5xxErrorRate"
  dimensions          = { DistributionId = aws_cloudfront_distribution.app.id, Region = "Global" }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [data.aws_sns_topic.edge.arn]
  ok_actions          = [data.aws_sns_topic.edge.arn]
  tags                = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "waf_blocks" {
  provider            = aws.edge
  count               = var.web_acl_arn == null ? 1 : 0
  alarm_name          = "${local.ops_prefix}-edge-blocks"
  alarm_description   = "Review blocked requests and possible false positives before changing WAF rules."
  namespace           = "AWS/WAFV2"
  metric_name         = "BlockedRequests"
  dimensions          = { WebACL = aws_wafv2_web_acl.edge[0].name, Rule = "ALL" }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 100
  treat_missing_data  = "notBreaching"
  alarm_actions       = [data.aws_sns_topic.edge.arn]
  ok_actions          = [data.aws_sns_topic.edge.arn]
  tags                = local.common_tags
}

resource "aws_cloudwatch_metric_alarm" "fleet" {
  alarm_name          = "${local.ops_prefix}-fleet-below-minimum"
  alarm_description   = "Check failed launches, instance refresh and per-zone capacity."
  namespace           = "AWS/AutoScaling"
  metric_name         = "GroupInServiceInstances"
  dimensions          = { AutoScalingGroupName = aws_autoscaling_group.app.name }
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 5
  datapoints_to_alarm = 3
  comparison_operator = "LessThanThreshold"
  threshold           = var.min_size
  treat_missing_data  = "breaching"
  alarm_actions       = [data.aws_sns_topic.operations.arn]
  ok_actions          = [data.aws_sns_topic.operations.arn]
  tags                = local.common_tags
}
