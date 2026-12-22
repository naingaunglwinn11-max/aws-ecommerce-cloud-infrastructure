from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "infrastructure/terraform/data-services"
APP = ROOT / "infrastructure/terraform/application-delivery"
NETWORK_OUTPUTS = ROOT / "infrastructure/terraform/outputs.tf"

errors = []

required = [
    "versions.tf", "variables.tf", "locals.tf",
    "kms.tf", "database.tf", "cache.tf",
    "iam.tf", "backup.tf", "endpoints.tf",
    "outputs.tf", "README.md",
    ".terraform.lock.hcl", "terraform.tfvars.example"
]

for name in required:
    if not (DATA / name).is_file():
        errors.append(f"Missing file: {name}")

if errors:
    print("FAILED:", errors)
    sys.exit(1)

text = "\n".join(
    path.read_text(encoding="utf-8")
    for path in DATA.glob("*.tf")
)

app_iam = (APP / "iam.tf").read_text()
app_outputs = (APP / "outputs.tf").read_text()
network_outputs = NETWORK_OUTPUTS.read_text()

def block(source, header):
    match = re.search(rf"(?ms)^{re.escape(header)}\s*\{{(.*?)^\}}", source)
    return match[1] if match else ""


def assignment(source, key, value):
    return bool(re.search(rf"(?m)^\s*{key}\s*=\s*{re.escape(value)}\s*$", source))


def services(source, key):
    match = re.search(rf"(?m)^\s*{key}\s*=\s*\[([^\]]*)\]", source)
    return set(re.findall(r'"([^"]+)"', match[1])) if match else set()


defaults = {"secretsmanager", "ssm", "ssmmessages"}
example = (DATA / "terraform.tfvars.example").read_text()
enabled = block(text, 'variable "enable_interface_endpoints"')
selected = block(text, 'variable "interface_endpoint_services"')
endpoint = block(text, 'resource "aws_vpc_endpoint" "interface"')
endpoint_sg = block(text, 'resource "aws_security_group" "interface_endpoints"')
ingress = block(text, 'resource "aws_vpc_security_group_ingress_rule" "endpoint_from_app"')
endpoint_egress = block(text, 'resource "aws_vpc_security_group_egress_rule" "app_to_interface_endpoints"')

redis_version = block(text, 'variable "redis_engine_version"')
redis_group = block(text, 'resource "aws_elasticache_replication_group" "redis"')
redis_user = block(text, 'resource "aws_elasticache_user" "application"')
disabled = block(text, 'resource "aws_elasticache_user" "disabled_default"')
users = block(text, 'resource "aws_elasticache_user_group" "application"')
mysql = block(text, 'resource "aws_db_instance" "mysql"')
params = block(text, 'resource "aws_db_parameter_group" "mysql"')
grants = block(text, 'variable "application_table_grants"')
bootstrap = block(text, 'output "application_db_bootstrap_sql"')
iam = (DATA / "iam.tf").read_text()
role_policy = block(iam, 'resource "aws_iam_role_policy" "application_data_access"')
# Compare each effect with its own action and resources. Evaluate the full JSON
# with synthetic ARNs in test_data_access.py as a separate semantic check.
policy_statements = re.findall(
    r'Effect="(Allow|Deny)"Action=\["([^"]+)"\]Resource=\[(.*?)\]\}',
    re.sub(r"\s+", "", role_policy),
)
expected_statements = [
    ("Allow", "rds-db:connect", "local.application_db_user_arn"),
    ("Deny", "secretsmanager:GetSecretValue", "aws_db_instance.mysql.master_user_secret[0].secret_arn"),
    ("Allow", "elasticache:Connect", "aws_elasticache_replication_group.redis.arn,aws_elasticache_user.application.arn"),
]
if len(re.findall(r"(?m)^\s*Effect\s*=", role_policy)) != len(expected_statements):
    errors.append("Unexpected application policy statement count.")

checks = {
    "Redis version uses supported functions": "versioncmp(" not in text
        and 'tonumber(split(".", var.redis_engine_version)[2]) >= 5' in redis_version,
    "Redis release line default and example": assignment(redis_version, "default", '"7.0"')
        and assignment(example, "redis_engine_version", '"7.0"'),
    "Redis provider receives major.minor": assignment(
        redis_group, "engine_version", 'join(".", slice(split(".", var.redis_engine_version), 0, 2))'
    ),
    "RDS Multi-AZ": bool(re.search(r'\bmulti_az\s*=\s*true', text)),
    "RDS private accessibility": bool(re.search(r'\bpublicly_accessible\s*=\s*false', text)),
    "RDS managed master password": bool(re.search(r'\bmanage_master_user_password\s*=\s*true', text)),
    "RDS managed secret KMS": "master_user_secret_kms_key_id" in text,
    "RDS encrypted storage": bool(re.search(r'\bstorage_encrypted\s*=\s*true', text)),
    "RDS isolated subnet group": "aws_db_subnet_group" in text and "var.data_subnet_ids" in text,
    "MySQL 8.4 parameter family": 'default = "mysql8.4"' in text,
    "Redis automatic failover": bool(re.search(r'\bautomatic_failover_enabled\s*=\s*true', text)),
    "Redis Multi-AZ": bool(re.search(r'\bmulti_az_enabled\s*=\s*true', text)),
    "Redis TLS": bool(re.search(r'\btransit_encryption_enabled\s*=\s*true', text)),
    "Redis TLS required": bool(re.search(r'transit_encryption_mode\s*=\s*"required"', text)),
    "Redis encryption at rest": bool(re.search(r'\bat_rest_encryption_enabled\s*=\s*true', text)),
    "Redis application IAM identity": assignment(redis_user, "user_id", "var.redis_user_id")
        and assignment(redis_user, "user_name", "var.redis_user_id")
        and re.search(r'authentication_mode\s*\{\s*type\s*=\s*"iam"\s*\}', redis_user) is not None
        and 'var.redis_user_id != "default"' in text,
    "Redis named keys and explicit commands only": assignment(
        redis_user, "access_string", '"on ~emart:* -@all +auth +hello +ping +get +set +del +expire +ttl"'
    ),
    "Redis default user disabled": assignment(disabled, "user_name", '"default"')
        and assignment(disabled, "user_id", '"disabled-${var.redis_user_id}"')
        and assignment(disabled, "access_string", '"off -@all"'),
    "Redis group excludes built-in user": re.search(
        r'user_ids\s*=\s*\[\s*aws_elasticache_user\.disabled_default\.user_id,\s*'
        r'aws_elasticache_user\.application\.user_id\s*\]', users
    ) is not None,
    "Redis replication group uses restricted group": re.search(
        r'user_group_ids\s*=\s*\[\s*aws_elasticache_user_group\.application\.id\s*\]', redis_group
    ) is not None,
    "IAM resources limited to one DB login and cache identity": policy_statements == expected_statements
        and 'dbuser:${aws_db_instance.mysql.resource_id}/${var.application_db_username}' in iam,
    "MySQL IAM enabled": assignment(mysql, "iam_database_authentication_enabled", "true"),
    "MySQL secure transport enforced": re.search(
        r'parameter\s*\{\s*name\s*=\s*"require_secure_transport"\s*value\s*=\s*"1"', params
    ) is not None and assignment(mysql, "parameter_group_name", "aws_db_parameter_group.mysql.name"),
    "SQL bootstrap has no grants by default": assignment(grants, "default", "{}")
        and assignment(example, "application_table_grants", "{}")
        and "AWSAuthenticationPlugin AS 'RDS' REQUIRE SSL" in bootstrap,
    "KMS key rotation": bool(re.search(r'\benable_key_rotation\s*=\s*true', text)),
    "AWS Backup vault": "aws_backup_vault" in text,
    "AWS Backup plan": "aws_backup_plan" in text,
    "RDS backup selection": "aws_backup_selection" in text,
    "Private APIs enabled by default": assignment(enabled, "default", "true")
        and services(selected, "default") == defaults,
    "Example matches private defaults": assignment(example, "enable_interface_endpoints", "true")
        and services(example, "interface_endpoint_services") == defaults,
    "Required service set validated": 'setsubtract(["secretsmanager", "ssm", "ssmmessages"], var.interface_endpoint_services)' in selected,
    "Private DNS in application subnets": all(assignment(endpoint, k, v) for k, v in {
        "for_each": "var.enable_interface_endpoints ? var.interface_endpoint_services : toset([])",
        "service_name": '"com.amazonaws.${var.aws_region}.${each.key}"',
        "vpc_id": "var.vpc_id",
        "vpc_endpoint_type": '"Interface"',
        "subnet_ids": "var.application_subnet_ids",
        "private_dns_enabled": "true",
    }.items()),
    "Endpoint SG attached": assignment(endpoint_sg, "vpc_id", "var.vpc_id")
        and bool(re.search(r"security_group_ids\s*=\s*\[\s*aws_security_group\.interface_endpoints\[0\]\.id\s*\]", endpoint)),
    "Endpoint ingress from application SG on HTTPS": all(assignment(ingress, k, v) for k, v in {
        "security_group_id": "aws_security_group.interface_endpoints[0].id",
        "referenced_security_group_id": "var.application_security_group_id",
        "from_port": "443",
        "to_port": "443",
        "ip_protocol": '"tcp"',
    }.items()) and not re.search(r"(?m)^\s*cidr_ipv[46]\s*=", ingress),
    "Endpoint SG default egress disabled": assignment(endpoint_sg, "egress", "[]"),
    "Application egress to endpoint SG on HTTPS": all(assignment(endpoint_egress, k, v) for k, v in {
        "count": "var.enable_interface_endpoints ? 1 : 0",
        "security_group_id": "var.application_security_group_id",
        "referenced_security_group_id": "aws_security_group.interface_endpoints[0].id",
        "from_port": "443",
        "to_port": "443",
        "ip_protocol": '"tcp"',
    }.items()) and not re.search(r"(?m)^\s*cidr_ipv[46]\s*=", endpoint_egress),
    "Application IAM role input": 'variable "application_iam_role_name"' in (DATA / "variables.tf").read_text(),
    "Application role policy attachment": "role = var.application_iam_role_name" in (DATA / "iam.tf").read_text(),
    "Application stack creates IAM role": 'resource "aws_iam_role" "app"' in app_iam,
    "Application stack exports IAM role": 'output "application_iam_role_name"' in app_outputs,
    "Network exports data subnet list": 'output "data_subnet_id_list"' in network_outputs,
    "Network exports application subnet list": 'output "application_subnet_id_list"' in network_outputs,
}

for name, passed in checks.items():
    print(("PASS" if passed else "FAIL") + ": " + name)
    if not passed:
        errors.append(name)

for path in DATA.glob("*.tf"):
    content = path.read_text()

    if re.search(r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b', content):
        errors.append(f"Potential AWS key in {path.name}")

    if ("-----BEGIN " + "PRIVATE KEY-----") in content:
        errors.append(f"Private key in {path.name}")

if errors:
    print("\nDATA SERVICES VALIDATION FAILED")
    for error in errors:
        print("-", error)
    sys.exit(1)

print("\nDATA SERVICES VALIDATION PASSED")
