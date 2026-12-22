data "aws_partition" "current" {}
data "aws_caller_identity" "current" {}

locals {
  # IAM DB authentication uses the immutable DB resource ID, not the endpoint or DB identifier.
  application_db_user_arn = "arn:${data.aws_partition.current.partition}:rds-db:${var.aws_region}:${data.aws_caller_identity.current.account_id}:dbuser:${aws_db_instance.mysql.resource_id}/${var.application_db_username}"
}

resource "aws_iam_role_policy" "application_data_access" {
  name = "${var.project_name}-${var.environment}-data-access"
  role = var.application_iam_role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ConnectAsApplicationUser"
        Effect   = "Allow"
        Action   = ["rds-db:connect"]
        Resource = [local.application_db_user_arn]
      },
      {
        # Protect against an additional role policy granting secret reads.
        Sid      = "DenyMasterSecretRead"
        Effect   = "Deny"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = [aws_db_instance.mysql.master_user_secret[0].secret_arn]
      },
      {
        Sid    = "RedisIAMAuthentication"
        Effect = "Allow"
        Action = ["elasticache:Connect"]
        Resource = [
          aws_elasticache_replication_group.redis.arn,
          aws_elasticache_user.application.arn
        ]
      }
    ]
  })
}
