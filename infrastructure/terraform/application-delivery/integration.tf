# Explicit metadata handoff. No cross-root state access.
output "integration_contract" {
  value = {
    account_id                = data.aws_caller_identity.logs.account_id
    aws_region                = var.aws_region
    project_name              = var.project_name
    environment               = var.environment
    vpc_id                    = var.vpc_id
    application_subnet_ids    = var.application_subnet_ids
    alb_subnet_ids            = var.application_subnet_ids
    alb_internal              = aws_lb.app.internal
    operations_topic_arn      = data.aws_sns_topic.operations.arn
    public_subnet_ids         = var.public_subnet_ids
    alb_security_group_id     = var.alb_security_group_id
    app_security_group_id     = var.app_security_group_id
    edge_topic_arn            = data.aws_sns_topic.edge.arn
    application_iam_role_name = aws_iam_role.app.name
    application_iam_role_arn  = aws_iam_role.app.arn
    profile_role              = aws_iam_instance_profile.app.role
  }
}
