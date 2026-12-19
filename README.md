<p align="center">
  <img width="20%" src="./frontend/public/favicon/icon-192.png" alt="Emma Test Studio" />
  <h1 align="center">Emma Test Studio</h1>
</p>

Emma Test Studio is an open source, self-hosted test case management system. We use it internally to keep test cases and manual and automated test results in one place, as evidence for SOC 2 audits. It is licensed under GPLv3.

## Getting Started

Clone your Emma Test Studio repository and start the containers.

Compose needs `SECRET_KEY` for every command, even for the `postgres` service alone, so create a root `.env` first.

```bash
cd emma-test-studio
echo "SECRET_KEY=$(openssl rand -hex 32)" > .env
docker compose up --build
```

You can access the app at `http://localhost:8000`

## Database

Emma Test Studio uses Postgres 16, run as the `postgres` service in `docker-compose.yaml`. It uses two database roles:

- `emts_owner` owns the schema. The app container runs migrations as this role at start, using `DATABASE_OWNER_URL`.
- `emts_app` is what the server connects as, using `DATABASE_URL`. It can read and write data but cannot change the schema.

On first start, `backend/database/init-roles.sh` creates both roles and the `emts` and `emts_test` databases. The compose file has development passwords. Before real use, set `POSTGRES_PASSWORD`, `EMTS_DB_OWNER_PASSWORD` and `EMTS_DB_APP_PASSWORD` (for example in a `.env` file next to `docker-compose.yaml`). To use your own Postgres server, run `init-roles.sh` once as a superuser with those variables and `POSTGRES_DB` set, then point both URLs at it.

For local development without the app container:

Compose needs `SECRET_KEY` even to start only the postgres service, so create the root `.env` first (skip if you already did).

```bash
echo "SECRET_KEY=$(openssl rand -hex 32)" > .env
docker compose up -d postgres
cp backend/.env.example backend/.env   # then set SECRET_KEY
cd backend && npm run migrate
```

`SECRET_KEY` is required in production: at least 32 characters, generate one with `openssl rand -hex 32`. The server refuses to start without it, and `docker compose` refuses too.

Upgrade note: the email lower-casing migration (`backend/migrations/20261220000100-lowercase-user-emails.js`) fails, and the app won't start, if two existing accounts differ only by letter case or spaces. Merge or rename them first.

`TRUST_PROXY` is the number of reverse proxies in front of the app (default 0, none). Set it to 1 behind one proxy so the sign-in limit and the failed sign-in log see the real client address; with 0 behind a proxy, every client shares one limit.

## Features

### Project-Based

Manage test cases and test runs on a project-by-project basis. Our dashboard provides an at-a-glance view of the types of test cases and their progress for each project. This allows you to monitor project status in real-time and manage efficiently.

![Project-Based](./frontend/public/top/light/project.png)

<hr />

### Test case management

Create folders within projects and define test cases with ease using our modern and intuitive UI. Attaching files enables detailed explanations of test cases, making it easy to share information across the entire team.

![Test Case Management](./frontend/public/top/light/case.png)

<hr />

### Test run management

Defined test cases can be reused multiple times in test runs, enabling efficient test cycles. Additionally, you can visually monitor the status of test runs and projects.

![Test Run Management](./frontend/public/top/light/run.png)

<hr />

### Project member management

Support team development by adding or removing members from projects. You can assign roles and set permissions for each member in detail. We provide three main roles: 'Manager' who manages the entire project, 'Developer' who designs the tests, and 'Reporter' who executes the tests.

![Member Management](./frontend/public/top/light/member.png)

## Supported Languages

Emma Test Studio currently supports the following languages:

- German (de)
- English (en)
- Portuguese (pt-BR)
- Chinese (zh-CN)
- Japanese (ja)

## Credit

Emma Test Studio is a modified fork of [UnitTCMS](https://github.com/kimatata/unittcms) by its original authors. See [NOTICE](./NOTICE).

## License

GNU General Public License v3. See [LICENSE](./LICENSE).
