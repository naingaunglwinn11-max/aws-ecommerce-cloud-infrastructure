locals {
  managed_rule_groups = {
    AWSManagedRulesCommonRuleSet         = 10
    AWSManagedRulesKnownBadInputsRuleSet = 20
    AWSManagedRulesSQLiRuleSet           = 30
  }

  edge_web_acl_arn = var.web_acl_arn == null ? aws_wafv2_web_acl.edge[0].arn : var.web_acl_arn

  # During rotation, accept both values while CloudFront propagates the change.
  origin_header_name   = "X-Emart-${var.origin_verification.name_suffix}"
  origin_header_values = compact([var.origin_verification.active, var.origin_verification.overlap])
}

resource "aws_wafv2_web_acl" "edge" {
  provider = aws.edge
  count    = var.web_acl_arn == null ? 1 : 0

  name  = "${var.project_name}-${var.environment}-edge"
  scope = "CLOUDFRONT"

  # Protect sensitive fields even in matching-rule details. Do not enable
  # exclusions from data protection or collect raw request samples.
  data_protection_config {
    data_protection {
      action = "SUBSTITUTION"
      field {
        field_type = "BODY"
      }
    }
    data_protection {
      action = "SUBSTITUTION"
      field {
        field_type = "QUERY_STRING"
      }
    }
    data_protection {
      action = "SUBSTITUTION"
      field {
        field_type = "SINGLE_HEADER"
        field_keys = ["authorization", "cookie", "x-api-key", "x-csrf-token", "referer", "proxy-authorization"]
      }
    }
  }

  default_action {
    allow {}
  }

  rule {
    name     = "ViewerRateLimit"
    priority = 0

    action {
      block {}
    }

    statement {
      rate_based_statement {
        aggregate_key_type    = "IP"
        evaluation_window_sec = 300
        limit                 = var.waf_requests_per_ip
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "ViewerRateLimit"
      sampled_requests_enabled   = false
    }
  }

  dynamic "rule" {
    for_each = local.managed_rule_groups

    content {
      name     = rule.key
      priority = rule.value

      override_action {
        none {}
      }

      statement {
        managed_rule_group_statement {
          name        = rule.key
          vendor_name = "AWS"
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = rule.key
        sampled_requests_enabled   = false
      }
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.project_name}-${var.environment}-edge"
    sampled_requests_enabled   = false
  }

  tags = local.common_tags
}

resource "aws_lb_listener_rule" "verified_origin" {
  listener_arn = aws_lb_listener.https.arn
  priority     = 10

  condition {
    http_header {
      http_header_name = local.origin_header_name
      values           = local.origin_header_values
    }
  }

  condition {
    host_header {
      values = [var.alb_origin_domain_name]
    }
  }

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }

  tags = local.common_tags
}
