# Provider v6 supports region per resource. Global CloudFront metrics live in
# us-east-1. A workload in that Region shares the same topic and key.
data "aws_caller_identity" "monitoring" {}
data "aws_partition" "monitoring" {}

locals {
  ops_prefix    = "${var.project_name}-${var.environment}"
  ops_account   = data.aws_caller_identity.monitoring.account_id
  ops_partition = data.aws_partition.monitoring.partition
  ops_regions   = toset([var.aws_region, "us-east-1"])
  ops_topics = {
    for region in local.ops_regions : region => "arn:${local.ops_partition}:sns:${region}:${local.ops_account}:${local.ops_prefix}-operations"
  }
}

variable "operations_email" {
  description = "Optional approved SNS email recipient. Null leaves topics unsubscribed. Confirmation is required."
  type        = string
  sensitive   = true
  default     = null

  validation {
    condition     = var.operations_email == null || can(regex("^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$", var.operations_email))
    error_message = "Use a single approved email address or leave the recipient unset."
  }
}

resource "aws_kms_key" "notifications" {
  for_each                = local.ops_topics
  region                  = each.key
  description             = "Alarm notification encryption for ${local.ops_prefix}"
  enable_key_rotation     = true
  deletion_window_in_days = 30

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "EnableAccountIAM"
        Effect    = "Allow"
        Principal = { AWS = "arn:${local.ops_partition}:iam::${local.ops_account}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "CloudWatchNotificationsOnly"
        Effect    = "Allow"
        Principal = { Service = "cloudwatch.amazonaws.com" }
        Action    = ["kms:Decrypt", "kms:GenerateDataKey*"]
        Resource  = "*"
        Condition = { StringEquals = { "kms:EncryptionContext:aws:sns:topicArn" = each.value } }
      }
    ]
  })
}

resource "aws_sns_topic" "operations" {
  for_each          = local.ops_topics
  region            = each.key
  name              = "${local.ops_prefix}-operations"
  kms_master_key_id = aws_kms_key.notifications[each.key].arn
}

resource "aws_sns_topic_policy" "alarms" {
  for_each = local.ops_topics
  region   = each.key
  arn      = aws_sns_topic.operations[each.key].arn

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "PublishProjectAlarms"
      Effect    = "Allow"
      Principal = { Service = "cloudwatch.amazonaws.com" }
      Action    = "sns:Publish"
      Resource  = each.value
      Condition = {
        StringEquals = { "aws:SourceAccount" = local.ops_account }
        ArnLike      = { "aws:SourceArn" = "arn:${local.ops_partition}:cloudwatch:${each.key}:${local.ops_account}:alarm:${local.ops_prefix}-*" }
      }
    }]
  })
}

resource "aws_sns_topic_subscription" "operations" {
  for_each  = nonsensitive(var.operations_email != null) ? local.ops_topics : {}
  region    = each.key
  topic_arn = aws_sns_topic.operations[each.key].arn
  protocol  = "email"
  endpoint  = var.operations_email
}

output "operations_topic_arns" {
  description = "Regional notification destinations resolved by name in the workload roots."
  value       = { for region, topic in aws_sns_topic.operations : region => topic.arn }
}
