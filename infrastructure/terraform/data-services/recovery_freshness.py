"""Read metadata only. Do not log resource identifiers, event payloads or API responses."""
from datetime import datetime, timezone
import os


def paged(call, items, token, **parameters):
    while True:
        page = call(**parameters)
        yield from page.get(items, [])
        if not page.get(token):
            return
        parameters[token] = page[token]


def vault_point(client, env, now):
    points = paged(client.list_recovery_points_by_backup_vault, "RecoveryPoints", "NextToken",
                   BackupVaultName=env["VAULT"], ByResourceArn=env["DATABASE_ARN"],
                   ByBackupPlanId=env["PLAN_ID"], MaxResults=100)
    dates = []
    for point in points:
        if point.get("ResourceArn") != env["DATABASE_ARN"] or point.get("Status") not in ("COMPLETED", "AVAILABLE"):
            continue
        expiry = (point.get("CalculatedLifecycle") or {}).get("DeleteAt")
        created = point.get("CreationDate")
        if created and created <= now and (not expiry or expiry > now):
            dates.append(created)
    return max(dates, default=None)


def redis_point(client, env, now):
    snapshots = paged(client.describe_snapshots, "Snapshots", "Marker",
                      ReplicationGroupId=env["CACHE_ID"], SnapshotSource="system", ShowNodeGroupConfig=True)
    dates = []
    for snapshot in snapshots:
        if snapshot.get("SnapshotStatus") != "available" or snapshot.get("SnapshotSource") not in ("automated", "system"):
            continue
        if snapshot.get("ReplicationGroupId", env["CACHE_ID"]) != env["CACHE_ID"]:
            continue
        times = [node.get("SnapshotCreateTime") for node in snapshot.get("NodeSnapshots", [])]
        if times and all(t and t <= now for t in times):
            dates.append(min(times))
    return max(dates, default=None)


def pitr_point(client, env):
    result = client.describe_db_instances(DBInstanceIdentifier=env["DATABASE_ID"])
    for db in result["DBInstances"]:
        if db.get("DBInstanceArn") == env["DATABASE_ARN"]:
            return db.get("LatestRestorableTime")
    return None


def collect(client, env, now):
    checks = {
        "MySQLPITR": lambda: pitr_point(client("rds"), env),
        "VaultSnapshot": lambda: vault_point(client("backup"), env, now),
        "RedisSnapshot": lambda: redis_point(client("elasticache"), env, now),
    }
    metrics = []
    for source, check in checks.items():
        try:
            stamp = check()
            age = (now - stamp).total_seconds() if stamp else None
            limit = int(env["LIMIT_" + source])
            fresh = age is not None and 0 <= age <= limit
            print(source, "age_seconds", int(age) if age is not None else "unavailable")
        except Exception:
            # One failed API must not mask the other two signals.
            fresh = False
            print(source, "metadata check failed")
        metrics.append({"MetricName": "RecoveryPointFresh", "Unit": "Count",
                        "Dimensions": [{"Name": "Source", "Value": source}], "Value": int(fresh)})
    return metrics


def handler(event, context):
    import boto3
    from botocore.config import Config

    config = Config(connect_timeout=3, read_timeout=5, retries={"total_max_attempts": 2})

    def client(service):
        return boto3.client(service, config=config)

    metrics = collect(client, os.environ, datetime.now(timezone.utc))
    client("cloudwatch").put_metric_data(Namespace=os.environ["METRIC_NAMESPACE"], MetricData=metrics)
