# Standard logging v2. Explicit field selection avoids raw URIs, viewer IPs,
# cookies, headers, referrers and query strings.
resource "aws_cloudwatch_log_group" "cloudfront" {
  provider          = aws.edge
  name              = "/aws/vendedlogs/cloudfront/${local.ops_prefix}"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_cloudwatch_log_delivery_source" "cloudfront" {
  provider     = aws.edge
  name         = "${local.ops_prefix}-cloudfront"
  log_type     = "ACCESS_LOGS"
  resource_arn = aws_cloudfront_distribution.app.arn
}

resource "aws_cloudwatch_log_delivery_destination" "cloudfront" {
  provider      = aws.edge
  name          = "${local.ops_prefix}-cloudfront"
  output_format = "json"

  delivery_destination_configuration {
    destination_resource_arn = aws_cloudwatch_log_group.cloudfront.arn
  }
}

resource "aws_cloudwatch_log_delivery" "cloudfront" {
  provider                 = aws.edge
  delivery_source_name     = aws_cloudwatch_log_delivery_source.cloudfront.name
  delivery_destination_arn = aws_cloudwatch_log_delivery_destination.cloudfront.arn

  record_fields = [
    "date", "time", "x-edge-location", "cs-method", "sc-status", "sc-bytes",
    "x-edge-result-type", "x-edge-request-id", "time-taken", "ssl-protocol"
  ]
}

# Never take ownership of an external ACL's singleton logging configuration.
resource "aws_cloudwatch_log_group" "waf" {
  provider          = aws.edge
  count             = var.web_acl_arn == null ? 1 : 0
  name              = "aws-waf-logs-${local.ops_prefix}"
  retention_in_days = 30
  skip_destroy      = true
  tags              = local.common_tags
}

resource "aws_wafv2_web_acl_logging_configuration" "edge" {
  provider                = aws.edge
  count                   = var.web_acl_arn == null ? 1 : 0
  resource_arn            = aws_wafv2_web_acl.edge[0].arn
  log_destination_configs = [aws_cloudwatch_log_group.waf[0].arn]

  redacted_fields {
    uri_path {}
  }

  logging_filter {
    default_behavior = "DROP"
    filter {
      behavior    = "KEEP"
      requirement = "MEETS_ANY"
      condition {
        action_condition {
          action = "BLOCK"
        }
      }
    }
  }
}

output "edge_log_groups" {
  value = {
    cloudfront = aws_cloudwatch_log_group.cloudfront.name
    waf        = one(aws_cloudwatch_log_group.waf[*].name)
  }
}
