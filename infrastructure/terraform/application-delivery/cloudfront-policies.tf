# Keep personalized storefront responses out of the CloudFront cache.
data "aws_cloudfront_cache_policy" "dynamic" {
  name = "Managed-CachingDisabled"

  lifecycle {
    postcondition {
      condition     = self.min_ttl == 0 && self.default_ttl == 0 && self.max_ttl == 0
      error_message = "The storefront cache policy must have zero minimum, default and maximum TTLs."
    }
  }
}

# Preserve viewer cookies and query strings. Use the ALB origin hostname for Host.
data "aws_cloudfront_origin_request_policy" "dynamic" {
  name = "Managed-AllViewerExceptHostHeader"

  lifecycle {
    postcondition {
      condition = (
        self.cookies_config[0].cookie_behavior == "all" &&
        self.query_strings_config[0].query_string_behavior == "all" &&
        self.headers_config[0].header_behavior == "allExcept" &&
        [for header in self.headers_config[0].headers[0].items : lower(header)] == ["host"]
      )
      error_message = "The storefront must forward cookies, query strings and viewer headers except Host."
    }
  }
}

# Only public, versioned assets belong under /assets/*.
data "aws_cloudfront_cache_policy" "assets" {
  name = "Managed-CachingOptimized"
}
