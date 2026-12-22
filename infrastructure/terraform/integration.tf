# Explicit metadata handoff. No cross-root state access.
output "integration_contract" {
  value = {
    account_id            = data.aws_caller_identity.monitoring.account_id
    aws_region            = var.aws_region
    project_name          = var.project_name
    environment           = var.environment
    vpc_id                = aws_vpc.this.id
    owner_id              = aws_vpc.this.owner_id
    availability_zones    = sort(local.availability_zones)
    operations_topic_arns = { for region, topic in aws_sns_topic.operations : region => topic.arn }
    subnets = {
      public = { for az, s in aws_subnet.public : az => {
        id       = s.id
        az       = s.availability_zone
        vpc_id   = s.vpc_id
        owner_id = s.owner_id
      } }
      app = { for az, s in aws_subnet.app : az => {
        id       = s.id
        az       = s.availability_zone
        vpc_id   = s.vpc_id
        owner_id = s.owner_id
      } }
      data = { for az, s in aws_subnet.data : az => {
        id       = s.id
        az       = s.availability_zone
        vpc_id   = s.vpc_id
        owner_id = s.owner_id
      } }
    }
    groups = { for key, sg in {
      alb      = aws_security_group.alb
      app      = aws_security_group.app
      database = aws_security_group.database
      cache    = aws_security_group.cache
      } : key => {
      id       = sg.id
      owner_id = sg.owner_id
      vpc_id   = sg.vpc_id
    } }
  }
}
