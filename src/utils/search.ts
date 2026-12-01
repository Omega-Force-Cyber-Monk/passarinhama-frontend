import type { GlobalSearchResult, GlobalSearchResultType } from "../redux/features/dashboard/dashboardApi";
import type { PermissionFeature } from "../redux/features/auth/permissionUtils";

const getSearchExtraString = (
  extra: Record<string, unknown>,
  key: string,
): string | null => {
  const value = extra?.[key];
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === "string" && id.trim() ? id : null;
  }

  return null;
};

const getSearchExtraStringFrom = (
  extra: Record<string, unknown>,
  keys: string[],
): string | null => {
  for (const key of keys) {
    const value = getSearchExtraString(extra, key);
    if (value) return value;
  }

  return null;
};

export const getSearchResultPath = (result: GlobalSearchResult): string | null => {
  switch (result.type) {
    case "agenda":
      return `/agenda/${encodeURIComponent(result.id)}`;
    case "articles":
      return `/articles/${encodeURIComponent(result.id)}`;
    case "technicopro":
      return `/technicopro/${encodeURIComponent(result.id)}`;
    case "trainings":
      return `/trainings/${encodeURIComponent(result.id)}`;
    case "forums":
      return `/forums/${encodeURIComponent(result.id)}`;
    case "forum_topics": {
      const forumId = getSearchExtraStringFrom(result.extra, [
        "forum_id",
        "forum",
      ]);
      return forumId ? `/forums/${encodeURIComponent(forumId)}/topics/${encodeURIComponent(result.id)}` : null;
    }
    case "forum_posts": {
      const forumId = getSearchExtraStringFrom(result.extra, [
        "forum_id",
        "forum",
      ]);
      const topicId = getSearchExtraStringFrom(result.extra, [
        "topic_id",
        "topic",
      ]);
      return forumId && topicId ? `/forums/${encodeURIComponent(forumId)}/topics/${encodeURIComponent(topicId)}` : null;
    }
    case "documents": {
      const folderId = getSearchExtraStringFrom(result.extra, [
        "folder_id",
        "document_folder_id",
        "parent_id",
      ]);
      return folderId
        ? `/documents/folder/${encodeURIComponent(folderId)}/file/${encodeURIComponent(result.id)}`
        : null;
    }
    case "document_folders":
      return `/documents/folder/${encodeURIComponent(result.id)}`;
    default:
      return null;
  }
};

export const SEARCH_PERMISSION_FEATURES: Partial<
  Record<GlobalSearchResultType, PermissionFeature>
> = {
  agenda: "event",
  articles: "article",
  technicopro: "technicopro",
  trainings: "training",
  forums: "forum",
  forum_topics: "forum",
  forum_posts: "forum",
  documents: "document",
  document_folders: "document",
  members: "user",
};


export const searchResultsPath = (query: string) => `/search?${new URLSearchParams({q: query.trim()})}`;

export const visibleSearchResults = (results: GlobalSearchResult[], hasView: (feature: PermissionFeature) => boolean) =>
  (Array.isArray(results) ? results : []).filter(result => {
    if (!result || typeof result.id !== 'string' || typeof result.title !== 'string') return false;
    const feature = Object.hasOwn(SEARCH_PERMISSION_FEATURES, result.type) ? SEARCH_PERMISSION_FEATURES[result.type] : undefined;
    return Boolean(feature && hasView(feature) && result.extra?.can_view !== false);
  });
