locals {
  common_tags = merge(var.tags, {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
    Status      = "ProposedReference"
  })
}

# ---------------------------------------------------------
# Application Load Balancer
# ---------------------------------------------------------

resource "aws_lb" "app" {
  name               = "${var.project_name}-alb"
  internal           = true
  load_balancer_type = "application"

  subnets         = var.application_subnet_ids
  security_groups = [var.alb_security_group_id]

  enable_deletion_protection = false
  drop_invalid_header_fields = true
  enable_http2               = true
  idle_timeout               = 60

  access_logs {
    enabled = true
    bucket  = aws_s3_bucket.alb_logs.id
    prefix  = "access"
  }

  depends_on = [aws_s3_bucket_policy.alb_logs]

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-alb"
  })
}

resource "aws_lb_target_group" "app" {
  name        = "${var.project_name}-targets"
  vpc_id      = var.vpc_id
  target_type = "instance"
  protocol    = "HTTP"
  port        = 80

  deregistration_delay = 30

  health_check {
    enabled             = true
    protocol            = "HTTP"
    path                = var.health_check_path
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  tags = local.common_tags
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.app.arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = local.effective_alb_certificate_arn
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"

  default_action {
    type = "fixed-response"

    fixed_response {
      content_type = "text/plain"
      status_code  = "403"
      message_body = "Forbidden"
    }
  }
}


# CloudFront VPC Origin — private ALB entry point.
# CloudFront manages its own service-linked ENIs and security group.

resource "aws_cloudfront_vpc_origin" "alb" {
  vpc_origin_endpoint_config {
    name                   = "${var.project_name}-${var.environment}-alb-vpc-origin"
    arn                    = aws_lb.app.arn
    http_port              = 80
    https_port             = 443
    origin_protocol_policy = "https-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }

  tags = local.common_tags

  depends_on = [aws_lb_listener.https]
}

# Origin DNS points to the ALB.
# The origin certificate must cover this hostname.

resource "aws_route53_record" "alb_origin" {
  zone_id = var.route53_zone_id
  name    = var.alb_origin_domain_name
  type    = "A"

  alias {
    name                   = aws_lb.app.dns_name
    zone_id                = aws_lb.app.zone_id
    evaluate_target_health = true
  }
}

# ---------------------------------------------------------
# EC2 Launch Template
# ---------------------------------------------------------

resource "aws_launch_template" "app" {
  name_prefix   = "${var.project_name}-app-"
  image_id      = var.ami_id
  instance_type = var.instance_type
  key_name      = var.key_name

  vpc_security_group_ids = [var.app_security_group_id]

  user_data = var.user_data == "" ? null : base64encode(var.user_data)

  iam_instance_profile {
    name = aws_iam_instance_profile.app.name
  }

  monitoring {
    enabled = true
  }

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
    instance_metadata_tags      = "enabled"
  }

  block_device_mappings {
    device_name = "/dev/xvda"

    ebs {
      volume_size           = var.root_volume_size
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }

  tag_specifications {
    resource_type = "instance"

    tags = merge(local.common_tags, {
      Name = "${var.project_name}-app-instance"
    })
  }

  tag_specifications {
    resource_type = "volume"
    tags          = local.common_tags
  }

  update_default_version = true

  tags = local.common_tags
}

# ---------------------------------------------------------
# Auto Scaling Group
# ---------------------------------------------------------

resource "aws_autoscaling_group" "app" {
  name                = "${var.project_name}-app-asg"
  min_size            = var.min_size
  desired_capacity    = var.desired_capacity
  max_size            = var.max_size
  vpc_zone_identifier = var.application_subnet_ids

  target_group_arns = [aws_lb_target_group.app.arn]

  enabled_metrics           = ["GroupDesiredCapacity", "GroupInServiceInstances", "GroupPendingInstances"]
  metrics_granularity       = "1Minute"
  health_check_type         = "ELB"
  health_check_grace_period = var.startup_seconds
  default_instance_warmup   = var.startup_seconds
  min_elb_capacity          = var.min_size
  wait_for_capacity_timeout = "15m"

  availability_zone_distribution {
    capacity_distribution_strategy = "balanced-best-effort"
  }

  instance_refresh {
    strategy = "Rolling"

    preferences {
      min_healthy_percentage = 100
      max_healthy_percentage = 150
      instance_warmup        = var.startup_seconds
      skip_matching          = true
      auto_rollback          = true
    }
  }

  lifecycle {
    # Reconciliation must not reset the live scaling policy's desired capacity.
    ignore_changes = [desired_capacity]

    precondition {
      condition     = local.valid_application_placement
      error_message = "Use distinct public and private subnets in the selected VPC, one per tier per matching AZ, with capacity for every zone."
    }
  }

  launch_template {
    id      = aws_launch_template.app.id
    version = aws_launch_template.app.latest_version
  }

  tag {
    key                 = "Name"
    value               = "${var.project_name}-app"
    propagate_at_launch = true
  }

  tag {
    key                 = "Project"
    value               = var.project_name
    propagate_at_launch = true
  }

  tag {
    key                 = "Environment"
    value               = var.environment
    propagate_at_launch = true
  }

  depends_on = [aws_lb_listener_rule.verified_origin, aws_iam_role_policy_attachment.app_ssm]
}

# ---------------------------------------------------------
# Private S3 static content bucket
# ---------------------------------------------------------

resource "aws_s3_bucket" "static" {
  bucket        = var.static_bucket_name
  force_destroy = false

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-static-content"
  })
}

resource "aws_s3_bucket_public_access_block" "static" {
  bucket = aws_s3_bucket.static.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "static" {
  bucket = aws_s3_bucket.static.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_versioning" "static" {
  bucket = aws_s3_bucket.static.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "static" {
  bucket = aws_s3_bucket.static.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# ---------------------------------------------------------
# CloudFront Origin Access Control
# ---------------------------------------------------------

resource "aws_cloudfront_origin_access_control" "static" {
  name                              = "${var.project_name}-static-oac"
  description                       = "Private S3 access for Myanmar E-Mart."
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# ---------------------------------------------------------
# CloudFront distribution
# ---------------------------------------------------------

resource "aws_cloudfront_distribution" "app" {
  enabled         = true
  is_ipv6_enabled = true
  aliases         = var.cloudfront_aliases
  price_class     = var.cloudfront_price_class
  web_acl_id      = local.edge_web_acl_arn

  origin {
    domain_name = var.alb_origin_domain_name
    origin_id   = "application-alb-origin"

    custom_header {
      name  = local.origin_header_name
      value = var.origin_verification.active
    }

    vpc_origin_config {
      vpc_origin_id            = aws_cloudfront_vpc_origin.alb.id
      origin_keepalive_timeout = 60
      origin_read_timeout      = 60
    }
  }

  origin {
    domain_name              = aws_s3_bucket.static.bucket_regional_domain_name
    origin_id                = "static-s3-origin"
    origin_access_control_id = aws_cloudfront_origin_access_control.static.id

    s3_origin_config {
      origin_access_identity = ""
    }
  }

  # Dynamic application traffic goes to the ALB.
  default_cache_behavior {
    target_origin_id       = "application-alb-origin"
    viewer_protocol_policy = "redirect-to-https"

    allowed_methods = [
      "DELETE", "GET", "HEAD", "OPTIONS",
      "PATCH", "POST", "PUT"
    ]

    cached_methods = ["GET", "HEAD"]
    compress       = true

    cache_policy_id          = data.aws_cloudfront_cache_policy.dynamic.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.dynamic.id
  }

  # Static assets use the private S3 origin.
  ordered_cache_behavior {
    path_pattern           = "/assets/*"
    target_origin_id       = "static-s3-origin"
    viewer_protocol_policy = "redirect-to-https"

    allowed_methods = ["GET", "HEAD", "OPTIONS"]
    cached_methods  = ["GET", "HEAD"]
    compress        = true

    cache_policy_id = data.aws_cloudfront_cache_policy.assets.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = local.effective_cloudfront_certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  depends_on = [aws_route53_record.alb_origin, aws_lb_listener_rule.verified_origin, aws_autoscaling_group.app]

  tags = local.common_tags
}

# S3 objects can only be read through this distribution.

resource "aws_s3_bucket_policy" "static" {
  bucket = aws_s3_bucket.static.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid    = "AllowCloudFrontDistributionReadOnly"
      Effect = "Allow"

      Principal = {
        Service = "cloudfront.amazonaws.com"
      }

      Action   = ["s3:GetObject"]
      Resource = "${aws_s3_bucket.static.arn}/*"

      Condition = {
        StringEquals = {
          "AWS:SourceArn" = aws_cloudfront_distribution.app.arn
        }
      }
    }]
  })

  depends_on = [
    aws_s3_bucket_public_access_block.static,
    aws_s3_bucket_ownership_controls.static
  ]
}

# ---------------------------------------------------------
# CloudFront DNS aliases
# ---------------------------------------------------------

resource "aws_route53_record" "cloudfront_a" {
  for_each = toset(var.cloudfront_aliases)

  zone_id = var.route53_zone_id
  name    = each.value
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.app.domain_name
    zone_id                = aws_cloudfront_distribution.app.hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "cloudfront_aaaa" {
  for_each = toset(var.cloudfront_aliases)

  zone_id = var.route53_zone_id
  name    = each.value
  type    = "AAAA"

  alias {
    name                   = aws_cloudfront_distribution.app.domain_name
    zone_id                = aws_cloudfront_distribution.app.hosted_zone_id
    evaluate_target_health = false
  }
}
