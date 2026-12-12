import type { UserProfile } from './authTypes';
import { hasPermission, isActiveSuperuser, type PermissionFeature } from './permissionUtils';

type Resource = Record<string, any> | null | undefined;

// No trusted delete/cascade capability exists for shared folders. Visibility and
// can_upload cannot authorize removing other users' descendants.
export const canDeleteFolder = (user: UserProfile | null | undefined, folder: Resource): boolean =>
  Boolean(folder?.id && isActiveSuperuser(user));

// Folder names/colors are shared metadata. Upload capability is a separate
// permission; the caller must resolve the folder from the accessible tree.
export const canEditFolder = (user: UserProfile | null | undefined, folder: Resource): boolean =>
  Boolean(folder?.id && hasPermission(user, 'document', 'view') && hasPermission(user, 'document', 'edit'));

// Forum containers are shared module resources. Topic/post ownership remains
// separate. Ordinary deletion is limited to a server-confirmed empty container.
export const canManageForum = (user: UserProfile | null | undefined, forum: Resource, action: 'edit' | 'delete'): boolean => {
  if (!forum?.id || !hasPermission(user, 'forum', 'view') || !hasPermission(user, 'forum', action)) return false;
  if (isActiveSuperuser(user)) return true;
  if (Object.hasOwn(forum, 'can_write') && forum.can_write !== true) return false;
  if ((forum.author?.id || forum.author_id) && getResourceOwnerId('forum', forum) !== user?.id) return false;
  return action === 'edit' || (forum.topic_count === 0 && forum.post_count === 0);
};

export const findFolder = <T extends { id: string; children?: T[] }>(folders: T[], id: string): T | undefined => {
  for (const folder of folders) {
    if (folder.id === id) return folder;
    const child = folder.children && findFolder(folder.children, id);
    if (child) return child;
  }
};

// Only identity fields in existing API responses qualify. Display author text never does.
export const getResourceOwnerId = (feature: PermissionFeature, resource: Resource): string | undefined => {
  let id: unknown;
  switch (feature) {
    case 'article': id = resource?.author?.id; break;
    case 'event':
    case 'training': id = resource?.created_by?.id; break;
    case 'document': id = resource?.uploaded_by?.id; break;
    case 'technicopro': {
      if (resource?.author?.id && resource?.author_id && resource.author.id !== resource.author_id) return;
      id = resource?.author?.id ?? resource?.author_id;
      break;
    }
    case 'forum': id = resource?.author?.id ?? resource?.author_id; break;
    // Account and container ownership is not part of the current contract.
    default: return;
  }
  return typeof id === 'string' && id.length > 0 ? id : undefined;
};

export const canModifyResource = (
  user: UserProfile | null | undefined,
  feature: PermissionFeature,
  resource: Resource,
  action: 'edit' | 'delete',
  restriction = true,
): boolean => {
  if (!resource?.id || !hasPermission(user, feature, action)) return false;
  if (isActiveSuperuser(user)) return true;
  return restriction === true && (!Object.hasOwn(resource, 'can_write') || resource.can_write === true) &&
    getResourceOwnerId(feature, resource) === user?.id;
};

export const canCreateInResource = (
  user: UserProfile | null | undefined,
  feature: PermissionFeature,
  allowed: unknown,
): boolean => hasPermission(user, feature, 'create') &&
  (isActiveSuperuser(user) || allowed === true);

export const canReplyToTopic = (
  user: UserProfile | null | undefined,
  canPost: unknown,
  locked: unknown,
): boolean => canCreateInResource(user, 'forum', canPost === true && locked === false);

// Explicit allowlist: no role, superuser, status, payment, or permission assignments.
export const ORDINARY_ACCOUNT_FIELDS = [
  'email', 'password', 'first_name', 'last_name', 'phone', 'mobile',
  'address', 'city', 'society', 'department', 'avatar',
] as const;

export const ordinaryAccountPayload = <T extends object>(input: T): Partial<T> =>
  Object.fromEntries(ORDINARY_ACCOUNT_FIELDS.filter((key) => Object.hasOwn(input, key))
    .map((key) => [key, (input as Record<string, unknown>)[key]])) as Partial<T>;
