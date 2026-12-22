variable "aws_region" {
  description = "AWS Region selected for the future deployment."
  type        = string

  validation {
    condition     = length(var.aws_region) > 0 && var.aws_region != "REPLACE_ME"
    error_message = "Set aws_region to a valid AWS Region."
  }
}

variable "project_name" {
  description = "Resource naming prefix."
  type        = string
  default     = "myanmar-emart"
}

variable "environment" {
  description = "Deployment environment label."
  type        = string
  default     = "portfolio"
}

variable "vpc_cidr" {
  description = "Dedicated CIDR for the proposed VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "availability_zone_count" {
  description = "Number of standard Availability Zones."
  type        = number
  default     = 2

  validation {
    condition     = var.availability_zone_count == 2
    error_message = "This architecture baseline requires exactly two Availability Zones."
  }
}

variable "public_subnet_cidrs" {
  description = "Public edge subnet CIDRs."
  type        = list(string)
  default     = ["10.20.1.0/24", "10.20.2.0/24"]

  validation {
    condition     = length(var.public_subnet_cidrs) == var.availability_zone_count
    error_message = "Provide one public subnet CIDR per Availability Zone."
  }
}

variable "app_subnet_cidrs" {
  description = "Private application subnet CIDRs."
  type        = list(string)
  default     = ["10.20.11.0/24", "10.20.12.0/24"]

  validation {
    condition     = length(var.app_subnet_cidrs) == var.availability_zone_count
    error_message = "Provide one application subnet CIDR per Availability Zone."
  }
}

variable "data_subnet_cidrs" {
  description = "Isolated database and cache subnet CIDRs."
  type        = list(string)
  default     = ["10.20.21.0/24", "10.20.22.0/24"]

  validation {
    condition     = length(var.data_subnet_cidrs) == var.availability_zone_count
    error_message = "Provide one data subnet CIDR per Availability Zone."
  }
}

variable "enable_nat_gateways" {
  description = "Enable one NAT Gateway per AZ. Disabled by default to avoid unexpected charges."
  type        = bool
  default     = false
}

variable "cloudfront_origin_prefix_list_id" {
  description = "Optional assertion against the automatically resolved regional CloudFront origin-facing prefix list ID."
  type        = string
  default     = null
}

variable "tags" {
  description = "Additional resource tags."
  type        = map(string)
  default     = {}
}
