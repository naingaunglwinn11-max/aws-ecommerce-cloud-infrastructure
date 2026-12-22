resource "aws_cloudwatch_log_group" "flow" {
  name              = "/aws/vpc/${local.ops_prefix}/flow"
  retention_in_days = 30
  skip_destroy      = true
}

resource "aws_iam_role" "flow" {
  name = "${local.ops_prefix}-flow-delivery"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "vpc-flow-logs.amazonaws.com" }
      Action    = "sts:AssumeRole"
      Condition = {
        StringEquals = { "aws:SourceAccount" = local.ops_account }
        ArnLike      = { "aws:SourceArn" = "arn:${local.ops_partition}:ec2:${var.aws_region}:${local.ops_account}:vpc-flow-log/*" }
      }
    }]
  })
}

resource "aws_iam_role_policy" "flow" {
  name = "write-vpc-flow-streams"
  role = aws_iam_role.flow.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:DescribeLogGroups"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:DescribeLogStreams", "logs:PutLogEvents"]
        Resource = [aws_cloudwatch_log_group.flow.arn, "${aws_cloudwatch_log_group.flow.arn}:*"]
      }
    ]
  })
}

resource "aws_flow_log" "vpc" {
  vpc_id                   = aws_vpc.this.id
  traffic_type             = "ALL"
  log_destination_type     = "cloud-watch-logs"
  log_destination          = aws_cloudwatch_log_group.flow.arn
  iam_role_arn             = aws_iam_role.flow.arn
  max_aggregation_interval = 600
  depends_on               = [aws_iam_role_policy.flow]
}

output "vpc_flow_log_group" {
  value = aws_cloudwatch_log_group.flow.name
}
