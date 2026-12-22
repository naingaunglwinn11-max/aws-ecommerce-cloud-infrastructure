# All security groups explicitly disable default egress.
# Standalone rules below define the permitted traffic.

resource "aws_security_group" "alb" {
  name_prefix            = "${var.project_name}-alb-"
  description            = "Private CloudFront VPC Origin ALB security boundary."
  vpc_id                 = aws_vpc.this.id
  revoke_rules_on_delete = true
  egress                 = []

  tags = {
    Name = "${var.project_name}-alb-sg"
  }
}

resource "aws_vpc_security_group_ingress_rule" "alb_from_cloudfront" {
  # Only the AWS-managed origin network may reach this listener.

  security_group_id = aws_security_group.alb.id
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront_origin.id
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
  description       = "HTTPS from CloudFront origin-facing prefix list to private ALB."
}

resource "aws_security_group" "app" {
  name_prefix            = "${var.project_name}-app-"
  description            = "Private application workload boundary."
  vpc_id                 = aws_vpc.this.id
  revoke_rules_on_delete = true
  egress                 = []

  tags = {
    Name = "${var.project_name}-app-sg"
  }
}

resource "aws_vpc_security_group_ingress_rule" "app_from_alb" {
  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.alb.id
  from_port                    = 80
  to_port                      = 80
  ip_protocol                  = "tcp"
  description                  = "Application traffic from ALB only."
}

resource "aws_vpc_security_group_egress_rule" "alb_to_app" {
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = aws_security_group.app.id
  from_port                    = 80
  to_port                      = 80
  ip_protocol                  = "tcp"
  description                  = "ALB forwarding and health checks."
}

resource "aws_security_group" "database" {
  name_prefix            = "${var.project_name}-database-"
  description            = "Private MySQL database boundary."
  vpc_id                 = aws_vpc.this.id
  revoke_rules_on_delete = true
  egress                 = []

  tags = {
    Name = "${var.project_name}-database-sg"
  }
}

resource "aws_vpc_security_group_ingress_rule" "database_from_app" {
  security_group_id            = aws_security_group.database.id
  referenced_security_group_id = aws_security_group.app.id
  from_port                    = 3306
  to_port                      = 3306
  ip_protocol                  = "tcp"
  description                  = "MySQL access from application only."
}

resource "aws_vpc_security_group_egress_rule" "app_to_database" {
  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.database.id
  from_port                    = 3306
  to_port                      = 3306
  ip_protocol                  = "tcp"
  description                  = "Application database connectivity."
}

resource "aws_security_group" "cache" {
  name_prefix            = "${var.project_name}-cache-"
  description            = "Private Redis cache boundary."
  vpc_id                 = aws_vpc.this.id
  revoke_rules_on_delete = true
  egress                 = []

  tags = {
    Name = "${var.project_name}-cache-sg"
  }
}

resource "aws_vpc_security_group_ingress_rule" "cache_from_app" {
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = aws_security_group.app.id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
  description                  = "Redis client access from application only."
}

resource "aws_vpc_security_group_egress_rule" "app_to_cache" {
  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.cache.id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
  description                  = "Application Redis connectivity."
}

resource "aws_vpc_security_group_ingress_rule" "cache_peer_data" {
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = aws_security_group.cache.id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
  description                  = "Redis peer data communication."
}

resource "aws_vpc_security_group_ingress_rule" "cache_peer_bus" {
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = aws_security_group.cache.id
  from_port                    = 16379
  to_port                      = 16379
  ip_protocol                  = "tcp"
  description                  = "Redis cluster bus communication."
}

resource "aws_vpc_security_group_egress_rule" "cache_peer_data" {
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = aws_security_group.cache.id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
  description                  = "Redis peer data communication."
}

resource "aws_vpc_security_group_egress_rule" "cache_peer_bus" {
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = aws_security_group.cache.id
  from_port                    = 16379
  to_port                      = 16379
  ip_protocol                  = "tcp"
  description                  = "Redis cluster bus communication."
}


# Preserve the previous counted address when an explicit ID was supplied.
moved {
  from = aws_vpc_security_group_ingress_rule.alb_from_cloudfront[0]
  to   = aws_vpc_security_group_ingress_rule.alb_from_cloudfront
}

data "aws_ec2_managed_prefix_list" "cloudfront_origin" {
  name = "com.amazonaws.global.cloudfront.origin-facing"

  lifecycle {
    postcondition {
      condition     = self.owner_id == "AWS"
      error_message = "CloudFront origin ingress requires an AWS-managed prefix list."
    }

    postcondition {
      condition     = var.cloudfront_origin_prefix_list_id == null || var.cloudfront_origin_prefix_list_id == self.id
      error_message = "The supplied CloudFront prefix list ID must match the regional AWS-managed list."
    }
  }
}
