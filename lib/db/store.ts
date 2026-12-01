import { eq, desc, and, or, ilike, inArray, count } from 'drizzle-orm';
import { db } from './index';
import * as schema from './schema';
import { PermissionId, ALL_PERMISSION_IDS } from '../auth/permissions';
import { broadcastStatsUpdate, broadcastAuditLog } from '../events/admin-events';
import { StorageService } from '../storage';

export interface MosqueData {
  id: string;
  name: string;
  location: string;
}

export interface AdminUserData {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: 'admin' | 'listener' | 'mosque';
  status: 'active' | 'suspended' | 'pending';
  mosqueId?: string | null;
  mosque?: MosqueData | null;
  createdAt: Date;
  updatedAt: Date;
  permissions: PermissionId[];
}

export interface MediaItemData {
  id: string;
  title: string;
  description: string;
  speaker: string;
  speakerTitle: string;
  categoryId: string;
  categoryLabel: string;

  mediaType: 'audio' | 'video';

  duration: string;
  durationSeconds: number;

  // Permanent Google Cloud Storage identifiers
  storageKey: string;
  thumbnailKey?: string | null;

  fileSize?: number;
  mimeType: string;

  location: string;
  district: string;
  language: string;

  tags: string[];
  keyTakeaways: string[];

  status: 'published' | 'draft' | 'archived';
  isFeatured: boolean;

  createdBy: string;
  updatedBy?: string | null;
  mosqueId?: string | null;

  archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaPlaybackData {
  mediaUrl: string;
  thumbnailUrl: string | null;
  expiresAt: Date;
}

export interface InvitationData {
  id: string;
  email: string;
  role: 'admin' | 'listener' | 'mosque';
  permissions: PermissionId[];
  invitedBy: string;
  token: string;
  expiresAt: Date;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
  message?: string | null;
  createdAt: Date;
}

export interface AuditLogData {
  id: string;
  actorId: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetType: 'user' | 'admin' | 'media' | 'invitation';
  targetId: string;
  targetSummary: string;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  status: 'success' | 'failure';
  createdAt: Date;
}

// =========================================================================
// Real Database Operations (Drizzle ORM over Neon PostgreSQL)
// =========================================================================

export async function getUserById(id: string): Promise<AdminUserData | null> {
  const [userRow] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.id, id))
    .limit(1);

  if (!userRow) return null;

  let mosqueData: MosqueData | null = null;
  if (userRow.mosqueId) {
    const [m] = await db
      .select()
      .from(schema.mosque)
      .where(eq(schema.mosque.id, userRow.mosqueId))
      .limit(1);
    if (m) {
      mosqueData = { id: m.id, name: m.name, location: m.location };
    }
  }

  const perms = await db
    .select({ permissionId: schema.adminPermission.permissionId })
    .from(schema.adminPermission)
    .where(eq(schema.adminPermission.userId, id));

  const uniquePermissions = Array.from(
    new Set(perms.map((p) => p.permissionId as PermissionId))
  );

  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    emailVerified: userRow.emailVerified,
    image: userRow.image,
    role: userRow.role as 'admin' | 'listener' | 'mosque',
    status: userRow.status as 'active' | 'suspended' | 'pending',
    mosqueId: userRow.mosqueId,
    mosque: mosqueData,
    createdAt: userRow.createdAt,
    updatedAt: userRow.updatedAt,
    permissions: uniquePermissions,
  };
}

export async function getUserByEmail(email: string): Promise<AdminUserData | null> {
  const [userRow] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, email.trim().toLowerCase()))
    .limit(1);

  if (!userRow) return null;

  let mosqueData: MosqueData | null = null;
  if (userRow.mosqueId) {
    const [m] = await db
      .select()
      .from(schema.mosque)
      .where(eq(schema.mosque.id, userRow.mosqueId))
      .limit(1);
    if (m) {
      mosqueData = { id: m.id, name: m.name, location: m.location };
    }
  }

  const perms = await db
    .select({ permissionId: schema.adminPermission.permissionId })
    .from(schema.adminPermission)
    .where(eq(schema.adminPermission.userId, userRow.id));

  const uniquePermissions = Array.from(
    new Set(perms.map((p) => p.permissionId as PermissionId))
  );

  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    emailVerified: userRow.emailVerified,
    image: userRow.image,
    role: userRow.role as 'admin' | 'listener' | 'mosque',
    status: userRow.status as 'active' | 'suspended' | 'pending',
    mosqueId: userRow.mosqueId,
    mosque: mosqueData,
    createdAt: userRow.createdAt,
    updatedAt: userRow.updatedAt,
    permissions: uniquePermissions,
  };
}

export async function listUsers(params?: {
  role?: 'admin' | 'listener' | 'mosque';
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ users: AdminUserData[]; total: number }> {
  const conditions = [];

  if (params?.role) {
    conditions.push(eq(schema.user.role, params.role));
  }
  if (params?.status) {
    conditions.push(eq(schema.user.status, params.status));
  }
  if (params?.search) {
    const q = `%${params.search.toLowerCase()}%`;
    conditions.push(or(ilike(schema.user.name, q), ilike(schema.user.email, q)));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ count: count() })
    .from(schema.user)
    .where(whereClause);

  const total = Number(countResult?.count || 0);
  const limit = params?.limit || 50;
  const offset = params?.offset || 0;

  const userRows = await db
    .select()
    .from(schema.user)
    .where(whereClause)
    .orderBy(desc(schema.user.createdAt))
    .limit(limit)
    .offset(offset);

  const userIds = userRows.map((u) => u.id);

  const allAdminPerms =
    userIds.length > 0
      ? await db
          .select({
            userId: schema.adminPermission.userId,
            permissionId: schema.adminPermission.permissionId,
          })
          .from(schema.adminPermission)
          .where(inArray(schema.adminPermission.userId, userIds))
      : [];

  const permsByUser = new Map<string, Set<PermissionId>>();
  for (const row of allAdminPerms) {
    const existing = permsByUser.get(row.userId) || new Set<PermissionId>();
    existing.add(row.permissionId as PermissionId);
    permsByUser.set(row.userId, existing);
  }

  const users: AdminUserData[] = userRows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    image: u.image,
    role: u.role as 'admin' | 'listener' | 'mosque',
    status: u.status as 'active' | 'suspended' | 'pending',
    mosqueId: u.mosqueId,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    permissions: Array.from(permsByUser.get(u.id) || []),
  }));

  return { users, total };
}

export async function listAdmins(): Promise<AdminUserData[]> {
  const result = await listUsers({ role: 'admin', limit: 100 });
  return result.users;
}

export async function createUser(data: {
  name: string;
  email: string;
  role: 'admin' | 'mosque' | 'listener';
  status?: 'active' | 'suspended' | 'pending';
  permissions?: PermissionId[];
  grantedBy?: string;
  mosqueId?: string | null;
}): Promise<AdminUserData> {
  const existing = await getUserByEmail(data.email);
  if (existing) {
    throw new Error('A user with this email address already exists');
  }

  const id = crypto.randomUUID();
  const now = new Date();

  await db.insert(schema.user).values({
    id,
    name: data.name,
    email: data.email.trim().toLowerCase(),
    emailVerified: false,
    image: null,
    role: data.role,
    status: data.status || 'active',
    mosqueId: data.mosqueId || null,
    createdAt: now,
    updatedAt: now,
  });

  const effectivePermissions =
    data.role === 'admin'
      ? data.permissions || []
      : data.role === 'mosque'
      ? (['media.view', 'media.create', 'media.update'] as PermissionId[])
      : [];

  if (effectivePermissions.length > 0) {
    const permInserts = effectivePermissions.map((p) => ({
      id: crypto.randomUUID(),
      userId: id,
      permissionId: p,
      grantedBy: data.grantedBy || null,
      grantedAt: now,
    }));
    await db.insert(schema.adminPermission).values(permInserts);
  }

  const created = await getUserById(id);
  if (!created) throw new Error('Failed to retrieve newly created user');

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return created;
}

export async function updateUser(
  id: string,
  updates: Partial<Pick<AdminUserData, 'name' | 'role' | 'status' | 'image' | 'mosqueId'>>
): Promise<AdminUserData> {
  const now = new Date();

  await db
    .update(schema.user)
    .set({
      ...updates,
      updatedAt: now,
    })
    .where(eq(schema.user.id, id));

  if (updates.role === 'listener') {
    await db
      .delete(schema.adminPermission)
      .where(eq(schema.adminPermission.userId, id));
  } else if (updates.role === 'mosque') {
    // Ensure mosque representatives have default media permissions
    const mosquePerms: PermissionId[] = ['media.view', 'media.create', 'media.update'];
    await setUserPermissions(id, mosquePerms);
  }

  const updated = await getUserById(id);
  if (!updated) throw new Error('User not found after update');

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return updated;
}

export async function setUserPermissions(
  userId: string,
  newPermissions: PermissionId[]
): Promise<AdminUserData> {
  const target = await getUserById(userId);
  if (!target) throw new Error('User not found');
  if (target.role !== 'admin' && target.role !== 'mosque') {
    throw new Error('Permissions can only be assigned to administrators or mosque representatives');
  }

  const validPermissions = Array.from(
    new Set(newPermissions.filter((p) => ALL_PERMISSION_IDS.includes(p)))
  );

  await db
    .delete(schema.adminPermission)
    .where(eq(schema.adminPermission.userId, userId));

  if (validPermissions.length > 0) {
    const now = new Date();
    await db.insert(schema.adminPermission).values(
      validPermissions.map((p) => ({
        id: crypto.randomUUID(),
        userId,
        permissionId: p,
        grantedAt: now,
      }))
    );
  }

  await db
    .update(schema.user)
    .set({ updatedAt: new Date() })
    .where(eq(schema.user.id, userId));

  const updated = await getUserById(userId);
  if (!updated) throw new Error('Failed to retrieve user after permissions update');

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return updated;
}

export async function isLastAdminWithPermission(
  userId: string,
  permissionId: PermissionId = 'admins.permissions.manage'
): Promise<boolean> {
  const adminsWithPerm = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .innerJoin(
      schema.adminPermission,
      eq(schema.user.id, schema.adminPermission.userId)
    )
    .where(
      and(
        eq(schema.user.role, 'admin'),
        eq(schema.user.status, 'active'),
        eq(schema.adminPermission.permissionId, permissionId)
      )
    );

  return adminsWithPerm.length === 1 && adminsWithPerm[0].id === userId;
}

// =========================================================================
// Media Row Helper
//
// Maps a database row to MediaItemData.
//
// IMPORTANT:
// This function does NOT generate signed URLs.
// Signed URLs are generated only by getMediaPlayback().
// =========================================================================

function mapMediaRowToData(
  m: typeof schema.media.$inferSelect
): MediaItemData {
  return {
    id: m.id,
    title: m.title,
    description: m.description,

    speaker: m.speaker,
    speakerTitle: m.speakerTitle,

    categoryId: m.categoryId,
    categoryLabel: m.categoryLabel,

    mediaType: m.mediaType as 'audio' | 'video',

    duration: m.duration,
    durationSeconds: m.durationSeconds,

    // Permanent Object Storage identifiers
    storageKey: m.storageKey,
    thumbnailKey: m.thumbnailKey,

    fileSize: m.fileSize ?? 0,
    mimeType: m.mimeType,

    location: m.location,
    district: m.district,
    language: m.language,

    tags: (m.tags as string[]) || [],
    keyTakeaways: (m.keyTakeaways as string[]) || [],

    status: m.status as 'published' | 'draft' | 'archived',

    isFeatured: m.isFeatured,

    createdBy: m.createdBy,
    updatedBy: m.updatedBy,
    mosqueId: m.mosqueId,

    archivedAt: m.archivedAt,

    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

// =========================================================================
// Get Media Playback URLs
//
// Generates temporary presigned URLs only when playback is requested.
//
// IMPORTANT:
// These URLs should never be stored in PostgreSQL.
// =========================================================================

export async function getMediaPlayback(
  id: string
): Promise<MediaPlaybackData | null> {
  const [media] = await db
    .select({
      id: schema.media.id,
      storageKey: schema.media.storageKey,
      thumbnailKey: schema.media.thumbnailKey,
    })
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .limit(1);

  if (!media) {
    return null;
  }

  if (!media.storageKey) {
    throw new Error('Media storage key is missing');
  }

  const expiresIn = 60 * 60;

  const mediaUrl = await StorageService.getSignedViewUrl(
    media.storageKey,
    expiresIn
  );

  let thumbnailUrl: string | null = null;

  if (media.thumbnailKey) {
    thumbnailUrl = await StorageService.getSignedViewUrl(
      media.thumbnailKey,
      expiresIn
    );
  }

  return {
    mediaUrl,
    thumbnailUrl,

    expiresAt: new Date(
      Date.now() + expiresIn * 1000
    ),
  };
}

// =========================================================================
// List Media
// =========================================================================

export async function listMedia(params?: {
  status?: 'published' | 'draft' | 'archived';
  mediaType?: 'audio' | 'video';
  categoryId?: string;
  district?: string;
  mosqueId?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  media: MediaItemData[];
  total: number;
}> {
  const conditions = [];

  if (params?.status) {
    conditions.push(
      eq(schema.media.status, params.status)
    );
  }

  if (params?.mediaType) {
    conditions.push(
      eq(schema.media.mediaType, params.mediaType)
    );
  }

  if (params?.categoryId) {
    conditions.push(
      eq(schema.media.categoryId, params.categoryId)
    );
  }

  if (params?.district) {
    conditions.push(
      eq(schema.media.district, params.district)
    );
  }

  if (params?.mosqueId) {
    conditions.push(
      eq(schema.media.mosqueId, params.mosqueId)
    );
  }

  if (params?.search) {
    const q = `%${params.search.toLowerCase()}%`;

    conditions.push(
      or(
        ilike(schema.media.title, q),
        ilike(schema.media.speaker, q),
        ilike(schema.media.description, q),
        ilike(schema.media.district, q)
      )
    );
  }

  const whereClause =
    conditions.length > 0
      ? and(...conditions)
      : undefined;

  const [countRes] = await db
    .select({
      count: count(),
    })
    .from(schema.media)
    .where(whereClause);

  const total = Number(countRes?.count || 0);

  const limit = params?.limit ?? 20;
  const offset = params?.offset ?? 0;

  const rows = await db
    .select()
    .from(schema.media)
    .where(whereClause)
    .orderBy(desc(schema.media.createdAt))
    .limit(limit)
    .offset(offset);

  const mediaList = rows.map(mapMediaRowToData);

  return {
    media: mediaList,
    total,
  };
}

// =========================================================================
// Get Media By ID
// =========================================================================

export async function getMediaById(
  id: string
): Promise<MediaItemData | null> {
  const [m] = await db
    .select()
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .limit(1);

  if (!m) {
    return null;
  }

  return mapMediaRowToData(m);
}

// =========================================================================
// Create Media
// =========================================================================

export async function createMedia(
  data: Omit<
    MediaItemData,
    | 'id'
    | 'createdAt'
    | 'updatedAt'
  >
): Promise<MediaItemData> {
  const id = `media-${Date.now()}-${Math.random()
    .toString(36)
    .substring(2, 7)}`;

  const now = new Date();

  const [created] = await db
    .insert(schema.media)
    .values({
      id,
      title: data.title,
      description: data.description,
      speaker: data.speaker,
      speakerTitle: data.speakerTitle,
      categoryId: data.categoryId,
      categoryLabel: data.categoryLabel,
      mediaType: data.mediaType,
      duration: data.duration,
      durationSeconds: data.durationSeconds,
      storageKey: data.storageKey,
      thumbnailKey: data.thumbnailKey || null,
      fileSize: data.fileSize || 0,
      mimeType: data.mimeType,
      location: data.location,
      district: data.district,
      language: data.language,
      tags: data.tags || [],
      keyTakeaways: data.keyTakeaways || [],
      status: data.status || 'published',
      isFeatured: data.isFeatured || false,
      createdBy: data.createdBy,
      updatedBy: data.updatedBy || null,
      mosqueId: data.mosqueId || null,
      archivedAt: data.archivedAt || null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create media item');
  }

  const result = mapMediaRowToData(created);

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return result;
}

// =========================================================================
// Update Media
// =========================================================================

export type MediaUpdateData = Partial<
  Omit<
    MediaItemData,
    | 'id'
    | 'createdAt'
    | 'createdBy'
  >
>;

export async function updateMedia(
  id: string,
  updates: MediaUpdateData
): Promise<MediaItemData> {
  // Fetch existing item to check for orphaned files
  const [existing] = await db
    .select({
      storageKey: schema.media.storageKey,
      thumbnailKey: schema.media.thumbnailKey,
    })
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .limit(1);

  const now = new Date();

  const [updated] = await db
    .update(schema.media)
    .set({
      ...updates,
      updatedAt: now,
    })
    .where(eq(schema.media.id, id))
    .returning();

  if (!updated) {
    throw new Error('Media item not found');
  }

  // Clean up orphaned files if keys were changed
  if (existing) {
    if (updates.storageKey && updates.storageKey !== existing.storageKey) {
      try {
        await StorageService.deleteFile(existing.storageKey);
      } catch (err) {
        console.error(`Failed to delete orphaned storage file "${existing.storageKey}":`, err);
      }
    }
    if (updates.thumbnailKey && updates.thumbnailKey !== existing.thumbnailKey) {
      if (existing.thumbnailKey) {
        try {
          await StorageService.deleteFile(existing.thumbnailKey);
        } catch (err) {
          console.error(`Failed to delete orphaned thumbnail file "${existing.thumbnailKey}":`, err);
        }
      }
    }
  }

  const result = mapMediaRowToData(updated);

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return result;
}

// =========================================================================
// Archive Media
// =========================================================================

export async function archiveMedia(
  id: string
): Promise<MediaItemData> {
  const now = new Date();

  const [archived] = await db
    .update(schema.media)
    .set({
      status: 'archived',
      archivedAt: now,
      updatedAt: now,
    })
    .where(eq(schema.media.id, id))
    .returning();

  if (!archived) {
    throw new Error('Media item not found');
  }

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return mapMediaRowToData(archived);
}

// =========================================================================
// Restore Media
// =========================================================================

export async function restoreMedia(
  id: string
): Promise<MediaItemData> {
  const now = new Date();

  const [restored] = await db
    .update(schema.media)
    .set({
      status: 'published',
      archivedAt: null,
      updatedAt: now,
    })
    .where(eq(schema.media.id, id))
    .returning();

  if (!restored) {
    throw new Error('Media item not found');
  }

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return mapMediaRowToData(restored);
}

// =========================================================================
// Delete Media
// =========================================================================

export async function deleteMedia(
  id: string
): Promise<void> {
  const [item] = await db
    .select({
      id: schema.media.id,
      storageKey: schema.media.storageKey,
      thumbnailKey: schema.media.thumbnailKey,
    })
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .limit(1);

  if (!item) {
    throw new Error('Media item not found');
  }

  if (item.storageKey) {
    try {
      await StorageService.deleteFile(
        item.storageKey
      );
    } catch (err) {
      console.error(
        `Failed to delete storage file "${item.storageKey}":`,
        err
      );
      throw new Error(
        'Failed to delete media file from object storage'
      );
    }
  }

  if (item.thumbnailKey) {
    try {
      await StorageService.deleteFile(
        item.thumbnailKey
      );
    } catch (err) {
      console.error(
        `Failed to delete thumbnail file "${item.thumbnailKey}":`,
        err
      );
      throw new Error(
        'Failed to delete thumbnail from object storage'
      );
    }
  }

  await db
    .delete(schema.media)
    .where(eq(schema.media.id, id));

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);
}

// =========================================================================
// Invitation Data Operations
// =========================================================================

export async function listInvitations(): Promise<InvitationData[]> {
  const rows = await db
    .select()
    .from(schema.invitation)
    .orderBy(desc(schema.invitation.createdAt));

  return rows.map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role as 'admin' | 'listener' | 'mosque',
    permissions: (inv.permissions as PermissionId[]) || [],
    invitedBy: inv.invitedBy,
    token: inv.token,
    expiresAt: inv.expiresAt,
    status: inv.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: inv.acceptedAt,
    revokedAt: inv.revokedAt,
    message: inv.message,
    createdAt: inv.createdAt,
  }));
}

export async function createInvitation(data: {
  email: string;
  role: 'admin' | 'mosque' | 'listener';
  permissions: PermissionId[];
  invitedBy: string;
  message?: string;
}): Promise<InvitationData> {
  const id = `inv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const token = `tok_${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;
  const now = new Date();
  const expiresAt = new Date(Date.now() + 86400000 * 7);

  const [created] = await db
    .insert(schema.invitation)
    .values({
      id,
      email: data.email.trim().toLowerCase(),
      role: data.role,
      permissions:
        data.role === 'admin'
          ? data.permissions
          : data.role === 'mosque'
          ? ['media.view', 'media.create', 'media.update']
          : [],
      invitedBy: data.invitedBy,
      token,
      expiresAt,
      status: 'pending',
      message: data.message || null,
      createdAt: now,
    })
    .returning();

  return {
    id: created.id,
    email: created.email,
    role: created.role as 'admin' | 'listener' | 'mosque',
    permissions: (created.permissions as PermissionId[]) || [],
    invitedBy: created.invitedBy,
    token: created.token,
    expiresAt: created.expiresAt,
    status: created.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: created.acceptedAt,
    revokedAt: created.revokedAt,
    message: created.message,
    createdAt: created.createdAt,
  };
}

export async function revokeInvitation(id: string): Promise<InvitationData> {
  const [revoked] = await db
    .update(schema.invitation)
    .set({
      status: 'revoked',
      revokedAt: new Date(),
    })
    .where(eq(schema.invitation.id, id))
    .returning();

  if (!revoked) throw new Error('Invitation not found');

  return {
    id: revoked.id,
    email: revoked.email,
    role: revoked.role as 'admin' | 'listener' | 'mosque',
    permissions: (revoked.permissions as PermissionId[]) || [],
    invitedBy: revoked.invitedBy,
    token: revoked.token,
    expiresAt: revoked.expiresAt,
    status: revoked.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: revoked.acceptedAt,
    revokedAt: revoked.revokedAt,
    message: revoked.message,
    createdAt: revoked.createdAt,
  };
}

export async function resendInvitation(id: string): Promise<InvitationData> {
  const token = `tok_${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;
  const expiresAt = new Date(Date.now() + 86400000 * 7);

  const [resent] = await db
    .update(schema.invitation)
    .set({
      token,
      expiresAt,
      status: 'pending',
    })
    .where(eq(schema.invitation.id, id))
    .returning();

  if (!resent) throw new Error('Invitation not found');

  return {
    id: resent.id,
    email: resent.email,
    role: resent.role as 'admin' | 'listener' | 'mosque',
    permissions: (resent.permissions as PermissionId[]) || [],
    invitedBy: resent.invitedBy,
    token: resent.token,
    expiresAt: resent.expiresAt,
    status: resent.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: resent.acceptedAt,
    revokedAt: resent.revokedAt,
    message: resent.message,
    createdAt: resent.createdAt,
  };
}

export async function getInvitationByToken(token: string): Promise<InvitationData | null> {
  const [inv] = await db
    .select()
    .from(schema.invitation)
    .where(eq(schema.invitation.token, token))
    .limit(1);

  if (!inv) return null;

  return {
    id: inv.id,
    email: inv.email,
    role: inv.role as 'admin' | 'listener' | 'mosque',
    permissions: (inv.permissions as PermissionId[]) || [],
    invitedBy: inv.invitedBy,
    token: inv.token,
    expiresAt: inv.expiresAt,
    status: inv.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: inv.acceptedAt,
    revokedAt: inv.revokedAt,
    message: inv.message,
    createdAt: inv.createdAt,
  };
}

export async function getInvitationById(id: string): Promise<InvitationData | null> {
  const [inv] = await db
    .select()
    .from(schema.invitation)
    .where(eq(schema.invitation.id, id))
    .limit(1);

  if (!inv) return null;

  return {
    id: inv.id,
    email: inv.email,
    role: inv.role as 'admin' | 'listener' | 'mosque',
    permissions: (inv.permissions as PermissionId[]) || [],
    invitedBy: inv.invitedBy,
    token: inv.token,
    expiresAt: inv.expiresAt,
    status: inv.status as 'pending' | 'accepted' | 'expired' | 'revoked',
    acceptedAt: inv.acceptedAt,
    revokedAt: inv.revokedAt,
    message: inv.message,
    createdAt: inv.createdAt,
  };
}

export async function acceptInvitation(
  token: string,
  data: {
    name: string;
    userId?: string;
    mosqueName?: string;
    mosqueLocation?: string;
  }
): Promise<{ invitation: InvitationData; user: AdminUserData }> {
  const invitation = await getInvitationByToken(token);
  if (!invitation) {
    throw new Error('Invalid or expired invitation token');
  }

  if (invitation.status !== 'pending') {
    throw new Error(`This invitation has already been ${invitation.status}`);
  }

  if (new Date() > new Date(invitation.expiresAt)) {
    await db
      .update(schema.invitation)
      .set({ status: 'expired' })
      .where(eq(schema.invitation.id, invitation.id));
    throw new Error('This invitation has expired. Please ask an administrator to resend it.');
  }

  // If role is mosque, handle mosque creation
  let mosqueId: string | null = null;
  if (invitation.role === 'mosque') {
    if (!data.mosqueName || !data.mosqueLocation) {
      throw new Error('Mosque name and location are required for Mosque Representatives');
    }
    mosqueId = `mosque-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    await db.insert(schema.mosque).values({
      id: mosqueId,
      name: data.mosqueName.trim(),
      location: data.mosqueLocation.trim(),
    });
  }

  // Check if user exists
  let targetUser = await getUserByEmail(invitation.email);

  if (!targetUser) {
    targetUser = await createUser({
      name: data.name,
      email: invitation.email,
      role: invitation.role,
      status: 'active',
      permissions: invitation.permissions,
      grantedBy: invitation.invitedBy,
      mosqueId,
    });
  } else {
    await updateUser(targetUser.id, {
      name: data.name || targetUser.name,
      role: invitation.role,
      status: 'active',
      mosqueId: mosqueId || targetUser.mosqueId,
    });

    if (invitation.role === 'admin' && invitation.permissions.length > 0) {
      await setUserPermissions(targetUser.id, invitation.permissions);
    } else if (invitation.role === 'mosque') {
      await setUserPermissions(targetUser.id, ['media.view', 'media.create', 'media.update']);
    }

    targetUser = (await getUserById(targetUser.id))!;
  }

  // Mark invitation as accepted
  const now = new Date();
  const [updatedInv] = await db
    .update(schema.invitation)
    .set({
      status: 'accepted',
      acceptedAt: now,
    })
    .where(eq(schema.invitation.id, invitation.id))
    .returning();

  const acceptedInvitation: InvitationData = {
    id: updatedInv.id,
    email: updatedInv.email,
    role: updatedInv.role as 'admin' | 'listener' | 'mosque',
    permissions: (updatedInv.permissions as PermissionId[]) || [],
    invitedBy: updatedInv.invitedBy,
    token: updatedInv.token,
    expiresAt: updatedInv.expiresAt,
    status: 'accepted',
    acceptedAt: updatedInv.acceptedAt,
    revokedAt: updatedInv.revokedAt,
    message: updatedInv.message,
    createdAt: updatedInv.createdAt,
  };

  return { invitation: acceptedInvitation, user: targetUser };
}

// =========================================================================
// Audit Log Data Operations
// =========================================================================

export async function listAuditLogs(params?: {
  limit?: number;
  offset?: number;
}): Promise<{ logs: AuditLogData[]; total: number }> {
  const limit = params?.limit || 50;
  const offset = params?.offset || 0;

  const [countResult] = await db.select({ count: count() }).from(schema.auditLog);
  const total = Number(countResult?.count || 0);

  const rows = await db
    .select()
    .from(schema.auditLog)
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(limit)
    .offset(offset);

  const logs: AuditLogData[] = rows.map((l) => ({
    id: l.id,
    actorId: l.actorId,
    actorEmail: l.actorEmail,
    actorName: l.actorName,
    action: l.action,
    targetType: l.targetType as 'user' | 'admin' | 'media' | 'invitation',
    targetId: l.targetId,
    targetSummary: l.targetSummary,
    details: (l.details as Record<string, unknown>) || {},
    ipAddress: l.ipAddress,
    status: l.status as 'success' | 'failure',
    createdAt: l.createdAt,
  }));

  return { logs, total };
}

export const createAuditLog = recordAuditLog;

export async function recordAuditLog(data: {
  actorId: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetType: 'user' | 'admin' | 'media' | 'invitation';
  targetId: string;
  targetSummary: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  status?: 'success' | 'failure';
}): Promise<AuditLogData> {
  const id = `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date();

  const [created] = await db
    .insert(schema.auditLog)
    .values({
      id,
      actorId: data.actorId,
      actorEmail: data.actorEmail,
      actorName: data.actorName,
      action: data.action,
      targetType: data.targetType,
      targetId: data.targetId,
      targetSummary: data.targetSummary,
      details: data.details || {},
      ipAddress: data.ipAddress || null,
      status: data.status || 'success',
      createdAt: now,
    })
    .returning();

  const newLog: AuditLogData = {
    id: created.id,
    actorId: created.actorId,
    actorEmail: created.actorEmail,
    actorName: created.actorName,
    action: created.action,
    targetType: created.targetType as 'user' | 'admin' | 'media' | 'invitation',
    targetId: created.targetId,
    targetSummary: created.targetSummary,
    details: (created.details as Record<string, unknown>) || {},
    ipAddress: created.ipAddress,
    status: created.status as 'success' | 'failure',
    createdAt: created.createdAt,
  };

  broadcastAuditLog(newLog);

  const currentStats = await getDashboardStats();
  broadcastStatsUpdate(currentStats);

  return newLog;
}

// =========================================================================
// Real-time Platform Stats (Database Queries)
// =========================================================================

export async function getDashboardStats(): Promise<{
  totalUsers: number;
  totalAdmins: number;
  totalListeners: number;
  totalMosques: number;
  totalPublishedMedia: number;
  totalArchivedMedia: number;
  totalDraftMedia: number;
}> {
  const [
    [usersCount],
    [adminsCount],
    [listenersCount],
    [mosquesCount],
    [publishedMediaCount],
    [archivedMediaCount],
    [draftMediaCount],
  ] = await Promise.all([
    db.select({ count: count() }).from(schema.user),
    db.select({ count: count() }).from(schema.user).where(eq(schema.user.role, 'admin')),
    db.select({ count: count() }).from(schema.user).where(eq(schema.user.role, 'listener')),
    db.select({ count: count() }).from(schema.user).where(eq(schema.user.role, 'mosque')),
    db.select({ count: count() }).from(schema.media).where(eq(schema.media.status, 'published')),
    db.select({ count: count() }).from(schema.media).where(eq(schema.media.status, 'archived')),
    db.select({ count: count() }).from(schema.media).where(eq(schema.media.status, 'draft')),
  ]);

  return {
    totalUsers: Number(usersCount?.count || 0),
    totalAdmins: Number(adminsCount?.count || 0),
    totalListeners: Number(listenersCount?.count || 0),
    totalMosques: Number(mosquesCount?.count || 0),
    totalPublishedMedia: Number(publishedMediaCount?.count || 0),
    totalArchivedMedia: Number(archivedMediaCount?.count || 0),
    totalDraftMedia: Number(draftMediaCount?.count || 0),
  };
}

export async function listPublicCategoryCounts(): Promise<Record<string, number>> {
  const rows = await db
    .select({
      categoryId: schema.media.categoryId,
      count: count(),
    })
    .from(schema.media)
    .where(eq(schema.media.status, 'published'))
    .groupBy(schema.media.categoryId);

  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row.categoryId] = Number(row.count || 0);
  }
  return counts;
}
