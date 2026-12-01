import { getVisibleNavigation } from "../utils/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  ExternalLink,
  FileText,
  FolderOpen,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Users,
  X,
  ChevronDown,
  Wrench,
} from "lucide-react";
import { RootState } from "../redux/store";
import { logout } from "../redux/features/auth/authSlice";
import { ROLE_SLUGS } from "../redux/features/auth/authTypes";
import {
  useGetForumsQuery,
  useLazyGetForumsQuery,
} from "../redux/features/forum/forumApi";
import {
  useGetArticleCategoriesQuery,
  useLazyGetArticleCategoriesQuery,
} from "../redux/features/articles/articlesApi";
import {
  useGetTrainingCategoriesQuery,
  useLazyGetTrainingCategoriesQuery,
} from "../redux/features/trainings/trainingsApi";
import {
  useGetTechnicoProCategoriesQuery,
  useLazyGetTechnicoProCategoriesQuery,
} from "../redux/features/technicopro/technicoproApi";
import SidebarCategorySection from "./SidebarCategorySection";
import {
  useGetUsersOnlineQuery,
} from "../redux/features/members/membersApi";
import { SEARCH_PERMISSION_FEATURES, searchResultsPath } from "../utils/search";
import MemberProfileModal from "../components/MemberProfileModal";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { useI18n } from "../i18n";
import { usePermissions } from "../hooks/usePermissions";
import LoadingIndicator from "../components/ui/LoadingIndicator";

type NavItem = {
  name: string;
  path: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  badge?: string;
};

const avatarGradients = [
  "from-indigo-500 to-violet-500",
  "from-fuchsia-400 to-rose-500",
  "from-sky-400 to-cyan-400",
  "from-emerald-400 to-teal-400",
  "from-amber-400 to-orange-500",
];

const buildInitials = (...values: Array<string | null | undefined>) => {
  const name = values.filter(Boolean).join(" ").trim();
  if (!name) return "AC";

  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
};

const DashboardLayout: React.FC = () => {
  const { isAuthenticated, user } = useSelector(
    (state: RootState) => state.auth,
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [forumsDropdownOpen, setForumsDropdownOpen] = useState(false);
  const [articlesDropdownOpen, setArticlesDropdownOpen] = useState(false);
  const [trainingsDropdownOpen, setTrainingsDropdownOpen] = useState(false);
  const [technicoProDropdownOpen, setTechnicoProDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedOnlineMemberId, setSelectedOnlineMemberId] = useState<string | null>(null);
  const dispatch = useDispatch();
  const location = useLocation();
  const isAdminRoute = location.pathname === "/admin";
  const navigate = useNavigate();
  const { translate } = useI18n();
  const { hasPermission, canAccessAdminPanel } =
    usePermissions();
  const isSuperuser = canAccessAdminPanel;
  const canViewMembers = hasPermission("user", "view");
  const canSearch = Object.values(SEARCH_PERMISSION_FEATURES).some(feature => hasPermission(feature, "view"));

  const { data: onlineUsersData } = useGetUsersOnlineQuery(undefined, {
    skip: !isAuthenticated,
  });
  useEffect(() => {
    setArticlesDropdownOpen(location.pathname.startsWith("/articles"));
    setForumsDropdownOpen(location.pathname.startsWith("/forums"));
    setTrainingsDropdownOpen(location.pathname.startsWith("/trainings"));
    setTechnicoProDropdownOpen(location.pathname.startsWith("/technicopro"));
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === "/search") setSearchTerm(new URLSearchParams(location.search).get("q") ?? "");
  }, [location.pathname, location.search]);

  const getRoleLabel = (role?: string | null) => {
    const roleDetailsName = user?.role_details?.name;

    switch (role) {
      case ROLE_SLUGS.ADMIN:
        return translate("common.roleAdmin");
      case ROLE_SLUGS.MODERATOR:
        return translate("common.roleModerator");
      case ROLE_SLUGS.MEMBER:
        return translate("common.roleMember");
      default:
        return roleDetailsName || role?.replace(/_/g, " ") || translate("common.member");
    }
  };

  const navItems = useMemo<NavItem[]>(() => {
    const icons = { Home, Calendar, FileText, MessageSquare, BookOpen, Wrench, FolderOpen, Users, Settings };
    return getVisibleNavigation(user).map(item => ({
      name: translate(item.label), path: item.path, icon: icons[item.icon],
    }));
  }, [user, translate]);

  const pageTitle =
    location.pathname === '/search' ? translate('searchPage.title') : navItems.find((item) =>
      item.path === "/"
        ? location.pathname === item.path
        : location.pathname === item.path ||
          location.pathname.startsWith(`${item.path}/`),
    )?.name || translate("layout.memberArea");

  const fullName =
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
    translate("common.member");
  const userInitials =
    user?.initials ||
    user?.avatarInitials ||
    buildInitials(user?.first_name, user?.last_name);
  const onlineUsers = onlineUsersData?.users || [];
  const trimmedSearchTerm = searchTerm.trim();
  const handleSearchSubmit = () => {
    if (isAuthenticated && canSearch && trimmedSearchTerm) navigate(searchResultsPath(trimmedSearchTerm));
  };
  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") { event.preventDefault(); handleSearchSubmit(); }
  };

  return (
    <div className="flex min-h-screen bg-[var(--archi-bg)] text-[var(--archi-text)]">
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px] lg:hidden cursor-pointer"
          onClick={() => setSidebarOpen(false)}
          aria-label={translate("layout.closeMenu")}
        />
      )}

      <aside
        className={`archi-scrollbar fixed inset-y-0 left-0 z-40 flex h-screen w-[240px] max-w-[85vw] shrink-0 flex-col overflow-y-auto border-r border-[var(--archi-border)] bg-[var(--archi-surface)] transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Link to={"/"} className="p-4 flex items-center gap-3 border-b border-slate-100">
          <div className="w-10 h-10 flex items-center justify-center rounded-lg shadow-sm border-2 border-white overflow-hidden shrink-0">
            <img
              src="/logo.png"
              alt="Compagnie des Architecte de Copropriété"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="font-black text-xs tracking-tighter text-slate-900 leading-[1.1] uppercase">
            Compagnie <br />
            des Architectes <br />
            de Copropriété
          </h1>
        </Link>

        <nav className="px-3 pb-2 pt-4">
          <div className="space-y-1">
            {navItems.map((item) => {
              const isActive =
                item.path === "/"
                  ? location.pathname === item.path
                  : location.pathname === item.path ||
                    location.pathname.startsWith(`${item.path}/`);

              if (item.path === "/articles") {
                return (
                  <SidebarCategorySection
                    key={item.path}
                    name={item.name}
                    icon={item.icon}
                    basePath="/articles"
                    allLabel={translate("layout.allNews")}
                    isOpen={articlesDropdownOpen}
                    onToggle={() => setArticlesDropdownOpen((prev) => !prev)}
                    skip={!isAuthenticated || !hasPermission("article", "view")}
                    useGetQuery={useGetArticleCategoriesQuery}
                    useLazyQuery={useLazyGetArticleCategoriesQuery}
                    getItemPath={(category) => `/articles/category/${category.id}`}
                  />
                );
              }

              if (item.path === "/forums") {
                return (
                  <SidebarCategorySection
                    key={item.path}
                    name={item.name}
                    icon={item.icon}
                    basePath="/forums"
                    allLabel={translate("layout.allDiscussions")}
                    isOpen={forumsDropdownOpen}
                    onToggle={() => setForumsDropdownOpen((prev) => !prev)}
                    skip={!isAuthenticated}
                    useGetQuery={useGetForumsQuery}
                    useLazyQuery={useLazyGetForumsQuery}
                    getItemPath={(forum) => `/forums/${forum.id}`}
                  />
                );
              }

              if (item.path === "/trainings") {
                return (
                  <SidebarCategorySection
                    key={item.path}
                    name={item.name}
                    icon={item.icon}
                    basePath="/trainings"
                    allLabel={translate("layout.allTraining")}
                    isOpen={trainingsDropdownOpen}
                    onToggle={() => setTrainingsDropdownOpen((prev) => !prev)}
                    skip={!isAuthenticated || !hasPermission("training", "view")}
                    useGetQuery={useGetTrainingCategoriesQuery}
                    useLazyQuery={useLazyGetTrainingCategoriesQuery}
                    getItemPath={(category) => `/trainings/category/${category.id}`}
                  />
                );
              }

              if (item.path === "/technicopro") {
                return (
                  <SidebarCategorySection
                    key={item.path}
                    name={item.name}
                    icon={item.icon}
                    basePath="/technicopro"
                    allLabel={translate("layout.allTechnicoPro")}
                    isOpen={technicoProDropdownOpen}
                    onToggle={() => setTechnicoProDropdownOpen((prev) => !prev)}
                    skip={!isAuthenticated || !hasPermission("technicopro", "view")}
                    useGetQuery={useGetTechnicoProCategoriesQuery}
                    useLazyQuery={useLazyGetTechnicoProCategoriesQuery}
                    getItemPath={(category) => `/technicopro/category/${category.id}`}
                  />
                );
              }

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-[9px] text-[15px] font-semibold transition-all ${
                    isActive
                      ? "bg-[var(--archi-accent)] text-[var(--archi-text)]"
                      : "text-[var(--archi-text)] hover:bg-[var(--archi-surface-soft)]"
                  }`}
                >
                  <item.icon className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.name}</span>
                  {item.badge ? (
                    <span className="ml-auto rounded-full bg-[var(--archi-accent-soft)] px-1.5 py-[1px] text-[10px] font-semibold">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="mt-auto border-t border-[var(--archi-border)] px-3 pb-2.5 pt-3.5">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--archi-muted)]">
              {translate("common.membersOnline")}
            </span>
            <span className="rounded-full bg-emerald-600/10 px-[7px] py-[1px] text-[10px] font-bold text-[var(--archi-green)]">
              {onlineUsersData?.count || 0}
            </span>
          </div>

          <div className="space-y-1.5">
            {onlineUsers.slice(0, 5).map((onlineUser, index) => {
              const onlineName =
                `${onlineUser.first_name || ""} ${onlineUser.last_name || ""}`.trim() ||
                translate("common.member");
              const initials =
                onlineUser.initials ||
                buildInitials(onlineUser.first_name, onlineUser.last_name);
              const gradient = avatarGradients[index % avatarGradients.length];

              return (
                <button
                  type="button"
                  key={onlineUser.id}
                  disabled={!canViewMembers || !onlineUser.id}
                  onClick={() => setSelectedOnlineMemberId(onlineUser.id)}
                  aria-label={translate("memberProfile.openProfile", {name: onlineName})}
                  title={!canViewMembers ? translate("memberProfile.accessRequired") : onlineName}
                  className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-[5px] text-left transition-colors hover:bg-[var(--archi-surface-soft)] focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <div
                      className={`flex h-[26px] w-[26px] items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${gradient} text-[10px] font-bold text-white`}
                    >
                      {onlineUser.avatar_url ? (
                        <img
                          src={onlineUser.avatar_url}
                          alt={onlineName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <span className="absolute -bottom-px -right-px h-[9px] w-[9px] rounded-full border-2 border-white bg-[var(--archi-green)]" />
                  </div>
                  <span className="truncate text-xs font-medium text-[var(--archi-secondary)]">
                    {onlineName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[var(--archi-border)] p-3">
          <Link
            to="/profile"
            className="flex items-center gap-2.5 rounded-[10px] p-2.5 transition-colors hover:bg-[var(--archi-surface-soft)]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-fuchsia-400 to-rose-500 text-xs font-bold text-white">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                userInitials
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold text-[var(--archi-text)]">
                {fullName}
              </div>
              <div className="truncate text-[10px] text-[var(--archi-muted)]">
                {getRoleLabel(user?.role)}
              </div>
            </div>
          </Link>

          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch(logout())}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--archi-border)] text-[12px] font-semibold text-[var(--archi-secondary)] transition-all hover:bg-red-50 hover:text-[var(--archi-red)] cursor-pointer"
              aria-label={translate("common.logout")}
            >
              <LogOut className="h-4 w-4" />
              <span>{translate("common.logout")}</span>
            </button>
          </div>
        </div>
      </aside>

      <div
        className={`archi-scrollbar flex min-w-0 flex-1 flex-col ${
          isAdminRoute
            ? "min-h-screen overflow-visible"
            : "h-screen overflow-y-auto"
        }`}
      >
        <header className="dashboard-header sticky top-0 z-30 flex shrink-0 flex-wrap items-center border-b border-[var(--archi-border)] bg-[var(--archi-surface)]">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--archi-secondary)] hover:bg-[var(--archi-surface-soft)] lg:hidden"
            aria-label={translate("layout.openMenu")}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 break-words text-[15px] font-semibold text-[var(--archi-text)]">
            {pageTitle}
          </div>
          <div className="dashboard-search relative min-w-0">
            <div className="relative rounded-[10px] border border-[var(--archi-border)] bg-[var(--archi-surface-soft)] focus-within:border-[var(--archi-accent)] focus-within:bg-white focus-within:archi-surface-ring">
              <input
                type="text"
                disabled={!canSearch}
                aria-label={translate("layout.searchButton")}
                placeholder={translate("layout.searchPlaceholder")}
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                className="block w-full min-w-0 rounded-[10px] border-0 bg-transparent py-2 pl-3 pr-20 text-[13px] outline-none placeholder:text-[var(--archi-muted)]"
              />

              <button
                type="button"
                onClick={handleSearchSubmit}
                disabled={!canSearch || !trimmedSearchTerm}
                aria-label={translate("layout.searchButton")}
                className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-[10px] text-[var(--archi-secondary)] hover:bg-[var(--archi-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--archi-accent)]"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>

          </div>
          <LanguageSwitcher compact className="shrink-0" />
          <a
            href="https://extra.archicopro.com/index.php"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-2 rounded-[10px] border border-[var(--archi-border)] bg-white px-3 py-2 text-[12px] font-semibold text-[var(--archi-secondary)] hover:bg-[var(--archi-surface-soft)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {translate("layout.extranet")}
          </a>
        </header>

        <MemberProfileModal memberId={selectedOnlineMemberId} onClose={() => setSelectedOnlineMemberId(null)} />
        <main className="min-w-0 flex-1">
          <Suspense fallback={<LoadingIndicator />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
