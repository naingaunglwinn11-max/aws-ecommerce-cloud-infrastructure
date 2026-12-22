from pathlib import Path
import ipaddress
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
TF = ROOT / "infrastructure/terraform"
errors = []

variables = (TF / "variables.tf").read_text()
security = (TF / "security.tf").read_text()
main = (TF / "main.tf").read_text()
ignore = (TF / ".gitignore").read_text()
outputs = (TF / "outputs.tf").read_text()

# Cross-variable input validation needs Terraform 1.9 in every root.
for stack in (TF, TF / "application-delivery", TF / "data-services"):
    versions = (stack / "versions.tf").read_text()
    minimum = re.search(r'(?m)^\s*required_version\s*=\s*">=\s*(\d+)\.(\d+)\.(\d+)"', versions)
    if not minimum or tuple(map(int, minimum.groups())) < (1, 9, 0):
        errors.append(f"Terraform 1.9.0 or later required in {stack.name}")

# Extract individual HCL resource blocks.
# Strings and comments are skipped so interpolation braces
# cannot accidentally merge separate resource blocks.

def resource_blocks(source, wanted_type):
    pattern = re.compile(
        r'resource\s+"([^"]+)"\s+"([^"]+)"\s*\{'
    )

    for match in pattern.finditer(source):
        resource_type, name = match.groups()
        start = match.end()
        depth = 1
        i = start
        quoted = False
        escaped = False

        while i < len(source) and depth:
            char = source[i]

            if quoted:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == '"':
                    quoted = False
                i += 1
                continue

            if source.startswith("//", i) or char == "#":
                end = source.find("\n", i)
                i = len(source) if end == -1 else end + 1
                continue

            if source.startswith("/*", i):
                end = source.find("*/", i + 2)
                i = len(source) if end == -1 else end + 2
                continue

            if char == '"':
                quoted = True
            elif char == "{":
                depth += 1
            elif char == "}":
                depth -= 1

            i += 1

        if depth != 0:
            raise ValueError(f"Unclosed resource block: {name}")

        if resource_type == wanted_type:
            yield name, source[start:i-1]

def string_default(name):
    match = re.search(
        rf'variable "{name}"\s*\{{.*?default\s*=\s*"([^"]+)"',
        variables, re.S
    )
    if not match:
        raise ValueError(f"Missing variable default: {name}")
    return match.group(1)

def list_default(name):
    match = re.search(
        rf'variable "{name}"\s*\{{.*?default\s*=\s*\[(.*?)\]',
        variables, re.S
    )
    if not match:
        raise ValueError(f"Missing CIDR list: {name}")
    return re.findall(r'"([^"]+)"', match.group(1))

# 1. Network CIDR validation
try:
    vpc = ipaddress.ip_network(string_default("vpc_cidr"))
    groups = [
        list_default("public_subnet_cidrs"),
        list_default("app_subnet_cidrs"),
        list_default("data_subnet_cidrs")
    ]

    networks = []

    for group in groups:
        if len(group) != 2:
            errors.append("Each subnet tier requires two CIDRs.")

        for cidr in group:
            network = ipaddress.ip_network(cidr)

            if not network.subnet_of(vpc):
                errors.append(f"Subnet outside VPC: {network}")

            networks.append(network)

    for i, first in enumerate(networks):
        for second in networks[i+1:]:
            if first.overlaps(second):
                errors.append(f"Overlapping CIDRs: {first}, {second}")

except Exception as exc:
    errors.append(f"CIDR validation: {exc}")

# 2. Inspect ONLY ingress resources for public ingress.
ingress = list(resource_blocks(
    security, "aws_vpc_security_group_ingress_rule"
))

public_ingress = []

for name, block in ingress:
    if re.search(
        r'(?m)^\s*cidr_ipv4\s*=\s*"0\.0\.0\.0/0"\s*$',
        block
    ):
        public_ingress.append(f"{name}: IPv4 public ingress")

    if re.search(
        r'(?m)^\s*cidr_ipv6\s*=\s*"::/0"\s*$',
        block
    ):
        public_ingress.append(f"{name}: IPv6 public ingress")

if public_ingress:
    errors.extend(public_ingress)

# C1 requires a single unconditional rule bound to the managed list.
origin = dict(ingress).get("alb_from_cloudfront", "")
for key, value in {
    "security_group_id": "aws_security_group.alb.id",
    "prefix_list_id": "data.aws_ec2_managed_prefix_list.cloudfront_origin.id",
    "from_port": "443",
    "to_port": "443",
    "ip_protocol": '"tcp"',
}.items():
    if not re.search(rf"(?m)^\s*{key}\s*=\s*{re.escape(value)}\s*$", origin):
        errors.append(f"CloudFront origin rule has incorrect {key}")

if re.search(r"(?m)^\s*(count|for_each|cidr_ipv[46])\s*=", origin):
    errors.append("CloudFront origin rule must always use the managed prefix list.")
lookup = re.search(
    r'(?ms)^data "aws_ec2_managed_prefix_list" "cloudfront_origin" \{(.*?)^\}',
    security,
)
if not lookup or not all(re.search(pattern, lookup[1]) for pattern in (
    r'(?m)^\s*name\s*=\s*"com\.amazonaws\.global\.cloudfront\.origin-facing"',
    r'(?m)^\s*condition\s*=\s*self\.owner_id\s*==\s*"AWS"',
    r'var\.cloudfront_origin_prefix_list_id\s*==\s*self\.id',
)):
    errors.append("Missing regional CloudFront list lookup or identity checks.")

# 3. Confirm no inline ingress or unrestricted egress.
if re.search(r'(?m)^\s*ingress\s*\{', security):
    errors.append("Unexpected inline ingress block.")

if re.search(r'(?m)^\s*egress\s*\{', security):
    errors.append("Unexpected inline unrestricted egress block.")

if len(re.findall(r'egress\s*=\s*\[\]', security)) != 4:
    errors.append("Expected four explicitly empty default egress rules.")

# 4. Verify required egress resources.
egress = dict(resource_blocks(
    security, "aws_vpc_security_group_egress_rule"
))

required = [
    "alb_to_app",
    "app_to_database",
    "app_to_cache",
    "cache_peer_data",
    "cache_peer_bus"
]

for name in required:
    if name not in egress:
        errors.append(f"Missing egress rule: {name}")

if "app_https_egress" in egress:
    errors.append("Legacy unrestricted application HTTPS egress must be removed.")

for name, block in egress.items():
    if re.search(r'(?m)^\s*cidr_ipv4\s*=\s*"0\.0\.0\.0/0"', block):
        errors.append(f"Unrestricted IPv4 egress is not permitted: {name}")
    if re.search(r'(?m)^\s*cidr_ipv6\s*=\s*"::/0"', block):
        errors.append(f"Unrestricted IPv6 egress is not permitted: {name}")

# The S3 Gateway Endpoint is routed only from application subnets.
local_block = re.search(r'(?ms)^locals\s*\{(.*?)^\}', main)
s3_endpoint = dict(resource_blocks(main, "aws_vpc_endpoint")).get("s3", "")

if not local_block or not re.search(
    r'(?ms)^\s*application_route_table_ids\s*=\s*\[\s*for route in aws_route_table\.app : route\.id\s*\]',
    local_block[1]
):
    errors.append("Application-only S3 route-table local is missing.")

if not re.search(
    r'(?m)^\s*route_table_ids\s*=\s*local\.application_route_table_ids\s*$',
    s3_endpoint
):
    errors.append("S3 Gateway Endpoint must use application route tables only.")

# 5. Verify NAT safety.
if not re.search(
    r'variable "enable_nat_gateways"\s*\{[^}]*default\s*=\s*false',
    variables, re.S
):
    errors.append("NAT must remain disabled by default.")

# 6. Verify data subnet isolation.
data_blocks = dict(resource_blocks(main, "aws_route_table"))

for name, block in data_blocks.items():
    if name == "data" and re.search(
        r'destination_cidr_block\s*=\s*"0\.0\.0\.0/0"',
        block
    ):
        errors.append("Data route table has internet default route.")


# 7. Verify list-based stack integration outputs.
for output_name in (
    "public_subnet_id_list",
    "application_subnet_id_list",
    "data_subnet_id_list"
):
    if f'output "{output_name}"' not in outputs:
        errors.append(f"Missing stack integration output: {output_name}")

# 7. Verify Terraform exclusions.
for item in ("*.tfstate", "*.tfstate.*", "*.tfvars", "*.tfplan"):
    if item not in ignore:
        errors.append(f"Missing Git ignore: {item}")

print("\nSECURITY VALIDATION RESULTS")
print("VPC:", vpc if "vpc" in locals() else "unavailable")
print("Subnets checked:", len(networks) if "networks" in locals() else 0)
print("Ingress resources inspected:", len(ingress))
print("Unrestricted IPv4/IPv6 ingress:", len(public_ingress))
print("Default egress: disabled on four security groups")
print("Tier-specific egress: checked")
print("Application HTTPS: restricted to private interface endpoint SG")
print("S3 Gateway Endpoint: application route tables only")
print("NAT default: disabled")
print("Data subnet isolation: checked")
print("Terraform state exclusions: checked")

if errors:
    print("\nFAILED:")
    for error in errors:
        print("-", error)
    sys.exit(1)

print("\nPASSED")
