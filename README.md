# Specification Document
## Team 2c
### Project Abstract
ForkLore is a collaborative branching-story writing application. Writers can create stories,
organize them with tags, build chapters and branching choices, and invite collaborators. Signed-in
users land on **My stories**; **Discover** lists public, published stories and supports search and
tag filters. Opening a story from My stories shows its chapter editor and graph. Clicking a story
in Discover opens the reader, where readers follow branching choices and can save a bookmark.

This README covers the current application, local development, tests, and deployment. 

### Style and Conventions
Coding standards are in [STYLE.md](STYLE.md).

### Customer

Writters, authors and anyone who wants to collaborate with others to produce literature. Readers are also customers who can read the stories written on this application.


## Technology Stack

![alt text](<Final Tech Stack.png>)

### Some additional notes:

*Backend API:* The first tunnel forwards HTTPS requests to port 8080 on our CS VM, where our Spring Boot backend API is running. The frontend sends REST API requests along with JWTs for user authentication and authorization. The backend processes these requests and returns JSON responses.

*Collaboration Server:* The second tunnel forwards WebSocket connections to port 1234 on our CS VM, where our collaboration server is running. The frontend uses Yjs and Hocuspocus to establish real-time collaborative editing sessions. JWTs are used to authenticate users connecting to the collaboration server. The server synchronizes document updates between connected clients through WebSockets.

Note: 2 cloudflare tunnels are used to separate backend REST API traffic from collaboration WebSocket traffic, which need to go to different ports on the VM

### Backend

Our backend is all dockerized. We have 3 different containers, 1 for the collaboration server, 1 for the backend, and 1 for the database. 

The collaboration server uses Node.js 22, Hocuspocus, and Yjs. Hocuspocus manages WebSocket connections and coordinates real-time synchronization, while Yjs maintains the shared document state. The collaboration server also communicates with our Spring Boot backend through internal HTTP requests over the Docker network to verify user permissions and access.
Our main backend API uses Java 21, Spring Boot, Spring Security, JWT, and JPA/Hibernate. It handles application logic, REST API requests, and user authentication and authorization.

The backend communicates with our MySQL database through JDBC. We use JPA/Hibernate to manage database operations, translating application-level queries into SQL queries and processing the returned results. We also use an H2 in-memory database for testing.

Note: Both Spring Boot and Hocuspocus because Spring Boot hands application logical, database operations, user authentication, and authorization whereas Hocuspocus handles real-time collaborative editing and synchronization. Yjs manages the document state and merges concurrent edits

### CI/CD and Deployment

For the CI/CD & Delivery, developers will push to the repository and merge in their code. We use the GitLab CI to lint, test, and build the backend and frontend. The frontend is automatically deployed through the gitlab pages while we have to manually deploy the backend (because of permissions with the CS VMs).


## Environments
 
The backend and database run on our team's CS VM (`cs506x2c.cs.wisc.edu`) in Docker. The frontend runs locally. You can also run the backend locally, against either the shared VM database or your own local database.
 
| Mode | When to use it | How |
|---|---|---|
| Local backend + shared VM database | Default for development | Open the DB tunnel, then `docker compose up --build` |
| Local backend + local database | Offline work, or experiments that shouldn't touch shared data | `docker compose -f compose.yaml -f compose.local.yaml up --build` |
| VM backend | Shared demo / integration testing, when manually deployed | A maintainer must update it separately from CI (see [Manual deployment to the CS VM](#manual-deployment-to-the-cs-vm)); reach it through an SSH tunnel |


## Database

MySQL 8.4 runs in Docker on the CS team VM. The Spring Boot backend connects to it with Hibernate
(JPA), which creates or updates tables from entities (`spring.jpa.hibernate.ddl-auto=update`).
[`database/schema.sql`](database/schema.sql) defines the same ten tables for local MySQL setup
and CI, and inserts the five built-in tags. [`database/seed.sql`](database/seed.sql) adds demo
users, stories, chapters, choices, and story tags.

### Prerequisites

- Campus VPN connected (required for SSH to the VM)
- Docker and Docker Compose
- Your CS login, and access to the team VM (`<your-cs-login>@cs506x2c.cs.wisc.edu`)
- The database password and collaboration secret

### One-time setup

1. Copy the example env file and fill it in:

```
   cp .env.example .env
```

   | Variable | Value |
   |---|---|
   |`MYSQL_ROOT_PASSWORD` | shared root password |
   | `MYSQL_DATABASE` | `forklore` |
   | `MYSQL_USER` | shared user for db|
   | `MYSQL_PASSWORD` | the shared app-user password (from the team lead) |
   | `JWT_SECRET` | Base64-encoded random secret with at least 32 bytes |
   | `COLLAB_SECRET` | Base64-encoded random secret with at least 32 bytes |

Generate a signing secret with `openssl rand -base64 32` and put its output in `.env` as
`JWT_SECRET`. Do not commit or share the secret. The backend uses it to sign HS256 access tokens; changing it invalidates tokens signed with the previous value. Tokens expire after 15 minutes by default. `JWT_ISSUER` and `JWT_EXPIRATION` can optionally override the defaults (`forklore` and `PT15M`).

Do the same thing for `COLLAB_SECRET`. This is what allows the Spring Boot backend and Hocuspocus collaboration server to trust each other.


After login, send the returned token on protected API requests using
`Authorization: Bearer <accessToken>`. Registration (`POST /api/users`), login
(`POST /api/auth/login`), API documentation, and `/actuator/health` are public. Other API
endpoints require a valid token, except `/internal/collab/**`, which is limited to the
collaboration service by the shared `X-Internal-Secret` header. The collaboration access-check API
still requires a bearer token. Authentication is stateless: the backend does not create a login
session.

### Every time you work on the project

1. Connect to the campus VPN.
2. Open the SSH tunnel and **leave that terminal open**:

```
   ssh -L 53306:localhost:53306 <your-cs-login>@cs506x2c.cs.wisc.edu
```

   On Linux, use `-L 0.0.0.0:53306:localhost:53306` instead, so the backend
   container can reach the tunnel.

3. In another terminal, start the app:

```
   docker compose up --build
```

The backend is at http://localhost:8080.

### Check the connection

If you want to confirm your connection:

1. Via the Backend Health Endpoint:
Visit http://localhost:8080/actuator/health in your browser or run 

``` 
curl http://localhost:8080/actuator/health
```

Look for "db": {"status": "UP"} in the JSON response payload.

2. Via MySQL CLI
(You have to have the mysql command-line client installed on your computer)
With the tunnel open , query remote tables 

```
mysql -h 127.0.0.1 -P 53306 -u forklore -p forklore -e "show tables;"

```

### Running a local database instead (optional)

To work offline, or to experiment without affecting the shared data, use a
local MySQL container. No tunnel is needed:

```
docker compose -f compose.yaml -f compose.local.yaml up --build
```

This starts the local database, backend, and collaboration server. Local data lives in the
`db_data` Docker volume. To reset it:

```
docker compose -f compose.yaml -f compose.local.yaml down -v
```

Here `-v` only deletes your local volume. Don't use it against the VM.

If you change `MYSQL_USER` / `MYSQL_PASSWORD` in `.env`, set `DB_USER` / `DB_PASSWORD` (and
`DB_URL` if needed) when running Spring Boot directly on your host. Also set `JWT_SECRET` and
`COLLAB_SECRET` from `.env` in that process environment. To start only the local database for
that setup, run `docker compose -f compose.yaml -f compose.local.yaml up -d db`.
Stop the local stack with `docker compose -f compose.yaml -f compose.local.yaml down`; add `-v` to
also delete its data volume.

From the repository root, `cd backend && ./gradlew test` runs the backend tests against in-memory
H2 (`backend/src/test/resources/application.properties`), so MySQL is not required for that test
run.

## Manual deployment to the CS VM
 
The backend and database run together from `compose.vm.yaml` in `~/private/forklore` on the VM, under the Docker Compose project name `forklore`. A user-space `cloudflared` Quick Tunnel provides public HTTPS to the backend's loopback-only port. The VM builds the backend image from the repo (`./backend`), so nothing is built or copied from a laptop. Backend deployments are not automatic: the GitLab pipeline does not connect to the VM or update it. A maintainer must log in to the VM and run the manual deployment steps below after changes are ready.
 
| Service | Container | VM port |
|---|---|---|
| Spring Boot backend | `forklore-backend` | `127.0.0.1:8080` (proxied by `cloudflared`) |
| MySQL 8.4 | `forklore-db` | `127.0.0.1:53306` (maps to 3306 in the container) |
| Hocuspocus collaboration server | `forklore-collab` | `127.0.0.1:1234` (WebSocket; not publicly proxied) |

### Public endpoint and CORS configuration

The VM's `.env` must define `CORS_ALLOWED_ORIGINS` as the exact GitLab Pages origin (scheme and
hostname only, without a project path). Spring Boot uses it for browser API requests. For example:

```
CORS_ALLOWED_ORIGINS=https://project-2c-be2918.pages.doit.wisc.edu
```

Start the API tunnel on the VM with `~/bin/cloudflared tunnel --url http://localhost:8080` and use the
`https://<generated-name>.trycloudflare.com` address it prints as the GitLab project CI/CD
variable `VITE_API_BASE_URL`. This URL is public configuration, not a secret. The frontend build
fails if it is missing or does not use HTTPS. The tunnel URL must be kept current in GitLab and
the VM's backend `.env` CORS list whenever the Quick Tunnel is restarted.

Similarly, start a second API tunnel for the collab port: `nohup ~/bin/cloudflared tunnel --no-autoupdate --url http://localhost:1234 > ~/cloudflared-new2.log 2>&1 &` and use the generated hostname with `wss://` instead of `https://` to set the GitLab project CI/CD variable `VITE_COLLAB_URL`. That is, set the value to be `wss://<generated-name>.trycloudflare.com`

This is because the collaboration server is separate from the API. `compose.vm.yaml` binds its port to
`127.0.0.1:1234`; it is not exposed by the API tunnel. A deployed frontend needs `VITE_COLLAB_URL`
set to a browser-reachable `wss://` endpoint for live editing. Configure a secure WebSocket
reverse proxy or tunnel for the collaboration service before setting that variable; do not expose
port 1234 directly. The frontend defaults to `ws://localhost:1234`, which is suitable only when
the browser and collaboration server are on the same development machine.

Cloudflare Quick Tunnels do not require inbound VM ports, but their generated hostname is
temporary and may change when the tunnel process restarts. `nohup` keeps the process detached
from an SSH session, but does not make the Quick Tunnel survive a VM reboot or provide a stable
hostname. For a stable deployment, replace it with a named Cloudflare Tunnel. MySQL, the backend, and the collaboration server are bound to loopback; do not expose their ports
directly.
 
### Manual deployment

Pipelines run lint, tests, and builds, but a successful pipeline does not deploy the application. Merging to `main` does not update the VM. The person deploying needs working interactive SSH access to the VM and permission to update the project there. CI SSH-key variables are not used.
 
```
ssh <your-cs-login>@cs506x2c.cs.wisc.edu
cd ~/private/forklore
# Set CORS_ALLOWED_ORIGINS to the GitLab Pages origin in the VM's .env.
git pull --ff-only origin main
docker compose -f compose.vm.yaml -p forklore up --build -d
curl -f http://localhost:8080/actuator/health
docker logs --tail=100 forklore-backend
```

Start the Quick Tunnel on the VM and copy its generated hostname to the GitLab
`VITE_API_BASE_URL` variable. Verify the public endpoint with:

```
curl -f https://<generated-name>.trycloudflare.com/actuator/health
```

The VM clone uses a read-only GitLab deploy key to fetch the repository (Settings → Repository → Deploy keys); this is separate from SSH authentication to log in to the VM. The VM's `.env` is not in Git; if it's lost, recreate it from `.env.example` with the real passwords.
 
### Reaching the deployed backend

The public API is available at the current `VITE_API_BASE_URL` tunnel hostname. The VM backend
can also be reached through an SSH tunnel for development. Use local port `8081` so it doesn't
clash with a local backend on `8080`:
 
```
ssh -L 8081:localhost:8080 <your-cs-login>@cs506x2c.cs.wisc.edu
curl http://localhost:8081/actuator/health
```
 
You can open both tunnels in one command:
 
```
ssh -L 53306:localhost:53306 -L 8081:localhost:8080 <your-cs-login>@cs506x2c.cs.wisc.edu
```

### Maintainers: how the VM database is run

- Location on the VM: `~/private/forklore`
- Start/update: `docker compose -f compose.vm.yaml -p forklore up -d`
- Host port: `53306` (maps to MySQL's 3306 inside the container)
- **Never run `docker compose down -v`** on the VM; it can delete the database volume. Plain `docker compose -f compose.vm.yaml -p forklore down` is safe.
- Database data lives in a Docker volume, not in the repo. Back it up before risky changes:
```
docker exec forklore-db mysqldump -uroot -p --single-transaction forklore > ~/private/forklore-backup.sql
```
 
- Check status and logs:
```
docker compose -f compose.vm.yaml -p forklore ps
docker logs --tail=100 forklore-backend
```
 
- Old images build up over time. Reclaim space with `docker image prune -f`.
- Don't commit `.env`, and don't expose the DB port publicly. Access is only through the SSH tunnel.


## Data Model

### Database Diagram

``` mermaid
erDiagram
    USERS {
        bigint id PK
        varchar username UK
        varchar email UK
        varchar password_hash
        datetime created_at
        datetime updated_at
    }

    STORIES {
        bigint id PK
        bigint owner_id FK
        bigint start_node_id FK
        varchar title
        text description
        enum status
        enum visibility
        datetime created_at
        datetime updated_at
    }

    STORY_NODES {
        bigint id PK
        bigint story_id FK
        bigint author_id FK
        varchar title
        text content
        datetime created_at
        datetime updated_at
    }

    STORY_NODE_DOCS {
        int node_id PK, FK
        int story_id
        blob state
        datetime updated_at
    }

    STORY_NODES ||--o| STORY_NODE_DOCS : "has editor state"

    STORY_EDGES {
        bigint id PK
        bigint story_id FK
        bigint from_node_id FK
        bigint to_node_id FK
        varchar label
        int display_order
    }

    COLLABORATORS {
        bigint story_id PK, FK
        bigint user_id PK, FK
        string role
    }

    TAGS {
        bigint id PK
        varchar name UK
    }

    STORY_TAGS {
        bigint story_id PK, FK
        bigint tag_id PK, FK
    }

    USERS ||--o{ STORIES : owns
    USERS ||--o{ STORY_NODES : authors
    USERS ||--o{ COLLABORATORS : participates
    STORIES ||--o{ STORY_NODES : contains
    STORIES ||--o{ STORY_EDGES : connects
    STORIES ||--o{ COLLABORATORS : has
    STORY_NODES ||--o{ STORY_EDGES : "outbound from"
    STORY_NODES ||--o{ STORY_EDGES : "inbound to"
    STORIES ||--o| STORY_NODES : "starts at"
    STORIES ||--o{ STORY_TAGS : tagged
    TAGS ||--o{ STORY_TAGS : used
```
### Class Diagram

```mermaid
classDiagram
    class User {
        Long id
        String username
        String email
        String passwordHash
        LocalDateTime createdAt
        LocalDateTime updatedAt
    }

    class Story {
        Long id
        Long ownerId
        Long startNodeId
        String title
        String description
        StoryStatus status
        StoryVisibility visibility
        Set~Tag~ tags
        LocalDateTime createdAt
        LocalDateTime updatedAt
    }

    class StoryNode {
        Long id
        Long storyId
        Long authorId
        String title
        String content
        LocalDateTime createdAt
        LocalDateTime updatedAt
    }

    class StoryEdge {
        Long id
        Long storyId
        Long fromNodeId
        Long toNodeId
        String label
        int displayOrder
    }

    class Collaborator {
        Long storyId
        Long userId
        CollaboratorRole role
    }

    class Tag {
        Long id
        String name
    }

    User "1" --> "*" Story : owns
    User "1" --> "*" StoryNode : authors
    Story "1" --> "*" StoryNode : contains
    Story "1" --> "*" StoryEdge : connects
    StoryNode "1" <-- "*" StoryEdge : from
    StoryNode "1" <-- "*" StoryEdge : to
    Story "*" --> "*" Tag : tagged with
    Story "1" --> "*" Collaborator : has
    User "1" --> "*" Collaborator : participates
```


## Application Flow

```mermaid
flowchart TD
    Start([Open ForkLore]) --> HasSession{Signed in?}
    HasSession -->|No| PublicHome[Welcome page]
    PublicHome --> SignIn[Log in]
    PublicHome --> SignUp[Create an account]
    SignUp --> SignIn
    SignIn --> Authenticated{Authentication succeeds?}
    Authenticated -->|No| SignIn
    Authenticated -->|Yes| MyStories[My stories]
    HasSession -->|Yes| MyStories
    MyStories --> ManageStories[Create, edit, or delete stories]
    MyStories --> Discover[Discover public, published stories]
    MyStories --> Workspace[Open a story workspace]
    Discover --> Search[Search and filter by tags]
    Search --> Reader[Read a branching story]
    Reader --> ReaderChoices[Choose a chapter]
    ReaderChoices --> Reader
    Workspace --> Editor[Edit chapters and branching choices]
    Workspace --> Collaborators[Manage collaborators]
    ManageStories --> MyStories
    Editor --> Workspace
    Collaborators --> Workspace
    Reader --> MyStories
    MyStories --> Logout[Log out]
    Logout --> PublicHome
```

### Session and Navigation

```mermaid
stateDiagram-v2
    [*] --> SessionCheck
    SessionCheck --> LoggedOutHome: no valid saved session
    SessionCheck --> MyStories: valid saved session restored
    LoggedOutHome --> Login: choose Log in
    LoggedOutHome --> SignUp: choose Create account
    SignUp --> Login: account created
    Login --> MyStories: successful login
    MyStories --> Discover: choose Discover
    Discover --> MyStories: choose My stories
    MyStories --> StoryWorkspace: open a story
    StoryWorkspace --> MyStories: return to stories
    Discover --> Reader: open a story card
    Reader --> MyStories: choose Stories
    MyStories --> LoggedOutHome: log out
```

### Sequence Diagram: Login and My Stories Request

```mermaid
sequenceDiagram
    participant Browser
    participant API as Spring Boot API
    participant DB as MySQL
    Browser->>API: POST /api/auth/login
    API->>DB: Find user and verify password hash
    DB-->>API: User record
    API-->>Browser: User details and signed JWT
    Browser->>Browser: Persist session in localStorage
    Browser->>API: GET /api/users/{id}/stories (Bearer JWT)
    API->>DB: Read owned and shared stories
    DB-->>API: Stories
    API-->>Browser: Story list
```

## CI/CD

GitLab CI runs frontend linting, frontend tests, backend tests against H2 and MySQL, and a separate
MySQL schema check. It also builds the frontend and backend, runs GitLab SAST and secret-detection
scans, and publishes the frontend to GitLab Pages from the default branch. The default-branch site
uses `/`, and the Pages job copies `index.html` to `404.html` so app routes can load directly.
Configure `VITE_API_BASE_URL` and the VM's `CORS_ALLOWED_ORIGINS` as described in
[Public endpoint and CORS configuration](#public-endpoint-and-cors-configuration). The
`e2e_smoke` job (Playwright, see [Playwright tests](#playwright-tests)) runs on the default branch
or manually from a merge request and is allowed to fail, so it does not block merge requests until
it proves stable; it does not use Docker Compose because the CI runner cannot start a
docker-in-docker service (it runs the backend jar against a MySQL service instead). Database tests
use isolated CI MySQL services and do not connect to the VM. Frontend and backend test results are
published as JUnit reports. Backend tests use `cleanTest` so Gradle cannot reuse results from a
previous run and skip the real-MySQL integration test.

Pipelines run for merge requests and branches; when a branch has an open merge request, its
duplicate branch pipeline is skipped. The `pages` job automatically deploys the frontend from the
default branch; merge-request pipelines validate the build but do not publish preview sites. CI
jobs require a GitLab runner tagged `dind`. The pipeline deploys the frontend but does not deploy
the VM backend; see [Manual deployment to the CS VM](#manual-deployment-to-the-cs-vm) to update it.
GitLab Pages must be enabled for the project.


## Standards & Conventions

[Style Guide & Conventions](STYLE.md)


## Running the application locally

Prerequisites: Docker, Node.js, and a configured `.env` file. From the repository root:

1. Copy the example environment file and replace the placeholder passwords and secrets. `JWT_SECRET`
   must be Base64 that decodes to at least 32 bytes; generate one with `openssl rand -base64 32`.
   If you already have a configured `.env`, keep it rather than overwriting it.

   ```sh
   if [ ! -f .env ]; then cp .env.example .env; fi
   ```

2. Start the local MySQL database, Spring Boot backend, and collaboration server:

   ```sh
   docker compose -f compose.yaml -f compose.local.yaml up --build -d
   ```

   On its first start, MySQL creates the schema and built-in tags. Load the demo users and stories
   from the repository root:

   ```sh
   bash database/seed.sh
   ```

3. Start the frontend:

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

4. Open http://localhost:5173 and log in with the seeded demo account:

   ```text
   Username: alice
   Password: demo1234
   ```

Stop the local services without deleting data:

```sh
docker compose -f compose.yaml -f compose.local.yaml down
```

To also delete the local MySQL data volume:

```sh
docker compose -f compose.yaml -f compose.local.yaml down -v
```

### Troubleshooting the application
If login fails, check that the backend is healthy at http://localhost:8080/actuator/health and
that the demo data was loaded with `bash database/seed.sh`. View backend logs with:

```sh
docker compose -f compose.yaml -f compose.local.yaml logs backend
```

## Playwright tests

The Playwright smoke tests are small end-to-end tests that drive a real browser against the real app. Unlike the mocked vitest tests, they catch frontend/backend contract breaks: the frontend calls the real backend, which reads a real MySQL database loaded with the demo seed data.

### How it works

- **Tests** live in `frontend/e2e/smoke.spec.js`; config is `frontend/playwright.config.js` (Chromium only, `baseURL` `http://localhost:5173`).
- **The stack:** MySQL and the Spring Boot backend run in Docker (`compose.local.yaml`), seeded by `database/seed.sh`. The smoke tests do not require the collaboration server. Playwright starts the Vite dev server itself (`webServer` in the config), and Vite proxies `/api` to the backend on port 8080.
- **What is covered:** log in and land on My stories, open discovery (only public, published stories show), load more, tag filter, search, and create a story with tags.
- **Independent tests:** every test logs in through the UI as the seeded user `alice` (password `demo1234`; `bob` and `carol` also exist). The app persists the session in `localStorage`, but each Playwright test uses an independent browser context. Tests only read seed data or create stories with unique titles, so they can run in any order or in parallel.
- **Selectors** use roles and labels (there are no `data-testid` attributes), e.g. `getByRole('button', { name: 'fantasy' })`.
- **Vitest ignores `e2e/`**; unit tests still run with `npm test`.

### Running the tests locally

Requires Docker running, Node, and a configured `.env` (see `.env.example`; replace the
placeholder values, including `JWT_SECRET` and `COLLAB_SECRET`). From the repo root:

```bash
scripts/e2e.sh
```

The script starts the database and backend with `compose.local.yaml`, waits for `/actuator/health`, seeds the data (safe to re-run), installs Chromium on first run and runs the tests. Extra arguments go to Playwright:

| Command | What it does |
|---|---|
| `scripts/e2e.sh` | Run all tests headless |
| `scripts/e2e.sh --headed` | Watch the browser (add `--workers=1` to run one test at a time) |
| `scripts/e2e.sh --ui` | Playwright's interactive UI mode |
| `scripts/e2e.sh -g "search"` | Run only tests whose name matches |

If the stack is already running and seeded, skip the script and run Playwright from the frontend
directory (the same arguments work, e.g. `npm run e2e -- --headed`). Stop the stack with
`docker compose -f compose.yaml -f compose.local.yaml down`. To generate and open an HTML report
locally:

```sh
cd frontend
npm run e2e -- --reporter=html
npx playwright show-report
```

### In CI

The `e2e_smoke` job (stage `e2e`) runs on the default branch, or manually from a merge request, and is allowed to fail so it does not block merge requests until it proves stable. The CI runner cannot run docker-in-docker, so the job does not use Compose: it runs in the Playwright image with a `mysql:8.4` service, loads `database/schema.sql` and `seed.sql` with the MySQL client, starts the backend jar from `build_backend`, and lets Playwright start Vite. It sets `VITE_API_BASE_URL` empty inline so the browser uses the local backend instead of the deployed one. The report, `test-results/` and `backend.log` are uploaded as job artifacts.

