# Separate service identity for an approved vault snapshot restore. This is
# not an EC2 identity, a native PITR operator, or permission to start a job.
resource "aws_iam_role" "restore" {
  name = "${local.ops_prefix}-rds-restore"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "backup.amazonaws.com" }
      Action    = "sts:AssumeRole"
      Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id } }
    }]
  })
  tags = local.common_tags
}

locals {
  recovery_rds_arn = "arn:${data.aws_partition.current.partition}:rds:${var.aws_region}:${data.aws_caller_identity.current.account_id}"
  restore_target   = "${local.recovery_rds_arn}:db:${local.ops_prefix}-restore-*"
}

resource "aws_iam_role_policy" "restore_mysql" {
  name = "restore-private-mysql"
  role = aws_iam_role.restore.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "InspectRDS"
        Effect   = "Allow"
        Action   = ["rds:DescribeDBInstances", "rds:DescribeDBSnapshots"]
        Resource = "*"
      },
      {
        Sid    = "ReadSnapshotAndSettings"
        Effect = "Allow"
        Action = ["rds:RestoreDBInstanceFromDBSnapshot", "rds:ListTagsForResource"]
        Resource = [
          "${local.recovery_rds_arn}:snapshot:*",
          aws_db_subnet_group.mysql.arn,
          aws_db_parameter_group.mysql.arn,
          "${local.recovery_rds_arn}:og:${aws_db_instance.mysql.option_group_name}"
        ]
      },
      {
        Sid      = "PrivateRestoreTargets"
        Effect   = "Allow"
        Action   = "rds:RestoreDBInstanceFromDBSnapshot"
        Resource = local.restore_target
        Condition = {
          Bool = { "rds:PubliclyAccessible" = "false" }
        }
      },
      {
        Sid      = "TagRestoredDatabase"
        Effect   = "Allow"
        Action   = ["rds:AddTagsToResource", "rds:ListTagsForResource"]
        Resource = local.restore_target
      },
      {
        Sid      = "ReadEncryptedSnapshot"
        Effect   = "Allow"
        Action   = ["kms:DescribeKey", "kms:Decrypt", "kms:GenerateDataKey*"]
        Resource = aws_kms_key.data.arn
      },
      {
        Sid       = "GrantToAWSResourceOnly"
        Effect    = "Allow"
        Action    = "kms:CreateGrant"
        Resource  = aws_kms_key.data.arn
        Condition = { Bool = { "kms:GrantIsForAWSResource" = "true" } }
      }
    ]
  })
}

output "rds_restore_role_arn" {
  description = "For restricted PassRole by approved AWS Backup restore operators only."
  value       = aws_iam_role.restore.arn
}
