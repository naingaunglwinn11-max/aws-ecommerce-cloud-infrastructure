# The S3 Gateway Endpoint already exists in the network foundation.
# These default interface endpoints provide private AWS API access.

resource "aws_security_group" "interface_endpoints" {
  count = var.enable_interface_endpoints ? 1 : 0

  name_prefix            = "${var.project_name}-vpce-"
  description            = "HTTPS access to private AWS interface endpoints."
  vpc_id                 = var.vpc_id
  revoke_rules_on_delete = true
  egress                 = []

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-vpce-sg"
  })
}

resource "aws_vpc_security_group_ingress_rule" "endpoint_from_app" {
  count = var.enable_interface_endpoints ? 1 : 0

  security_group_id            = aws_security_group.interface_endpoints[0].id
  referenced_security_group_id = var.application_security_group_id

  from_port   = 443
  to_port     = 443
  ip_protocol = "tcp"

  description = "HTTPS from application workloads only."
}

resource "aws_vpc_security_group_egress_rule" "app_to_interface_endpoints" {
  count = var.enable_interface_endpoints ? 1 : 0

  security_group_id            = var.application_security_group_id
  referenced_security_group_id = aws_security_group.interface_endpoints[0].id

  from_port   = 443
  to_port     = 443
  ip_protocol = "tcp"

  description = "Application HTTPS to approved private AWS interface endpoints only."
}

resource "aws_vpc_endpoint" "interface" {
  for_each = var.enable_interface_endpoints ? var.interface_endpoint_services : toset([])

  vpc_id            = var.vpc_id
  service_name      = "com.amazonaws.${var.aws_region}.${each.key}"
  vpc_endpoint_type = "Interface"

  subnet_ids = var.application_subnet_ids

  security_group_ids = [
    aws_security_group.interface_endpoints[0].id
  ]

  private_dns_enabled = true

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-${each.key}-endpoint"
  })

  depends_on = [
    aws_vpc_security_group_ingress_rule.endpoint_from_app
  ]
}
