# TGMS Guide Service

Production-ready Guide Service for the Tour Guide Management System (TGMS). Built with Azure Functions, Express.js, TypeScript, and Prisma ORM.

## Features

- **Guide Profile Management**: Create, update, search, and view guide profiles
- **License Management**: Upload, verify, and manage guide licenses
- **Area Management**: Geographic service area management
- **Availability Management**: Calendar-based availability scheduling
- **Review Display**: View guide reviews and ratings
- **File Uploads**: Azure Blob Storage integration for document/photo uploads
- **JWT Authentication**: Validates tokens from TGMS Auth Service
- **Role-Based Access Control**: ADMIN, GUIDE, TOURIST roles

## Tech Stack

- **Runtime**: Bun.js / Node.js 20+
- **Framework**: Express.js 4.x
- **Cloud**: Azure Functions v4
- **Database**: PostgreSQL with Prisma ORM
- **Validation**: Zod
- **Authentication**: JWT (jsonwebtoken)
- **Storage**: Azure Blob Storage

## Project Structure

```
tgms-guide-service/
├── src/
│   ├── functions/          # Azure Functions entry points
│   │   └── index.ts        # HTTP trigger handlers
│   ├── routes/             # Express route handlers
│   │   ├── guideRoutes.ts
│   │   ├── licenseRoutes.ts
│   │   ├── areaRoutes.ts
│   │   ├── availabilityRoutes.ts
│   │   ├── uploadRoutes.ts
│   │   └── healthRoutes.ts
│   ├── services/           # Business logic layer
│   │   ├── guideService.ts
│   │   ├── licenseService.ts
│   │   ├── areaService.ts
│   │   ├── availabilityService.ts
│   │   └── reviewService.ts
│   ├── middleware/         # Express middleware
│   │   ├── auth.ts         # JWT validation
│   │   ├── validation.ts   # Request validation
│   │   ├── errorHandler.ts # Error handling
│   │   └── errors.ts       # Custom error classes
│   ├── lib/                # Utilities
│   │   ├── prisma.ts       # Prisma client singleton
│   │   ├── jwt.ts          # JWT utilities
│   │   ├── storage.ts      # Azure Blob Storage
│   │   └── logger.ts       # Logging utility
│   ├── validators/         # Zod validation schemas
│   │   └── schemas.ts
│   ├── types/              # TypeScript types
│   │   └── index.ts
│   └── app.ts              # Express app configuration
├── prisma/
│   └── schema.prisma       # Database schema
├── package.json
├── tsconfig.json
├── host.json               # Azure Functions config
└── local.settings.json     # Local environment config
```

## API Endpoints

### Health Check
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/health | - | Basic health check |
| GET | /api/health/ready | - | Readiness check (includes DB) |
| GET | /api/health/live | - | Liveness check |

### Guide Profile
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/guides | GUIDE | Create guide profile |
| GET | /api/guides/me | GUIDE | Get own profile |
| PUT | /api/guides/me | GUIDE | Update own profile |
| DELETE | /api/guides/me | GUIDE | Deactivate profile |
| GET | /api/guides | PUBLIC | Search guides |
| GET | /api/guides/:id | PUBLIC | Get guide public profile |
| GET | /api/guides/:id/reviews | PUBLIC | Get guide reviews |
| GET | /api/guides/:id/review-summary | PUBLIC | Get review statistics |

### Licenses
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/guides/me/licenses | GUIDE | Upload license |
| GET | /api/guides/me/licenses | GUIDE | List own licenses |
| GET | /api/guides/me/licenses/:id | GUIDE | Get license details |
| DELETE | /api/guides/me/licenses/:id | GUIDE | Delete pending license |
| GET | /api/admin/licenses/pending | ADMIN | List pending licenses |
| PUT | /api/licenses/:id/verify | ADMIN | Verify/reject license |

### Areas
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/areas | PUBLIC | Search areas |
| GET | /api/areas/:id | PUBLIC | Get area details |
| GET | /api/areas/popular | PUBLIC | Get popular areas |
| GET | /api/areas/countries/:code/regions | PUBLIC | Get regions by country |
| POST | /api/guides/me/areas | GUIDE | Add service area |
| DELETE | /api/guides/me/areas/:areaId | GUIDE | Remove service area |
| GET | /api/guides/:id/areas | PUBLIC | Get guide's areas |

### Availability
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/guides/:id/availability | PUBLIC | Get availability calendar |
| GET | /api/guides/:id/available-dates | PUBLIC | Get available dates |
| GET | /api/guides/:id/check-availability | PUBLIC | Check availability for range |
| PUT | /api/guides/me/availability | GUIDE | Set single date availability |
| POST | /api/guides/me/availability/bulk | GUIDE | Bulk set availability |

### File Uploads
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/uploads/presigned-url | GUIDE | Get upload URL |

## Setup

### Prerequisites
- Bun.js (or Node.js 20+)
- PostgreSQL database
- Azure Functions Core Tools
- Azure Storage Account (for file uploads)

### Installation

```bash
# Install dependencies
bun install

# Generate Prisma client
bun run prisma:generate

# Push schema to database (development)
bun run db:push

# Or run migrations (production)
bun run prisma:migrate
```

### Configuration

Copy `.env.example` to `.env` and configure:

```env
# Database
DATABASE_URL=postgresql://user:pass@host:5432/tgms_db

# JWT (must match Auth Service)
JWT_SECRET=your-32-char-minimum-secret
JWT_ISSUER=tgms-auth-service

# Azure Storage
AZURE_STORAGE_CONNECTION_STRING=your-connection-string
AZURE_STORAGE_CONTAINER_NAME=tgms-files

# CORS
CORS_ORIGIN=http://localhost:3000
```

### Development

```bash
# Build TypeScript
bun run build

# Start Azure Functions locally
bun run start

# Watch mode development
bun run dev
```

### Production Deployment

```bash
# Build for production
bun run build

# Deploy to Azure (using Azure CLI)
az functionapp deployment source config-zip \
  -g <resource-group> \
  -n <function-app-name> \
  --src <zip-file>
```

## Error Response Format

All errors follow a consistent format matching the Auth Service:

```json
{
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/guides",
  "timestamp": "2024-01-20T14:22:00Z",
  "validationErrors": {
    "title": "Title must not exceed 200 characters"
  }
}
```

## Authentication

The service validates JWT tokens issued by TGMS Auth Service. Include the token in requests:

```
Authorization: Bearer <jwt-token>
```

JWT payload structure:
```json
{
  "sub": "user@email.com",
  "userId": "uuid-string",
  "roles": ["ROLE_GUIDE"],
  "iss": "tgms-auth-service",
  "iat": 1703318400,
  "exp": 1703404800
}
```

## License

MIT
