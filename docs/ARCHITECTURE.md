# Backend Architecture

Beansprout's backend uses a **layered architecture** with strict boundaries between
concerns. This keeps business logic testable, infrastructure swappable, and HTTP
concerns isolated.

## Layers

```
┌─────────────────────────────────────────────────────────────────┐
│  Routes (apps/backend/src/routes/)                              │
│  - Parse HTTP request (headers, params, body)                   │
│  - Validate with zod schemas (@beansprout/shared)               │
│  - Call command handler with typed parameters                   │
│  - Map domain errors → HTTP status codes                        │
│  - Format success response                                      │
└─────────────────────────────────────────────────────────────────┘
                              ↓ calls
┌─────────────────────────────────────────────────────────────────┐
│  Commands (apps/backend/src/commands/)                          │
│  - Receive typed, validated parameters                          │
│  - Auth checks (caregiver has access?)                          │
│  - Business logic and invariants                                │
│  - Call infrastructure interfaces                               │
│  - Return domain result or domain error                         │
└─────────────────────────────────────────────────────────────────┘
                              ↓ uses
┌─────────────────────────────────────────────────────────────────┐
│  Infrastructure Interfaces (apps/backend/src/infra/)            │
│  - Repository interfaces (ChildRepository, etc.)                │
│  - External services (EmailSender, SessionStore, Clock)         │
│  - Pure interfaces, no implementation details                   │
└─────────────────────────────────────────────────────────────────┘
                              ↓ implemented by
┌─────────────────────────────────────────────────────────────────┐
│  Infrastructure Implementations (apps/backend/src/infra/)       │
│  - PostgresRepository (wraps pg.Pool)                           │
│  - SendGridEmailSender / SMTPEmailSender                        │
│  - JwtSessionStore                                              │
│  - SystemClock / TestClock                                      │
└─────────────────────────────────────────────────────────────────┘
```

## Responsibilities

### Routes (HTTP layer)

**Only** concerned with HTTP:
- Extract and validate request data using zod schemas
- Call the appropriate command handler
- Map domain errors to HTTP status codes
- Return JSON responses

**Never**:
- Direct database queries
- Business logic decisions
- Auth checks (beyond extracting the caregiver from middleware)

### Commands (Domain layer)

Pure business logic:
- Receive already-validated, typed parameters
- Enforce access control ("can this caregiver do this?")
- Enforce business invariants
- Orchestrate infrastructure calls
- Return domain-specific results or errors

**Never**:
- Know about HTTP (no `req`, `res`, status codes)
- Import from Express
- Direct SQL queries (use repository interfaces)

### Infrastructure (Data layer)

Abstracted external concerns:
- Repository interfaces define what data operations are available
- Service interfaces for email, sessions, etc.
- Implementations can be swapped (e.g., Postgres → in-memory for tests)

**Never**:
- Contain business logic
- Make access control decisions
- Know about commands or routes

## Typed Errors

Commands return **typed domain errors**, not thrown exceptions or string messages.
Each domain owns its error types, which routes map to appropriate HTTP responses.

### Pattern

```typescript
// apps/backend/src/commands/errors.ts

/** Base class for all domain errors. */
export abstract class DomainError extends Error {
  abstract readonly code: string;
}

// Example: Child domain errors
export class ChildNotFoundError extends DomainError {
  readonly code = 'child_not_found';
  constructor(public readonly childId: number) {
    super(`Child ${childId} not found`);
  }
}

export class AccessDeniedError extends DomainError {
  readonly code = 'access_denied';
  constructor(public readonly resource: string, public readonly caregiverId: number) {
    super(`Caregiver ${caregiverId} denied access to ${resource}`);
  }
}

export class ChildAlreadyExistsError extends DomainError {
  readonly code = 'child_already_exists';
  constructor(public readonly name: string) {
    super(`Child with name "${name}" already exists`);
  }
}
```

### Command returns Result type

```typescript
// apps/backend/src/commands/createChild.ts
import type { Infrastructure } from '../infra/types.js';
import { ChildAlreadyExistsError, AccessDeniedError } from './errors.js';
import type { Child } from '@beansprout/shared';

export interface CreateChildCommand {
  caregiverId: number;
  name: string;
}

/**
 * Returns either a Child (success) or a domain error.
 * Use discriminated union or Result type for type-safe handling.
 */
export type CreateChildResult = 
  | { ok: true; value: Child }
  | { ok: false; error: ChildAlreadyExistsError | AccessDeniedError };

export async function handleCreateChild(
  cmd: CreateChildCommand,
  infra: Infrastructure
): Promise<CreateChildResult> {
  // Auth check: does this caregiver exist?
  const caregiver = await infra.caregivers.getById(cmd.caregiverId);
  if (!caregiver) {
    return { ok: false, error: new AccessDeniedError('caregiver', cmd.caregiverId) };
  }

  // Business rule: check for duplicate name (example)
  const existing = await infra.children.getByName(caregiver.id, cmd.name);
  if (existing) {
    return { ok: false, error: new ChildAlreadyExistsError(cmd.name) };
  }

  // Success
  const child = await infra.children.create(caregiver.id, cmd.name);
  return { ok: true, value: child };
}
```

### Route maps domain errors to HTTP

```typescript
// apps/backend/src/routes/children.ts
import { Router } from 'express';
import { ChildInput } from '@beansprout/shared';
import { handleCreateChild, type CreateChildCommand } from '../commands/createChild.js';
import { infrastructure } from '../infra/index.js';
import { sendValidationError } from '../http.js';

router.post('/', async (req, res) => {
  // 1. Validate HTTP request
  const input = ChildInput.safeParse(req.body);
  if (!input.success) {
    sendValidationError(res, input.error);
    return;
  }

  // 2. Build command from validated input + auth context
  const command: CreateChildCommand = {
    caregiverId: req.caregiver.id, // From auth middleware
    name: input.data.name,
  };

  // 3. Execute command
  const result = await handleCreateChild(command, infrastructure);

  // 4. Map domain errors to HTTP responses
  if (!result.ok) {
    switch (result.error.code) {
      case 'child_already_exists':
        res.status(409).json({ error: result.error.code, name: result.error.name });
        return;
      case 'access_denied':
        res.status(403).json({ error: result.error.code });
        return;
    }
  }

  // 5. Success response
  res.status(201).json(result.value);
});
```

### Benefits of typed errors

- **Type safety**: TypeScript ensures all error cases are handled
- **Testability**: Commands can be tested without HTTP mocks
- **Clear ownership**: Each domain defines its own errors
- **HTTP independence**: Same command can be called from routes, CLI, or jobs
- **No stringly-typed errors**: No `if (error.message === '...')` checks

## Directory Structure

```
apps/backend/src/
├── index.ts              # Entry point: wire up infra, start server
├── app.ts                # Express app: middleware, route mounting
├── db.ts                 # Postgres connection (pg.Pool)
├── http.ts               # HTTP utilities (sendValidationError, etc.)
│
├── routes/               # HTTP layer
│   ├── children.ts       # /api/children routes
│   ├── entries.ts        # /api/children/:childId/entries routes
│   └── settings.ts       # /api/settings routes
│
├── commands/             # Domain layer
│   ├── errors.ts         # Base DomainError class + shared errors
│   ├── createChild.ts    # Command + handler
│   ├── listChildren.ts   # Command + handler
│   ├── getEntry.ts       # Command + handler
│   └── ...               # One file per command (or group related ones)
│
├── infra/                # Infrastructure layer
│   ├── types.ts          # Repository + service interfaces
│   ├── index.ts          # Wire up implementations
│   ├── postgres/         # Postgres implementations
│   │   ├── childRepository.ts
│   │   ├── entryRepository.ts
│   │   └── ...           # One file per repository
│   ├── auth/             # Auth infrastructure
│   │   ├── sessionStore.ts
│   │   └── middleware.ts # Express middleware to extract the caregiver
│   └── email/            # Email infrastructure
│       └── emailSender.ts
│
├── testing/              # Test infrastructure
│   ├── db.ts             # createTestDb() for isolated schemas
│   └── infra.ts          # In-memory repositories for unit tests
│
└── schema.test.ts        # Verify DB matches shared types
```

## Example Flow: Create an Entry

### 1. HTTP Request
```
POST /api/children/123/entries
Authorization: Bearer <session-token>
Content-Type: application/json

{
  "type": "diaper",
  "occurredAt": "15/01/2026 - 14:30",
  "createdBy": "Alice",
  "data": { "kind": "wet", "notes": "" }
}
```

### 2. Route Handler (`routes/entries.ts`)
```typescript
router.post('/', async (req, res) => {
  // Validate
  const input = NewEntry.safeParse(req.body);
  if (!input.success) {
    sendValidationError(res, input.error);
    return;
  }

  // Build command
  const command: CreateEntryCommand = {
    caregiverId: req.caregiver.id,
    childId: parseInt(req.params.childId, 10),
    ...input.data,
  };

  // Execute
  const result = await handleCreateEntry(command, infrastructure);

  // Map errors
  if (!result.ok) {
    switch (result.error.code) {
      case 'child_not_found':
        res.status(404).json({ error: result.error.code });
        return;
      case 'access_denied':
        res.status(403).json({ error: result.error.code });
        return;
    }
  }

  res.status(201).json(result.value);
});
```

### 3. Command Handler (`commands/createEntry.ts`)
```typescript
export async function handleCreateEntry(
  cmd: CreateEntryCommand,
  infra: Infrastructure
): Promise<CreateEntryResult> {
  // Auth: can caregiver access this child?
  const hasAccess = await infra.access.canEdit(cmd.caregiverId, cmd.childId);
  if (!hasAccess) {
    return { ok: false, error: new AccessDeniedError('entry', cmd.caregiverId) };
  }

  // Business logic: validate entry data invariants
  if (cmd.type === 'bottle' && cmd.data.volume !== null && cmd.data.volume < 0) {
    return { ok: false, error: new InvalidEntryDataError('volume cannot be negative') };
  }

  // Persist
  const entry = await infra.entries.create({
    childId: cmd.childId,
    type: cmd.type,
    occurredAt: cmd.occurredAt,
    createdBy: cmd.createdBy,
    data: cmd.data,
  });

  return { ok: true, value: entry };
}
```

### 4. Infrastructure (`infra/postgres/entryRepository.ts`)
```typescript
export class PostgresEntryRepository implements EntryRepository {
  constructor(private db: pg.Pool) {}

  async create(entry: NewEntry): Promise<Entry> {
    const { rows } = await this.db.query<Entry>(
      `INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${ENTRY_COLUMNS}`,
      [
        entry.childId,
        entry.type,
        entry.occurredAt,
        toSortKey(entry.occurredAt),
        entry.createdBy,
        new Date(),
        JSON.stringify(entry.data),
      ]
    );
    return rows[0];
  }
}
```

## Testing Strategy

### Unit tests (commands)

Test business logic with **in-memory infrastructure**:

```typescript
// commands/createChild.test.ts
import { describe, it, expect } from 'vitest';
import { handleCreateChild } from './createChild.js';
import { createInMemoryInfra } from '../testing/infra.js';
import { AccessDeniedError } from './errors.js';

describe('handleCreateChild', () => {
  it('denies access for non-existent caregiver', async () => {
    const infra = createInMemoryInfra();
    const result = await handleCreateChild(
      { caregiverId: 999, name: 'Test' },
      infra
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBeInstanceOf(AccessDeniedError);
  });

  it('creates child for valid caregiver', async () => {
    const infra = createInMemoryInfra();
    await infra.caregivers.create('alice@example.com', 'Alice');
    const caregiver = await infra.caregivers.getByEmail('alice@example.com');

    const result = await handleCreateChild(
      { caregiverId: caregiver.id, name: 'Baby' },
      infra
    );

    expect(result.ok).toBe(true);
    expect(result.value.name).toBe('Baby');
  });
});
```

### Integration tests (routes)

Test HTTP layer with **real Postgres**:

```typescript
// routes/children.test.ts
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createTestDb } from '../testing/db.js';
import { createApp } from '../app.js';
import { migrate } from '../migrations.js';

describe('POST /api/children', () => {
  it('returns 201 and created child', async () => {
    const db = await createTestDb();
    await migrate(db);
    const app = createApp(db);

    const res = await request(app)
      .post('/api/children')
      .send({ name: 'Test' })
      .expect(201);

    expect(res.body).toMatchObject({ id: expect.any(Number), name: 'Test' });
  });
});
```

## Principles

1. **Thin routes, fat commands**: Routes validate and respond; commands do the work.
2. **No imports across layers**: Commands never import from routes; infrastructure never imports from commands.
3. **Typed errors over exceptions**: Return domain errors, don't throw. Let callers decide how to handle.
4. **Interfaces for infrastructure**: Commands depend on interfaces, not implementations.
5. **One type end-to-end**: Use `@beansprout/shared` schemas from DB to API response.
6. **Testable in isolation**: Commands can be unit-tested without HTTP or database.

## Migration from Current Code

The current codebase has routes that mix validation, DB queries, and business logic.
Refactor incrementally:

1. **Extract infrastructure interfaces** (`infra/types.ts`)
2. **Implement repositories** wrapping current `pg.Pool` usage
3. **Extract one command** (start with a simple query like `listChildren`)
4. **Refactor route** to call the command
5. **Repeat** for each route, adding auth checks in commands as you go

See `docs/ROADMAP.md` §1, §3 for the auth and access control features that will
populate the command layer's business logic.
