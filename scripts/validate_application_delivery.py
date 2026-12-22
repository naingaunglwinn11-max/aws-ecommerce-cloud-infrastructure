from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "infrastructure/terraform/application-delivery"
errors = []

required = [
    "versions.tf", "variables.tf", "main.tf", "cloudfront-policies.tf", "edge-security.tf", "terraform.tfvars.example",
    "iam.tf", "outputs.tf", "README.md", "resilience.tf",
    ".terraform.lock.hcl"
]

for name in required:
    if not (APP / name).is_file():
        errors.append(f"Missing file: {name}")

if errors:
    print("FAILED:", errors)
    sys.exit(1)

main = (APP / "main.tf").read_text()
variables = (APP / "variables.tf").read_text()
iam = (APP / "iam.tf").read_text()
outputs = (APP / "outputs.tf").read_text()

policies = (APP / "cloudfront-policies.tf").read_text()


def policy(kind, label, name):
    pattern = rf'(?ms)^data "aws_cloudfront_{kind}_policy" "{label}" \{{(.*?)^\}}'
    match = re.search(pattern, policies)
    if match and re.search(rf'(?m)^\s*name\s*=\s*"{re.escape(name)}"\s*$', match[1]):
        return match[1]
    return ""


def behavior(kind):
    matches = re.findall(rf"(?ms)^  {kind}_cache_behavior \{{(.*?)^  \}}", main)
    return matches[0] if len(matches) == 1 else ""


def assigned(body, name, value):
    return bool(re.search(rf"(?m)^\s*{name}\s*=\s*{re.escape(value)}\s*$", body))


dynamic = behavior("default")
assets = behavior("ordered")
uncached = policy("cache", "dynamic", "Managed-CachingDisabled")
forward = policy("origin_request", "dynamic", "Managed-AllViewerExceptHostHeader")
def block(source, header):
    indent = " " * (len(header) - len(header.lstrip()))
    match = re.search(rf"(?ms)^{re.escape(header)} \{{(.*?)^{indent}\}}", source)
    return match[1] if match else ""


edge = (APP / "edge-security.tf").read_text()
example = (APP / "terraform.tfvars.example").read_text()
app_sources = "\n".join(path.read_text() for path in APP.glob("*.tf"))
provider = next((body for body in re.findall(r'(?ms)^provider "aws" \{(.*?)^\}', app_sources)
                 if assigned(body, "alias", '"edge"')), "")
acl = block(edge, 'resource "aws_wafv2_web_acl" "edge"')
rule = block(edge, 'resource "aws_lb_listener_rule" "verified_origin"')
flat_acl = re.sub(r"\s+", "", acl)
flat_rule = re.sub(r"\s+", "", rule)
managed = {"AWSManagedRulesCommonRuleSet": 10, "AWSManagedRulesKnownBadInputsRuleSet": 20,
           "AWSManagedRulesSQLiRuleSet": 30}
distribution = block(main, 'resource "aws_cloudfront_distribution" "app"')
vpc_origin = block(main, 'resource "aws_cloudfront_vpc_origin" "alb"')
listener = block(main, 'resource "aws_lb_listener" "https"')
asg = block(main, 'resource "aws_autoscaling_group" "app"')
origins = re.findall(r"(?ms)^  origin \{(.*?)^  \}", distribution)
alb_origin = next((body for body in origins if assigned(body, "origin_id", '"application-alb-origin"')), "")
static_origin = next((body for body in origins if assigned(body, "origin_id", '"static-s3-origin"')), "")
secret = block(variables, 'variable "origin_verification"')
rate_input = block(variables, 'variable "waf_requests_per_ip"')
acl_input = block(variables, 'variable "web_acl_arn"')
resilience = (APP / "resilience.tf").read_text()
scaling = block(resilience, 'resource "aws_autoscaling_policy" "app_cpu"')
target = block(main, 'resource "aws_lb_target_group" "app"')
refresh = block(asg, '  instance_refresh')
health = block(target, '  health_check')
defaults = {"min_size": "2", "desired_capacity": "2", "max_size": "4",
            "target_cpu_percent": "60", "startup_seconds": "300", "health_check_path": '"/readyz"'}
checks = {
    "Resilience defaults and example agree": all(
        assigned(block(variables, f'variable "{key}"'), "default", value)
        and assigned(example, key, value) for key, value in defaults.items()
    ),
    "Private fleet and matched AZ guard":
        assigned(asg, "vpc_zone_identifier", "var.application_subnet_ids")
        and assigned(asg, "condition", "local.valid_application_placement")
        and assigned(asg, "capacity_distribution_strategy", '"balanced-best-effort"')
        and assigned(resilience, "for_each", "toset(var.application_subnet_ids)")
        and assigned(resilience, "for_each", "toset(var.public_subnet_ids)"),
    "Scaling bounds and desired capacity ownership":
        all(assigned(asg, key, "var." + key) for key in ("min_size", "desired_capacity", "max_size"))
        and assigned(asg, "ignore_changes", "[desired_capacity]"),
    "CPU target tracking controls ASG":
        assigned(scaling, "autoscaling_group_name", "aws_autoscaling_group.app.name")
        and assigned(scaling, "policy_type", '"TargetTrackingScaling"')
        and assigned(scaling, "predefined_metric_type", '"ASGAverageCPUUtilization"')
        and assigned(scaling, "target_value", "var.target_cpu_percent")
        and assigned(scaling, "disable_scale_in", "false"),
    "Strict application readiness": all(assigned(health, key, value) for key, value in {
        "enabled": "true", "path": "var.health_check_path", "protocol": '"HTTP"',
        "matcher": '"200"', "healthy_threshold": "2", "unhealthy_threshold": "3",
        "interval": "30", "timeout": "5",
    }.items()) and assigned(target, "port", "80"),
    "Healthy fleet required on creation": all(assigned(asg, key, value) for key, value in {
        "health_check_type": '"ELB"', "health_check_grace_period": "var.startup_seconds",
        "default_instance_warmup": "var.startup_seconds", "min_elb_capacity": "var.min_size",
        "target_group_arns": "[aws_lb_target_group.app.arn]", "wait_for_capacity_timeout": '"15m"',
    }.items()),
    "Rolling refresh with capacity protection and rollback":
        assigned(asg, "version", "aws_launch_template.app.latest_version")
        and all(assigned(refresh, key, value) for key, value in {
            "strategy": '"Rolling"', "min_healthy_percentage": "100", "max_healthy_percentage": "150",
            "instance_warmup": "var.startup_seconds", "auto_rollback": "true", "skip_matching": "true",
        }.items()),
    "CloudFront zero TTL policy": all(f"self.{ttl}_ttl == 0" in uncached
        for ttl in ("min", "default", "max")),
    "CloudFront viewer forwarding contract": all(value in forward for value in (
        'cookie_behavior == "all"', 'query_string_behavior == "all"',
        'header_behavior == "allExcept"', '== ["host"]',
    )),
    "Dynamic behavior uses ALB and both managed lookups":
        assigned(dynamic, "target_origin_id", '"application-alb-origin"')
        and assigned(dynamic, "cache_policy_id", "data.aws_cloudfront_cache_policy.dynamic.id")
        and assigned(dynamic, "origin_request_policy_id", "data.aws_cloudfront_origin_request_policy.dynamic.id"),
    "Only assets use optimized caching":
        bool(policy("cache", "assets", "Managed-CachingOptimized"))
        and assigned(assets, "path_pattern", '"/assets/*"')
        and assigned(assets, "target_origin_id", '"static-s3-origin"')
        and assigned(assets, "cache_policy_id", "data.aws_cloudfront_cache_policy.assets.id")
        and "origin_request_policy_id" not in assets,
    "HTTPS ALB listener": 'resource "aws_lb_listener" "https"' in main,
    "Private Auto Scaling subnets": "var.application_subnet_ids" in main,
    "IMDSv2 required": bool(re.search(r'http_tokens\s*=\s*"required"', main)),
    "Encrypted gp3 root volume": "encrypted" in main and '"gp3"' in main,
    "CloudFront HTTPS origin":
        assigned(vpc_origin, "origin_protocol_policy", '"https-only"')
        and 'items    = ["TLSv1.2"]' in vpc_origin,
    "Viewer HTTPS redirect": 'viewer_protocol_policy = "redirect-to-https"' in main,
    "S3 public access blocked": "block_public_acls" in main and "restrict_public_buckets" in main,
    "S3 OAC configured": "aws_cloudfront_origin_access_control" in main,
    "S3 bucket policy": "aws_s3_bucket_policy" in main,
    "CloudFront source ARN restriction": '"AWS:SourceArn"' in main,
    "Edge provider and CloudFront WAF scope":
        assigned(provider, "region", '"us-east-1"') and assigned(acl, "provider", "aws.edge")
        and assigned(acl, "scope", '"CLOUDFRONT"'),
    "WAF baseline or external ACL, never disabled":
        assigned(acl, "count", "var.web_acl_arn == null ? 1 : 0")
        and assigned(edge, "edge_web_acl_arn", "var.web_acl_arn == null ? aws_wafv2_web_acl.edge[0].arn : var.web_acl_arn")
        and assigned(distribution, "web_acl_id", "local.edge_web_acl_arn")
        and assigned(acl_input, "default", "null") and assigned(example, "web_acl_arn", "null"),
    "WAF managed groups enforce their native actions":
        all(assigned(edge, name, str(priority)) for name, priority in managed.items())
        and assigned(acl, "for_each", "local.managed_rule_groups")
        and assigned(acl, "priority", "rule.value")
        and 'managed_rule_group_statement{name=rule.keyvendor_name="AWS"}' in flat_acl
        and 'override_action{none{}}' in flat_acl and 'rule_action_override' not in acl,
    "WAF five-minute source IP blocking":
        'action{block{}}' in flat_acl and 'rate_based_statement{' in flat_acl
        and assigned(acl, "aggregate_key_type", '"IP"')
        and assigned(acl, "limit", "var.waf_requests_per_ip")
        and assigned(acl, "evaluation_window_sec", "300")
        and assigned(rate_input, "default", "2000") and assigned(example, "waf_requests_per_ip", "2000"),
    "ACL and rule metrics without raw request samples":
        flat_acl.count("cloudwatch_metrics_enabled=true") == 3
        and flat_acl.count("sampled_requests_enabled=false") == 3,
    "HTTPS listener denies by default":
        assigned(listener, "type", '"fixed-response"') and assigned(listener, "status_code", '"403"')
        and "target_group_arn" not in listener,
    "Only verified host and origin header may forward":
        len(re.findall(r'(?m)^resource "aws_lb_listener_rule"', app_sources)) == 1
        and assigned(rule, "listener_arn", "aws_lb_listener.https.arn")
        and 'condition{http_header{http_header_name=local.origin_header_namevalues=local.origin_header_values}}' in flat_rule
        and 'condition{host_header{values=[var.alb_origin_domain_name]}}' in flat_rule
        and assigned(rule, "type", '"forward"')
        and assigned(rule, "target_group_arn", "aws_lb_target_group.app.arn"),
    "Verification header confined to dynamic origin":
        len(origins) == 2
        and bool(alb_origin) and bool(static_origin)
        and distribution.count("custom_header {") == 1
        and assigned(alb_origin, "name", "local.origin_header_name")
        and assigned(alb_origin, "value", "var.origin_verification.active")
        and "custom_header {" not in static_origin
        and assigned(edge, "origin_header_values", "compact([var.origin_verification.active, var.origin_verification.overlap])"),
    "Origin verification required and sensitive":
        assigned(secret, "sensitive", "true") and assigned(secret, "nullable", "false")
        and not re.search(r'(?m)^\s*default\s*=', secret)
        and not re.search(r'(?m)^\s*origin_verification\s*=', example)
        and not re.search(r'origin_verification|origin_header_', outputs),
    "Distribution and ASG wait for verified forwarding":
        assigned(distribution, "depends_on", "[aws_route53_record.alb_origin, aws_lb_listener_rule.verified_origin, aws_autoscaling_group.app]")
        and assigned(asg, "depends_on", "[aws_lb_listener_rule.verified_origin, aws_iam_role_policy_attachment.app_ssm]"),
    "No public EC2 IP": "associate_public_ip_address = true" not in main,
    "EC2 IAM role created": 'resource "aws_iam_role" "app"' in iam,
    "EC2 instance profile created": 'resource "aws_iam_instance_profile" "app"' in iam,
    "SSM managed policy attached": "AmazonSSMManagedInstanceCore" in iam,
    "Launch template uses created profile": "aws_iam_instance_profile.app.name" in main,
    "Application role name exported": 'output "application_iam_role_name"' in outputs,
    "External profile input removed": 'variable "instance_profile_name"' not in variables,
    "CloudFront certificate region validation": "us-east-1" in variables,
}

for name, passed in checks.items():
    print(("PASS" if passed else "FAIL") + ": " + name)
    if not passed:
        errors.append(name)

if errors:
    print("\nAPPLICATION DELIVERY VALIDATION FAILED")
    sys.exit(1)

print("\nAPPLICATION DELIVERY VALIDATION PASSED")
