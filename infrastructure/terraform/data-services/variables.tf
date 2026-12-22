variable "aws_region" {
  description = "AWS deployment Region."
  type        = string
  default     = "eu-west-1"
}

variable "project_name" {
  type    = string
  default = "myanmar-emart"
}

variable "environment" {
  type    = string
  default = "portfolio"
}

variable "vpc_id" {
  description = "VPC ID from the network foundation."
  type        = string
}

variable "data_subnet_ids" {
  description = "Two isolated data subnet IDs."
  type        = list(string)

  validation {
    condition     = length(var.data_subnet_ids) >= 2
    error_message = "At least two isolated data subnets are required."
  }
}

variable "application_subnet_ids" {
  description = "Private application subnet IDs."
  type        = list(string)

  validation {
    condition     = length(var.application_subnet_ids) >= 2
    error_message = "At least two application subnets are required."
  }
}

variable "application_security_group_id" {
  description = "Application security group from the network foundation."
  type        = string
}

variable "database_security_group_id" {
  description = "Database security group from the network foundation."
  type        = string
}

variable "cache_security_group_id" {
  description = "Redis security group from the network foundation."
  type        = string
}

variable "application_iam_role_name" {
  description = "Existing IAM role attached to the EC2 application instance profile."
  type        = string
}

# ---------------------------------------------------------
# RDS configuration
# ---------------------------------------------------------

variable "mysql_engine_version" {
  description = "Supported MySQL engine version for the selected Region."
  type        = string
  default     = "8.4.5"
}

variable "mysql_parameter_group_family" {
  type    = string
  default = "mysql8.4"
}

variable "database_name" {
  type    = string
  default = "myanmar_emart"

  validation {
    condition     = can(regex("^[A-Za-z][A-Za-z0-9_]{0,63}$", var.database_name))
    error_message = "Database name must be a valid MySQL identifier."
  }
}

variable "master_username" {
  type    = string
  default = "emart_admin"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_allocated_storage" {
  type    = number
  default = 100
}

variable "db_max_allocated_storage" {
  type    = number
  default = 250

  validation {
    condition     = var.db_max_allocated_storage > var.db_allocated_storage
    error_message = "Maximum storage must exceed initial storage."
  }
}

variable "rds_backup_retention_days" {
  type    = number
  default = 7

  validation {
    condition     = floor(var.rds_backup_retention_days) == var.rds_backup_retention_days && var.rds_backup_retention_days >= 7 && var.rds_backup_retention_days <= 35
    error_message = "RDS automated backup retention must be between 7 and 35 whole days."
  }
}

variable "rds_backup_window" {
  type    = string
  default = "18:00-19:00"
}

variable "rds_maintenance_window" {
  type    = string
  default = "sun:21:00-sun:22:00"
}

variable "enable_database_log_exports" {
  description = "Enable RDS error export. Slow query export is a separate opt-in."
  type        = bool
  default     = true
}

# ---------------------------------------------------------
# Redis configuration
# ---------------------------------------------------------

variable "redis_engine_version" {
  description = "Redis OSS 7.x release line. Legacy patch inputs select the same major.minor line, not an exact patch."
  type        = string
  default     = "7.0"
  nullable    = false

  validation {
    condition = can(regex("^7[.](0|[1-9][0-9]*)([.](0|[1-9][0-9]*))?$", var.redis_engine_version)) && (
      !startswith(var.redis_engine_version, "7.0.") || try(tonumber(split(".", var.redis_engine_version)[2]) >= 5, false)
    )
    error_message = "Use a Redis 7.x release line such as 7.0 or 7.2. Legacy 7.0 patch inputs must be at least 7.0.5."
  }
}

variable "redis_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

variable "redis_num_cache_clusters" {
  description = "Primary plus replica nodes."
  type        = number
  default     = 2

  validation {
    condition     = var.redis_num_cache_clusters >= 2 && var.redis_num_cache_clusters <= 6 && floor(var.redis_num_cache_clusters) == var.redis_num_cache_clusters
    error_message = "Select two through six whole nodes for the single-shard Redis group."
  }
}

variable "redis_user_id" {
  type    = string
  default = "myanmar-emart-app"

  validation {
    condition     = var.redis_user_id != "default" && can(regex("^[a-z][a-z0-9-]{0,39}$", var.redis_user_id))
    error_message = "Use a lowercase Redis IAM user ID other than default, up to 40 characters."
  }
}

variable "redis_user_group_id" {
  type    = string
  default = "myanmar-emart-users"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{0,39}$", var.redis_user_group_id))
    error_message = "Redis user group ID must be lowercase and no longer than 40 characters."
  }
}

variable "redis_snapshot_retention_days" {
  type    = number
  default = 7

  validation {
    condition     = floor(var.redis_snapshot_retention_days) == var.redis_snapshot_retention_days && var.redis_snapshot_retention_days >= 7 && var.redis_snapshot_retention_days <= 35
    error_message = "Redis snapshot retention must be between 7 and 35 whole days."
  }
}

variable "redis_snapshot_window" {
  type    = string
  default = "03:00-04:00"
}

variable "redis_maintenance_window" {
  type    = string
  default = "sun:06:00-sun:07:00"
}

# ---------------------------------------------------------
# AWS Backup
# ---------------------------------------------------------

variable "backup_retention_days" {
  type    = number
  default = 35

  validation {
    condition     = floor(var.backup_retention_days) == var.backup_retention_days && var.backup_retention_days >= 35 && var.backup_retention_days <= 36500
    error_message = "AWS Backup retention must be between 35 and 36500 whole days."
  }
}

variable "backup_schedule" {
  description = "Daily AWS Backup schedule in UTC with a single numeric minute and hour."
  type        = string
  default     = "cron(0 8 * * ? *)"
}

# ---------------------------------------------------------
# Private interface endpoints
# ---------------------------------------------------------

variable "enable_interface_endpoints" {
  description = "Create billable private API endpoints. Disable only with an alternate connectivity path."
  type        = bool
  default     = true
  nullable    = false
}

variable "interface_endpoint_services" {
  type     = set(string)
  nullable = false

  default = [
    "secretsmanager",
    "ssm",
    "ssmmessages"
  ]

  validation {
    condition     = length(setsubtract(["secretsmanager", "ssm", "ssmmessages"], var.interface_endpoint_services)) == 0
    error_message = "Include Secrets Manager, SSM and SSM Messages for private application access."
  }

  validation {
    condition = alltrue([
      for service in var.interface_endpoint_services :
      contains(["secretsmanager", "kms", "ssm", "ssmmessages", "logs"], service)
    ])
    error_message = "Unsupported interface endpoint service."
  }
}

variable "tags" {
  type    = map(string)
  default = {}
}

variable "application_db_username" {
  description = "Dedicated non-admin MySQL IAM account for the application."
  type        = string
  default     = "emart_runtime"
  nullable    = false

  validation {
    condition = (
      can(regex("^[a-z][a-z0-9_]{0,31}$", var.application_db_username)) &&
      !contains([lower(var.master_username), "root", "rdsadmin", "mysql"], var.application_db_username)
    )
    error_message = "Choose a lowercase runtime username distinct from the master and reserved accounts."
  }
}

variable "application_table_grants" {
  description = "Reviewed per-table grants for the SQL bootstrap only. Empty means no table access."
  type        = map(set(string))
  default     = {}
  nullable    = false

  validation {
    condition = alltrue([
      for table_name, privileges in var.application_table_grants :
      can(regex("^[A-Za-z][A-Za-z0-9_]{0,63}$", table_name)) &&
      try(length(privileges) > 0 && length(setsubtract(privileges, ["SELECT", "INSERT", "UPDATE"])) == 0, false)
    ])
    error_message = "Use simple table identifiers and nonempty subsets of SELECT, INSERT and UPDATE."
  }
}
