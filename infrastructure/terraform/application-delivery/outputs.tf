
output "alb_internal" {
  description = "Whether the application ALB is internal."
  value       = aws_lb.app.internal
}

output "alb_subnet_ids" {
  description = "Private application subnet IDs hosting the ALB."
  value       = var.application_subnet_ids
}

output "cloudfront_vpc_origin_id" {
  description = "CloudFront VPC Origin ID for the internal ALB."
  value       = aws_cloudfront_vpc_origin.alb.id
}

output "alb_dns_name" {
  description = "Application Load Balancer DNS name."
  value       = aws_lb.app.dns_name
}

output "alb_origin_domain_name" {
  description = "Custom DNS origin name."
  value       = var.alb_origin_domain_name
}

output "target_group_arn" {
  value = aws_lb_target_group.app.arn
}

output "launch_template_id" {
  value = aws_launch_template.app.id
}

output "autoscaling_group_name" {
  value = aws_autoscaling_group.app.name
}

output "static_bucket_name" {
  value = aws_s3_bucket.static.bucket
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.app.domain_name
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.app.id
}

output "application_iam_role_name" {
  description = "EC2 application IAM role name for the data-services stack."
  value       = aws_iam_role.app.name
}

output "application_iam_role_arn" {
  value = aws_iam_role.app.arn
}

output "application_instance_profile_name" {
  value = aws_iam_instance_profile.app.name
}

output "cloudfront_web_acl_arn" {
  description = "Effective CloudFront WAFv2 Web ACL, managed here or supplied externally."
  value       = local.edge_web_acl_arn
}

output "application_scaling_policy_arn" {
  description = "Target tracking policy for the application fleet."
  value       = aws_autoscaling_policy.app_cpu.arn
}

output "application_readiness_path" {
  description = "Local HTTP path checked by the target group on port 80."
  value       = var.health_check_path
}
