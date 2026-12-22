resource "aws_db_subnet_group" "mysql" {
  name        = "${var.project_name}-${var.environment}-db-subnets"
  description = "Isolated data subnets for MySQL."
  subnet_ids  = var.data_subnet_ids

  tags = local.common_tags
}

resource "aws_db_parameter_group" "mysql" {
  name        = "${var.project_name}-${var.environment}-mysql-params"
  family      = var.mysql_parameter_group_family
  description = "MySQL performance and query logging parameters."

  parameter {
    name         = "require_secure_transport"
    value        = "1"
    apply_method = "immediate"
  }

  parameter {
    name         = "slow_query_log"
    value        = "1"
    apply_method = "immediate"
  }

  parameter {
    name         = "long_query_time"
    value        = "2"
    apply_method = "immediate"
  }

  parameter {
    name         = "log_output"
    value        = "FILE"
    apply_method = "immediate"
  }

  tags = local.common_tags
}

resource "aws_db_instance" "mysql" {
  identifier = "${var.project_name}-${var.environment}-mysql"

  engine         = "mysql"
  engine_version = var.mysql_engine_version
  instance_class = var.db_instance_class

  db_name  = var.database_name
  username = var.master_username
  port     = 3306

  iam_database_authentication_enabled = true

  # RDS generates and manages the master password in Secrets Manager.
  # No password is placed in Terraform variables or Git.
  manage_master_user_password   = true
  master_user_secret_kms_key_id = aws_kms_key.data.arn

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = aws_kms_key.data.arn

  db_subnet_group_name   = aws_db_subnet_group.mysql.name
  parameter_group_name   = aws_db_parameter_group.mysql.name
  vpc_security_group_ids = [var.database_security_group_id]

  multi_az            = true
  publicly_accessible = false

  backup_retention_period = var.rds_backup_retention_days
  backup_window           = var.rds_backup_window
  maintenance_window      = var.rds_maintenance_window

  copy_tags_to_snapshot       = true
  auto_minor_version_upgrade  = true
  allow_major_version_upgrade = false

  enabled_cloudwatch_logs_exports = local.db_log_types

  deletion_protection = true
  skip_final_snapshot = false

  final_snapshot_identifier = "${var.project_name}-${var.environment}-mysql-final-${terraform_data.final_snapshot_generation.id}"
  delete_automated_backups  = false

  apply_immediately = false

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-mysql"
    Tier = "PrivateData"
  })

  depends_on = [aws_kms_alias.data, aws_cloudwatch_log_group.mysql]
}
