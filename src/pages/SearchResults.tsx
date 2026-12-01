import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ArrowUpRight, Calendar, FileText, MessageSquare, BookOpen, Wrench, FolderOpen, Users } from 'lucide-react';
import MemberProfileModal from '../components/MemberProfileModal';
import { useGetDashboardSearchQuery } from '../redux/features/dashboard/dashboardApi';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n';
import { SEARCH_PERMISSION_FEATURES, getSearchResultPath, visibleSearchResults } from '../utils/search';
import AccessRestrictedNotice from '../components/ui/AccessRestrictedNotice';
import { getApiErrorDisplayMessage } from '../utils/apiErrorMessages';
import type { PermissionFeature } from '../redux/features/auth/permissionUtils';

const PAGE_SIZE = 20;
// The existing API supports a limit, but no documented offset/cursor. Paginate
// only returned rows and never describe their count as a global match total.
export const SEARCH_RESULTS_LIMIT = 100;
const categories = [
  { feature: 'article', label: 'layout.searchTypeArticles', icon: FileText },
  { feature: 'forum', label: 'layout.searchTypeForums', icon: MessageSquare },
  { feature: 'training', label: 'layout.searchTypeTrainings', icon: BookOpen },
  { feature: 'event', label: 'layout.searchTypeAgenda', icon: Calendar },
  { feature: 'technicopro', label: 'layout.searchTypeTechnicopro', icon: Wrench },
  { feature: 'document', label: 'layout.searchTypeDocuments', icon: FolderOpen },
  { feature: 'user', label: 'searchPage.members', icon: Users },
] as const;

export default function SearchResults() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [input, setInput] = useState(q);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  useEffect(() => { setInput(q); }, [q]);
  const { hasPermission } = usePermissions();
  const { translate, localeCode } = useI18n();
  const canSearch = Object.values(SEARCH_PERMISSION_FEATURES).some(feature => hasPermission(feature, 'view'));
  const { currentData: data, isFetching, isError, error, refetch } = useGetDashboardSearchQuery(
    { q, limit: SEARCH_RESULTS_LIMIT }, { skip: !q || !canSearch },
  );
  const allowedCategories = categories.filter(category => hasPermission(category.feature, 'view'));
  const invalidResponse = data !== undefined && (!data || !Array.isArray(data.results));
  const category = allowedCategories.some(item => item.feature === params.get('category')) ? params.get('category')! : 'all';
  const rows = canSearch ? visibleSearchResults(data?.results ?? [], feature => hasPermission(feature, 'view')) : [];
  const filtered = category === 'all' ? rows : rows.filter(row => SEARCH_PERMISSION_FEATURES[row.type] === category);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, totalPages)) : 1;
  const changeParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params); Object.entries(changes).forEach(([key, value]) => next.set(key, value)); setParams(next);
  };
  if (!canSearch) return <div className="p-6"><AccessRestrictedNotice /></div>;
  return <section className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
    <MemberProfileModal memberId={selectedMemberId} onClose={() => setSelectedMemberId(null)} />
    <header className="space-y-4">
      <h1 className="flex items-center gap-3 text-2xl font-bold"><Search className="h-6 w-6 text-primary-dark" />{translate('searchPage.title')}</h1>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setParams({ q: input.trim() }); }}>
        <input aria-label={translate('layout.searchButton')} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-primary" value={input} onChange={event => setInput(event.target.value)} placeholder={translate('layout.searchPlaceholder')} />
        <button disabled={!input.trim()} className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{translate('layout.searchButton')}</button>
      </form>
      {q && <p className="break-words text-sm text-slate-500">{translate('searchPage.query', { query: q })}</p>}
    </header>
    {!q ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-500">{translate('searchPage.emptyQuery')}</p> : <>
      <nav aria-label={translate('searchPage.categories')} className="flex flex-wrap gap-2">
        {[{ feature: 'all', label: 'searchPage.all' }, ...allowedCategories].map(item => <button key={item.feature} type="button" aria-pressed={category === item.feature} onClick={() => changeParams({ category: item.feature, page: '1' })} className={`rounded-full border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary ${category === item.feature ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{translate(item.label)}</button>)}
      </nav>
      {isError || invalidResponse ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm">
        <p>{invalidResponse ? translate('searchPage.invalidResponse') : getApiErrorDisplayMessage(error, translate)}</p><button type="button" disabled={isFetching} className="mt-3 rounded-xl border bg-white px-4 py-2 font-bold" onClick={() => void refetch()}>{translate('common.retry')}</button>
      </div> : !data ? <p role="status" className="p-6 text-slate-500">{translate('searchPage.loading')}</p> : <>
        <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-500"><p>{translate('searchPage.returnedCount', { count: filtered.length })}</p>{isFetching && <p role="status">{translate('searchPage.loading')}</p>}</div>
        {!filtered.length ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-500">{translate(category === 'all' ? 'searchPage.noResults' : 'searchPage.noCategoryResults')}</p> : <ul className="space-y-3">
          {filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(result => {
            const feature = SEARCH_PERMISSION_FEATURES[result.type] as PermissionFeature;
            const config = categories.find(item => item.feature === feature)!;
            const Icon = config.icon, path = getSearchResultPath(result);
            const date = result.created_at ? new Date(result.created_at) : null;
            const content = <><Icon className="mt-1 h-5 w-5 shrink-0 text-slate-400" /><div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{translate(config.label)}</p><h2 className="break-words text-base font-bold text-slate-900">{result.title}</h2>
              {result.snippet && result.type !== 'members' && <p className="line-clamp-3 break-words text-sm leading-6 text-slate-600">{result.snippet}</p>}
              {date && !Number.isNaN(date.getTime()) && <time dateTime={result.created_at!} className="block text-xs text-slate-500">{new Intl.DateTimeFormat(localeCode, { dateStyle: 'medium' }).format(date)}</time>}
              {!path && result.type !== 'members' && <p className="text-xs text-slate-500">{translate('layout.searchUnavailable')}</p>}
            </div>{(path || result.type === 'members') && <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />}</>;
            return <li key={`${result.type}-${result.id}-${result.index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">{result.type === 'members' ? <button type="button" onClick={() => setSelectedMemberId(result.id)} className="flex w-full gap-4 p-5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary">{content}</button> : path ? <Link to={path} className="flex gap-4 p-5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary">{content}</Link> : <div className="flex gap-4 p-5">{content}</div>}</li>;
          })}
        </ul>}
        {totalPages > 1 && <nav aria-label={translate('searchPage.pagination')} className="flex items-center justify-between gap-3 text-sm"><button type="button" disabled={page === 1} onClick={() => changeParams({ page: String(page - 1) })} className="rounded-xl border bg-white px-4 py-2 disabled:opacity-40">{translate('common.previous')}</button><span>{translate('searchPage.page', { page, total: totalPages })}</span><button type="button" disabled={page === totalPages} onClick={() => changeParams({ page: String(page + 1) })} className="rounded-xl border bg-white px-4 py-2 disabled:opacity-40">{translate('common.next')}</button></nav>}
        <p className="text-xs leading-5 text-slate-500">{translate('searchPage.responseScope')}</p>
      </>}
    </>}
  </section>;
}
