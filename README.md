# Stream Agent

A fullstack TypeScript chat agent with real-time streaming responses over WebSocket.

## Stack

| Layer | Technology |
|-------|-----------|
| Server | Fastify 4 + `@fastify/websocket` |
| Agent | Rule-based (swap in Claude + MCP) |
| RAG | ChromaDB (file-based vector store) |
| Inventory | SQLite via `better-sqlite3` |
| State store | In-memory (Redis-compatible interface) |
| Frontend | React 18 + Vite + Zustand |
| Shared types | `@stream-agent/shared` (pnpm workspace) |
| Language | TypeScript (strict) throughout |

## Architecture

All server components communicate through a **TypedEventBus** — none hold direct references to each other.

```
WebSocket Plugin  ──emit──►  TypedEventBus  ──on──►  AgentService
AgentService      ──emit──►  TypedEventBus  ──on──►  WebSocket Plugin
```

Every internal event carries a `traceId` (sourced from the client envelope `id`) so a single user message can be traced end-to-end in any APM tool.

## Getting started

```bash
pnpm install
pnpm dev          # server :3001 + web :5173
```

Open http://localhost:5173.

## Other commands

```bash
pnpm typecheck    # type-check all packages
pnpm test         # run vitest across all packages
pnpm build        # build shared + apps
```

## Production swap-ins

The codebase ships with commented-out implementations for each layer. Uncomment and install the relevant packages to activate.

### LLM — Claude via Anthropic API

`agent.ts` contains a commented block that replaces the rule-based `generateResponse` with a full **Claude + MCP agentic loop**. Claude decides when to call tools rather than you hardcoding retrieval order.

```
pnpm add @anthropic-ai/sdk @modelcontextprotocol/sdk
```

Set `ANTHROPIC_API_KEY` in your environment.

### RAG — ChromaDB

`mcp-server.ts` exposes a `search_products` tool backed by ChromaDB. The agent spawns this as an MCP server over stdio — no separate process to manage.

```
pnpm add chromadb
```

Seed your collection with product docs, specs, or FAQs. ChromaDB stores everything in a local file — no external service required.

### Inventory — SQLite

`mcp-server.ts` also exposes a `query_inventory` tool that runs parameterized SQL against a local `inventory.db` file.

```
pnpm add better-sqlite3 && pnpm add -D @types/better-sqlite3
```

Schema expected:

```sql
CREATE TABLE inventory (
  sku   TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  stock INTEGER NOT NULL,
  price REAL NOT NULL
);
```

### How MCP ties it together

```
User message
    │
    ▼
AgentService ──spawn──► mcp-server.ts (stdio)
    │                        ├── search_products → ChromaDB
    │                        └── query_inventory → SQLite
    │
    ▼
Claude (tool-use loop)
    │  calls tools as needed, feeds results back
    ▼
Streaming response ──emit──► TypedEventBus ──► WebSocket ──► browser
```

Claude calls `search_products` and/or `query_inventory` only when relevant — skipping both for questions that don't need retrieval.

### State store — Redis

`state-store.ts` contains a commented `RedisStateStore` class that wraps `ioredis` with the same `IStateStore` interface. To activate:

1. Uncomment `RedisStateStore` in `state-store.ts`.
2. Change one import in `index.ts`.
3. Set `REDIS_URL` in your environment.

```
pnpm add ioredis
```

## Project structure

```
.
├── apps/
│   ├── server/
│   │   └── src/
│   │       ├── plugins/websocket.ts    # WS ↔ EventBus bridge
│   │       ├── services/agent.ts       # AgentService + MCP loop (commented)
│   │       ├── services/mcp-server.ts  # MCP server: ChromaDB + SQLite tools
│   │       ├── services/event-bus.ts   # TypedEventBus singleton
│   │       └── services/state-store.ts # InMemoryStateStore + Redis (commented)
│   └── web/
│       └── src/
│           ├── hooks/useWebSocket.ts   # WS lifecycle + exponential backoff
│           ├── hooks/useChat.ts
│           └── stores/chat-store.ts    # Zustand store
└── packages/
    └── shared/                         # @stream-agent/shared
        └── src/types/
            ├── events.ts   # ClientEvents, ServerEvents, InternalEvents
            ├── message.ts  # Message, Conversation, AgentStatus
            └── store.ts    # IStateStore interface
```
