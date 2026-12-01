import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.ACCESS_TOKEN_SECRET = 'test_access_secret_key_for_vitest_suite_2026';
  process.env.REFRESH_TOKEN_SECRET = 'test_refresh_secret_key_for_vitest_suite_2026';
  process.env.ADMIN_NAME = 'Test Admin';
  process.env.ADMIN_EMAIL = 'admin@test.local';
  process.env.ADMIN_PASSWORD = 'AdminPassword123';
  process.env.STRIPE_SECRET_KEY = 'sk_test_mock_key_for_testing';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_mock_secret';
});

import { createApp } from '../src/app';
import { stripe } from '../src/config/stripe';
import { Session } from '../src/modules/auth/session.model';
import { User } from '../src/modules/auth/user.model';
import { Product } from '../src/modules/product/product.model';
import { seedAdmin } from '../src/scripts/seedAdmin';

const app = createApp();
let mongoServer: MongoMemoryServer;

describe('E-Commerce Platform API', () => {
  let adminToken: string;
  let customerToken: string;
  let customerRefreshToken: string;
  let secondCustomerToken: string;
  let productId: string;
  let guestId: string;
  let createdOrderId: string;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);
    await seedAdmin();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ok');
  });

  it('serves Swagger UI at /api-docs/ and OpenAPI spec at /api-docs.json', async () => {
    const jsonRes = await request(app).get('/api-docs.json');
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe('3.0.3');
    expect(jsonRes.body.paths['/api/v1/auth/register']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/auth/login']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/products']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/cart/items']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/payments/create-payment-intent']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/payments/checkout-session']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/payments/webhook']).toBeDefined();
    expect(jsonRes.body.paths['/api/v1/orders']).toBeDefined();

    const uiRes = await request(app).get('/api-docs/');
    expect(uiRes.status).toBe(200);
    expect(uiRes.text).toContain('swagger-ui');
    expect(uiRes.text).toContain('E-Commerce Platform API Docs');
  });

  it('seeds admin idempotently and allows admin login', async () => {
    await seedAdmin(); // idempotent second call

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPassword123',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    adminToken = res.body.data.accessToken;
  });

  it('registers a new customer with validation and enforces customer role', async () => {
    const invalidRes = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'weak',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.code).toBe('VALIDATION_ERROR');

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Customer',
      email: 'alice@example.com',
      password: 'Password123',
      role: 'admin', // should be ignored/stripped; never grant admin via public register
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('customer');
    customerToken = res.body.data.accessToken;
    customerRefreshToken = res.body.data.refreshToken;

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Duplicate',
      email: 'alice@example.com',
      password: 'Password123',
    });
    expect(dupRes.status).toBe(409);

    const bobRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Bob Customer',
      email: 'bob@example.com',
      password: 'Password123',
    });
    expect(bobRes.status).toBe(201);
    secondCustomerToken = bobRes.body.data.accessToken;
  });

  it('stores sessions in Session collection, rotates refresh tokens, and invalidates on logout/expiry', async () => {
    const rawAlice = await User.findOne({ email: 'alice@example.com' }).lean();
    expect(rawAlice).toBeTruthy();
    expect((rawAlice as Record<string, unknown>).refreshTokens).toBeUndefined();

    const activeSessionsBefore = await Session.countDocuments({ userId: rawAlice!._id });
    expect(activeSessionsBefore).toBe(1);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@example.com');

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh-token')
      .send({ refreshToken: customerRefreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).not.toBe(customerRefreshToken);

    // Reusing old rotated refresh token must fail and wipe user's sessions
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh-token')
      .send({ refreshToken: customerRefreshToken });
    expect(reuseRes.status).toBe(401);
    expect(await Session.countDocuments({ userId: rawAlice!._id })).toBe(0);

    // Re-login Alice to get fresh session
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });
    expect(relogin.status).toBe(200);
    const logoutTestToken = relogin.body.data.accessToken;

    // Logout removes the session doc and immediately rejects that access token
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${logoutTestToken}`)
      .send({});
    expect(logoutRes.status).toBe(200);
    expect(await Session.countDocuments({ userId: rawAlice!._id })).toBe(0);

    const afterLogoutMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${logoutTestToken}`);
    expect(afterLogoutMe.status).toBe(401);
    expect(afterLogoutMe.body.code).toBe('SESSION_REVOKED');

    // Login again, expire session in DB, verify it gets deleted and returns 401 SESSION_EXPIRED
    const relogin2 = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });
    expect(relogin2.status).toBe(200);
    const expiredSessionToken = relogin2.body.data.accessToken;
    await Session.updateMany(
      { userId: rawAlice!._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    const expiredMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredSessionToken}`);
    expect(expiredMe.status).toBe(401);
    expect(expiredMe.body.code).toBe('SESSION_EXPIRED');
    expect(await Session.countDocuments({ userId: rawAlice!._id })).toBe(0);

    // Fresh login for subsequent tests
    const relogin3 = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123',
    });
    expect(relogin3.status).toBe(200);
    customerToken = relogin3.body.data.accessToken;
    customerRefreshToken = relogin3.body.data.refreshToken;
  });

  it('enforces RBAC on Product CRUD and supports public listing/filtering', async () => {
    // Customer cannot create product
    const forbiddenRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        name: 'Wireless Headphones',
        description: 'Studio quality wireless noise-cancelling headphones',
        price: 199.99,
        category: 'electronics',
        sku: 'WH-1000',
        stock: 10,
      });
    expect(forbiddenRes.status).toBe(403);

    // Admin creates product
    const createRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Wireless Headphones',
        description: 'Studio quality wireless noise-cancelling headphones',
        price: 199.99,
        category: 'electronics',
        sku: 'WH-1000',
        stock: 10,
        images: ['https://example.com/headphones.png'],
      });
    expect(createRes.status).toBe(201);
    productId = createRes.body.data._id;

    // Public list & get
    const listRes = await request(app).get('/api/v1/products?category=electronics&sort=price_asc');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);

    const getRes = await request(app).get(`/api/v1/products/${productId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.sku).toBe('WH-1000');

    // Admin updates product
    const patchRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 149.5 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.price).toBe(149.5);
  });

  it('allows guest to add/update cart without login, but blocks payment with 401 before login', async () => {
    // Guest adds product to cart without Authorization header
    const addRes = await request(app).post('/api/v1/cart/items').send({
      productId,
      quantity: 2,
    });
    expect(addRes.status).toBe(200);
    expect(addRes.body.data.ownerType).toBe('guest');
    expect(addRes.body.data.totalItems).toBe(2);
    expect(addRes.body.data.subtotal).toBe(299);
    guestId = addRes.body.data.guestId;
    expect(guestId).toBeTruthy();

    // Add 1 more unit (total 3), then DELETE removes 1 count (back to 2)
    const addOneMore = await request(app)
      .post('/api/v1/cart/items')
      .set('x-guest-id', guestId)
      .send({ productId, quantity: 1 });
    expect(addOneMore.status).toBe(200);
    expect(addOneMore.body.data.totalItems).toBe(3);

    const decRes = await request(app)
      .delete(`/api/v1/cart/items/${productId}`)
      .set('x-guest-id', guestId);
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.totalItems).toBe(2);
    expect(decRes.body.data.subtotal).toBe(299);

    // Exceeding stock is rejected
    const overStockRes = await request(app)
      .post('/api/v1/cart/items')
      .set('x-guest-id', guestId)
      .send({ productId, quantity: 20 });
    expect(overStockRes.status).toBe(400);
    expect(overStockRes.body.code).toBe('INSUFFICIENT_STOCK');

    // Guest tries to pay without login -> backend blocks with 401
    const unauthIntentRes = await request(app)
      .post('/api/v1/payments/create-payment-intent')
      .set('x-guest-id', guestId)
      .send({});
    expect(unauthIntentRes.status).toBe(401);
    expect(unauthIntentRes.body.code).toBe('AUTH_REQUIRED');

    const unauthSessionRes = await request(app)
      .post('/api/v1/payments/checkout-session')
      .set('x-guest-id', guestId)
      .send({});
    expect(unauthSessionRes.status).toBe(401);
    expect(unauthSessionRes.body.code).toBe('AUTH_REQUIRED');
  });

  it('merges guest cart on login, creates Stripe PaymentIntent & Checkout Session, and finalizes on webhook', async () => {
    // Guest logs in with x-guest-id -> guest cart auto-merges into customer cart
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('x-guest-id', guestId)
      .send({
        email: 'alice@example.com',
        password: 'Password123',
      });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.cartMerged).toBe(true);
    customerToken = loginRes.body.data.accessToken;

    const cartRes = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cartRes.status).toBe(200);
    expect(cartRes.body.data.ownerType).toBe('user');
    expect(cartRes.body.data.totalItems).toBe(2);
    expect(cartRes.body.data.subtotal).toBe(299);

    // Mock Stripe API calls
    const createIntentSpy = vi
      .spyOn(stripe.paymentIntents, 'create')
      .mockResolvedValue({
        id: 'pi_test_123456',
        client_secret: 'pi_test_123456_secret_abc',
      } as never);

    const createSessionSpy = vi
      .spyOn(stripe.checkout.sessions, 'create')
      .mockResolvedValue({
        id: 'cs_test_123456',
        url: 'https://checkout.stripe.com/c/pay/cs_test_123456',
        payment_intent: 'pi_test_checkout_999',
      } as never);

    // Authenticated user initiates PaymentIntent
    const intentRes = await request(app)
      .post('/api/v1/payments/create-payment-intent')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});

    expect(intentRes.status).toBe(201);
    expect(createIntentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 29900,
        currency: 'usd',
      })
    );
    expect(intentRes.body.data.clientSecret).toBe('pi_test_123456_secret_abc');
    createdOrderId = intentRes.body.data.orderId;

    // Also verify Checkout Session creation
    const sessionRes = await request(app)
      .post('/api/v1/payments/checkout-session')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(sessionRes.status).toBe(201);
    expect(createSessionSpy).toHaveBeenCalledTimes(1);
    expect(sessionRes.body.data.checkoutUrl).toContain('checkout.stripe.com');

    // Mock Stripe webhook verification & trigger payment_intent.succeeded
    vi.spyOn(stripe.webhooks, 'constructEvent').mockReturnValue({
      id: 'evt_test_1',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_test_123456',
          metadata: {
            orderId: createdOrderId,
          },
        },
      },
    } as never);

    const webhookRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('stripe-signature', 't=123,v1=mock')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ id: 'evt_test_1' }));
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.received).toBe(true);

    // Verify order is paid, stock decremented (10 -> 8), and cart cleared
    const orderRes = await request(app)
      .get(`/api/v1/orders/${createdOrderId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(orderRes.status).toBe(200);
    expect(orderRes.body.data.status).toBe('paid');

    const updatedProduct = await Product.findById(productId).lean();
    expect(updatedProduct?.stock).toBe(8);

    const clearedCartRes = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(clearedCartRes.body.data.items).toEqual([]);

    // Another customer cannot view Alice's order
    const otherOrderRes = await request(app)
      .get(`/api/v1/orders/${createdOrderId}`)
      .set('Authorization', `Bearer ${secondCustomerToken}`);
    expect(otherOrderRes.status).toBe(403);
  });

  it('allows admin to delete product', async () => {
    const delRes = await request(app)
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const getRes = await request(app).get(`/api/v1/products/${productId}`);
    expect(getRes.status).toBe(404);
  });
});
