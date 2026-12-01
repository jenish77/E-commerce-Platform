import type { JsonObject } from 'swagger-ui-express';
import { env } from './env';

export const swaggerSpec: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'E-Commerce Platform API',
    version: '1.0.0',
    description:
      'Modular Node.js + TypeScript + MongoDB E-Commerce API featuring JWT session-based authentication (`ACCESS_TOKEN_SECRET` & `REFRESH_TOKEN_SECRET`), RBAC Product CRUD, guest-friendly Cart with auto-merge, and Stripe Payment integration with backend login enforcement before payment.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Customer registration, login, session management, and JWT rotation' },
    { name: 'Products', description: 'Public product catalog and Admin-only CRUD operations' },
    { name: 'Cart', description: 'Guest & authenticated shopping cart operations' },
    { name: 'Payments', description: 'Stripe PaymentIntents, Checkout Sessions, and Webhooks (login required)' },
    { name: 'Orders', description: 'Customer and Admin order tracking' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token issued by /api/v1/auth/login or /api/v1/auth/register',
      },
      guestIdHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-guest-id',
        description: 'UUIDv4 guest cart identifier returned by POST /api/v1/cart/items',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string', example: 'Validation failed' },
          details: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                path: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '674b1f2c9d8f4a0012345678' },
          name: { type: 'string', example: 'Alice Customer' },
          email: { type: 'string', format: 'email', example: 'alice@example.com' },
          role: { type: 'string', enum: ['customer', 'admin'], example: 'customer' },
          isActive: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Login successful' },
          data: {
            type: 'object',
            properties: {
              user: { $ref: '#/components/schemas/User' },
              accessToken: { type: 'string' },
              refreshToken: { type: 'string' },
              cartMerged: { type: 'boolean', example: false },
            },
          },
        },
      },
      Product: {
        type: 'object',
        properties: {
          _id: { type: 'string', example: '674b1f2c9d8f4a0012345679' },
          name: { type: 'string', example: 'Wireless Headphones' },
          slug: { type: 'string', example: 'wireless-headphones' },
          description: { type: 'string', example: 'Studio quality wireless noise-cancelling headphones' },
          price: { type: 'number', example: 199.99 },
          currency: { type: 'string', example: 'usd' },
          category: { type: 'string', example: 'electronics' },
          sku: { type: 'string', example: 'WH-1000' },
          stock: { type: 'integer', example: 25 },
          images: {
            type: 'array',
            items: { type: 'string', format: 'uri' },
          },
          isActive: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      CreateProductRequest: {
        type: 'object',
        required: ['name', 'description', 'price', 'category', 'sku', 'stock'],
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 160, example: 'Wireless Headphones' },
          description: { type: 'string', minLength: 5, maxLength: 4000, example: 'Studio quality wireless noise-cancelling headphones' },
          price: { type: 'number', minimum: 0.01, example: 199.99 },
          currency: { type: 'string', minLength: 3, maxLength: 3, default: 'usd', example: 'usd' },
          category: { type: 'string', minLength: 2, maxLength: 60, example: 'electronics' },
          sku: { type: 'string', minLength: 2, maxLength: 60, example: 'WH-1000' },
          stock: { type: 'integer', minimum: 0, example: 25 },
          images: {
            type: 'array',
            items: { type: 'string', format: 'uri' },
            example: ['https://example.com/images/wh-1000.png'],
          },
          isActive: { type: 'boolean', default: true },
        },
      },
      UpdateProductRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 160 },
          description: { type: 'string', minLength: 5, maxLength: 4000 },
          price: { type: 'number', minimum: 0.01 },
          currency: { type: 'string', minLength: 3, maxLength: 3 },
          category: { type: 'string', minLength: 2, maxLength: 60 },
          sku: { type: 'string', minLength: 2, maxLength: 60 },
          stock: { type: 'integer', minimum: 0 },
          images: { type: 'array', items: { type: 'string', format: 'uri' } },
          isActive: { type: 'boolean' },
        },
      },
      CartItem: {
        type: 'object',
        properties: {
          productId: { type: 'string', example: '674b1f2c9d8f4a0012345679' },
          name: { type: 'string', example: 'Wireless Headphones' },
          slug: { type: 'string', example: 'wireless-headphones' },
          sku: { type: 'string', example: 'WH-1000' },
          unitPrice: { type: 'number', example: 199.99 },
          currency: { type: 'string', example: 'usd' },
          quantity: { type: 'integer', example: 2 },
          lineTotal: { type: 'number', example: 399.98 },
          availableStock: { type: 'integer', example: 25 },
          image: { type: 'string' },
        },
      },
      Cart: {
        type: 'object',
        properties: {
          id: { type: 'string', nullable: true },
          ownerType: { type: 'string', enum: ['user', 'guest'], example: 'guest' },
          guestId: { type: 'string', format: 'uuid' },
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/CartItem' },
          },
          totalItems: { type: 'integer', example: 2 },
          subtotal: { type: 'number', example: 399.98 },
          currency: { type: 'string', example: 'usd' },
        },
      },
      OrderItem: {
        type: 'object',
        properties: {
          productId: { type: 'string' },
          name: { type: 'string' },
          sku: { type: 'string' },
          unitPrice: { type: 'number' },
          quantity: { type: 'integer' },
          lineTotal: { type: 'number' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          userId: { type: 'string' },
          items: { type: 'array', items: { $ref: '#/components/schemas/OrderItem' } },
          currency: { type: 'string', example: 'usd' },
          subtotal: { type: 'number', example: 399.98 },
          totalAmount: { type: 'number', example: 399.98 },
          totalAmountCents: { type: 'integer', example: 39998 },
          status: {
            type: 'string',
            enum: ['pending', 'paid', 'failed', 'cancelled', 'refunded'],
            example: 'pending',
          },
          paymentProvider: { type: 'string', example: 'stripe' },
          paymentMethod: { type: 'string', enum: ['payment_intent', 'checkout_session'] },
          stripePaymentIntentId: { type: 'string' },
          stripeCheckoutSessionId: { type: 'string' },
          paidAt: { type: 'string', format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check endpoint',
        responses: {
          '200': {
            description: 'Server is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    status: { type: 'string', example: 'ok' },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },

    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new customer account',
        description:
          'Creates a customer user (role is always customer), opens a session in the sessions collection, issues access & refresh tokens, and merges any guest cart if guestId is supplied.',
        parameters: [
          {
            in: 'header',
            name: 'x-guest-id',
            schema: { type: 'string', format: 'uuid' },
            required: false,
            description: 'Optional guest cart UUID to merge after registration',
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 80, example: 'Alice Customer' },
                  email: { type: 'string', format: 'email', example: 'alice@example.com' },
                  password: {
                    type: 'string',
                    minLength: 8,
                    maxLength: 72,
                    example: 'Password123',
                    description: 'Must contain at least 8 chars, 1 letter, and 1 number',
                  },
                  guestId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Customer registered',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          '400': {
            description: 'Validation failed',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
          '409': {
            description: 'Email already registered',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },

    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login customer or seeded admin',
        description:
          'Authenticates credentials, creates a session document in sessions, issues access & refresh tokens, and automatically merges any guest cart if guestId is provided.',
        parameters: [
          {
            in: 'header',
            name: 'x-guest-id',
            schema: { type: 'string', format: 'uuid' },
            required: false,
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'alice@example.com' },
                  password: { type: 'string', example: 'Password123' },
                  guestId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login successful',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          '401': {
            description: 'Invalid credentials',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },

    '/api/v1/auth/refresh-token': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue new JWT pair',
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  refreshToken: { type: 'string', description: 'Required if not sent via refreshToken HTTP-only cookie' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Tokens rotated successfully',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          '401': {
            description: 'Invalid, expired, or revoked refresh token',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },

    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Logout and remove active session from database',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  allSessions: {
                    type: 'boolean',
                    default: false,
                    description: 'Set true to revoke all sessions for this user across all devices',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Logged out successfully' },
          '401': {
            description: 'Unauthorized or session already revoked',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },

    '/api/v1/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Current user profile',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          '401': { description: 'Unauthorized' },
        },
      },
    },

    '/api/v1/products': {
      get: {
        tags: ['Products'],
        summary: 'List products with pagination, search, and filters (Public)',
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 12 } },
          { in: 'query', name: 'q', schema: { type: 'string' }, description: 'Full-text search query' },
          { in: 'query', name: 'category', schema: { type: 'string' } },
          { in: 'query', name: 'minPrice', schema: { type: 'number', minimum: 0 } },
          { in: 'query', name: 'maxPrice', schema: { type: 'number', minimum: 0 } },
          { in: 'query', name: 'inStock', schema: { type: 'string', enum: ['true', 'false'] } },
          {
            in: 'query',
            name: 'sort',
            schema: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'name_asc'], default: 'newest' },
          },
        ],
        responses: {
          '200': {
            description: 'Paginated products list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
                    meta: {
                      type: 'object',
                      properties: {
                        pagination: {
                          type: 'object',
                          properties: {
                            page: { type: 'integer' },
                            limit: { type: 'integer' },
                            total: { type: 'integer' },
                            totalPages: { type: 'integer' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Products'],
        summary: 'Create a new product (Admin only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateProductRequest' },
            },
          },
        },
        responses: {
          '201': { description: 'Product created' },
          '400': { description: 'Validation error' },
          '401': { description: 'Authentication required' },
          '403': { description: 'Admin role required' },
          '409': { description: 'Duplicate SKU' },
        },
      },
    },

    '/api/v1/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Get a single product by ID (Public)',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        responses: {
          '200': {
            description: 'Product details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/Product' },
                  },
                },
              },
            },
          },
          '404': { description: 'Product not found' },
        },
      },
      patch: {
        tags: ['Products'],
        summary: 'Partially update a product (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateProductRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Product updated' },
          '401': { description: 'Authentication required' },
          '403': { description: 'Admin role required' },
          '404': { description: 'Product not found' },
        },
      },
      put: {
        tags: ['Products'],
        summary: 'Update a product (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateProductRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Product updated' },
          '401': { description: 'Authentication required' },
          '403': { description: 'Admin role required' },
          '404': { description: 'Product not found' },
        },
      },
      delete: {
        tags: ['Products'],
        summary: 'Delete a product (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        responses: {
          '200': { description: 'Product deleted' },
          '401': { description: 'Authentication required' },
          '403': { description: 'Admin role required' },
          '404': { description: 'Product not found' },
        },
      },
    },

    '/api/v1/cart': {
      get: {
        tags: ['Cart'],
        summary: 'Get current cart (Guest or Logged-in User)',
        security: [{}, { bearerAuth: [] }, { guestIdHeader: [] }],
        responses: {
          '200': {
            description: 'Cart retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/Cart' },
                  },
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ['Cart'],
        summary: 'Clear all items in cart (Guest or Logged-in User)',
        security: [{}, { bearerAuth: [] }, { guestIdHeader: [] }],
        responses: {
          '200': { description: 'Cart cleared' },
        },
      },
    },

    '/api/v1/cart/items': {
      post: {
        tags: ['Cart'],
        summary: 'Add product to cart (Works without login)',
        description:
          'Guests can add items without logging in (a guestId UUID is auto-generated and returned in data.guestId, x-guest-id header, and guestId cookie). Logged-in users attach items directly to their userId cart.',
        security: [{}, { bearerAuth: [] }, { guestIdHeader: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['productId'],
                properties: {
                  productId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$', example: '674b1f2c9d8f4a0012345679' },
                  quantity: { type: 'integer', minimum: 1, maximum: 100, default: 1, example: 2 },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Item added to cart',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/Cart' },
                  },
                },
              },
            },
          },
          '400': { description: 'Validation error or insufficient stock' },
          '404': { description: 'Product not found' },
        },
      },
    },

    '/api/v1/cart/items/{productId}': {
      patch: {
        tags: ['Cart'],
        summary: 'Set exact quantity for a cart item (0 removes item)',
        security: [{}, { bearerAuth: [] }, { guestIdHeader: [] }],
        parameters: [
          { in: 'path', name: 'productId', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['quantity'],
                properties: {
                  quantity: { type: 'integer', minimum: 0, maximum: 100, example: 3 },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Cart item updated' },
          '400': { description: 'Insufficient stock or validation error' },
          '404': { description: 'Cart or item not found' },
        },
      },
      delete: {
        tags: ['Cart'],
        summary: 'Decrease item quantity by 1 (or remove all with ?all=true)',
        security: [{}, { bearerAuth: [] }, { guestIdHeader: [] }],
        parameters: [
          { in: 'path', name: 'productId', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
          {
            in: 'query',
            name: 'all',
            required: false,
            schema: { type: 'string', enum: ['true', 'false'] },
            description: 'Set true to remove the entire item line regardless of quantity',
          },
          {
            in: 'query',
            name: 'quantity',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 100 },
            description: 'Optional count to subtract (defaults to 1)',
          },
        ],
        responses: {
          '200': { description: 'Item quantity decreased or removed' },
          '404': { description: 'Cart or item not found' },
        },
      },
    },

    '/api/v1/cart/merge': {
      post: {
        tags: ['Cart'],
        summary: 'Merge guest cart into logged-in customer cart',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  guestId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Guest cart merged' },
          '400': { description: 'Missing guestId' },
          '401': { description: 'Authentication required' },
        },
      },
    },

    '/api/v1/payments/create-payment-intent': {
      post: {
        tags: ['Payments'],
        summary: 'Create Stripe PaymentIntent (Login required)',
        description:
          'Backend strictly validates JWT authentication before creating any Stripe payment. Unauthenticated guests are rejected with 401 AUTH_REQUIRED.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  guestId: {
                    type: 'string',
                    format: 'uuid',
                    description: 'Optional guest cart ID to merge right before computing checkout total',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'PaymentIntent and pending Order created' },
          '400': { description: 'Empty cart or insufficient stock' },
          '401': {
            description: 'Authentication required before payment',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },

    '/api/v1/payments/checkout-session': {
      post: {
        tags: ['Payments'],
        summary: 'Create Stripe Checkout Session (Login required)',
        description:
          'Backend strictly validates JWT authentication before creating a Stripe Checkout Session. Unauthenticated guests receive 401 AUTH_REQUIRED.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  guestId: { type: 'string', format: 'uuid' },
                  successUrl: { type: 'string', format: 'uri' },
                  cancelUrl: { type: 'string', format: 'uri' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Checkout Session URL and pending Order created' },
          '400': { description: 'Empty cart or insufficient stock' },
          '401': { description: 'Authentication required before payment' },
        },
      },
    },

    '/api/v1/payments/confirm/{orderId}': {
      post: {
        tags: ['Payments'],
        summary: 'Verify and sync payment status directly from Stripe (Login required)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'orderId', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        responses: {
          '200': { description: 'Order payment status checked/finalized' },
          '401': { description: 'Authentication required' },
          '403': { description: 'Order belongs to another user' },
          '404': { description: 'Order not found' },
        },
      },
    },

    '/api/v1/payments/webhook': {
      post: {
        tags: ['Payments'],
        summary: 'Stripe Webhook listener (raw JSON + stripe-signature)',
        parameters: [
          { in: 'header', name: 'stripe-signature', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
        responses: {
          '200': { description: 'Webhook processed' },
          '400': { description: 'Missing or invalid Stripe webhook signature' },
        },
      },
    },

    '/api/v1/orders': {
      get: {
        tags: ['Orders'],
        summary: 'List orders (customer sees own orders; admin sees all)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
        ],
        responses: {
          '200': {
            description: 'Paginated orders list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/Order' } },
                  },
                },
              },
            },
          },
          '401': { description: 'Authentication required' },
        },
      },
    },

    '/api/v1/orders/{orderId}': {
      get: {
        tags: ['Orders'],
        summary: 'Get a single order by ID',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'orderId', required: true, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' } },
        ],
        responses: {
          '200': {
            description: 'Order details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/Order' },
                  },
                },
              },
            },
          },
          '401': { description: 'Authentication required' },
          '403': { description: 'Forbidden' },
          '404': { description: 'Order not found' },
        },
      },
    },
  },
};
