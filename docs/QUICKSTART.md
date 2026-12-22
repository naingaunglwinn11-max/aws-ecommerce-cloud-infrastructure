# Quick start — offline only

Prerequisites: Git, Python 3.11+ and Node.js 22+. Terraform 1.9+ is required for infrastructure validation. No AWS credentials are needed.

```bash
git clone https://github.com/naingaunglwinn11-max/aws-ecommerce-cloud-infrastructure.git
cd aws-ecommerce-cloud-infrastructure
python3 scripts/check_portfolio.py
python3 -m unittest discover -s tests -v
python3 scripts/validate_iac_foundation.py
python3 scripts/validate_application_delivery.py
python3 scripts/validate_data_services.py
```

Start the synthetic simulator from the repository root (choose a free port):

```bash
python3 -m http.server 8768 --bind 127.0.0.1 --directory simulator
```

Open http://127.0.0.1:8768/ and select a scenario. Stop with Ctrl+C. For Terraform syntax checks, see [CI scope](CI.md). Provider installation requires network access. Do not execute `terraform apply`; deployment is not authorized by this portfolio.
