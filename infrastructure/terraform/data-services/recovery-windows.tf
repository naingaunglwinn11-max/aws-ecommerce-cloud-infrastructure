locals {
  job_start_minutes      = 60
  job_completion_minutes = 180
  # Budget the entire start and completion windows, even at the latest start.
  job_budget_minutes = local.job_start_minutes + local.job_completion_minutes
  separation_minutes = 60
  clock_pattern      = "(?:[01][0-9]|2[0-3]):[0-5][0-9]"
  day_pattern        = "(?:mon|tue|wed|thu|fri|sat|sun)"
  days               = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
  job_clock          = try(regex("^cron[(]([0-9]|[1-5][0-9]) ([0-9]|1[0-9]|2[0-3]) [*] [*] [?] [*][)]$", var.backup_schedule), [])
  job_start          = try(tonumber(local.job_clock[1]) * 60 + tonumber(local.job_clock[0]), -1)
  recovery_windows = {
    mysql = var.rds_backup_window
    redis = var.redis_snapshot_window
  }
  maintenance_windows = {
    mysql = var.rds_maintenance_window
    redis = var.redis_maintenance_window
  }

  # Express each daily or weekly interval in minutes. A maintenance slot may
  # cross into the next day but cannot span multiple backup cycles.
  daily = {
    for key, value in local.recovery_windows : key => try([
      for clock in split("-", value) : tonumber(substr(clock, 0, 2)) * 60 + tonumber(substr(clock, 3, 2))
    ], [])
  }
  weekly = {
    for key, value in local.maintenance_windows : key => try([
      for clock in split("-", value) : index(local.days, substr(clock, 0, 3)) * 1440 + tonumber(substr(clock, 4, 2)) * 60 + tonumber(substr(clock, 7, 2))
    ], [])
  }
  windows = merge(
    { for key, w in local.daily : key => {
      start = try(w[0], 0), duration = try((w[1] - w[0] + 1440) % 1440, 0)
    } },
    { for key, w in local.weekly : "${key}_maintenance" => {
      start = try(w[0] % 1440, 0), duration = try((w[1] - w[0] + 10080) % 10080, 0)
    } },
    { vault = { start = local.job_start, duration = local.job_budget_minutes } }
  )

  # Redis snapshots and RDS jobs are independent. Test both directions on a
  # circular 24-hour clock to cover midnight and Sunday/Monday rollover.
  recovery_pairs = [
    ["mysql", "mysql_maintenance"], ["redis", "redis_maintenance"],
    ["vault", "mysql"], ["vault", "mysql_maintenance"]
  ]
  valid_recovery_windows = (
    local.job_start >= 0 && local.windows.redis.duration >= 60 &&
    alltrue([for value in values(local.recovery_windows) : can(regex("^${local.clock_pattern}-${local.clock_pattern}$", value))]) &&
    alltrue([for value in values(local.maintenance_windows) : can(regex("^${local.day_pattern}:${local.clock_pattern}-${local.day_pattern}:${local.clock_pattern}$", value))]) &&
    alltrue([for w in values(local.windows) : w.duration >= 30 && w.duration < 1440]) &&
    alltrue([for pair in local.recovery_pairs :
      (local.windows[pair[1]].start - local.windows[pair[0]].start + 1440) % 1440 >= local.windows[pair[0]].duration + local.separation_minutes &&
      (local.windows[pair[0]].start - local.windows[pair[1]].start + 1440) % 1440 >= local.windows[pair[1]].duration + local.separation_minutes
    ])
  )
}

variable "final_snapshot_generation" {
  description = "Advance in a separate reviewed update before reusing a database identifier after a previous final snapshot."
  type        = number
  default     = 1
  nullable    = false

  validation {
    condition     = var.final_snapshot_generation >= 1 && floor(var.final_snapshot_generation) == var.final_snapshot_generation
    error_message = "Use a positive whole generation number."
  }
}

# The built-in provider keeps this suffix stable across routine evaluations.
resource "terraform_data" "final_snapshot_generation" {
  triggers_replace = [var.project_name, var.environment, var.final_snapshot_generation]
}

output "final_snapshot_identifier" {
  value = aws_db_instance.mysql.final_snapshot_identifier
}
