# Architecture and Request Flow

## System Diagram

```mermaid
flowchart LR
  person[User] --> browser[Browser]
  browser --> angular[Angular UI\ncomponents and HttpClient]
  angular -->|JSON over HTTP\n/api/products| proxy[Angular dev proxy\nlocalhost:4200 to :3000]
  proxy --> nest[NestJS application\ncontrollers and services]
  nest --> pipe[ValidationPipe\nDTO allowlist and validation]
  pipe --> domain[Domain service\nproducts, categories, dashboard]
  domain --> prisma[Prisma Client]
  prisma --> postgres[(PostgreSQL)]
  postgres --> prisma
  prisma --> domain
  domain --> nest
  nest -->|JSON status and body| angular
  angular -->|render updated state| browser
  domain -->|one serializable transaction| tx[Product quantity update\nand StockAdjustment insert]
  tx --> postgres
  browser -->|register or login| auth[NestJS auth module\nscrypt and JWT]
  auth -->|HttpOnly session cookie| browser
  browser -->|cookie on later API requests| pipe
```

The dev proxy is a local development convenience. In production, a reverse proxy or hosting layer normally routes `/api` to the backend. HTTPS and DNS are deployment concerns; local development uses `localhost` and plain HTTP.

## What Happens on “Adjust Stock”

1. The user enters a signed quantity change and a reason in Angular. Client-side form validators give immediate feedback, but they are not trusted as the security boundary.
2. `InventoryApiService` sends `POST /api/products/:id/adjustments` with JSON. The browser adds the content type and handles the HTTP response asynchronously.
3. Nest routes the URL to `ProductsController.adjustStock`. The global `ValidationPipe` checks the DTO, rejects unknown fields, and validates integer/range/text constraints before the handler runs.
4. `ProductsService` starts a serializable Prisma transaction, reads the current product quantity, and rejects a missing product or a result below zero.
5. In that transaction, Prisma updates `Product.stockQuantity` and inserts `StockAdjustment` with the signed delta, reason, previous value, and new value. PostgreSQL commits both writes together or rolls both back.
6. Nest serializes the result to JSON. The exception filter converts known database and HTTP errors to a consistent response shape; it does not expose database internals for unexpected server errors.
7. Angular updates the page by reloading products and the summary. If the response is an error, the UI displays its message instead of pretending the change succeeded.

## API Surface

All routes are prefixed with `/api`.

Product, category, dashboard, profile, and password routes require the signed-in session cookie. Registration and login are public; successful registration/login sets the HttpOnly cookie.

| Method | Route | Purpose | Typical success |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Create the first or a subsequent account | `201` |
| `POST` | `/auth/login` | Verify email/password and establish a session | `200` |
| `GET` | `/auth/me` | Read the signed-in account profile | `200` |
| `PATCH` | `/auth/profile` | Update account name or email | `200` |
| `POST` | `/auth/password` | Verify current password and change it | `201` |
| `POST` | `/auth/logout` | Clear the browser session cookie | `204` |
| `GET` | `/products` | List products; optional `search` and `categoryId` query filters | `200` |
| `GET` | `/products/:id` | Read one product | `200` |
| `POST` | `/products` | Create product | `201` |
| `PATCH` | `/products/:id` | Update product details (not stock quantity) | `200` |
| `DELETE` | `/products/:id` | Delete product | `204` |
| `GET` | `/products/:id/adjustments` | Read a product's recent stock audit | `200` |
| `POST` | `/products/:id/adjustments` | Atomically change stock and add an audit row | `201` |
| `GET` | `/categories` | List categories and product counts | `200` |
| `POST` | `/categories` | Create category | `201` |
| `PATCH` | `/categories/:id` | Update category | `200` |
| `DELETE` | `/categories/:id` | Delete category if unused | `204` |
| `GET` | `/dashboard` | Read summary metrics and recent adjustments | `200` |

Common failures: `400` invalid input or insufficient stock; `404` missing record; `409` duplicate SKU/category, referenced category, or serialization conflict; `500` unexpected server failure. Error bodies include `statusCode`, `error`, `message`, `path`, and `timestamp`.

## Data Model

```mermaid
erDiagram
  CATEGORY ||--o{ PRODUCT : groups
  PRODUCT ||--o{ STOCK_ADJUSTMENT : records
  USER {
    string id PK
    string email UK
    string name
    string passwordHash
    datetime createdAt
  }
  CATEGORY {
    string id PK
    string name UK
    string description
  }
  PRODUCT {
    string id PK
    string sku UK
    string name
    decimal price
    int stockQuantity
    int minStockLevel
    string categoryId FK
  }
  STOCK_ADJUSTMENT {
    string id PK
    string productId FK
    int quantityChange
    int quantityBefore
    int quantityAfter
    string reason
    datetime createdAt
  }
```

Every table has a primary key (`id`). `Product.categoryId` is a foreign key to `Category.id`; `StockAdjustment.productId` references `Product.id`. These relationships prevent orphan records. Unique constraints on category name and product SKU are enforced by PostgreSQL, not just by the UI. The restrictive delete rules preserve category/product and product/audit history.

## Fundamentals to Explain

### Client/server, HTTP, DNS, and APIs

The browser is the client and Angular renders the user interface. NestJS is the server: it receives HTTP requests and applies application rules. An API is the agreed interface between them: route, method, input shape, output shape, and error behavior. DNS translates a hostname such as `inventory.example.com` into an IP address before a remote browser connects. HTTP carries requests and responses; HTTPS is HTTP protected by TLS, which encrypts traffic and authenticates the server. `localhost` bypasses public DNS and the local development setup does not provide TLS.

### REST, methods, and status codes

The API uses resource-oriented routes (`products`, `categories`, `adjustments`) and HTTP methods to express intent. `GET` reads, `POST` creates or performs a command, `PATCH` partially updates, and `DELETE` removes. Successful creation returns `201`; normal reads/updates return `200`; deletion returns `204` with no body. A client error is not the same as a server failure: `4xx` means the request cannot be fulfilled as sent, while `5xx` indicates an unexpected server-side failure.

### Request/response lifecycle

The request starts at the browser, crosses the network (or local proxy), is matched by a Nest controller, validated, and passed to a service. The service applies domain rules and asks Prisma to read/write PostgreSQL. The result or mapped error travels back as an HTTP status plus JSON; Angular then renders the new state. Controllers handle transport concerns, services own business behavior, and Prisma owns persistence mapping.

### Monolith vs. microservices

Stockroom is a modular monolith: one deployable NestJS API contains separate product, category, and dashboard modules and shares one PostgreSQL database. This keeps local development and transactions simple. Microservices split domains into separately deployed processes, which can scale and release independently but add network failures, operational cost, and cross-service consistency work. A small inventory app does not benefit from that complexity yet.

### Stateless vs. stateful applications

The API keeps no per-user session in server memory. Each request carries the information needed to process it, so any API instance could handle the next request. Product and stock state live in PostgreSQL, not in a NestJS process. This makes horizontal scaling easier. Authentication is intentionally outside this learning app; a future login can use signed tokens or a shared session store rather than process-local state.

### Database transactions and ACID

An adjustment changes the current product balance and creates an audit record. Both must succeed together. The transaction provides **Atomicity** (both writes or neither), **Consistency** (constraints and non-negative stock rules remain true), **Isolation** (serializable isolation protects concurrent adjustments from silently overwriting one another), and **Durability** (committed rows persist in PostgreSQL). A serialization conflict returns `409`, allowing a client to retry rather than accepting a potentially stale result.

## Demonstration Checklist

1. Create a category, then create a product in it. Show the browser request and the corresponding rows/foreign key in PostgreSQL.
2. Edit the product's name or price; explain why `PATCH` is used and why `stockQuantity` is excluded from product updates.
3. Receive five units using a stock adjustment. Show that `Product.stockQuantity` changes and a `StockAdjustment` row records before, after, delta, reason, and time.
4. Try removing more units than are in stock. Explain the `400` response and why neither database write occurs.
5. Try creating a duplicate SKU or deleting a category still in use. Explain PostgreSQL constraints and the API's `409` mapping.
6. Trace the same request through the diagram from Angular `HttpClient` to Nest validation, service, Prisma, PostgreSQL, and back.