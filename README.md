# ApplyBoard

Serverless **job-application tracker** on AWS: Cognito auth → API Gateway → Lambda microservices → DynamoDB (single-table + GSI) → Amplify-hosted React UI.

Track applications through a hiring pipeline (`SAVED → APPLIED → OA → PHONE → ONSITE → OFFER`) with priority and notes — built as hands-on practice for AWS Data Services / NoSQL interview prep.

## Architecture

```text
React (Amplify) ──JWT──► API Gateway (Cognito authorizer)
                              │
              ┌───────────────┼────────────────┐
              ▼               ▼                ▼
         create/list      get/update      updateStatus
           Lambda           Lambda          / delete
              │               │                │
              └───────────────┴────────────────┘
                              │
                     Amazon DynamoDB
              PK: cognito-username  SK: id
              GSI StatusByOwner: (owner, status)
```

| Layer | AWS services |
|---|---|
| Identity | Amazon Cognito User Pool + Hosted UI |
| API | Amazon API Gateway REST + usage plan |
| Compute | AWS Lambda (Node.js 18) + X-Ray + Embedded Metrics |
| Data | Amazon DynamoDB (on-demand, SSE, GSI) |
| Hosting | AWS Amplify Console |
| IaC | AWS SAM (`template.yaml`) |

## DynamoDB access patterns

| Intent | How |
|---|---|
| Create application | `PutItem` with owner PK + uuid SK |
| Get one application | `GetItem` on (owner, id) |
| List all for user | `Query` on table PK = owner |
| List by pipeline status | `Query` on **StatusByOwner** GSI |
| Advance / edit / delete | `UpdateItem` / `DeleteItem` with conditionals |

Statuses: `SAVED | APPLIED | OA | PHONE | ONSITE | OFFER | REJECTED | WITHDRAWN`  
Priorities: `P0 | P1 | P2`

## API

All routes require Cognito JWT (`Authorization` header).

| Method | Path | Lambda |
|---|---|---|
| POST | `/applications` | createApplication |
| GET | `/applications` | listApplications (`?status=APPLIED` optional) |
| GET | `/applications/{id}` | getApplication |
| PUT | `/applications/{id}` | updateApplication |
| POST | `/applications/{id}/status` | updateStatus `{ "status": "PHONE" }` |
| DELETE | `/applications/{id}` | deleteApplication |

## Deploy

Prereqs: AWS CLI, [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), Node 18+.

```bash
# Build Lambda deps
sam build

# Deploy (Amplify needs a public GitHub repo URL + OAuth token)
sam deploy --guided \
  --parameter-overrides \
    Repository=https://github.com/gitika123/ApplyBoard \
    Branch=main \
    CognitoDomainName=applyboard-<your-unique-suffix>
```

Copy stack outputs into `www/src/config.js`, then:

```bash
cd www && npm install && npm start
```

Open http://localhost:8080 and log in via Cognito.

## Interview talking points

1. Why single-table design with owner PK + application SK.
2. Why a GSI on `(owner, status)` beats a scan/filter for pipeline boards.
3. Cognito JWT → API Gateway authorizer → Lambda trust boundary.
4. Conditional writes (`attribute_exists` / `attribute_not_exists`) for safe updates.
5. On-demand billing + SSE for a spare demo that still looks production-shaped.

## Resume bullets

- Built ApplyBoard, a Cognito-authenticated serverless app tracker on API Gateway, Lambda, and DynamoDB with a StatusByOwner GSI for pipeline-filtered queries without table scans.
- Modeled job applications as owner-partitioned items (company, role, status, priority) and exposed CRUD + status-transition REST APIs as separate Lambda handlers with X-Ray tracing and embedded metrics.
- Deployed the stack with AWS SAM (on-demand DynamoDB, SSE, usage-plan throttles) and a React UI on Amplify so authenticated users can create, filter, advance, and delete applications end-to-end.

## License

MIT © Gitika Rath
