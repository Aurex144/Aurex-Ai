import {
  Blocks,
  BookOpen,
  Check,
  CloudSun,
  Cpu,
  FileText,
  Flame,
  Github,
  Globe,
  Hash,
  Layers,
  Link2,
  Loader2,
  Search,
  Sparkles,
  Webhook,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CONNECTOR_CATALOG,
  SKILL_CATALOG,
  type ConnectorCategory,
  type ConnectorCredentials,
  type ConnectorDefinition,
  type ConnectorId,
} from '../lib/connectors';
import { formatMessage, type Translations } from '../lib/i18n';
import { playConnectChime, playTapTick } from '../lib/soundPack';

interface ConnectorsModalProps {
  open: boolean;
  enabledConnectors: ConnectorId[];
  connectorCreds: Partial<Record<ConnectorId, ConnectorCredentials>>;
  enabledSkills: string[];
  t: Translations;
  onClose: () => void;
  onToggleConnector: (id: ConnectorId, enabled: boolean, creds?: ConnectorCredentials) => void;
  onToggleSkill: (id: string) => void;
  onConnectorConnected?: (name: string) => void;
}

const CONNECTOR_ICONS: Record<ConnectorId, React.ComponentType<{ className?: string }>> = {
  web_search: Globe,
  url_reader: Link2,
  github: Github,
  weather: CloudSun,
  wikipedia: BookOpen,
  hackernews: Flame,
  huggingface: Cpu,
  notion: FileText,
  linear: Layers,
  slack: Hash,
  custom_api: Webhook,
};

export const ConnectorsModal: React.FC<ConnectorsModalProps> = ({
  open,
  enabledConnectors,
  connectorCreds,
  enabledSkills,
  t,
  onClose,
  onToggleConnector,
  onToggleSkill,
  onConnectorConnected,
}) => {
  const [activeTab, setActiveTab] = useState<'connectors' | 'skills'>('connectors');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<ConnectorCategory>('all');
  const [editingId, setEditingId] = useState<ConnectorId | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) setClosing(false);
  }, [open]);

  const handleAnimatedClose = () => {
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 180);
  };

  const enabledSet = useMemo(() => new Set(enabledConnectors), [enabledConnectors]);
  const skillSet = useMemo(() => new Set(enabledSkills), [enabledSkills]);

  const filteredConnectors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CONNECTOR_CATALOG.filter((item) => {
      if (category === 'connected' && !enabledSet.has(item.id)) return false;
      if (category !== 'all' && category !== 'connected' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [category, enabledSet, searchQuery]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SKILL_CATALOG;
    return SKILL_CATALOG.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  if (!open) return null;

  const openConfigure = (conn: ConnectorDefinition) => {
    playTapTick();
    if (editingId === conn.id) {
      setEditingId(null);
      setVerifyError(null);
      return;
    }
    const existing = connectorCreds[conn.id] ?? {};
    setEditingId(conn.id);
    setTokenInput(existing.token ?? '');
    setUrlInput(existing.url ?? '');
    setVerifyError(null);
  };

  const handleToggleDirect = (conn: ConnectorDefinition) => {
    const isEnabled = enabledSet.has(conn.id);
    if (isEnabled) {
      playTapTick();
      onToggleConnector(conn.id, false);
      if (editingId === conn.id) setEditingId(null);
      return;
    }

    if (conn.requiresToken || conn.requiresUrl) {
      const existing = connectorCreds[conn.id];
      const hasSavedCreds = conn.requiresUrl
        ? Boolean(existing?.url?.trim())
        : Boolean(existing?.token?.trim());
      if (hasSavedCreds) {
        playConnectChime();
        onToggleConnector(conn.id, true, existing);
        onConnectorConnected?.(conn.name);
      } else {
        openConfigure(conn);
      }
      return;
    }

    playConnectChime();
    onToggleConnector(conn.id, true, connectorCreds[conn.id] ?? { accountLabel: 'Active' });
    onConnectorConnected?.(conn.name);
  };

  const handleVerifyAndSave = async (conn: ConnectorDefinition) => {
    setVerifying(true);
    setVerifyError(null);
    try {
      const creds: ConnectorCredentials = {
        token: tokenInput.trim() || undefined,
        url: urlInput.trim() || undefined,
      };
      const res = await fetch('/api/connectors/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: conn.id, credentials: creds }),
      });
      const json = (await res.json()) as { ok?: boolean; accountLabel?: string; error?: string };
      if (!res.ok || !json.ok) {
        setVerifyError(json.error || 'Could not verify credentials.');
        return;
      }
      playConnectChime();
      onToggleConnector(conn.id, true, {
        ...creds,
        accountLabel: json.accountLabel || 'Connected',
      });
      onConnectorConnected?.(conn.name);
      setEditingId(null);
    } catch {
      setVerifyError('Network error while verifying connector.');
    } finally {
      setVerifying(false);
    }
  };

  const totalActive = enabledConnectors.length + enabledSkills.length;

  const categories: Array<{ id: ConnectorCategory; label: string }> = [
    { id: 'all', label: t.catAll },
    { id: 'connected', label: t.catConnected },
    { id: 'search', label: t.catSearch },
    { id: 'knowledge', label: t.catKnowledge },
    { id: 'developer', label: t.catDeveloper },
    { id: 'productivity', label: t.catProductivity },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t.connectorsAndSkills}
    >
      <div
        className={`fixed inset-0 bg-[var(--scrim)] backdrop-blur-xs ${
          closing ? 'anim-app-exit' : 'backdrop-enter'
        }`}
        onClick={handleAnimatedClose}
      />

      <div
        className={`glass-surface-strong relative z-10 flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-[28px] sm:rounded-[28px] ${
          closing ? 'anim-sheet-exit' : 'sheet-enter'
        }`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-[var(--platinum)]/45 sm:hidden" />

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--glass-stroke)] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="glass-surface flex h-9 w-9 items-center justify-center rounded-[11px]">
              <Blocks className="h-[18px] w-[18px] text-[var(--ice-blue)]" />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text)]">
                {t.connectorsAndSkills}
              </h2>
              <p className="text-[12px] text-[var(--muted)]">
                {formatMessage(t.activeCount, { count: totalActive })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnimatedClose}
            aria-label={t.close}
            className="btn-ice-click flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] transition-colors duration-[150ms] hover:bg-[var(--ice-blue-soft)] hover:text-[var(--ice-blue)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs & Search (8: Platinum + Pearl White) */}
        <div className="flex shrink-0 flex-col gap-3 border-b border-[var(--glass-stroke)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="glass-surface grid flex-1 grid-cols-2 rounded-[14px] p-1">
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setActiveTab('connectors');
                }}
                className={`btn-ice-click min-h-[44px] rounded-[10px] px-3 text-[14px] font-semibold transition-all duration-[150ms] ${
                  activeTab === 'connectors'
                    ? 'bg-[var(--midnight)] text-[var(--pearl)] shadow-xs border border-[var(--ice-blue)]/40'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {t.connectorsTab} ({enabledConnectors.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setActiveTab('skills');
                }}
                className={`btn-ice-click min-h-[44px] rounded-[10px] px-3 text-[14px] font-semibold transition-all duration-[150ms] ${
                  activeTab === 'skills'
                    ? 'bg-[var(--midnight)] text-[var(--pearl)] shadow-xs border border-[var(--ice-blue)]/40'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {t.skillsTab} ({enabledSkills.length})
              </button>
            </div>
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 z-10 h-4 w-4 text-[var(--platinum-strong)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchConnectorsPlaceholder}
              aria-label={t.searchConnectorsPlaceholder}
              className="glass-surface search-platinum-pearl h-[44px] w-full rounded-[14px] pl-10 pr-3.5 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:bg-[var(--glass-bg-strong)]"
            />
          </div>

          {activeTab === 'connectors' && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {categories.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      playTapTick();
                      setCategory(cat.id);
                    }}
                    className={`btn-ice-click min-h-[44px] shrink-0 rounded-[10px] border px-3 text-[13px] font-medium transition-colors duration-[150ms] ${
                      active
                        ? 'border-[var(--ice-blue)] bg-[var(--midnight)] text-[var(--pearl)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--surface-2)]/50 text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Directory List */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'connectors' ? (
            filteredConnectors.length === 0 ? (
              <div className="py-12 text-center text-[14px] text-[var(--muted)]">
                {t.noConnectorsMatch}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredConnectors.map((conn) => {
                  const Icon = CONNECTOR_ICONS[conn.id] || Globe;
                  const isConnected = enabledSet.has(conn.id);
                  const creds = connectorCreds[conn.id];
                  const isEditing = editingId === conn.id;
                  const hasConfigurableFields = Boolean(
                    conn.requiresToken || conn.optionalToken || conn.requiresUrl,
                  );

                  return (
                    <div
                      key={conn.id}
                      className={`glass-surface rounded-[18px] p-3.5 transition-colors duration-[150ms] ${
                        isConnected ? 'border-[var(--soft-mint)]/45' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/80 text-[var(--text)]">
                            <Icon className="h-[18px] w-[18px]" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[15px] font-semibold text-[var(--text)]">
                                {conn.name}
                              </span>
                              {/* 16. Success: Soft Mint + Pearl White connected badge */}
                              {isConnected && (
                                <span className="badge-success-mint anim-success-bloom inline-flex items-center gap-1 rounded-[8px] px-2 py-0.5 text-[11px] font-semibold">
                                  <Check className="h-3 w-3 shrink-0" />
                                  {creds?.accountLabel || t.connectedBadge}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[13px] leading-[1.45] text-[var(--muted)]">
                              {conn.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {hasConfigurableFields && (
                            <button
                              type="button"
                              onClick={() => openConfigure(conn)}
                              className="btn-ice-click flex min-h-[44px] items-center rounded-[10px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/60 px-3 text-[12px] font-medium text-[var(--text)] transition-colors hover:border-[var(--ice-blue)] hover:text-[var(--ice-blue)]"
                            >
                              {isEditing ? t.cancel : 'API'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleDirect(conn)}
                            className={`btn-ice-click flex min-h-[44px] min-w-[88px] items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-all duration-[150ms] ${
                              isConnected
                                ? 'border border-[var(--soft-mint)]/45 bg-[var(--soft-mint-soft)] text-[var(--soft-mint)] hover:border-[var(--danger)]/40 hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]'
                                : 'bg-[var(--midnight)] text-[var(--pearl)] border border-[var(--ice-blue)]/40 hover:border-[var(--ice-blue-bright)]'
                            }`}
                          >
                            {isConnected ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>{t.disconnectBtn}</span>
                              </>
                            ) : (
                              <span>{t.connectBtn}</span>
                            )}
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-3.5 border-t border-[var(--glass-stroke)] pt-3.5">
                          {conn.setupHint && (
                            <p className="mb-2.5 text-[12px] leading-relaxed text-[var(--muted)]">
                              {conn.setupHint}
                            </p>
                          )}

                          <div className="flex flex-col gap-2.5">
                            {conn.requiresUrl && (
                              <label className="flex flex-col gap-1">
                                <span className="text-[12px] font-medium text-[var(--muted)]">
                                  {conn.urlLabel}
                                </span>
                                <input
                                  type="url"
                                  value={urlInput}
                                  onChange={(e) => setUrlInput(e.target.value)}
                                  placeholder={conn.urlPlaceholder}
                                  className="glass-surface search-platinum-pearl h-[42px] w-full rounded-[12px] px-3 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)]"
                                />
                              </label>
                            )}

                            {(conn.requiresToken || conn.optionalToken) && (
                              <label className="flex flex-col gap-1">
                                <span className="text-[12px] font-medium text-[var(--muted)]">
                                  {conn.tokenLabel}
                                </span>
                                <input
                                  type="password"
                                  value={tokenInput}
                                  onChange={(e) => setTokenInput(e.target.value)}
                                  placeholder={conn.tokenPlaceholder}
                                  autoComplete="off"
                                  className="glass-surface search-platinum-pearl h-[42px] w-full rounded-[12px] px-3 text-[16px] text-[var(--text)] placeholder:text-[var(--muted)]"
                                />
                              </label>
                            )}

                            {verifyError && (
                              <p className="text-[12px] font-medium text-[var(--danger)]">
                                {verifyError}
                              </p>
                            )}

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setVerifyError(null);
                                }}
                                className="btn-ice-click min-h-[44px] rounded-[10px] border border-[var(--glass-stroke)] px-3.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
                              >
                                {t.cancel}
                              </button>
                              <button
                                type="button"
                                disabled={verifying}
                                onClick={() => void handleVerifyAndSave(conn)}
                                className="btn-ice-click flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[var(--ice-blue)]/50 bg-[var(--midnight)] px-4 text-[13px] font-semibold text-[var(--pearl)] transition-opacity hover:border-[var(--ice-blue-bright)] disabled:opacity-60"
                              >
                                {verifying && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ice-blue-bright)]" />
                                )}
                                <span>{verifying ? t.verifying : t.verifyAndConnect}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredSkills.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-[var(--muted)]">
              {t.noConnectorsMatch}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredSkills.map((skill) => {
                const active = skillSet.has(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    role="switch"
                    aria-checked={active}
                    onClick={() => {
                      if (active) {
                        playTapTick();
                      } else {
                        playConnectChime();
                      }
                      onToggleSkill(skill.id);
                    }}
                    className={`btn-ice-click glass-surface flex w-full items-center justify-between gap-3 rounded-[18px] p-3.5 text-left transition-colors duration-[150ms] hover:bg-[var(--glass-bg-strong)] ${
                      active ? 'border-[var(--soft-mint)]/50' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/80 text-[var(--ice-blue)]">
                        <Sparkles className="h-[18px] w-[18px]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold text-[var(--text)]">
                            {skill.name}
                          </span>
                          <span className="rounded-[6px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/70 px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                            {skill.category}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] leading-[1.45] text-[var(--muted)]">
                          {skill.description}
                        </p>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`relative flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-1 transition-colors duration-[150ms] ${
                        active ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                      }`}
                    >
                      <span
                        className={`h-[20px] w-[20px] rounded-full bg-[var(--pearl)] shadow transition-transform duration-[150ms] ${
                          active ? 'translate-x-[20px]' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
