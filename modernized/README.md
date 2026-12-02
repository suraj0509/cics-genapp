# GenApp modernization

Modernized implementation of the IBM CICS GenApp insurance application, derived from the authoritative analysis in `../docs/TECHNICAL_ANALYSIS.md` and the editable screens recorded in `../docs/FIGMA_DESIGN.md`.

## Architecture

- **Backend:** Java 21, Spring Boot 3, Maven, Spring Web, Spring Data JPA, Bean Validation, H2.
- **Frontend:** React 18, TypeScript, Vite.
- **Deployment:** Docker images published to Artifact Registry and deployed as two Cloud Run services (`genapp-backend`, `genapp-frontend`) in `us-central1`.
- **Verification:** backend JUnit/API contract tests, frontend unit tests, non-UI functional tests, browser tests, and exactly 20 analysis-derived post-deployment Playwright scripts.

The backend preserves the legacy COMMAREA business contract through HTTP status codes plus error bodies containing legacy return codes (`01`, `02`, `70`, `90`, `98`, `99`). Customer and policy identity allocation starts at `1000001` after the explicit Db2 seed rows. Policy updates for motor, endowment, and house use the legacy `lastChanged` optimistic-concurrency rule. Commercial update remains unsupported because base SSP4 has no commercial update branch. Deletes are idempotent under the documented intended legacy rule.

## API summary

```text
GET    /api/health
POST   /api/admin/setup
GET    /api/customers/{customerNumber}
POST   /api/customers
PUT    /api/customers/{customerNumber}
GET    /api/policies/{policyType}/{customerNumber}/{policyNumber}
POST   /api/policies/{policyType}
PUT    /api/policies/{policyType}/{customerNumber}/{policyNumber}
DELETE /api/policies/{policyType}/{customerNumber}/{policyNumber}
GET    /api/policies/commercial/search?customerNumber=|policyNumber=|postcode=
```

`policyType` is `motor`, `endowment`, `house`, or `commercial`.

## Local development

Backend:

```bash
cd modernized/backend
mvn test
mvn package
java -jar target/genapp-backend-1.0.0.jar
```

Frontend:

```bash
cd modernized/frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://localhost:8080`.

## Verification commands

```bash
# Backend JUnit and API contract tests
cd modernized/backend && mvn verify

# Frontend quality checks
cd modernized/frontend
npm run lint
npm run typecheck
npm test
npm run build

# Non-UI functional suite (requires backend; frontend URL optional)
cd /path/to/repo
BACKEND_URL=http://localhost:8080 FRONTEND_URL=http://localhost:5173 \
  node modernized/scripts/functional-test.mjs

# Local browser suite (build the backend jar first)
cd modernized/frontend
npm run test:e2e

# Validate the 20 postdeployment scripts against any running frontend
PLAYWRIGHT_BASE_URL=http://localhost:5173 \
  npx playwright test --config=playwright.postdeployment.config.ts
```

## GitHub Actions deployment

`CI` runs on pull requests and pushes to `main`: backend tests, frontend lint/typecheck/unit tests/build, and Docker build validation.

`CD` starts only after a successful main-branch CI push workflow (or manual dispatch on `main`). It authenticates with the repository secret `GCP_PROJECT_KEY`, extracts `project_id` from that JSON inside the workflow, creates/uses Artifact Registry repository `genapp`, publishes both images, deploys Cloud Run, and runs the 20 postdeployment Playwright scripts against the deployed frontend URL. The workflow summary and uploaded artifacts publish total/passed/failed/skipped counts, pass percentage, the HTML report, screenshots, traces, and videos. The verification job fails below the 90% threshold or if the script count is not 20.

## Known modernization boundaries

- H2 is embedded and reset on backend restart; it is suitable for the requested zero-ops Cloud Run demonstration but is not a durable production database.
- VSAM dual-write paths, named counters, temporary-storage queues, WSIM load tooling, security-extension programs, web-services/SOA programs, and claims transactions are documented in the analysis but are not part of the base 3270 user journeys.
- Two legacy defects are intentionally not reproduced: cursor-close overwrite of RC `01`/`02`, and nonzero-SQLCODE misclassification of delete-not-found. The intended business contract is implemented instead.
