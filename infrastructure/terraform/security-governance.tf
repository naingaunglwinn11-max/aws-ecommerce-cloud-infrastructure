locals {
  security_tags = merge(var.tags, {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
    Status      = "ProposedReference"
  })

  security_config_rules = merge(
    {
      cloudtrail_enabled         = "CLOUD_TRAIL_ENABLED"
      encrypted_volumes          = "ENCRYPTED_VOLUMES"
      s3_public_read_prohibited  = "S3_BUCKET_PUBLIC_READ_PROHIBITED"
      s3_public_write_prohibited = "S3_BUCKET_PUBLIC_WRITE_PROHIBITED"
      rds_storage_encrypted      = "RDS_STORAGE_ENCRYPTED"
    },
    var.config_record_global_resources ? {
      root_account_mfa_enabled = "ROOT_ACCOUNT_MFA_ENABLED"
    } : {}
  )
}

resource "aws_guardduty_detector" "security" {
  count                        = var.enable_guardduty ? 1 : 0
  enable                       = true
  finding_publishing_frequency = "FIFTEEN_MINUTES"
  tags                         = local.security_tags
}

resource "aws_inspector2_enabler" "security" {
  count          = var.enable_inspector ? 1 : 0
  account_ids    = [local.ops_account]
  resource_types = ["EC2", "ECR", "LAMBDA"]
}

resource "aws_s3_bucket" "config" {
  count         = var.enable_config ? 1 : 0
  bucket_prefix = "${var.project_name}-${var.environment}-config-"
  force_destroy = false
  tags          = merge(local.security_tags, { Name = "${local.ops_prefix}-config-history" })
}

resource "aws_s3_bucket_public_access_block" "config" {
  count                   = var.enable_config ? 1 : 0
  bucket                  = aws_s3_bucket.config[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "config" {
  count  = var.enable_config ? 1 : 0
  bucket = aws_s3_bucket.config[0].id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_versioning" "config" {
  count  = var.enable_config ? 1 : 0
  bucket = aws_s3_bucket.config[0].id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "config" {
  count  = var.enable_config ? 1 : 0
  bucket = aws_s3_bucket.config[0].id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "config" {
  count  = var.enable_config ? 1 : 0
  bucket = aws_s3_bucket.config[0].id
  rule {
    id     = "config-history-retention"
    status = "Enabled"
    filter {}
    expiration {
      days = var.config_history_retention_days
    }
    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

resource "aws_s3_bucket_policy" "config" {
  count  = var.enable_config ? 1 : 0
  bucket = aws_s3_bucket.config[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AWSConfigBucketPermissionsCheck"
        Effect    = "Allow"
        Principal = { Service = "config.amazonaws.com" }
        Action    = "s3:GetBucketAcl"
        Resource  = aws_s3_bucket.config[0].arn
        Condition = { StringEquals = { "aws:SourceAccount" = local.ops_account } }
      },
      {
        Sid       = "AWSConfigBucketDelivery"
        Effect    = "Allow"
        Principal = { Service = "config.amazonaws.com" }
        Action    = "s3:PutObject"
        Resource  = "${aws_s3_bucket.config[0].arn}/AWSLogs/${local.ops_account}/Config/*"
        Condition = {
          StringEquals = {
            "aws:SourceAccount" = local.ops_account
            "s3:x-amz-acl"      = "bucket-owner-full-control"
          }
        }
      },
      {
        Sid       = "RequireTLS"
        Effect    = "Deny"
        Principal = "*"
        Action    = "s3:*"
        Resource  = [aws_s3_bucket.config[0].arn, "${aws_s3_bucket.config[0].arn}/*"]
        Condition = { Bool = { "aws:SecureTransport" = "false" } }
      }
    ]
  })
  depends_on = [
    aws_s3_bucket_public_access_block.config,
    aws_s3_bucket_ownership_controls.config
  ]
}

resource "aws_iam_role" "config" {
  count = var.enable_config ? 1 : 0
  name  = "${local.ops_prefix}-config-recorder"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "config.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
  tags = local.security_tags
}

resource "aws_iam_role_policy_attachment" "config" {
  count      = var.enable_config ? 1 : 0
  role       = aws_iam_role.config[0].name
  policy_arn = "arn:${local.ops_partition}:iam::aws:policy/service-role/AWS_ConfigRole"
}

resource "aws_config_configuration_recorder" "security" {
  count    = var.enable_config ? 1 : 0
  name     = "${local.ops_prefix}-configuration-recorder"
  role_arn = aws_iam_role.config[0].arn
  recording_group {
    all_supported                 = true
    include_global_resource_types = var.config_record_global_resources
  }
  depends_on = [aws_iam_role_policy_attachment.config]
}

resource "aws_config_delivery_channel" "security" {
  count          = var.enable_config ? 1 : 0
  name           = "${local.ops_prefix}-configuration-delivery"
  s3_bucket_name = aws_s3_bucket.config[0].bucket
  snapshot_delivery_properties {
    delivery_frequency = "TwentyFour_Hours"
  }
  depends_on = [aws_s3_bucket_policy.config]
}

resource "aws_config_configuration_recorder_status" "security" {
  count      = var.enable_config ? 1 : 0
  name       = aws_config_configuration_recorder.security[0].name
  is_enabled = true
  depends_on = [aws_config_delivery_channel.security]
}

resource "aws_config_config_rule" "security" {
  for_each = var.enable_config ? local.security_config_rules : {}
  name     = "${local.ops_prefix}-${each.key}"
  source {
    owner             = "AWS"
    source_identifier = each.value
  }
  depends_on = [aws_config_configuration_recorder_status.security]
}

resource "aws_securityhub_account" "security" {
  count                    = var.enable_security_hub ? 1 : 0
  enable_default_standards = false
  auto_enable_controls     = true
  lifecycle {
    precondition {
      condition     = var.enable_config
      error_message = "Enable AWS Config before enabling Security Hub CSPM."
    }
  }
  depends_on = [aws_config_configuration_recorder_status.security]
}

resource "aws_securityhub_standards_subscription" "foundational" {
  count         = var.enable_security_hub ? 1 : 0
  standards_arn = "arn:${local.ops_partition}:securityhub:${var.aws_region}::standards/aws-foundational-security-best-practices/v/1.0.0"
  depends_on    = [aws_securityhub_account.security]
}

resource "aws_cloudwatch_event_rule" "securityhub_high_findings" {
  count = var.enable_security_hub ? 1 : 0
  name  = "${local.ops_prefix}-securityhub-high-findings"
  event_pattern = jsonencode({
    source        = ["aws.securityhub"]
    "detail-type" = ["Security Hub Findings - Imported"]
    detail = {
      findings = {
        RecordState = ["ACTIVE"]
        Workflow    = { Status = ["NEW"] }
        Severity    = { Label = ["HIGH", "CRITICAL"] }
      }
    }
  })
  tags = local.security_tags
}

resource "aws_cloudwatch_log_group" "securityhub_findings" {
  count             = var.enable_security_hub ? 1 : 0
  name              = "/aws/events/${local.ops_prefix}-securityhub-findings"
  retention_in_days = 90
  skip_destroy      = true
  tags              = local.security_tags
}

resource "aws_cloudwatch_log_resource_policy" "securityhub_findings" {
  count       = var.enable_security_hub ? 1 : 0
  policy_name = "${local.ops_prefix}-securityhub-findings"
  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowSecurityHubEventDelivery"
      Effect    = "Allow"
      Principal = { Service = "events.amazonaws.com" }
      Action    = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource  = "${aws_cloudwatch_log_group.securityhub_findings[0].arn}:*"
      Condition = {
        ArnEquals = {
          "aws:SourceArn" = aws_cloudwatch_event_rule.securityhub_high_findings[0].arn
        }
      }
    }]
  })
}

resource "aws_cloudwatch_event_target" "securityhub_findings" {
  count = var.enable_security_hub ? 1 : 0
  rule  = aws_cloudwatch_event_rule.securityhub_high_findings[0].name
  arn   = aws_cloudwatch_log_group.securityhub_findings[0].arn
  input_transformer {
    input_paths = {
      event_time = "$.time"
      finding_id = "$.detail.findings[0].Id"
      title      = "$.detail.findings[0].Title"
      severity   = "$.detail.findings[0].Severity.Label"
      product    = "$.detail.findings[0].ProductName"
    }
    input_template = <<-JSON
      {"event_time": <event_time>, "finding_id": <finding_id>, "title": <title>, "severity": <severity>, "product": <product>}
    JSON
  }
  depends_on = [aws_cloudwatch_log_resource_policy.securityhub_findings]
}

output "security_service_enablement" {
  description = "Regional opt-in status for security services."
  value = {
    guardduty    = var.enable_guardduty
    security_hub = var.enable_security_hub
    config       = var.enable_config
    inspector    = var.enable_inspector
  }
}

output "guardduty_detector_id" {
  description = "Regional GuardDuty detector ID when enabled."
  value       = try(aws_guardduty_detector.security[0].id, null)
}

output "config_history_bucket_name" {
  description = "AWS Config S3 delivery bucket when enabled."
  value       = try(aws_s3_bucket.config[0].bucket, null)
}

output "securityhub_findings_log_group" {
  description = "Log group for new HIGH and CRITICAL Security Hub findings."
  value       = try(aws_cloudwatch_log_group.securityhub_findings[0].name, null)
}
