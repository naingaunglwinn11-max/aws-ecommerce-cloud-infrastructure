resource "aws_iam_role" "backup" {
  name = "${var.project_name}-${var.environment}-backup-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Service = "backup.amazonaws.com"
      }

      Action = "sts:AssumeRole"
    }]
  })

  tags = local.common_tags
}

resource "aws_iam_role_policy_attachment" "backup" {
  role = aws_iam_role.backup.name

  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup"
}

resource "aws_iam_role_policy" "backup_kms" {
  name = "${var.project_name}-${var.environment}-backup-kms"
  role = aws_iam_role.backup.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Action = [
        "kms:Decrypt",
        "kms:DescribeKey",
        "kms:Encrypt",
        "kms:GenerateDataKey",
        "kms:CreateGrant"
      ]

      Resource = aws_kms_key.data.arn
    }]
  })
}

resource "aws_backup_vault" "data" {
  name          = "${var.project_name}-${var.environment}-backup-vault"
  kms_key_arn   = aws_kms_key.data.arn
  force_destroy = false

  tags = local.common_tags
}

resource "aws_backup_plan" "data" {
  name = "${var.project_name}-${var.environment}-daily-backup"

  lifecycle {
    precondition {
      condition     = local.valid_recovery_windows
      error_message = "Use valid UTC windows and one daily cron. Keep maintenance and backups separated by at least one hour, including the full AWS Backup job budget."
    }
  }

  rule {
    rule_name         = "daily-rds-backup"
    target_vault_name = aws_backup_vault.data.name
    schedule          = var.backup_schedule

    start_window      = local.job_start_minutes
    completion_window = local.job_completion_minutes

    lifecycle {
      delete_after = var.backup_retention_days
    }

    recovery_point_tags = merge(local.common_tags, {
      BackupType = "Daily"
    })
  }

  tags = local.common_tags
}

resource "aws_backup_selection" "mysql" {
  name         = "${var.project_name}-${var.environment}-mysql-selection"
  iam_role_arn = aws_iam_role.backup.arn
  plan_id      = aws_backup_plan.data.id

  resources = [
    aws_db_instance.mysql.arn
  ]

  depends_on = [
    aws_iam_role_policy_attachment.backup,
    aws_iam_role_policy.backup_kms
  ]
}
