variable "enable_guardduty" {
  description = "Opt in to the regional GuardDuty detector; usage charges may apply."
  type        = bool
  default     = false
  nullable    = false
}

variable "enable_config" {
  description = "Opt in to AWS Config recording and managed compliance rules."
  type        = bool
  default     = false
  nullable    = false
}

variable "enable_security_hub" {
  description = "Opt in to Security Hub CSPM and AWS Foundational Security Best Practices."
  type        = bool
  default     = false
  nullable    = false

  validation {
    condition     = !var.enable_security_hub || var.enable_config
    error_message = "Security Hub requires AWS Config to be enabled in this Region."
  }
}

variable "enable_inspector" {
  description = "Opt in to Inspector scanning for EC2, ECR and Lambda."
  type        = bool
  default     = false
  nullable    = false
}

variable "config_record_global_resources" {
  description = "Record global IAM resources in this Region only; enable in one designated home Region."
  type        = bool
  default     = false
  nullable    = false

  validation {
    condition     = !var.config_record_global_resources || var.enable_config
    error_message = "Global resource recording requires enable_config=true."
  }
}

variable "config_history_retention_days" {
  description = "Retention for the AWS Config S3 delivery bucket."
  type        = number
  default     = 365
  nullable    = false

  validation {
    condition     = floor(var.config_history_retention_days) == var.config_history_retention_days && var.config_history_retention_days >= 90 && var.config_history_retention_days <= 36500
    error_message = "Choose a whole-number retention between 90 and 36500 days."
  }
}
