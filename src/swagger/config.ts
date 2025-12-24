/**
 * Swagger/OpenAPI Configuration
 * Auto-generates API documentation from JSDoc comments
 */

import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'TGMS Guide Service API',
      version: '1.0.0',
      description: `
## Tour Guide Management System - Guide Service

This API provides endpoints for managing tour guides, their profiles, licenses, 
availability, and administrative operations.

### Features
- **Guide Profiles**: Create, update, and search guide profiles
- **License Management**: Upload and verify guide licenses
- **Availability**: Manage guide calendar and availability
- **Areas**: Manage service areas where guides can operate
- **Reviews**: View guide ratings and reviews
- **Admin Operations**: Verify guides, manage licenses, suspend accounts

### Authentication
Most endpoints require JWT authentication. Include the token in the Authorization header:
\`\`\`
Authorization: Bearer <your-jwt-token>
\`\`\`

### Rate Limiting
- Search endpoints: 100 requests/15 minutes
- Standard endpoints: 200 requests/15 minutes
- Upload endpoints: 20 requests/15 minutes
- Admin endpoints: 100 requests/15 minutes
      `,
      contact: {
        name: 'TGMS Development Team',
        email: 'dev@tgms.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:7071/api',
        description: 'Local Development Server (Azure Functions)',
      },
      {
        url: 'http://localhost:3000/api',
        description: 'Local Development Server (Express)',
      },
      {
        url: 'https://tgms-guide.azurewebsites.net/api',
        description: 'Production Server',
      },
    ],
    tags: [
      {
        name: 'Health',
        description: 'Health check endpoints',
      },
      {
        name: 'Guides',
        description: 'Guide profile management',
      },
      {
        name: 'Licenses',
        description: 'License upload and verification',
      },
      {
        name: 'Availability',
        description: 'Guide availability and calendar',
      },
      {
        name: 'Areas',
        description: 'Geographic service areas',
      },
      {
        name: 'Reviews',
        description: 'Guide reviews and ratings',
      },
      {
        name: 'Uploads',
        description: 'File upload operations',
      },
      {
        name: 'Admin',
        description: 'Administrative operations (requires ADMIN role)',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT token obtained from authentication service',
        },
      },
      schemas: {
        // Common schemas
        UUID: {
          type: 'string',
          format: 'uuid',
          example: '123e4567-e89b-12d3-a456-426614174000',
        },
        Date: {
          type: 'string',
          format: 'date',
          example: '2024-12-25',
        },
        DateTime: {
          type: 'string',
          format: 'date-time',
          example: '2024-12-25T10:30:00Z',
        },
        CurrencyCode: {
          type: 'string',
          minLength: 3,
          maxLength: 3,
          example: 'LKR',
        },

        // Success Response
        SuccessResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            data: { type: 'object' },
            message: { type: 'string' },
          },
        },

        // Error Response
        ErrorResponse: {
          type: 'object',
          properties: {
            status: { type: 'integer', example: 400 },
            error: { type: 'string', example: 'Bad Request' },
            message: { type: 'string', example: 'Validation failed' },
            path: { type: 'string', example: '/api/guides' },
            timestamp: { type: 'string', format: 'date-time' },
            validationErrors: {
              type: 'object',
              additionalProperties: { type: 'string' },
            },
          },
        },

        // Pagination
        PaginatedResponse: {
          type: 'object',
          properties: {
            content: { type: 'array', items: {} },
            pageNumber: { type: 'integer', example: 0 },
            pageSize: { type: 'integer', example: 20 },
            totalElements: { type: 'integer', example: 100 },
            totalPages: { type: 'integer', example: 5 },
            first: { type: 'boolean', example: true },
            last: { type: 'boolean', example: false },
            empty: { type: 'boolean', example: false },
          },
        },

        // Guide Schemas
        GuideProfile: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            userId: { $ref: '#/components/schemas/UUID' },
            title: { type: 'string', example: 'Professional Tour Guide', nullable: true },
            bio: {
              type: 'string',
              example: 'Experienced guide with 10+ years...',
              nullable: true,
            },
            languages: {
              type: 'array',
              items: { type: 'string' },
              example: ['English', 'Sinhala'],
            },
            perDayRate: { type: 'number', example: 150.0, nullable: true },
            currencyCode: { type: 'string', example: 'USD', nullable: true },
            profileCompleteScore: {
              type: 'integer',
              minimum: 0,
              maximum: 100,
              example: 85,
            },
            verified: { type: 'boolean', example: true },
            photos: { type: 'array', items: { type: 'string', format: 'uri' } },
            createdAt: { $ref: '#/components/schemas/DateTime' },
            lastActiveAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        GuidePublicProfile: {
          allOf: [
            { $ref: '#/components/schemas/GuideProfile' },
            {
              type: 'object',
              properties: {
                user: {
                  type: 'object',
                  properties: {
                    id: { $ref: '#/components/schemas/UUID' },
                    name: { type: 'string', example: 'John Doe' },
                  },
                },
                areas: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/AreaSummary' },
                },
                averageRating: { type: 'number', example: 4.5, nullable: true },
                reviewCount: { type: 'integer', example: 42 },
              },
            },
          ],
        },

        CreateGuideInput: {
          type: 'object',
          properties: {
            title: { type: 'string', maxLength: 200, example: 'Professional Tour Guide' },
            bio: {
              type: 'string',
              maxLength: 5000,
              example: 'Experienced guide specializing in...',
            },
            languages: {
              type: 'array',
              items: { type: 'string', maxLength: 50 },
              maxItems: 20,
              example: ['English', 'Sinhala', 'Tamil'],
            },
            perDayRate: { type: 'number', minimum: 0, example: 150.0 },
            currencyCode: { $ref: '#/components/schemas/CurrencyCode' },
            photos: {
              type: 'array',
              items: { type: 'string', format: 'uri' },
              maxItems: 10,
            },
          },
        },

        GuideSearchParams: {
          type: 'object',
          properties: {
            countryCode: { type: 'string', minLength: 2, maxLength: 2, example: 'LK' },
            regionCode: { type: 'string', example: 'WP' },
            city: { type: 'string', example: 'Colombo' },
            areaId: { $ref: '#/components/schemas/UUID' },
            minRate: { type: 'number', example: 50 },
            maxRate: { type: 'number', example: 500 },
            currencyCode: { $ref: '#/components/schemas/CurrencyCode' },
            languages: { type: 'string', example: 'English,Sinhala' },
            verified: { type: 'boolean' },
            available: { type: 'boolean' },
            startDate: { $ref: '#/components/schemas/Date' },
            endDate: { $ref: '#/components/schemas/Date' },
            page: { type: 'integer', minimum: 0, default: 0 },
            pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            sortBy: { type: 'string', enum: ['rating', 'rate', 'reviews', 'newest'] },
            sortOrder: { type: 'string', enum: ['asc', 'desc'] },
          },
        },

        GuideStatistics: {
          type: 'object',
          properties: {
            overview: {
              type: 'object',
              properties: {
                totalBookings: { type: 'integer' },
                completedBookings: { type: 'integer' },
                cancelledBookings: { type: 'integer' },
                pendingBookings: { type: 'integer' },
                totalEarnings: { type: 'number' },
                currencyCode: { type: 'string' },
              },
            },
            currentPeriod: {
              type: 'object',
              properties: {
                period: { type: 'string', enum: ['week', 'month', 'year', 'all'] },
                bookings: { type: 'integer' },
                earnings: { type: 'number' },
                avgBookingValue: { type: 'number' },
              },
            },
            ratings: {
              type: 'object',
              properties: {
                averageRating: { type: 'number', nullable: true },
                totalReviews: { type: 'integer' },
                ratingDistribution: {
                  type: 'object',
                  additionalProperties: { type: 'integer' },
                },
                recentTrend: { type: 'string', enum: ['up', 'down', 'stable'] },
              },
            },
            performance: {
              type: 'object',
              properties: {
                profileViews: { type: 'integer' },
                profileViewsChange: { type: 'number' },
                responseRate: { type: 'number' },
                responseTime: { type: 'string' },
                bookingConversionRate: { type: 'number' },
              },
            },
            topAreas: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  area: { type: 'string' },
                  bookings: { type: 'integer' },
                  percentage: { type: 'number' },
                },
              },
            },
          },
        },

        // License Schemas
        License: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            guideId: { $ref: '#/components/schemas/UUID' },
            licenseType: { type: 'string', example: 'National Guide License' },
            issuingRegionCode: { type: 'string', example: 'WP', nullable: true },
            licenseNumber: { type: 'string', example: 'LK-2024-12345', nullable: true },
            issueDate: { $ref: '#/components/schemas/Date' },
            expiryDate: { $ref: '#/components/schemas/Date' },
            status: {
              type: 'string',
              enum: ['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED'],
            },
            adminNotes: { type: 'string', nullable: true },
            docUrl: { type: 'string', format: 'uri' },
            uploadedAt: { $ref: '#/components/schemas/DateTime' },
            verifiedAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        CreateLicenseInput: {
          type: 'object',
          required: ['licenseType', 'docUrl'],
          properties: {
            licenseType: {
              type: 'string',
              minLength: 1,
              maxLength: 100,
              example: 'National Guide License',
            },
            issuingRegionCode: { type: 'string', maxLength: 50, example: 'WP' },
            licenseNumber: { type: 'string', maxLength: 100, example: 'LK-2024-12345' },
            issueDate: { $ref: '#/components/schemas/Date' },
            expiryDate: { $ref: '#/components/schemas/Date' },
            docUrl: { type: 'string', format: 'uri' },
          },
        },

        // Area Schemas
        Area: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            countryCode: { type: 'string', example: 'LK' },
            regionCode: { type: 'string', example: 'WP', nullable: true },
            city: { type: 'string', example: 'Colombo', nullable: true },
            canonicalName: {
              type: 'string',
              example: 'Colombo, Western Province, Sri Lanka',
            },
            level: { type: 'string', enum: ['country', 'region', 'city'] },
            geometry: { type: 'string', nullable: true },
          },
        },

        AreaSummary: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            canonicalName: { type: 'string', example: 'Colombo, Western Province' },
            level: { type: 'string', enum: ['country', 'region', 'city'] },
            countryCode: { type: 'string', example: 'LK' },
          },
        },

        AddGuideAreaInput: {
          type: 'object',
          required: ['areaId', 'allowedScope'],
          properties: {
            areaId: { $ref: '#/components/schemas/UUID' },
            allowedScope: {
              type: 'string',
              minLength: 1,
              maxLength: 50,
              example: 'FULL',
            },
          },
        },

        // Availability Schemas
        AvailabilityBlock: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            guideId: { $ref: '#/components/schemas/UUID' },
            date: { $ref: '#/components/schemas/Date' },
            status: { type: 'string', enum: ['AVAILABLE', 'UNAVAILABLE', 'HOLD'] },
            reason: { type: 'string', nullable: true },
            createdAt: { $ref: '#/components/schemas/DateTime' },
            updatedAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        SetAvailabilityInput: {
          type: 'object',
          required: ['date', 'status'],
          properties: {
            date: { $ref: '#/components/schemas/Date' },
            status: { type: 'string', enum: ['AVAILABLE', 'UNAVAILABLE', 'HOLD'] },
            reason: { type: 'string', maxLength: 500 },
          },
        },

        BulkAvailabilityInput: {
          type: 'object',
          required: ['startDate', 'endDate', 'status'],
          properties: {
            startDate: { $ref: '#/components/schemas/Date' },
            endDate: { $ref: '#/components/schemas/Date' },
            status: { type: 'string', enum: ['AVAILABLE', 'UNAVAILABLE', 'HOLD'] },
            reason: { type: 'string', maxLength: 500 },
            excludeDates: {
              type: 'array',
              items: { $ref: '#/components/schemas/Date' },
              maxItems: 366,
            },
          },
        },

        // Review Schemas
        ReviewSummary: {
          type: 'object',
          properties: {
            averageRating: { type: 'number', example: 4.5, nullable: true },
            totalReviews: { type: 'integer', example: 42 },
            ratingDistribution: {
              type: 'object',
              properties: {
                '1': { type: 'integer' },
                '2': { type: 'integer' },
                '3': { type: 'integer' },
                '4': { type: 'integer' },
                '5': { type: 'integer' },
              },
            },
          },
        },

        GuideReview: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            bookingId: { $ref: '#/components/schemas/UUID' },
            rating: { type: 'integer', minimum: 1, maximum: 5 },
            body: { type: 'string', nullable: true },
            createdAt: { $ref: '#/components/schemas/DateTime' },
            customer: {
              type: 'object',
              properties: {
                id: { $ref: '#/components/schemas/UUID' },
                name: { type: 'string' },
              },
            },
          },
        },

        // Upload Schemas
        PresignedUrlInput: {
          type: 'object',
          required: ['fileName', 'contentType', 'folder'],
          properties: {
            fileName: {
              type: 'string',
              minLength: 1,
              maxLength: 255,
              example: 'license.pdf',
            },
            contentType: {
              type: 'string',
              minLength: 1,
              maxLength: 100,
              example: 'application/pdf',
            },
            folder: { type: 'string', enum: ['licenses', 'photos'] },
          },
        },

        PresignedUrlResult: {
          type: 'object',
          properties: {
            uploadUrl: { type: 'string', format: 'uri' },
            blobUrl: { type: 'string', format: 'uri' },
            expiresAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        // Admin Schemas
        AdminGuideProfile: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            userId: { $ref: '#/components/schemas/UUID' },
            name: { type: 'string' },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string', nullable: true },
            title: { type: 'string', nullable: true },
            verified: { type: 'boolean' },
            profileCompleteScore: { type: 'integer' },
            status: { type: 'string', enum: ['ACTIVE', 'PENDING', 'SUSPENDED'] },
            totalBookings: { type: 'integer' },
            averageRating: { type: 'number', nullable: true },
            totalReviews: { type: 'integer' },
            licenses: { type: 'array', items: { $ref: '#/components/schemas/License' } },
            createdAt: { $ref: '#/components/schemas/DateTime' },
            lastActiveAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        VerifyGuideInput: {
          type: 'object',
          properties: {
            notes: { type: 'string', maxLength: 1000 },
            verificationLevel: { type: 'string', enum: ['FULL', 'PARTIAL'] },
          },
        },

        SuspendGuideInput: {
          type: 'object',
          required: ['reason'],
          properties: {
            reason: { type: 'string', minLength: 1, maxLength: 1000 },
            duration: { type: 'string', enum: ['TEMPORARY', 'PERMANENT'] },
            notifyGuide: { type: 'boolean' },
          },
        },

        VerifyLicenseInput: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['VERIFIED', 'REJECTED'] },
            adminNotes: { type: 'string', maxLength: 1000 },
          },
        },

        GuideArea: {
          type: 'object',
          properties: {
            id: { $ref: '#/components/schemas/UUID' },
            guideId: { $ref: '#/components/schemas/UUID' },
            areaId: { $ref: '#/components/schemas/UUID' },
            allowedScope: { type: 'string', example: 'FULL' },
            area: { $ref: '#/components/schemas/Area' },
            createdAt: { $ref: '#/components/schemas/DateTime' },
          },
        },

        // Health Schemas
        HealthCheck: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'healthy' },
            timestamp: { $ref: '#/components/schemas/DateTime' },
            version: { type: 'string', example: '1.0.0' },
            service: { type: 'string', example: 'tgms-guide-service' },
          },
        },
      },
      responses: {
        BadRequest: {
          description: 'Bad Request - Invalid input',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        Unauthorized: {
          description: 'Unauthorized - Missing or invalid authentication',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        Forbidden: {
          description: 'Forbidden - Insufficient permissions',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        NotFound: {
          description: 'Not Found - Resource does not exist',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        Conflict: {
          description: 'Conflict - Resource already exists',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        TooManyRequests: {
          description: 'Too Many Requests - Rate limit exceeded',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        InternalError: {
          description: 'Internal Server Error',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
      },
    },
  },
  apis: ['./src/routes/*.ts', './dist/routes/*.js'],
};

export const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
