# Sales CRM Platform

Cloud-ready CRM for sales teams with:

- Role-based authentication for sales reps and managers
- Lead, contact, deal, activity, and reminder management
- Analytics dashboard with KPI cards and pipeline charts
- Email reminder processing through AWS SES or local console mode
- Dockerized microservices prepared for ECS/Fargate and CloudWatch

## Architecture

- `apps/auth-service`: user auth, JWT, role management
- `apps/crm-service`: leads, contacts, deals, activities, reminders, dashboard KPIs
- `apps/notification-service`: reminder processing and email delivery
- `apps/web`: React dashboard built with Vite and Recharts
- `infra/db/init.sql`: PostgreSQL schema
- `infra/ecs`: ECS/Fargate task definition templates
- `infra/cloudwatch/dashboard.json`: sample CloudWatch dashboard

## Local setup

1. Copy `.env.example` to `.env`
2. Run `npm install`
3. Run `docker compose up --build`
4. Open `http://localhost:5173`

You can register the first manager or sales rep directly from the login screen.

## Service endpoints

- Auth: `http://localhost:4001`
- CRM: `http://localhost:4002`
- Notifications: `http://localhost:4003`
- Web: `http://localhost:5173`

## AWS notes

- Deploy each service as a separate ECS service on AWS Fargate
- Point `DATABASE_URL` at an Amazon RDS PostgreSQL instance
- Set `EMAIL_MODE=ses` and configure IAM permissions for SES
- Use the provided task definition templates to enable `awslogs`
- Import `infra/cloudwatch/dashboard.json` into CloudWatch dashboards

