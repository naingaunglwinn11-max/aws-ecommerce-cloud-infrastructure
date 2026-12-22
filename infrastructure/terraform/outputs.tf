output "vpc_id" {
  description = "ID of the proposed Myanmar E-Mart VPC."
  value       = aws_vpc.this.id
}

output "vpc_cidr" {
  description = "CIDR assigned to the proposed VPC."
  value       = aws_vpc.this.cidr_block
}

output "availability_zones" {
  description = "Selected Availability Zones."
  value       = local.availability_zones
}

output "public_subnet_ids" {
  description = "Public edge subnet IDs."
  value       = { for az, subnet in aws_subnet.public : az => subnet.id }
}

output "application_subnet_ids" {
  description = "Private application subnet IDs."
  value       = { for az, subnet in aws_subnet.app : az => subnet.id }
}

output "data_subnet_ids" {
  description = "Isolated data subnet IDs."
  value       = { for az, subnet in aws_subnet.data : az => subnet.id }
}

output "s3_gateway_endpoint_id" {
  description = "S3 Gateway VPC Endpoint ID."
  value       = aws_vpc_endpoint.s3.id
}

output "security_group_ids" {
  description = "Security group IDs for future workload modules."
  value = {
    alb      = aws_security_group.alb.id
    app      = aws_security_group.app.id
    database = aws_security_group.database.id
    cache    = aws_security_group.cache.id
  }
}

output "nat_gateway_ids" {
  description = "NAT Gateway IDs. Empty when NAT is disabled."
  value       = { for az, nat in aws_nat_gateway.this : az => nat.id }
}

# List-based outputs for direct consumption by workload stacks.
# Existing AZ-keyed subnet maps are preserved.

output "public_subnet_id_list" {
  description = "Public subnet IDs as a list."
  value = [
    for az in sort(keys(aws_subnet.public)) :
    aws_subnet.public[az].id
  ]
}

output "application_subnet_id_list" {
  description = "Private application subnet IDs as a list."
  value = [
    for az in sort(keys(aws_subnet.app)) :
    aws_subnet.app[az].id
  ]
}

output "data_subnet_id_list" {
  description = "Isolated data subnet IDs as a list."
  value = [
    for az in sort(keys(aws_subnet.data)) :
    aws_subnet.data[az].id
  ]
}
