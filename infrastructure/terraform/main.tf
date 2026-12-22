data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  availability_zones = slice(
    data.aws_availability_zones.available.names,
    0,
    var.availability_zone_count
  )

  az_map = {
    for index, az in local.availability_zones : az => index
  }

  application_route_table_ids = [
    for route in aws_route_table.app : route.id
  ]
}

resource "aws_vpc" "this" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "${var.project_name}-vpc"
  }

  lifecycle {
    precondition {
      condition     = length(data.aws_availability_zones.available.names) >= var.availability_zone_count
      error_message = "The selected Region does not have enough available Availability Zones."
    }
  }
}

resource "aws_internet_gateway" "this" {
  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.project_name}-igw"
  }
}

# Public edge subnets

resource "aws_subnet" "public" {
  for_each = local.az_map

  vpc_id                  = aws_vpc.this.id
  availability_zone       = each.key
  cidr_block              = var.public_subnet_cidrs[each.value]
  map_public_ip_on_launch = false

  tags = {
    Name = "${var.project_name}-public-${each.value + 1}"
    Tier = "Public"
  }
}

# Private application subnets

resource "aws_subnet" "app" {
  for_each = local.az_map

  vpc_id                  = aws_vpc.this.id
  availability_zone       = each.key
  cidr_block              = var.app_subnet_cidrs[each.value]
  map_public_ip_on_launch = false

  tags = {
    Name = "${var.project_name}-app-${each.value + 1}"
    Tier = "PrivateApplication"
  }
}

# Isolated data subnets

resource "aws_subnet" "data" {
  for_each = local.az_map

  vpc_id                  = aws_vpc.this.id
  availability_zone       = each.key
  cidr_block              = var.data_subnet_cidrs[each.value]
  map_public_ip_on_launch = false

  tags = {
    Name = "${var.project_name}-data-${each.value + 1}"
    Tier = "IsolatedData"
  }
}

# Public routing

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.project_name}-public-rt"
  }
}

resource "aws_route" "public_default" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.this.id
}

resource "aws_route_table_association" "public" {
  for_each = aws_subnet.public

  subnet_id      = each.value.id
  route_table_id = aws_route_table.public.id
}

# Private application routing

resource "aws_route_table" "app" {
  for_each = local.az_map

  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.project_name}-app-rt-${each.value + 1}"
  }
}

resource "aws_route_table_association" "app" {
  for_each = aws_subnet.app

  subnet_id      = each.value.id
  route_table_id = aws_route_table.app[each.key].id
}

# Isolated data routing — no internet default route

resource "aws_route_table" "data" {
  for_each = local.az_map

  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.project_name}-data-rt-${each.value + 1}"
  }
}

resource "aws_route_table_association" "data" {
  for_each = aws_subnet.data

  subnet_id      = each.value.id
  route_table_id = aws_route_table.data[each.key].id
}

# Optional NAT Gateway — disabled by default

resource "aws_eip" "nat" {
  for_each = var.enable_nat_gateways ? local.az_map : {}

  domain = "vpc"

  tags = {
    Name = "${var.project_name}-nat-eip-${each.value + 1}"
  }
}

resource "aws_nat_gateway" "this" {
  for_each = var.enable_nat_gateways ? local.az_map : {}

  allocation_id = aws_eip.nat[each.key].id
  subnet_id     = aws_subnet.public[each.key].id

  depends_on = [aws_internet_gateway.this]

  tags = {
    Name = "${var.project_name}-nat-${each.value + 1}"
  }
}

resource "aws_route" "app_default" {
  for_each = var.enable_nat_gateways ? local.az_map : {}

  route_table_id         = aws_route_table.app[each.key].id
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.this[each.key].id
}

# Private S3 access through a Gateway Endpoint

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.this.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"

  route_table_ids = local.application_route_table_ids

  tags = {
    Name = "${var.project_name}-s3-endpoint"
  }
}
