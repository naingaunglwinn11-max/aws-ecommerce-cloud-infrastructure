variable "aws_region" {
  description = "AWS Region for the application delivery stack."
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

variable "public_subnet_ids" {
  description = "Public edge subnets for AZ topology validation; the ALB uses private application subnets."
  type        = list(string)

  validation {
    condition     = length(var.public_subnet_ids) >= 2 && length(distinct(var.public_subnet_ids)) == length(var.public_subnet_ids)
    error_message = "Provide public subnets in at least two Availability Zones."
  }
}

variable "application_subnet_ids" {
  description = "Private application subnet IDs for the Auto Scaling Group."
  type        = list(string)

  validation {
    condition     = length(var.application_subnet_ids) >= 2 && length(distinct(var.application_subnet_ids)) == length(var.application_subnet_ids)
    error_message = "Provide at least two private application subnets."
  }
}

variable "alb_security_group_id" {
  description = "ALB security group from the network foundation."
  type        = string
}

variable "app_security_group_id" {
  description = "Application security group from the network foundation."
  type        = string
}

variable "ami_id" {
  description = "Pinned application AMI with the HTTP readiness handler and offline boot dependencies."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^ami-([0-9a-f]{8}|[0-9a-f]{17})$", var.ami_id))
    error_message = "Supply a reviewed, concrete EC2 AMI ID. Mutable aliases are incompatible with refresh rollback."
  }
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}


variable "key_name" {
  description = "Optional EC2 key pair. Prefer Systems Manager access."
  type        = string
  default     = null
}

variable "user_data" {
  description = "Optional application bootstrap script. Do not place secrets here."
  type        = string
  default     = ""
}

variable "min_size" {
  type     = number
  default  = 2
  nullable = false
}

variable "desired_capacity" {
  description = "Initial instance count. Target tracking owns desired capacity after creation."
  type        = number
  default     = 2
  nullable    = false
}

variable "max_size" {
  type     = number
  default  = 4
  nullable = false

  validation {
    condition = (
      alltrue([for n in [var.min_size, var.desired_capacity, var.max_size] : floor(n) == n]) &&
      var.min_size >= 2 && var.min_size < var.max_size &&
      var.min_size <= var.desired_capacity && var.desired_capacity <= var.max_size
    )
    error_message = "Use whole instance counts with 2 <= min <= initial <= max and max above min."
  }
}

variable "root_volume_size" {
  type    = number
  default = 20
}

variable "health_check_path" {
  description = "Dedicated readiness path on the application's default HTTP virtual host."
  type        = string
  default     = "/readyz"
  nullable    = false

  validation {
    condition     = length(var.health_check_path) <= 1024 && can(regex("^/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$", var.health_check_path))
    error_message = "Use a non-root path with simple segments, without query strings or redirects."
  }
}

variable "alb_origin_domain_name" {
  description = "Custom DNS name pointing to the ALB, covered by its regional ACM certificate."
  type        = string
  nullable    = false

  validation {
    condition = (
      length(var.alb_origin_domain_name) <= 128 &&
      can(regex("^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?[.])+[A-Za-z]{2,63}$", var.alb_origin_domain_name)) &&
      !contains([for alias in var.cloudfront_aliases : lower(alias)], lower(var.alb_origin_domain_name))
    )
    error_message = "Use a concrete origin hostname of at most 128 characters, distinct from the viewer aliases."
  }
}

variable "route53_zone_id" {
  description = "Existing public Route 53 hosted zone."
  type        = string
}

variable "alb_certificate_arn" {
  description = "Regional ACM certificate ARN when managed ACM mode is disabled."
  type        = string
  default     = null
  nullable    = true
  validation {
    condition = (
      var.manage_acm_certificates ||
      (var.alb_certificate_arn != null && can(regex(":acm:${var.aws_region}:", var.alb_certificate_arn)))
    )
    error_message = "Supply a workload-Region ACM ARN or enable managed ACM certificates."
  }
}

variable "cloudfront_certificate_arn" {
  description = "ACM certificate in us-east-1 when managed ACM mode is disabled."
  type        = string
  default     = null
  nullable    = true
  validation {
    condition = (
      var.manage_acm_certificates ||
      (var.cloudfront_certificate_arn != null && can(regex(":acm:us-east-1:", var.cloudfront_certificate_arn)))
    )
    error_message = "Supply a us-east-1 ACM ARN or enable managed ACM certificates."
  }
}

variable "cloudfront_aliases" {
  description = "DNS aliases covered by the CloudFront viewer certificate."
  type        = list(string)

  validation {
    condition     = length(var.cloudfront_aliases) >= 1
    error_message = "Provide at least one CloudFront domain alias."
  }
}

variable "static_bucket_name" {
  description = "Globally unique name for the private static content bucket."
  type        = string
}

variable "web_acl_arn" {
  description = "Existing CloudFront Web ACL ARN. Null creates the managed baseline."
  type        = string
  default     = null

  validation {
    condition     = var.web_acl_arn == null || can(regex("^arn:aws:wafv2:us-east-1:[0-9]{12}:global/webacl/[A-Za-z0-9_-]{1,128}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", var.web_acl_arn))
    error_message = "Supply a global WAFv2 Web ACL ARN in us-east-1 or null for the managed baseline."
  }
}

variable "cloudfront_price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "tags" {
  type    = map(string)
  default = {}
}

variable "waf_requests_per_ip" {
  description = "Approximate per-IP request threshold across all paths over five minutes for the built-in ACL."
  type        = number
  default     = 2000
  nullable    = false

  validation {
    condition     = var.waf_requests_per_ip >= 10 && var.waf_requests_per_ip <= 2000000000 && floor(var.waf_requests_per_ip) == var.waf_requests_per_ip
    error_message = "Use an integer request threshold between 10 and 2000000000."
  }
}

variable "origin_verification" {
  description = "Secret origin header material from protected runtime inputs. Overlap is only for staged value rotation."
  type = object({
    name_suffix = string
    active      = string
    overlap     = optional(string)
  })
  sensitive = true
  nullable  = false

  validation {
    condition = (
      can(regex("^[0-9a-f]{32}$", var.origin_verification.name_suffix)) &&
      can(regex("^[0-9a-f]{64}$", var.origin_verification.active)) &&
      (var.origin_verification.overlap == null || (
        can(regex("^[0-9a-f]{64}$", var.origin_verification.overlap)) &&
        var.origin_verification.overlap != var.origin_verification.active
      ))
    )
    error_message = "Use a random 32-character lowercase hex suffix and independent 64-character lowercase hex values."
  }
}

variable "target_cpu_percent" {
  description = "Target average CPU utilization across the application group."
  type        = number
  default     = 60
  nullable    = false

  validation {
    condition     = var.target_cpu_percent > 0 && var.target_cpu_percent < 100
    error_message = "Choose a CPU percentage above zero and below saturation."
  }
}

variable "startup_seconds" {
  description = "ELB health grace period and scaling and refresh warmup for the reviewed AMI."
  type        = number
  default     = 300
  nullable    = false

  validation {
    condition     = floor(var.startup_seconds) == var.startup_seconds && var.startup_seconds >= 120 && var.startup_seconds <= 600
    error_message = "Choose 120 through 600 whole seconds within the 15-minute creation timeout."
  }
}
