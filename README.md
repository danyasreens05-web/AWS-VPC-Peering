# EWB-VPC-Peering

An educational AWS and React project for deploying and validating private connectivity between two VPCs using VPC peering. The repository combines Terraform infrastructure, AWS automation scripts, and a local browser dashboard for deployment tracking, evidence collection, security checks, and reporting.

## Live demo

TODO: Add the live demo URL.

## Table of contents

- [About](#about)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Usage](#usage)
- [Project structure](#project-structure)
- [Future improvements](#future-improvements)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

## About

The project demonstrates private communication across two isolated VPC networks in AWS:

- VPC A uses `10.10.0.0/16` and hosts a public bastion plus a private App-A instance.
- VPC B uses `10.20.0.0/16` and hosts only a private App-B instance.
- VPC peering connects the two VPCs.
- Route tables in both VPCs provide the paths in and out of the peer connection.
- Security groups allow only the required SSH and ICMP traffic.
- A bastion host provides SSH access to both private instances with SSH ProxyJump.

The infrastructure is created in two phases: first the base VPC resources, then the peering connection and peer routes. Automation scripts check prerequisites, deploy, validate, test, collect inventory, demonstrate a controlled failure, and clean up resources.

The React dashboard presents the planned topology, imports Terraform or AWS inventory JSON, runs offline connectivity simulations, tracks deployment progress, stores evidence in the browser, validates security settings, and creates a Markdown or printable PDF report.

## Features

- Two-VPC AWS topology with VPC peering in `ap-south-1`
- Public bastion and private EC2 application instances
- Terraform-managed VPCs, subnets, route tables, security groups, and EC2 resources
- Automation for deployment, network validation, connectivity tests, evidence collection, controlled failure, and cleanup
- React dashboard with architecture, inventory, route table, security group, deployment, testing, troubleshooting, documentation, cleanup, and settings pages
- Terraform state, Terraform output, AWS SDK response, and inventory JSON import
- Browser storage for dashboard settings, progress, tests, activities, screenshots, and audit data
- CSV inventory exports and Markdown or printable PDF reports
- Offline demo state and reversible security misconfiguration simulations

## Tech stack

| Area | Technology |
|---|---|
| Dashboard | React 18, TypeScript |
| Build and development | Vite 7 |
| Routing | React Router 7 |
| Styling | Tailwind CSS 3, PostCSS |
| UI | Radix UI, Lucide React |
| Browser storage | localStorage, IndexedDB through `idb-keyval` |
| Notifications | Sonner |
| Testing | Vitest |
| Linting | ESLint 9 |
| Infrastructure | Terraform |
| Cloud | AWS CLI, AWS EC2 and VPC |
| Automation | Bash |
| Documentation diagrams | Mermaid and SVG |

## Screenshots

TODO: Add screenshots in the `screenshots/` folder and replace these paths.

![Project overview](screenshots/project-overview.png)

![Architecture](screenshots/architecture.png)

![Inventory](screenshots/inventory.png)

## Getting started

### Prerequisites

For the dashboard:

- Node.js TODO: Add the supported Node.js version.
- npm

For AWS infrastructure:

- AWS CLI configured with credentials and the `ap-south-1` region
- Terraform `>= 1.5`
- `jq`
- SSH
- An EC2 key pair named `ewb-lab` in `ap-south-1`
- A private key at `~/.ssh/ewb-lab.pem`

The dashboard defaults to AWS profile `default` and has no required environment variables.

### Installation

Install dashboard dependencies:

```bash
npm install
```

Prepare the Terraform variables:

```bash
cp infrastructure/terraform/terraform.tfvars.example infrastructure/terraform/terraform.tfvars
```

Edit `infrastructure/terraform/terraform.tfvars` and set:

- `student_name`
- `my_public_ip_cidr`

Do not commit `terraform.tfvars`.

### Run the dashboard

```bash
npm run dev
```

The Vite configuration serves the app on port `5173`.

### Run checks

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

### Preview the production build

```bash
npm run preview
```

### Deploy the AWS infrastructure

Run the automation scripts from `infrastructure/scripts/`:

```bash
cd infrastructure/scripts
./check-prerequisites.sh
./deploy-base.sh
./test-connectivity.sh baseline
./enable-peering.sh
./validate-network.sh
./test-connectivity.sh all
./collect-inventory.sh
```

Use `./controlled-failure.sh remove` for the optional controlled failure and `./controlled-failure.sh restore` to restore the App-B ICMP rule.

Clean up the AWS resources:

```bash
cd infrastructure/scripts
./cleanup.sh
```

## Usage

### Dashboard

1. Start the dashboard with `npm run dev`.
2. Open `/` to see the project overview.
3. Use **Load Sample terraform.tfstate (Peering Active)** to load demo data.
4. Import Terraform or AWS JSON from the Inventory page.
5. Review architecture, route tables, security groups, deployment steps, tests, and troubleshooting information.
6. Complete the documentation form and export a report.
7. Use **Reset / Clear State** to remove stored dashboard data.

The dashboard is local-only and does not execute Terraform or AWS CLI commands or receive cloud credentials. For live data, run the scripts or AWS tooling locally, then import the generated or sanitized JSON in the Inventory page.

### Infrastructure

Follow this workflow:

1. Verify AWS CLI authentication, Terraform, SSH, the EC2 key pair, and Terraform variables.
2. Deploy the base infrastructure with peering disabled.
3. Run the baseline connectivity test. App-A should not reach App-B yet.
4. Enable peering and create routes in both VPCs.
5. Validate routes and security groups.
6. Test forward ping, reverse ping, SSH access, and isolation behavior.
7. Collect inventory under `evidence/inventory/`.
8. Clean up resources after evidence is complete.

Detailed instructions are available in [infrastructure/scripts/README.md](infrastructure/scripts/README.md) and [docs/](docs/).

## Project structure

```text
AWS-VPC-Peering/
├── README.md
├── LICENSE
├── package.json
├── package-lock.json
├── index.html
├── vite.config.ts
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── eslint.config.js
├── postcss.config.js
├── tailwind.config.js
├── diagrams/
│   ├── architecture.mmd
│   └── architecture.svg
├── docs/
│   ├── architecture.md
│   ├── cleanup-guide.md
│   ├── deployment-guide.md
│   ├── networking-explanation.md
│   ├── security-analysis.md
│   ├── testing-guide.md
│   └── troubleshooting.md
├── evidence/
│   ├── inventory/
│   ├── screenshots/
│   └── terminal-logs/
├── infrastructure/
│   ├── scripts/
│   │   ├── README.md
│   │   ├── check-prerequisites.sh
│   │   ├── cleanup.sh
│   │   ├── collect-inventory.sh
│   │   ├── controlled-failure.sh
│   │   ├── deploy-base.sh
│   │   ├── enable-peering.sh
│   │   ├── lib.sh
│   │   ├── lint.sh
│   │   ├── test-connectivity.sh
│   │   └── validate-network.sh
│   └── terraform/
│       ├── ec2.tf
│       ├── internet-gateway.tf
│       ├── locals.tf
│       ├── outputs.tf
│       ├── peering.tf
│       ├── providers.tf
│       ├── route-tables.tf
│       ├── security-groups.tf
│       ├── subnets.tf
│       ├── terraform.tfvars.example
│       ├── variables.tf
│       ├── vpc.tf
│       └── versions.tf
├── public/
│   └── vpc-peering.svg
├── reports/
│   └── .gitkeep
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    ├── components/
    ├── config/
    ├── dev/
    ├── hooks/
    ├── layouts/
    ├── pages/
    ├── services/
    ├── types/
    └── utils/
```

## Future improvements

- [ ] TODO: Add a live demo deployment URL
- [ ] TODO: Confirm and document the supported Node.js version
- [ ] TODO: Add real screenshots under `screenshots/`
- [ ] TODO: Add project-specific roadmap items based on the next learning objectives

## Contributing

Contributions should preserve the two-phase AWS deployment and the local-only behavior of the dashboard.

1. Fork the repository.
2. Create a focused branch.
3. Make small, reviewable changes.
4. Run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build`.
5. Open a pull request with the changed files and validation results.

For infrastructure changes, also run the relevant Bash or Terraform validation scripts and document AWS resources or costs that will be created.

## License

This project is licensed under the [MIT License](LICENSE).

## Author

**danyasreens05-web** — [GitHub profile](https://github.com/danyasreens05-web)
