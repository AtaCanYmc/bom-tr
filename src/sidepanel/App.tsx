import {
  ArrowLeftRight, Check, ChevronDown, FolderOpen, ListChecks, Moon, Pencil,
  Plus, ScanSearch, Settings, ShoppingCart, Sun, Trash2, Wifi, WifiOff, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { PENDING_CONTEXT_ITEM_KEY } from '../background/storageKeys';
import { t, type I18nKey } from '../shared/i18n';
import { isExtensionRuntime, sendBackgroundMessage } from './chromeBridge';
import { BomTab } from './components/BomTab';
import { BridgeTab } from './components/BridgeTab';
import { CaptureCompareTab } from './components/CaptureCompareTab';
import { CartTab } from './components/CartTab';
import { SettingsTab } from './components/SettingsTab';
import { useWorkspaceStore } from './store';

type NavTab = 'bom' | 'capture' | 'cart' | 'bridge' | 'settings';

const NAV_TABS: Array<{ id: NavTab; labelKey: I18nKey; icon: typeof ListChecks; panel: typeof BomTab }> = [
  { id: 'bom', labelKey: 'tabBom', icon: ListChecks, panel: BomTab },
  { id: 'capture', labelKey: 'tabCapture', icon: ScanSearch, panel: CaptureCompareTab },
  { id: 'cart', labelKey: 'tabCart', icon: ShoppingCart, panel: CartTab },
  { id: 'bridge', labelKey: 'tabBridge', icon: ArrowLeftRight, panel: BridgeTab },
  { id: 'settings', labelKey: 'tabSettings', icon: Settings, panel: SettingsTab },
];

export function App() {
  const {
    hydrated, projects, activeProjectId, settings, apiHealth, notice, hydrate, consumePendingContextItem,
    selectProject, createProject, renameProject, deleteProject, updateSettings, setApiHealth, setNotice,
  } = useWorkspaceStore();
  const [tab, setTab] = useState<NavTab>('bom');
  const [projectAction, setProjectAction] = useState<'create' | 'rename' | 'delete'>('create');
  const [projectDraft, setProjectDraft] = useState('');
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const projectDialog = useRef<HTMLDialogElement>(null);
  const projectMenu = useRef<HTMLDetailsElement>(null);
  const projectTrigger = useRef<HTMLElement | null>(null);
  const activeProject = projects.find((project) => project.id === activeProjectId);
  const loc = settings.locale;
  const themeLabel = t(loc, settings.theme === 'dark' ? 'switchToLight' : 'switchToDark');
  const apiLabel = t(loc, apiHealth ? apiHealth.online ? 'apiActive' : 'offline' : 'checkingApi');
  const projectActionLabel = t(loc, projectAction === 'create' ? 'newProject' : projectAction === 'rename' ? 'renameProject' : 'deleteProject');

  useEffect(() => { void hydrate(); }, [hydrate]);

  useEffect(() => {
    const dialog = projectDialog.current;
    if (!projectDialogOpen || !dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>(projectAction === 'delete' ? 'button[type="button"]' : 'input')?.focus();
  }, [projectAction, projectDialogOpen]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = loc;
  }, [settings.theme, loc]);

  useEffect(() => {
    if (!hydrated) return;
    let current = true;
    void (async () => {
      const res = await sendBackgroundMessage({ type: 'CHECK_API_HEALTH', apiBaseUrl: settings.apiBaseUrl });
      if (!current) return;
      if (res.ok && 'health' in res) setApiHealth(res.health);
      else if (!res.ok) setApiHealth({ online: false, checkedAt: new Date().toISOString(), error: res.error });
    })();
    return () => { current = false; };
  }, [hydrated, settings.apiBaseUrl, setApiHealth]);

  useEffect(() => {
    if (!isExtensionRuntime() || !chrome.storage?.onChanged) return;
    const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName === 'local' && changes[PENDING_CONTEXT_ITEM_KEY]?.newValue) {
        void consumePendingContextItem();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [consumePendingContextItem]);

  const openProjectDialog = (action: typeof projectAction, trigger: HTMLElement) => {
    projectTrigger.current = trigger;
    setProjectAction(action);
    setProjectDraft(action === 'rename' ? activeProject?.name ?? '' : '');
    if (projectMenu.current) projectMenu.current.open = false;
    setProjectDialogOpen(true);
  };

  const handleTabKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const position = NAV_TABS.findIndex(({ id }) => id === tab);
    const last = NAV_TABS.length - 1;
    const nextIndex = ({ ArrowLeft: (position + last) % NAV_TABS.length,
      ArrowRight: (position + 1) % NAV_TABS.length, Home: 0, End: last } as Record<string, number | undefined>)[event.key];
    if (nextIndex === undefined) return;
    const next = NAV_TABS[nextIndex]!;
    event.preventDefault();
    setTab(next.id);
    event.currentTarget.querySelector<HTMLButtonElement>(`#tab-${next.id}`)?.focus();
  };

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="workspace-brand-bar">
          <div className="workspace-brand">
            <img src="./icons/icon-48.png" width={29} height={29} alt="" />
            <h1>bomTR</h1>
          </div>
          <div className="workspace-utilities">
            <button type="button" className="workspace-api" data-online={apiHealth?.online}
              onClick={() => setTab('settings')} title={settings.apiBaseUrl}>
              {apiHealth?.online ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
              <span>{apiLabel}</span>
            </button>
            <button type="button" className="wb-icon-button" aria-label={themeLabel} title={themeLabel}
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}>
              {settings.theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {hydrated && activeProject && (
          <div className="workspace-project-bar">
            <div className="workspace-project-select">
              <FolderOpen size={17} aria-hidden="true" />
              <select aria-label={t(loc, 'projectsLabel')} value={activeProjectId}
                onChange={(event) => selectProject(event.target.value)}>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </div>
            <button type="button" className="wb-icon-button workspace-project-add"
              aria-label={t(loc, 'newProject')} title={t(loc, 'newProject')}
              onClick={(event) => openProjectDialog('create', event.currentTarget)}>
              <Plus size={19} aria-hidden="true" />
            </button>
            <details className="workspace-project-menu" ref={projectMenu}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }}>
              <summary className="wb-icon-button" title={t(loc, 'projectOptions')} aria-label={t(loc, 'projectOptions')}>
                <span aria-hidden="true">···</span>
              </summary>
              <div className="workspace-project-actions">
                <button type="button" onClick={() => {
                  const trigger = projectMenu.current?.querySelector('summary');
                  if (trigger) openProjectDialog('rename', trigger);
                }}>
                  <Pencil size={15} aria-hidden="true" /> {t(loc, 'renameProject')}
                </button>
                <button type="button" disabled={projects.length < 2} onClick={() => {
                  const trigger = projectMenu.current?.querySelector('summary');
                  if (trigger) openProjectDialog('delete', trigger);
                }}>
                  <Trash2 size={15} aria-hidden="true" /> {t(loc, 'deleteProject')}
                </button>
              </div>
            </details>
          </div>
        )}

        <nav role="tablist" aria-label={t(loc, 'workspaceTabs')} className="workspace-tabs" onKeyDown={handleTabKeys}>
          {NAV_TABS.map(({ id, labelKey, icon: Icon }) => (
            <button key={id} id={`tab-${id}`} role="tab" type="button" tabIndex={id === tab ? 0 : -1}
              aria-selected={id === tab} aria-controls={`panel-${id}`} onClick={() => setTab(id)}>
              <Icon size={17} aria-hidden="true" />
              <span>{t(loc, labelKey)}</span>
            </button>
          ))}
        </nav>
      </header>

      <div className="workspace-content">
        {notice && (
          <div role="status" className="workspace-notice">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label={t(loc, 'dismissNotice')} className="wb-icon-button">
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        )}

        <main>
          {NAV_TABS.map(({ id, panel: Panel }) => (
            <section key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`}
              tabIndex={0} hidden={id !== tab} className={`workspace-panel workspace-panel-${id}`}>
              {id === tab && (hydrated ? <Panel key={id === 'bom' ? activeProjectId : id} /> : <p role="status">{t(loc, 'loadingWorkspace')}</p>)}
            </section>
          ))}
        </main>
      </div>

      <dialog ref={projectDialog} className="wb-card workspace-dialog" aria-labelledby="project-dialog-title"
        onClose={() => {
          if (projectDialog.current?.open) return;
          setProjectDialogOpen(false);
          projectTrigger.current?.focus();
        }}>
        <form onSubmit={(event) => {
          event.preventDefault();
          const name = projectDraft.trim();
          if (projectAction !== 'delete' && !name) return;
          if (projectAction === 'create') {
            createProject(name);
            setTab('bom');
          } else if (projectAction === 'rename') {
            renameProject(activeProjectId, name);
          } else {
            deleteProject(activeProjectId);
          }
          setProjectDialogOpen(false);
          projectDialog.current?.close();
        }}>
          <h2 id="project-dialog-title">{projectActionLabel}</h2>
          {projectAction === 'delete' ? (
            <p>{t(loc, 'deleteProjectPrompt').replace('{name}', activeProject?.name ?? '')}</p>
          ) : (
            <label className="workspace-field">
              {t(loc, 'projectNamePlaceholder')}
              <input required type="text" className="wb-input" value={projectDraft}
                onChange={(event) => setProjectDraft(event.target.value)} />
            </label>
          )}
          <div className="workspace-dialog-actions">
            <button type="button" className="wb-btn-secondary"
              onClick={() => projectDialog.current?.close()}>{t(loc, 'cancelQuickAdd')}</button>
            <button type="submit" className={projectAction === 'delete' ? 'wb-btn-danger' : 'wb-btn-primary'}
              disabled={projectAction !== 'delete' && !projectDraft.trim()}>
              {projectAction !== 'delete' && <Check size={16} aria-hidden="true" />}
              {projectActionLabel}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
