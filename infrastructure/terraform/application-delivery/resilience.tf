# Verify the internal ALB and ASG use private application subnets.
data "aws_subnet" "application" {
  for_each = toset(var.application_subnet_ids)
  id       = each.value
}

data "aws_subnet" "public" {
  for_each = toset(var.public_subnet_ids)
  id       = each.value
}

locals {
  application_zones = toset([for subnet in data.aws_subnet.application : subnet.availability_zone_id])
  public_zones      = toset([for subnet in data.aws_subnet.public : subnet.availability_zone_id])

  valid_application_placement = (
    length(local.application_zones) >= 2 &&
    length(local.application_zones) == length(var.application_subnet_ids) &&
    length(local.public_zones) == length(var.public_subnet_ids) &&
    local.application_zones == local.public_zones &&
    var.min_size >= length(local.application_zones) &&
    length(setintersection(var.application_subnet_ids, var.public_subnet_ids)) == 0 &&
    alltrue([for subnet in data.aws_subnet.application : subnet.vpc_id == var.vpc_id && !subnet.map_public_ip_on_launch]) &&
    alltrue([for subnet in data.aws_subnet.public : subnet.vpc_id == var.vpc_id])
  )
}

resource "aws_autoscaling_policy" "app_cpu" {
  name                   = "${var.project_name}-app-cpu"
  autoscaling_group_name = aws_autoscaling_group.app.name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }

    target_value     = var.target_cpu_percent
    disable_scale_in = false
  }
}
