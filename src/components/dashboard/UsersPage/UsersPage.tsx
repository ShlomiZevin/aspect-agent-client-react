import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUsers, getStats, updateUser, setUserSuspended, setUserRealCustomer } from '../../../services/adminService';
import type { AdminUser, AdminUserFilters, AdminStats, UserSource, UserSubscription } from '../../../types/admin';
import { SignInAccounts } from '../../../auth';
import { AddUserModal } from '../AddUserModal';
import { LinkWhatsAppModal } from '../LinkWhatsAppModal';
import { DeleteUserModal } from '../DeleteUserModal';
import { AutoSuspendModal } from '../AutoSuspendModal';
import { UserConversationsModal } from '../UserConversationsModal';
import { AdminPage, adminUi } from '../AdminPage';
import styles from './UsersPage.module.css';

/**
 * The user's suspension right now (#909, #1002). The server's `suspension`
 * is as of the request; an auto-suspend time that passes while the page is
 * open flips the row here too (the server enforces it at the same moment).
 */
function liveSuspension(user: AdminUser, now: number) {
  const s = user.suspension;
  if (!s) {
    const at = user.metadata?.suspendedAt;
    return { suspended: !!at, suspendedAt: at ? String(at) : null, autoSuspendAt: null as string | null, auto: false };
  }
  if (!s.suspended && s.autoSuspendAt && Date.parse(s.autoSuspendAt) <= now) {
    return { suspended: true, suspendedAt: s.autoSuspendAt, autoSuspendAt: null, auto: true };
  }
  return s;
}

/** Time left, compact: "47h", "42m". */
function timeLeft(iso: string, now: number) {
  const mins = Math.max(1, Math.ceil((Date.parse(iso) - now) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h` : `${mins}m`;
}

interface UsersPageProps {
  baseURL: string;
  /**
   * Tenant slug derived from the URL (e.g. "banking-v2" from
   * /banking-v2/admin/users). When provided, the tenant filter and the
   * "Add user" tenant default are pre-set to this value so each tenant's
   * admin lands on a scoped view.
   */
  defaultTenant?: string;
  /**
   * Agent slug (V2 builder admin). When provided, the list is scoped to
   * users who have conversations with THIS agent (via the server's
   * `agentName` filter) instead of by tenant — V2 builder users carry no
   * tenant, so tenant-scoping would show nothing. Takes precedence over
   * `defaultTenant` for scoping when set.
   */
  agentName?: string;
  /**
   * Super-admin mode (rendered from the hidden /users page). Shows tenants,
   * exposes the tenant column/filter, and disables the per-tenant scoping
   * so all users — including null-tenant — are visible.
   */
  superAdmin?: boolean;
  /**
   * Base path for navigation (e.g. /banking-v2/admin or /banking-v2/dashboard).
   * Used to navigate to the user-conversations sub-page when clicking the
   * conversations count. Required when not in superAdmin mode.
   */
  basePath?: string;
  /** Delete through another door than the V1 one (Builder Admin, #1029). */
  removeUser?: (userId: number) => Promise<unknown>;
}

export function UsersPage({ baseURL, defaultTenant, agentName, superAdmin = false, basePath, removeUser }: UsersPageProps) {
  const navigate = useNavigate();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Filter state. Tenant comes from the URL context only — no UI for it.
  const [filters, setFilters] = useState<AdminUserFilters>({});
  const [searchText, setSearchText] = useState('');
  // Debounced version that drives the actual fetch — updates 400ms after the
  // user stops typing so we don't hit the server on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState('');


  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [linkModalUser, setLinkModalUser] = useState<AdminUser | null>(null);
  const [deleteModalUser, setDeleteModalUser] = useState<AdminUser | null>(null);
  // Conversation drill-down is a sub-page in tenant mode (basePath provided);
  // super-admin mode still uses the modal because it doesn't have a basePath.
  const [conversationsModalUser, setConversationsModalUser] = useState<AdminUser | null>(null);

  const handleViewConversations = (user: AdminUser) => {
    if (basePath !== undefined) {
      navigate(`${basePath}/users/${user.id}`);
    } else {
      setConversationsModalUser(user);
    }
  };

  // Editing state
  const [editingCell, setEditingCell] = useState<{ id: number; field: string } | null>(null);
  const [editValue, setEditValue] = useState('');

  // Scoping precedence: agent (V2 builder admin) → tenant (V1) → super.
  // In agent mode we scope by the agent join server-side and leave
  // tenant unset (V2 users have no tenant).
  // In tenant mode the URL pins tenant; in super mode the user picks via the filter.
  const effectiveTenantFilter = agentName
    ? undefined
    : superAdmin ? filters.tenant : defaultTenant;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const scopedFilters: AdminUserFilters = {
        ...filters,
        search: debouncedSearch || undefined,
        tenant: effectiveTenantFilter || undefined,
        agentName: agentName || undefined,
      };
      const [usersResponse, statsResponse] = await Promise.all([
        getUsers(scopedFilters, baseURL),
        getStats(baseURL, agentName || undefined, effectiveTenantFilter || undefined),
      ]);
      setUsers(usersResponse.users);
      setTotal(usersResponse.total);
      setStats(statsResponse);
    } catch (err) {
      console.error('Error loading users:', err);
    } finally {
      setIsLoading(false);
    }
  }, [baseURL, filters, debouncedSearch, effectiveTenantFilter, agentName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Debounce the search input: only commit to `debouncedSearch` after the
  // user has paused typing for 400ms. That value is what triggers loadData.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 400);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Handle filter change
  const handleFilterChange = (key: keyof AdminUserFilters, value: string | boolean | undefined) => {
    setFilters(prev => ({ ...prev, [key]: value === '' || value === undefined ? undefined : value }));
  };

  // Handle inline edit
  const startEdit = (user: AdminUser, field: string) => {
    setEditingCell({ id: user.id, field });
    setEditValue((user[field as keyof AdminUser] as string) || '');
  };

  const cancelEdit = () => {
    setEditingCell(null);
    setEditValue('');
  };

  const saveEdit = async () => {
    if (!editingCell) return;

    try {
      const updated = await updateUser(
        editingCell.id,
        { [editingCell.field]: editValue || null },
        baseURL
      );
      setUsers(prev => prev.map(u => (u.id === updated.id ? { ...u, ...updated } : u)));
      cancelEdit();
    } catch (err) {
      console.error('Error updating user:', err);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveEdit();
    } else if (e.key === 'Escape') {
      cancelEdit();
    }
  };

  // Copy the customer chat link (/:agent/go) — what the admin sends a
  // freshly created user so they can sign in and try the agent.
  const [chatLinkCopied, setChatLinkCopied] = useState(false);
  const copyChatLink = async () => {
    const url = `${window.location.origin}/${agentName}/go`;
    try {
      await navigator.clipboard.writeText(url);
      setChatLinkCopied(true);
      setTimeout(() => setChatLinkCopied(false), 1800);
    } catch {
      // Clipboard blocked (http / permissions) — at least show the URL.
      window.prompt('Copy the chat link:', url);
    }
  };

  // Handle user added
  const handleUserAdded = (newUser: AdminUser) => {
    setUsers(prev => [newUser, ...prev]);
    setTotal(prev => prev + 1);
    setShowAddModal(false);
  };

  // Handle WhatsApp linked
  const handleWhatsAppLinked = (updatedUser: AdminUser) => {
    setUsers(prev => prev.map(u => (u.id === updatedUser.id ? { ...u, ...updatedUser } : u)));
    setLinkModalUser(null);
  };

  // Auto-suspend (#1002): a clock for the time-left pills — every 30 s,
  // so a limit that passes while the page is open turns the row Suspended.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [autoSuspendUser, setAutoSuspendUser] = useState<{ user: AdminUser; at: string } | null>(null);
  const handleAutoSuspendCleared = (updated: AdminUser) => {
    setUsers(prev => prev.map(u => (u.id === updated.id ? { ...u, ...updated } : u)));
    setAutoSuspendUser(null);
  };

  // Suspend / reactivate (#909): the user and their conversations stay.
  // Reactivating also clears an auto-suspend (#1002), on the server.
  const [suspendingId, setSuspendingId] = useState<number | null>(null);
  const toggleSuspended = async (user: AdminUser) => {
    setSuspendingId(user.id);
    try {
      const updated = await setUserSuspended(user.id, !liveSuspension(user, Date.now()).suspended, baseURL);
      setUsers(prev => prev.map(u => (u.id === updated.id ? { ...u, ...updated } : u)));
    } catch (err) {
      console.error('Error suspending user:', err);
    } finally {
      setSuspendingId(null);
    }
  };

  // Real customer (#968, builder agents only): their NEW customer-chat
  // conversations are born real, so triggers may reach them. Off by
  // default; unticking later leaves past conversations as they were.
  const [realSavingId, setRealSavingId] = useState<number | null>(null);
  const toggleRealCustomer = async (user: AdminUser) => {
    setRealSavingId(user.id);
    try {
      const updated = await setUserRealCustomer(user.id, user.metadata?.realCustomer !== true, baseURL);
      setUsers(prev => prev.map(u => (u.id === updated.id ? { ...u, ...updated } : u)));
    } catch (err) {
      console.error('Error marking real customer:', err);
    } finally {
      setRealSavingId(null);
    }
  };

  // Handle user deleted
  const handleUserDeleted = (userId: number) => {
    setUsers(prev => prev.filter(u => u.id !== userId));
    setTotal(prev => prev - 1);
    setDeleteModalUser(null);
    // Refresh stats
    getStats(baseURL).then(setStats).catch(console.error);
  };

  // Format date
  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // Render editable cell
  const renderEditableCell = (user: AdminUser, field: string, value: string | null, options?: string[]) => {
    const isEditing = editingCell?.id === user.id && editingCell?.field === field;

    if (isEditing) {
      if (options) {
        return (
          <select
            className={styles.editSelect}
            value={editValue}
            onChange={e => setEditValue(e.target.value)}
            onBlur={saveEdit}
            onKeyDown={handleKeyDown}
            autoFocus
          >
            {options.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        );
      }
      return (
        <input
          type="text"
          className={styles.editInput}
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={saveEdit}
          onKeyDown={handleKeyDown}
          autoFocus
        />
      );
    }

    return (
      <span
        className={styles.editableValue}
        onClick={() => startEdit(user, field)}
        title="Click to edit"
      >
        {value || '-'}
      </span>
    );
  };

  if (isLoading && users.length === 0) {
    return (
      <div className={styles.loading}>
        <div className={styles.spinner} />
        Loading users...
      </div>
    );
  }

  return (
    <AdminPage
      title="Users"
      subtitle="Manage and configure platform users"
      actions={
        <>
          {agentName && (
            <button
              className={adminUi.btn}
              onClick={copyChatLink}
              title={`Copy the customer chat link — ${window.location.origin}/${agentName}/go`}
            >
              {chatLinkCopied ? '✓ Copied' : '🔗 Chat link'}
            </button>
          )}
          {/* Builder agents sign customers in at /:agent/go with name + phone,
              so their Users page adds exactly that. Other project pages add
              people as sign-in accounts below (task #113); the super-admin
              page keeps both. */}
          {(superAdmin || agentName) && (
            <button className={`${adminUi.btn} ${adminUi.btnPrimary}`} onClick={() => setShowAddModal(true)}>
              + Add User
            </button>
          )}
        </>
      }
    >
      {stats && (
        <div className={styles.statsBar}>
          <div className={styles.stat}>
            <span className={styles.statValue}>{stats.totalUsers}</span>
            <span className={styles.statLabel}>Total Users</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{stats.webUsers}</span>
            <span className={styles.statLabel}>Web</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{stats.whatsappUsers}</span>
            <span className={styles.statLabel}>WhatsApp</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{stats.proUsers}</span>
            <span className={styles.statLabel}>Pro</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{stats.totalConversations}</span>
            <span className={styles.statLabel}>Conversations</span>
          </div>
        </div>
      )}

      {/* Who may sign in to the Intelligence Center is managed right here: it
          is closed without an account (task #113). Builder agents use the
          name + phone users above instead. */}
      {defaultTenant && !superAdmin && !agentName && <SignInAccounts tenant={defaultTenant} />}

      <div className={styles.filters}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search by phone, email, name, or ID..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
        />

        <select
          className={styles.filterSelect}
          value={filters.source || ''}
          onChange={e => handleFilterChange('source', e.target.value as UserSource)}
        >
          <option value="">All Sources</option>
          <option value="web">Web</option>
          <option value="whatsapp">WhatsApp</option>
        </select>

        <select
          className={styles.filterSelect}
          value={filters.subscription || ''}
          onChange={e => handleFilterChange('subscription', e.target.value as UserSubscription)}
        >
          <option value="">All Subscriptions</option>
          <option value="demo">Demo</option>
          <option value="pro">Pro</option>
        </select>

        {superAdmin && (
          <input
            type="text"
            className={styles.filterSelect}
            placeholder="Filter by tenant..."
            value={filters.tenant || ''}
            onChange={e => handleFilterChange('tenant', e.target.value)}
          />
        )}

        {(searchText || filters.source || filters.subscription || filters.tenant) && (
          <button
            className={styles.clearButton}
            onClick={() => {
              setSearchText('');
              setFilters({});
            }}
          >
            Clear
          </button>
        )}

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            marginLeft: 'auto',
            fontSize: 13,
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            userSelect: 'none',
          }}
          title="Synthetic users are personas created by the Test Runner. Hidden by default."
        >
          <input
            type="checkbox"
            checked={!!filters.includeSynthetic}
            onChange={e => handleFilterChange('includeSynthetic', e.target.checked)}
          />
          Show synthetic users
        </label>
      </div>

      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Source</th>
              <th>External ID</th>
              <th>Phone</th>
              <th>Name</th>
              <th>Role</th>
              <th>Subscription</th>
              {agentName && (
                <th className={styles.realCol} title="Triggers reach real customers only. Ticked: this user's new customer-chat conversations are real.">
                  Real customer
                </th>
              )}
              {superAdmin && <th>Tenant</th>}
              <th>Conversations</th>
              <th>Created</th>
              <th>Last Active</th>
              <th className={styles.actionsCol}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(user => {
              const isSynthetic = user.metadata?.synthetic === true;
              const suspension = liveSuspension(user, now);
              const suspended = suspension.suspended;
              const autoSuspendAt = suspension.autoSuspendAt;
              return (
              <tr key={user.id} className={suspended ? styles.suspendedRow : undefined}>
                <td>
                  <span className={`${styles.badge} ${styles[user.source]}`}>
                    {user.source}
                  </span>
                  {isSynthetic && (
                    <span
                      title="Synthetic user — generated by the Test Runner"
                      style={{ marginLeft: 6, fontSize: 14 }}
                    >
                      🤖
                    </span>
                  )}
                  {suspended && (
                    <span className={styles.suspendedBadge}
                      title={`${suspension.auto ? 'Auto-suspended' : 'Suspended'} ${formatDate(suspension.suspendedAt)} — can't chat; conversations kept`}>
                      Suspended
                    </span>
                  )}
                  {!suspended && autoSuspendAt && (
                    <button
                      type="button"
                      className={styles.autoSuspendPill}
                      onClick={() => setAutoSuspendUser({ user, at: autoSuspendAt })}
                      title={`Auto-suspends ${new Date(autoSuspendAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} — click to turn off`}
                      aria-label="Auto-suspend"
                    >
                      ⏱ {timeLeft(autoSuspendAt, now)}
                    </button>
                  )}
                </td>
                <td className={styles.externalId} title={user.externalId}>
                  {user.externalId.length > 20
                    ? `${user.externalId.slice(0, 20)}...`
                    : user.externalId}
                </td>
                <td>{renderEditableCell(user, 'phone', user.phone)}</td>
                <td>{renderEditableCell(user, 'name', user.name)}</td>
                <td>{renderEditableCell(user, 'role', user.role, ['user', 'admin'])}</td>
                <td>{renderEditableCell(user, 'subscription', user.subscription, ['demo', 'pro'])}</td>
                {agentName && (
                  <td className={styles.centered}>
                    <input
                      type="checkbox"
                      checked={user.metadata?.realCustomer === true}
                      disabled={realSavingId === user.id}
                      onChange={() => toggleRealCustomer(user)}
                      title={user.metadata?.realCustomer === true
                        ? 'Real customer — new customer-chat conversations are real; triggers can reach them. Untick: new ones are test (existing ones keep their mark).'
                        : 'Test user — triggers never reach their conversations. Tick if this is a real customer.'}
                      aria-label="Real customer"
                      style={{ cursor: 'pointer', width: 16, height: 16 }}
                    />
                  </td>
                )}
                {superAdmin && <td>{renderEditableCell(user, 'tenant', user.tenant)}</td>}
                <td className={styles.centered}>
                  {user.conversationCount > 0 ? (
                    <button
                      className={styles.convCountButton}
                      onClick={() => handleViewConversations(user)}
                      title="View conversations"
                    >
                      {user.conversationCount}
                    </button>
                  ) : (
                    <span>{user.conversationCount}</span>
                  )}
                </td>
                <td>{formatDate(user.createdAt)}</td>
                <td>{formatDate(user.lastActiveAt)}</td>
                <td className={styles.actionsCell}>
                  <div className={styles.actions}>
                    {user.source === 'web' && !user.whatsappConversationId && (
                      <button
                        className={`${styles.actionButton} ${styles.linkButton}`}
                        onClick={() => setLinkModalUser(user)}
                        title="Link WhatsApp"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
                        </svg>
                      </button>
                    )}
                    {user.whatsappConversationId && (
                      <span className={styles.linkedBadge} title="WhatsApp linked">
                        WA
                      </span>
                    )}
                    <button
                      className={`${styles.actionButton} ${styles.suspendButton}`}
                      onClick={() => toggleSuspended(user)}
                      disabled={suspendingId === user.id}
                      title={suspended ? 'Reactivate — the user can chat again' : "Suspend — the user can't chat; nothing is deleted"}
                      aria-label={suspended ? 'Reactivate user' : 'Suspend user'}
                    >
                      {suspended ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polygon points="6 4 20 12 6 20 6 4" />
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="6" y="4" width="4" height="16" />
                          <rect x="14" y="4" width="4" height="16" />
                        </svg>
                      )}
                    </button>
                    <button
                      className={`${styles.actionButton} ${styles.deleteButton}`}
                      onClick={() => setDeleteModalUser(user)}
                      title="Delete user"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>

        {users.length === 0 && (
          <div className={styles.empty}>
            <p>No users found matching your filters.</p>
            {(searchText || filters.source || filters.subscription || filters.tenant) && (
              <button
                className={styles.clearFiltersButton}
                onClick={() => {
                  setSearchText('');
                  setFilters({});
                }}
              >
                Clear all filters
              </button>
            )}
          </div>
        )}
      </div>

      <div className={styles.pagination}>
        <span className={styles.totalCount}>
          Showing {users.length} of {total} users
        </span>
      </div>

      {showAddModal && (
        <AddUserModal
          baseURL={baseURL}
          tenant={defaultTenant}
          onClose={() => setShowAddModal(false)}
          onUserAdded={handleUserAdded}
        />
      )}

      {linkModalUser && (
        <LinkWhatsAppModal
          baseURL={baseURL}
          user={linkModalUser}
          onClose={() => setLinkModalUser(null)}
          onLinked={handleWhatsAppLinked}
        />
      )}

      {deleteModalUser && (
        <DeleteUserModal
          baseURL={baseURL}
          user={deleteModalUser}
          onClose={() => setDeleteModalUser(null)}
          onDeleted={handleUserDeleted}
          remove={removeUser}
        />
      )}

      {autoSuspendUser && (
        <AutoSuspendModal
          baseURL={baseURL}
          user={autoSuspendUser.user}
          autoSuspendAt={autoSuspendUser.at}
          onClose={() => setAutoSuspendUser(null)}
          onCleared={handleAutoSuspendCleared}
        />
      )}

      {conversationsModalUser && (
        <UserConversationsModal
          baseURL={baseURL}
          user={conversationsModalUser}
          onClose={() => setConversationsModalUser(null)}
        />
      )}
    </AdminPage>
  );
}
