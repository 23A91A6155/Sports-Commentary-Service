# Real-Time Sports Commentary Service

A production-grade backend service that polls an external sports API, detects match event changes (goals, cards, substitutions), and streams updates to clients via **Server-Sent Events (SSE)**.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Fastify Server                          │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────────────┐   │
│  │ GET /health   │  │ GET /events  │  │ POST/GET/DEL        │   │
│  │              │  │   (SSE)      │  │ /watch/matches       │   │
│  └──────────────┘  └──────┬───────┘  └──────────┬──────────┘   │
│                           │                      │              │
│                    ┌──────▼───────┐       ┌──────▼──────────┐   │
│                    │  SSE Manager │       │ Watchlist Manager│   │
│                    │  (broadcast) │       │  (match IDs)    │   │
│                    └──────▲───────┘       └──────┬──────────┘   │
│                           │                      │              │
│                    ┌──────┴───────────────────────▼──────────┐   │
│                    │         Worker Manager                  │   │
│                    │   ┌───────┐ ┌───────┐ ┌───────┐        │   │
│                    │   │Worker1│ │Worker2│ │Worker3│ ...     │   │
│                    │   └───┬───┘ └───┬───┘ └───┬───┘        │   │
│                    └───────┼─────────┼─────────┼────────────┘   │
│                            │         │         │                │
│  ┌─────────────┐    ┌──────▼─────────▼─────────▼──────────┐    │
│  │State Manager│◄───│        Change Detector              │    │
│  │  (in-mem)   │    └─────────────────────────────────────┘    │
│  └─────────────┘                                               │
│                                                                 │
│  ┌─────────────────┐  ┌──────────────────┐                     │
│  │ Global Rate      │  │ Circuit Breaker  │                     │
│  │ Limiter (10/min) │  │ (per worker)     │                     │
│  └─────────────────┘  └──────────────────┘                     │
│                                                                 │
│  ┌─────────────────────────────────────┐                       │
│  │      External Sports API Client     │──► External API       │
│  │      (Axios + retry + timeout)      │                       │
│  └─────────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

- **One worker per match**: Each watched match gets its own independent polling worker with its own circuit breaker.
- **Global rate limiter**: Token bucket (10 requests/minute) shared across all workers to respect API limits.
- **Change detection**: Compares previous and current match state to detect only NEW goals, cards, and substitutions.
- **SSE broadcasting**: Events are formatted as proper SSE messages and broadcast to all connected clients.
- **Graceful shutdown**: SIGTERM/SIGINT triggers orderly shutdown of workers, SSE connections, and the server.

## Folder Structure

```
├── src/
│   ├── app.ts                         # Fastify app factory with DI
│   ├── server.ts                      # Entry point, startup, graceful shutdown
│   ├── config/
│   │   └── index.ts                   # Zod-validated environment config
│   ├── types/
│   │   └── index.ts                   # All shared TypeScript types
│   ├── routes/
│   │   ├── health.ts                  # GET /health
│   │   ├── events.ts                  # GET /events (SSE)
│   │   └── watchlist.ts               # POST/GET/DELETE /watch/matches
│   ├── controllers/
│   │   ├── health-controller.ts       # Health check handler
│   │   ├── events-controller.ts       # SSE connection handler
│   │   └── watchlist-controller.ts    # Watchlist CRUD handler
│   ├── services/                      # (reserved for future services)
│   ├── workers/
│   │   ├── polling-worker.ts          # Per-match polling worker
│   │   └── worker-manager.ts          # Worker lifecycle manager
│   ├── clients/
│   │   └── sports-api-client.ts       # External API client (Axios)
│   ├── sse/
│   │   └── sse-manager.ts             # SSE client & broadcast manager
│   ├── state/
│   │   └── state-manager.ts           # In-memory match state store
│   ├── ratelimiter/
│   │   └── token-bucket.ts            # Global token bucket rate limiter
│   ├── circuitbreaker/
│   │   └── circuit-breaker.ts         # Per-worker circuit breaker
│   ├── events/
│   │   └── change-detector.ts         # Match state diff engine
│   ├── watchlist/
│   │   └── watchlist-manager.ts       # Watchlist + worker coordination
│   └── utils/
│       └── logger.ts                  # Pino-based structured logger
├── tests/
│   ├── mock-server.ts                 # Mock sports API (Fastify)
│   ├── setup.ts                       # Test utilities & helpers
│   └── integration.test.ts            # Full integration test suite
├── .env.example                       # Environment variable template
├── Dockerfile                         # Multi-stage production build
├── docker-compose.yml                 # Docker Compose with healthcheck
├── package.json                       # Dependencies & scripts
├── tsconfig.json                      # TypeScript configuration
├── vitest.config.ts                   # Vitest test configuration
└── README.md                         # This file
```

## Setup

### Prerequisites

- **Node.js** 22+ (LTS recommended)
- **npm** 10+
- **Docker** and **Docker Compose** (for containerized deployment)

### Install Dependencies

```bash
npm install
```

### Environment Variables

Copy the example env file and configure:

```bash
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `PORT` | Server port | `3000` |
| `EXTERNAL_API_URL` | Base URL of the external sports API | *required* |
| `API_KEY` | API key for authentication | *required* |
| `POLLING_INTERVAL_SECONDS` | Polling interval per match (seconds) | `30` |

## Running Locally

### Development Mode

```bash
npm run dev
```

### Production Build

```bash
npm run build
npm start
```

## Docker

### Build and Run

```bash
# Build the image
docker compose build

# Start the service
docker compose up -d

# Check health
docker compose ps

# View logs
docker compose logs -f app

# Stop
docker compose down
```

### Healthcheck

The container includes a built-in healthcheck that calls `GET /health` every 10 seconds. The container becomes healthy within 2 minutes.

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Type check
npm run lint
```

The test suite uses a **Fastify mock server** to simulate the external sports API. Tests cover:

- ✅ Health endpoint
- ✅ Watchlist CRUD (add, get, delete, duplicate prevention)
- ✅ Worker lifecycle (start, stop, no duplicates)
- ✅ Goal detection via SSE
- ✅ Card detection via SSE
- ✅ Substitution detection via SSE
- ✅ No rebroadcast of old events
- ✅ Rate limiting enforcement
- ✅ Circuit breaker behavior
- ✅ SSE connection management

## API Reference

### Health Check

```bash
curl http://localhost:3000/health
```

Response:
```json
{"status":"ok"}
```

### Add Matches to Watchlist

```bash
curl -X POST http://localhost:3000/watch/matches \
  -H "Content-Type: application/json" \
  -d '{"matchIds": ["match-001", "match-002"]}'
```

Response: `202 Accepted`

### Get Watched Matches

```bash
curl http://localhost:3000/watch/matches
```

Response:
```json
{"watching": ["match-001", "match-002"]}
```

### Remove All Watched Matches

```bash
curl -X DELETE http://localhost:3000/watch/matches
```

Response: `204 No Content`

### Subscribe to SSE Events

```bash
curl -N http://localhost:3000/events
```

Example output:

```
: connected

event: goal
data: {"matchId":"match-001","team":"Team A","player":"Player 1","minute":12,"score":"1-0"}

event: card
data: {"matchId":"match-001","team":"Team B","player":"Player 5","minute":55,"cardType":"yellow"}

event: substitution
data: {"matchId":"match-001","team":"Team A","playerIn":"Player 10","playerOut":"Player 3","minute":80}

: keepalive
```

### Full SSE Workflow Example

```bash
# Terminal 1: Subscribe to events
curl -N http://localhost:3000/events

# Terminal 2: Add a match to watch
curl -X POST http://localhost:3000/watch/matches \
  -H "Content-Type: application/json" \
  -d '{"matchIds": ["match-001"]}'

# Watch Terminal 1 for real-time events as the match progresses

# Terminal 2: Check what's being watched
curl http://localhost:3000/watch/matches

# Terminal 2: Stop watching all matches
curl -X DELETE http://localhost:3000/watch/matches
```

## Event Formats

### Goal Event

```
event: goal
data: {"matchId":"match-001","team":"Arsenal","player":"Saka","minute":23,"score":"1-0"}
```

### Card Event

```
event: card
data: {"matchId":"match-001","team":"Chelsea","player":"Silva","minute":45,"cardType":"yellow"}
```

### Substitution Event

```
event: substitution
data: {"matchId":"match-001","team":"Arsenal","playerIn":"Jesus","playerOut":"Nketiah","minute":65}
```

## Rate Limiting

The service implements a **global token bucket** rate limiter:

- **10 API calls per minute** across all workers
- Workers wait for tokens when the bucket is empty
- The limit is never exceeded

## Circuit Breaker

Each polling worker has its own circuit breaker:

- **CLOSED** → Normal operation
- **OPEN** → After 3 consecutive failures (blocks requests for 60 seconds)
- **HALF_OPEN** → After timeout expires, allows one retry
  - Success → **CLOSED**
  - Failure → **OPEN** again

## License

ISC
