variable "manage_acm_certificates" {
  description = "Manage DNS-validated ALB and CloudFront ACM certificates in their required Regions."
  type        = bool
  default     = false
  nullable    = false
}

locals {
  acm_alb_options = var.manage_acm_certificates ? {
    for option in aws_acm_certificate.alb_origin[0].domain_validation_options :
    "${option.resource_record_name}|${option.resource_record_type}" => option
  } : {}

  acm_viewer_options = var.manage_acm_certificates ? {
    for option in aws_acm_certificate.cloudfront_viewer[0].domain_validation_options :
    "${option.resource_record_name}|${option.resource_record_type}" => option
  } : {}

  acm_validation_options = merge(local.acm_alb_options, local.acm_viewer_options)

  effective_alb_certificate_arn        = var.manage_acm_certificates ? aws_acm_certificate_validation.alb_origin[0].certificate_arn : var.alb_certificate_arn
  effective_cloudfront_certificate_arn = var.manage_acm_certificates ? aws_acm_certificate_validation.cloudfront_viewer[0].certificate_arn : var.cloudfront_certificate_arn
}

resource "aws_acm_certificate" "alb_origin" {
  count             = var.manage_acm_certificates ? 1 : 0
  domain_name       = var.alb_origin_domain_name
  validation_method = "DNS"
  options {
    certificate_transparency_logging_preference = "ENABLED"
  }
  lifecycle {
    create_before_destroy = true
  }
  tags = local.common_tags
}

resource "aws_acm_certificate" "cloudfront_viewer" {
  provider    = aws.edge
  count       = var.manage_acm_certificates ? 1 : 0
  domain_name = var.cloudfront_aliases[0]
  subject_alternative_names = length(var.cloudfront_aliases) > 1 ? slice(
    var.cloudfront_aliases, 1, length(var.cloudfront_aliases)
  ) : []
  validation_method = "DNS"
  options {
    certificate_transparency_logging_preference = "ENABLED"
  }
  lifecycle {
    create_before_destroy = true
  }
  tags = local.common_tags
}

resource "aws_route53_record" "acm_validation" {
  for_each = local.acm_validation_options
  zone_id  = var.route53_zone_id
  name     = each.value.resource_record_name
  type     = each.value.resource_record_type
  records  = [each.value.resource_record_value]
  ttl      = 60
}

resource "aws_acm_certificate_validation" "alb_origin" {
  count           = var.manage_acm_certificates ? 1 : 0
  certificate_arn = aws_acm_certificate.alb_origin[0].arn
  validation_record_fqdns = [
    for key in keys(local.acm_alb_options) : aws_route53_record.acm_validation[key].fqdn
  ]
}

resource "aws_acm_certificate_validation" "cloudfront_viewer" {
  provider        = aws.edge
  count           = var.manage_acm_certificates ? 1 : 0
  certificate_arn = aws_acm_certificate.cloudfront_viewer[0].arn
  validation_record_fqdns = [
    for key in keys(local.acm_viewer_options) : aws_route53_record.acm_validation[key].fqdn
  ]
}

output "effective_alb_certificate_arn" {
  description = "ALB certificate ARN, managed or externally supplied."
  value       = local.effective_alb_certificate_arn
}

output "effective_cloudfront_certificate_arn" {
  description = "CloudFront viewer certificate ARN in us-east-1."
  value       = local.effective_cloudfront_certificate_arn
}
