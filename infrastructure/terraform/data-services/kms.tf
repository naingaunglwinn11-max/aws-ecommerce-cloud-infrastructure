resource "aws_kms_key" "data" {
  description             = "Customer-managed encryption key for Myanmar E-Mart data services."
  deletion_window_in_days = 30
  enable_key_rotation     = true
  key_usage               = "ENCRYPT_DECRYPT"

  tags = merge(local.common_tags, {
    Name = "${var.project_name}-data-kms"
  })
}

resource "aws_kms_alias" "data" {
  name          = "alias/${var.project_name}-${var.environment}-data"
  target_key_id = aws_kms_key.data.key_id
}
