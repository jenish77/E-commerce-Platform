# E-Commerce Platform API

A production-ready, modular **Node.js + TypeScript + Express + MongoDB** E-Commerce backend featuring session-backed JWT authentication (`ACCESS_TOKEN_SECRET` & `REFRESH_TOKEN_SECRET`), Role-Based Access Control (RBAC), guest-to-customer shopping cart merging, **Stripe** payment integration with strict backend login enforcement before payment, non-blocking audit logging, and interactive **Swagger / OpenAPI 3.0** documentation.

---

## Key Capabilities

- **Session-Backed JWT Authentication & Rotation**
  - Short-lived access tokens (`ACCESS_TOKEN_SECRET`) bound to a `sessionId` stored in a dedicated `sessions` MongoDB collection.
  - Refresh tokens (`REFRESH_TOKEN_SECRET`) hashed with SHA-256 and rotated on every `/refresh-token` call with reuse detection.
  - Immediate session revocation on `/logout` (single session or `allSessions: true`) and automatic TTL expiration cleanup.
- **Role-Based Access Control (RBAC) & Admin Seeding**
  - Public `/auth/register` always creates `customer` accounts.
  - Admin accounts are provisioned via an idempotent seeding script (`npm run seed`) using credentials from `.env`.
- **Product Catalog CRUD**
  - Admin-protected create/update/delete endpoints (`POST`, `PATCH`, `PUT`, `DELETE`).
  - Public paginated listing (`GET /api/v1/products`) using `.lean()` queries, field projections, compound/text indexes, search (`q`), category, price range, stock filter, and sorting.
- **Guest Cart + Auto-Merge on Login**
  - Visitors can add, update, decrement (`DELETE /items/:productId`), or clear cart items **without logging in** via `x-guest-id` header or HTTP-only `guestId` cookie (14-day TTL).
  - Guest carts automatically merge into the customer's account on `/auth/login`, `/auth/register`, `/cart/merge`, or checkout.
- **Stripe Payment Gate & Order Finalization**
  - **Backend Login Enforcement**: Calling any payment endpoint without a valid JWT access token and active session returns `401 AUTH_REQUIRED`.
  - Server-side price, currency, and stock calculation directly from MongoDB (client amounts are never trusted).
  - Supports **Stripe PaymentIntents**, **Stripe Checkout Sessions**, direct Stripe sync (`/payments/confirm/:orderId`), and raw-body signature-verified **Stripe Webhooks** (`/payments/webhook`) with idempotent order completion, atomic stock decrement, and cart clearing.
- **Production Middleware & Low-Latency Design**
  - `helmet`, configurable `cors`, `compression`, `cookie-parser`, `express-rate-limit` (global + stricter auth limiter), `16kb` JSON payload cap, Zod request validation, centralized error normalization, and non-blocking `res.on('finish')` audit logging.
  - Interactive Swagger UI at `/api-docs` and raw OpenAPI 3.0 spec at `/api-docs.json`.

---

## Prerequisites

- **Node.js**: `>= 20.x` (tested on `v24.18.0`)
- **npm**: `>= 10.x`
- **MongoDB**: Local MongoDB (`6.x+` / `7.x+`) or MongoDB Atlas URI
- **Stripe Sandbox Account**: Test Secret Key (`sk_test_...`) and Webhook Secret (`whsec_...`)
- **Stripe CLI** *(optional, recommended for testing webhooks locally)*

---

## Project Structure

```text
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── tests/
│   └── api.test.ts                   # End-to-end API integration tests (Vitest + Supertest)
└── src/
    ├── app.ts                        # Express app, global middlewares, Swagger, and route mounting
    ├── server.ts                     # MongoDB connection, HTTP server, graceful shutdown
    ├── config/
    │   ├── db.ts                     # Pooled Mongoose connection (maxPoolSize: 20)
    │   ├── env.ts                    # Zod-validated environment configuration
    │   ├── jwt.ts                    # Access/Refresh JWT sign & verify + SHA-256 token hashing
    │   ├── stripe.ts                 # Stripe SDK client
    │   └── swagger.ts                # OpenAPI 3.0.3 specification
    ├── middlewares/
    │   ├── audit.middleware.ts       # Non-blocking async audit logger (mutating requests)
    │   ├── auth.middleware.ts        # authenticate, requirePaymentAuth, optionalAuth + session check
    │   ├── error.middleware.ts       # Global error normalizer & 404 handler
    │   ├── rbac.middleware.ts        # Role guard (admin / customer)
    │   └── validate.middleware.ts    # Zod schema validator for body, params, and query
    ├── modules/
    │   ├── audit/
    │   │   └── audit.model.ts        # AuditLog schema (30-day TTL)
    │   ├── auth/
    │   │   ├── auth.controller.ts
    │   │   ├── auth.routes.ts
    │   │   ├── auth.service.ts
    │   │   ├── auth.validation.ts
    │   │   ├── session.model.ts      # Active sessions collection (TTL on expiresAt)
    │   │   └── user.model.ts
    │   ├── cart/
    │   │   ├── cart.controller.ts
    │   │   ├── cart.model.ts         # User & Guest carts (14-day TTL on guest carts)
    │   │   ├── cart.routes.ts
    │   │   ├── cart.service.ts
    │   │   └── cart.validation.ts
    │   ├── payment/
    │   │   ├── order.model.ts
    │   │   ├── payment.controller.ts
    │   │   ├── payment.routes.ts
    │   │   ├── payment.service.ts
    │   │   └── payment.validation.ts
    │   └── product/
    │       ├── product.controller.ts
    │       ├── product.model.ts
    │       ├── product.routes.ts
    │       ├── product.service.ts
    │       └── product.validation.ts
    ├── scripts/
    │   └── seedAdmin.ts              # Idempotent admin seeder
    ├── types/
    │   └── express.d.ts              # Express Request augmentation (req.user, req.guestId)
    └── utils/
        ├── AppError.ts
        ├── apiResponse.ts
        └── asyncHandler.ts
```

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
On Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

Generate strong JWT secrets (recommended for any shared or production environment):
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Update `.env` with your values:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `PORT` | No | `5000` | HTTP server port |
| `CORS_ORIGIN` | No | `*` | Allowed origin(s), comma-separated (e.g. `http://localhost:3000`) |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/ecommerce_platform` | MongoDB connection string |
| `ACCESS_TOKEN_SECRET` | Yes | — | Secret for access JWTs (**min 16 chars**, use 32+ random bytes) |
| `ACCESS_TOKEN_EXPIRES_IN` | No | `15m` | Access token TTL (`15m`, `1h`, etc.) |
| `REFRESH_TOKEN_SECRET` | Yes | — | Secret for refresh JWTs (**min 16 chars**, distinct from access secret) |
| `REFRESH_TOKEN_EXPIRES_IN` | No | `7d` | Refresh token & session TTL (`s`, `m`, `h`, `d`) |
| `ADMIN_NAME` | No | `Platform Admin` | Seeded admin display name |
| `ADMIN_EMAIL` | No | `admin@ecommerce.local` | Seeded admin login email |
| `ADMIN_PASSWORD` | No | `Admin@123456` | Seeded admin password (min 8 chars) |
| `STRIPE_SECRET_KEY` | Yes | — | Stripe Sandbox secret key (`sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | Yes | — | Stripe webhook signing secret (`whsec_...`) |
| `STRIPE_SUCCESS_URL` | No | `http://localhost:3000/checkout/success?session_id={CHECKOUT_SESSION_ID}` | Checkout Session success redirect URL |
| `STRIPE_CANCEL_URL` | No | `http://localhost:3000/checkout/cancel` | Checkout Session cancel redirect URL |

> **Important:** The app validates `.env` at startup using Zod ([`src/config/env.ts`](src/config/env.ts)). Missing or invalid required variables will fail fast with field-level diagnostics.

### 3. Seed the Admin Account
Run the idempotent seeder once (safe to re-run; it will not create duplicate admins):
```bash
npm run seed
```

### 4. Start the Development Server
```bash
npm run dev
```
Verify the server is running:
- Health Check: `GET http://localhost:5000/health`
- Swagger UI: `http://localhost:5000/api-docs`
- OpenAPI JSON: `http://localhost:5000/api-docs.json`

---

## Production Build & Deployment

### Build & Run
```bash
npm run typecheck
npm run build
NODE_ENV=production npm start
```
Compiled JavaScript is emitted to `dist/` and started from `dist/server.js`.

### Production Checklist
- **Secrets**: Set distinct, high-entropy `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`, replace default `ADMIN_PASSWORD`, and configure live/sandbox `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
- **CORS**: Restrict `CORS_ORIGIN` to your exact frontend domain(s) (e.g. `https://shop.yourdomain.com`), not `*`, since `credentials: true` is enabled.
- **Reverse Proxy**: `app.set('trust proxy', 1)` is already enabled so rate limiting and audit IP logging work accurately behind Nginx, Cloudflare, or AWS ALB.
- **Rate Limiting**: Enabled automatically when `NODE_ENV !== 'test'` (`200 req/min` on `/api/v1/*` and `30 req/15min` on `/api/v1/auth/*`).
- **MongoDB Indexes**: `autoIndex` is disabled when `NODE_ENV === 'production'` in [`src/config/db.ts`](src/config/db.ts) to avoid startup index-build overhead. Run `npm run seed` or sync Mongoose indexes once in staging/production before serving traffic so unique and TTL indexes (`users.email`, `sessions.expiresAt`, `products.sku`, `carts.expiresAt`, etc.) exist.
- **Graceful Shutdown**: Handles `SIGINT` and `SIGTERM` by closing the HTTP server and disconnecting Mongoose cleanly.

---

## Stripe Sandbox & Webhook Setup

### Checkout Flow & Backend Auth Gate
1. **Guest adds items to cart**: `POST /api/v1/cart/items` works without an `Authorization` header and returns `data.guestId` (also set in the `x-guest-id` response header and `guestId` cookie).
2. **Unauthenticated payment blocked**: If a guest calls `POST /api/v1/payments/create-payment-intent` or `POST /api/v1/payments/checkout-session` without logging in, the backend blocks the request with **`401 AUTH_REQUIRED`**.
3. **Customer logs in / registers**: Passing `x-guest-id` (header), `guestId` (cookie), or `guestId` (JSON body) automatically merges the guest cart into the customer's account (`"cartMerged": true`). You can also call `POST /api/v1/cart/merge`.
4. **Payment initiation**: Authenticated user calls `/create-payment-intent` (returns `clientSecret`) or `/checkout-session` (returns `checkoutUrl`). Totals are always calculated server-side from MongoDB product prices.
5. **Order finalization**:
   - **Recommended (Webhook)**: Stripe calls `POST /api/v1/payments/webhook` with raw JSON body and `stripe-signature` header. On `payment_intent.succeeded` or `checkout.session.completed`, the order is marked `paid`, product stock is atomically decremented, and the user's cart is cleared idempotently.
   - **Local fallback**: Call `POST /api/v1/payments/confirm/:orderId` with Bearer auth to query Stripe directly and finalize the order.

### Testing Webhooks Locally with Stripe CLI
```bash
stripe login
stripe listen --forward-to localhost:5000/api/v1/payments/webhook
```
Copy the `whsec_...` signing secret output by `stripe listen` into `STRIPE_WEBHOOK_SECRET` in your `.env`, restart the server, and trigger a test event:
```bash
stripe trigger payment_intent.succeeded
```

---

## API Reference

> Explore and execute all endpoints interactively in **Swagger UI** at `http://localhost:5000/api-docs`, or import `http://localhost:5000/api-docs.json` directly into **Postman**.

### Health
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness check |

### Auth (`/api/v1/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Register customer account, create session, auto-merge guest cart |
| `POST` | `/api/v1/auth/login` | Public | Login customer/admin, create session, auto-merge guest cart |
| `POST` | `/api/v1/auth/refresh-token` | Public (Token) | Rotate refresh token and issue new JWT pair |
| `POST` | `/api/v1/auth/logout` | Authenticated | Delete active session (`{ "allSessions": true }` revokes all) |
| `GET` | `/api/v1/auth/me` | Authenticated | Get logged-in user profile |

### Products (`/api/v1/products`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/products` | Public | Paginated list (`page`, `limit`, `q`, `category`, `minPrice`, `maxPrice`, `inStock`, `sort`) |
| `GET` | `/api/v1/products/:id` | Public | Get active product by MongoDB ObjectId |
| `POST` | `/api/v1/products` | Admin | Create product |
| `PATCH` / `PUT` | `/api/v1/products/:id` | Admin | Update product fields |
| `DELETE` | `/api/v1/products/:id` | Admin | Delete product |

### Cart (`/api/v1/cart`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/cart` | Guest or User | Retrieve current cart and computed subtotal |
| `POST` | `/api/v1/cart/items` | Guest or User | Add item (`productId`, `quantity`) with stock validation |
| `PATCH` | `/api/v1/cart/items/:productId` | Guest or User | Set item quantity (`0` removes item) |
| `DELETE` | `/api/v1/cart/items/:productId` | Guest or User | Decrement item count by `1` (or `?quantity=N`, `?all=true`) |
| `DELETE` | `/api/v1/cart` | Guest or User | Clear all items in cart |
| `POST` | `/api/v1/cart/merge` | Authenticated | Explicitly merge a `guestId` cart into the logged-in user cart |

### Payments & Orders (`/api/v1/payments`, `/api/v1/orders`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/payments/create-payment-intent` | Authenticated | Create Order + Stripe `PaymentIntent` (`clientSecret`) |
| `POST` | `/api/v1/payments/checkout-session` | Authenticated | Create Order + Stripe `Checkout Session` (`checkoutUrl`) |
| `POST` | `/api/v1/payments/confirm/:orderId` | Authenticated | Verify payment status directly from Stripe |
| `POST` | `/api/v1/payments/webhook` | Stripe Signature | Handle `payment_intent.succeeded`, `checkout.session.completed`, `payment_intent.payment_failed` |
| `GET` | `/api/v1/orders` | Authenticated | List own orders (or all orders for `admin`) |
| `GET` | `/api/v1/orders/:orderId` | Authenticated | Get order by ID (owner or `admin`) |

---

## Standard Response & Error Format

**Success Envelope:**
```json
{
  "success": true,
  "message": "Operation succeeded",
  "data": {}
}
```

**Error Envelope:**
```json
{
  "success": false,
  "code": "AUTH_REQUIRED",
  "message": "Authentication required before payment. Please log in to complete checkout."
}
```

Common error codes: `VALIDATION_ERROR` (`400`), `INSUFFICIENT_STOCK` (`400`), `EMPTY_CART` (`400`), `AUTH_REQUIRED` (`401`), `SESSION_REVOKED` (`401`), `SESSION_EXPIRED` (`401`), `TOKEN_EXPIRED` (`401`), `FORBIDDEN` (`403`), `NOT_FOUND` (`404`), `DUPLICATE_KEY` (`409`), `RATE_LIMIT_EXCEEDED` (`429`).

---

## Testing & Quality Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start development server with `tsx watch` |
| `npm run typecheck` | Run strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Start compiled production server (`dist/server.js`) |
| `npm run seed` | Seed the admin account idempotently |
| `npm test` | Run integration tests (`tests/api.test.ts`) with Vitest, Supertest, `mongodb-memory-server`, and mocked Stripe SDK calls |
