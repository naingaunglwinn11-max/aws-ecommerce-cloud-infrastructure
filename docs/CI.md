# Automated engineering validation

The [GitHub Actions workflow](../.github/workflows/engineering-validation.yml) uses read-only repository permissions and runs on pushes to main, pull requests and manual dispatch. No AWS credentials, state backend, plan or apply are used.

- Terraform formatting, locked provider initialization (`-backend=false -lockfile=readonly`) and validation across three roots.
- Three original P14 static validators check selected network, application and data security properties. They are targeted source checks, not a comprehensive vulnerability or effective IAM audit.
- Independent Python tests exercise the included synthetic release and SQLite checkout contracts.
- Thirteen deterministic Node suites, relative Markdown links and basic tracked-file/credential patterns. Historical Markdown is excluded from link validation; binary content is not searched for secrets.

GitHub-hosted CI must actually pass before a green badge or versioned release is claimed. Provider download and workflow execution need Internet access. Prior private P14 evidence is documented separately in [validation](VALIDATION.md); this workflow does not reproduce the entire private handover. Production remains on HOLD.
