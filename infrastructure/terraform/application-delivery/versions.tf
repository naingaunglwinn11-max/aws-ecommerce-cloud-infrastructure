terraform {
  required_version = ">= 1.9.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 6.75.0, < 7.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# CloudFront-scope WAF resources use the global control plane in us-east-1.
provider "aws" {
  alias  = "edge"
  region = "us-east-1"
}
