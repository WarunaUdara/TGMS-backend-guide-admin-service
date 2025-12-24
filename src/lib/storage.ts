/**
 * Azure Blob Storage Utilities
 * Handles file uploads, downloads, and presigned URLs
 */

import {
  BlobServiceClient,
  ContainerClient,
  BlobSASPermissions,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from '@azure/storage-blob';
import { v4 as uuidv4 } from 'uuid';
import type { FileUploadResult, PresignedUrlResult } from '../types/index.js';

interface BlobStorageConfig {
  connectionString: string;
  containerName: string;
  accountName: string;
  accountKey: string;
}

const getStorageConfig = (): BlobStorageConfig => {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'tgms-files';

  if (!connectionString) {
    throw new Error('AZURE_STORAGE_CONNECTION_STRING is not configured');
  }

  // Parse account name and key from connection string
  const accountNameMatch = connectionString.match(/AccountName=([^;]+)/);
  const accountKeyMatch = connectionString.match(/AccountKey=([^;]+)/);

  if (!accountNameMatch || !accountKeyMatch) {
    throw new Error('Invalid Azure Storage connection string');
  }

  return {
    connectionString,
    containerName,
    accountName: accountNameMatch[1],
    accountKey: accountKeyMatch[1],
  };
};

let blobServiceClient: BlobServiceClient | null = null;
let containerClient: ContainerClient | null = null;

/**
 * Gets or creates the BlobServiceClient singleton
 */
function getBlobServiceClient(): BlobServiceClient {
  if (!blobServiceClient) {
    const config = getStorageConfig();
    blobServiceClient = BlobServiceClient.fromConnectionString(config.connectionString);
  }
  return blobServiceClient;
}

/**
 * Gets or creates the ContainerClient singleton
 */
async function getContainerClient(): Promise<ContainerClient> {
  if (!containerClient) {
    const config = getStorageConfig();
    const blobService = getBlobServiceClient();
    containerClient = blobService.getContainerClient(config.containerName);

    // Ensure container exists
    await containerClient.createIfNotExists({
      access: 'blob', // Public read access for blobs
    });
  }
  return containerClient;
}

/**
 * Generates a unique blob name with proper path structure
 */
function generateBlobName(
  folder: string,
  originalName: string,
  userId: string
): string {
  const extension = originalName.split('.').pop() || '';
  const timestamp = Date.now();
  const uniqueId = uuidv4().substring(0, 8);
  return `${folder}/${userId}/${timestamp}-${uniqueId}.${extension}`;
}

/**
 * Uploads a file buffer to Azure Blob Storage
 */
export async function uploadFile(
  buffer: Buffer,
  originalName: string,
  contentType: string,
  folder: string,
  userId: string
): Promise<FileUploadResult> {
  const container = await getContainerClient();
  const blobName = generateBlobName(folder, originalName, userId);
  const blockBlobClient = container.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: {
      blobContentType: contentType,
      blobCacheControl: 'public, max-age=31536000', // 1 year cache
    },
    metadata: {
      originalName,
      uploadedBy: userId,
      uploadedAt: new Date().toISOString(),
    },
  });

  return {
    url: blockBlobClient.url,
    blobName,
    contentType,
    size: buffer.length,
  };
}

/**
 * Generates a presigned URL for direct upload from client
 */
export async function generateUploadUrl(
  originalName: string,
  contentType: string,
  folder: string,
  userId: string,
  expiresInMinutes: number = 15
): Promise<PresignedUrlResult> {
  const config = getStorageConfig();
  const container = await getContainerClient();
  const blobName = generateBlobName(folder, originalName, userId);
  const blockBlobClient = container.getBlockBlobClient(blobName);

  const startsOn = new Date();
  const expiresOn = new Date(startsOn.getTime() + expiresInMinutes * 60 * 1000);

  const sharedKeyCredential = new StorageSharedKeyCredential(
    config.accountName,
    config.accountKey
  );

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName: config.containerName,
      blobName,
      permissions: BlobSASPermissions.parse('cw'), // Create and Write
      startsOn,
      expiresOn,
      contentType,
    },
    sharedKeyCredential
  ).toString();

  return {
    uploadUrl: `${blockBlobClient.url}?${sasToken}`,
    blobUrl: blockBlobClient.url,
    expiresAt: expiresOn,
  };
}

/**
 * Deletes a blob from storage
 */
export async function deleteFile(blobUrl: string): Promise<boolean> {
  try {
    const container = await getContainerClient();
    const config = getStorageConfig();

    // Extract blob name from URL
    const urlPath = new URL(blobUrl).pathname;
    const blobName = urlPath.replace(`/${config.containerName}/`, '');

    const blockBlobClient = container.getBlockBlobClient(blobName);
    await blockBlobClient.deleteIfExists();

    return true;
  } catch (error) {
    console.error('Error deleting blob:', error);
    return false;
  }
}

/**
 * Checks if a blob exists
 */
export async function fileExists(blobUrl: string): Promise<boolean> {
  try {
    const container = await getContainerClient();
    const config = getStorageConfig();

    const urlPath = new URL(blobUrl).pathname;
    const blobName = urlPath.replace(`/${config.containerName}/`, '');

    const blockBlobClient = container.getBlockBlobClient(blobName);
    return await blockBlobClient.exists();
  } catch {
    return false;
  }
}

/**
 * Gets blob metadata
 */
export async function getFileMetadata(
  blobUrl: string
): Promise<Record<string, string> | null> {
  try {
    const container = await getContainerClient();
    const config = getStorageConfig();

    const urlPath = new URL(blobUrl).pathname;
    const blobName = urlPath.replace(`/${config.containerName}/`, '');

    const blockBlobClient = container.getBlockBlobClient(blobName);
    const properties = await blockBlobClient.getProperties();

    return properties.metadata || null;
  } catch {
    return null;
  }
}

/**
 * Allowed file types for different upload categories
 */
export const ALLOWED_FILE_TYPES = {
  license: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  photo: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
} as const;

/**
 * Maximum file sizes (in bytes)
 */
export const MAX_FILE_SIZES = {
  license: 10 * 1024 * 1024, // 10MB
  photo: 5 * 1024 * 1024, // 5MB
} as const;

/**
 * Validates file type and size
 */
export function validateFile(
  contentType: string,
  size: number,
  category: keyof typeof ALLOWED_FILE_TYPES
): { valid: boolean; error?: string } {
  const allowedTypes = ALLOWED_FILE_TYPES[category];
  const maxSize = MAX_FILE_SIZES[category];

  if (!allowedTypes.includes(contentType as never)) {
    return {
      valid: false,
      error: `Invalid file type. Allowed: ${allowedTypes.join(', ')}`,
    };
  }

  if (size > maxSize) {
    return {
      valid: false,
      error: `File too large. Maximum size: ${maxSize / (1024 * 1024)}MB`,
    };
  }

  return { valid: true };
}
