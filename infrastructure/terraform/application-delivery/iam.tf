# Dedicated EC2 application workload identity.

resource "aws_iam_role" "app" {
  name = "${var.project_name}-${var.environment}-ec2-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Service = "ec2.amazonaws.com"
      }

      Action = "sts:AssumeRole"
    }]
  })

  tags = local.common_tags
}

resource "aws_iam_instance_profile" "app" {
  name = "${var.project_name}-${var.environment}-ec2-profile"
  role = aws_iam_role.app.name

  tags = local.common_tags
}

# Systems Manager access without SSH.
# Private SSM connectivity requires the relevant VPC endpoints
# or an approved outbound network path.

resource "aws_iam_role_policy_attachment" "app_ssm" {
  role = aws_iam_role.app.name

  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}
