import { useState, useMemo } from 'react';
import type { Prompt, PromptVersion, Workspace } from '../types';
import { toast } from 'sonner';
import {
  Edit2,
  Copy,
  Trash2,
  ChevronDown,
  ChevronUp,
  Download,
  Clock,
  LayoutGrid,
  List as ListIcon,
} from 'lucide-react';
import { VariableInjector } from './VariableInjector';
import { hasVariables } from '../utils/variables';
import { VersionHistory } from './VersionHistory';
import { ExportModal } from './ExportModal';

interface PromptRowProps {
  prompt: Prompt;
  workspace?: Workspace | null;
  isExpanded: boolean;
  style?: React.CSSProperties;
  onEdit: (p: Prompt) => void;
  onCopy: (body: string) => void;
  onExport: (p: Prompt) => void;
  onViewHistory: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleExpand: (id: string, body: string) => void;
}

// Hoisted outside PromptList so list updates preserve row identity, state, and focus
function PromptRow({
  prompt,
  workspace,
  isExpanded,
  style,
  onEdit,
  onCopy,
  onExport,
  onViewHistory,
  onDelete,
  onToggleExpand,
}: PromptRowProps) {
  return (
    <div style={style} className="prompt-card-wrapper">
      <div className="prompt-card card">
        <div className="prompt-header">
          <PromptCardHeader prompt={prompt} workspace={workspace} />
          <PromptCardActions
            prompt={prompt}
            onEdit={onEdit}
            onCopy={onCopy}
            onExport={onExport}
            onViewHistory={onViewHistory}
            onDelete={onDelete}
          />
        </div>

        <PromptCardTags tags={prompt.tags} bodyLength={prompt.body.length} />

        <PromptCardBody
          prompt={prompt}
          isExpanded={isExpanded}
          onToggleExpand={onToggleExpand}
        />
      </div>
    </div>
  );
}

// Sub-component for the top section of a prompt card
interface PromptCardHeaderProps {
  prompt: Prompt;
  workspace?: Workspace | null;
}

function PromptCardHeader({ prompt, workspace }: PromptCardHeaderProps) {
  return (
    <div>
      <h4>
        {prompt.title}
        {workspace && (
          <span
            className="workspace-chip"
            style={{ background: workspace.color }}
            title={`Workspace: ${workspace.name}`}
          >
            {workspace.icon} {workspace.name}
          </span>
        )}
      </h4>
      <span className="model-badge">{prompt.model}</span>
    </div>
  );
}

// Sub-component for the action buttons on a prompt card
interface PromptCardActionsProps {
  prompt: Prompt;
  onEdit: (p: Prompt) => void;
  onCopy: (body: string) => void;
  onExport: (p: Prompt) => void;
  onViewHistory: (id: string) => void;
  onDelete: (id: string) => void;
}

function PromptCardActions({
  prompt,
  onEdit,
  onCopy,
  onExport,
  onViewHistory,
  onDelete,
}: PromptCardActionsProps) {
  return (
    <div className="prompt-actions">
      <button onClick={() => onEdit(prompt)} className="btn-icon" title="Edit">
        <Edit2 size={16} />
      </button>
      <button
        onClick={() => onCopy(prompt.body)}
        className="btn-icon"
        title="Copy"
      >
        <Copy size={16} />
      </button>
      <button
        onClick={() => onExport(prompt)}
        className="btn-icon"
        title="Export"
      >
        <Download size={16} />
      </button>
      <button
        onClick={() => onViewHistory(prompt.id)}
        className="btn-icon"
        title="History"
      >
        <Clock size={16} />
      </button>
      <button
        onClick={() =>
          window.confirm('Are you sure you want to delete?') &&
          onDelete(prompt.id)
        }
        className="btn-icon delete"
        title="Delete"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

// Sub-component for displaying tags and token count
function PromptCardTags({
  tags,
  bodyLength,
}: {
  tags: string[];
  bodyLength: number;
}) {
  return (
    <div className="prompt-tags">
      {tags.map((tag) => (
        <span key={tag} className="tag-badge">
          #{tag}
        </span>
      ))}
      <span className="token-badge">~{Math.round(bodyLength / 4)} tokens</span>
    </div>
  );
}

// Sub-component for the body preview and variable injection
interface PromptCardBodyProps {
  prompt: Prompt;
  isExpanded: boolean;
  onToggleExpand: (id: string, body: string) => void;
}

function PromptCardBody({
  prompt,
  isExpanded,
  onToggleExpand,
}: PromptCardBodyProps) {
  const isLongBody = prompt.body.length > 100;
  // Short-circuit before running regex so large collapsed cards never scan full bodies
  const canExpand = isLongBody || hasVariables(prompt.body);

  return (
    <div className="prompt-body-preview">
      {isExpanded ? (
        <>
          <pre className="expanded-body">{prompt.body}</pre>
          <VariableInjector key={prompt.body} body={prompt.body} />
        </>
      ) : (
        <pre className="collapsed">
          {isLongBody
            ? prompt.body.substring(0, 100) + '...'
            : prompt.body}
        </pre>
      )}

      {canExpand && (
        <button
          type="button"
          className="expand-btn"
          aria-expanded={isExpanded}
          onClick={() => onToggleExpand(prompt.id, prompt.body)}
        >
          {isExpanded ? (
            <>
              <ChevronUp size={16} />{' '}
              {isLongBody ? 'Collapse' : 'Hide Variables'}
            </>
          ) : (
            <>
              <ChevronDown size={16} />{' '}
              {isLongBody ? 'Expand' : 'Fill Variables'}
            </>
          )}
        </button>
      )}
    </div>
  );
}

interface PromptListProps {
  prompts: Prompt[];
  viewMode: 'list' | 'grid';
  onViewModeChange: (viewMode: 'list' | 'grid') => void;
  onEdit: (prompt: Prompt) => void;
  onDelete: (id: string) => void;
  getVersions: (promptId: string) => PromptVersion[];
  workspaces: Workspace[];
}

export function PromptList({
  prompts,
  viewMode,
  onViewModeChange,
  onEdit,
  onDelete,
  getVersions,
  workspaces,
}: PromptListProps) {
  const [expandedBodyById, setExpandedBodyById] = useState<
    Record<string, string>
  >({});
  const [historyPromptId, setHistoryPromptId] = useState<string | null>(null);
  const [exportPrompt, setExportPrompt] = useState<Prompt | null>(null);

  // O(1) workspace lookup optimization using Object.fromEntries
  const workspaceMap = useMemo(
    () => Object.fromEntries(workspaces.map((ws: Workspace) => [ws.id, ws])),
    [workspaces],
  );

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Prompt copied to clipboard!');
    } catch (err) {
      console.error('Copy failure:', err);
      toast.error('Copy failed.');
    }
  };

  const handleExportMD = (prompt: Prompt) => {
    const content = `# ${prompt.title}\n\n**Tags:** ${prompt.tags.map((t) => `#${t}`).join(', ')}\n**Model:** ${prompt.model}\n\n---\n\n${prompt.body}`;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${prompt.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported: ${prompt.title}.md`);
  };

  const handleExportJSON = (prompt: Prompt) => {
    const content = JSON.stringify(prompt, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${prompt.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported: ${prompt.title}.json`);
  };

  const handleExportMultiple = () => {
    if (prompts.length === 0) return;

    const content = prompts
      .map(
        (p: Prompt) =>
          `# ${p.title}\n\n**Tags:** ${p.tags.join(', ')}\n**Model:** ${p.model}\n\n${p.body}\n\n---\n`,
      )
      .join('\n');

    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `exported_prompts_${new Date().toISOString().split('T')[0]}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Batch exported ${prompts.length} prompts!`);
  };

  const toggleExpand = (id: string, body: string) => {
    setExpandedBodyById((prev) => {
      if (prev[id] === body) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: body };
    });
  };

  if (prompts.length === 0) {
    return (
      <div className="empty-state">
        <p>No prompts found. Add a new one or clear the filters!</p>
      </div>
    );
  }

  const historyPrompt = historyPromptId
    ? prompts.find((p) => p.id === historyPromptId)
    : null;

  return (
    <>
      <div
        className="list-header-actions"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div className="view-toggle-group">
          <button
            className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => onViewModeChange('grid')}
            title="Grid View"
          >
            <LayoutGrid size={18} />
          </button>
          <button
            className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => onViewModeChange('list')}
            title="List View"
          >
            <ListIcon size={18} />
          </button>
        </div>

        <button
          className="btn-secondary"
          onClick={handleExportMultiple}
          style={{
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Download size={14} /> Batch Export ({prompts.length})
        </button>
      </div>

      {historyPrompt && (
        <VersionHistory
          promptTitle={historyPrompt.title}
          versions={[
            {
              id: `current-${historyPrompt.id}`,
              promptId: historyPrompt.id,
              body: historyPrompt.body,
              savedAt: historyPrompt.updatedAt,
            },
            ...getVersions(historyPrompt.id),
          ]}
          onClose={() => setHistoryPromptId(null)}
        />
      )}

      {exportPrompt && (
        <ExportModal
          prompt={exportPrompt}
          onClose={() => setExportPrompt(null)}
          onExportMD={handleExportMD}
          onExportJSON={handleExportJSON}
        />
      )}

      <div className={`prompt-list ${viewMode}`} id="prompt-list">
        {prompts.map((prompt) => (
          <PromptRow
            key={prompt.id}
            prompt={prompt}
            workspace={prompt.workspaceId ? workspaceMap[prompt.workspaceId] : null}
            isExpanded={expandedBodyById[prompt.id] === prompt.body}
            style={{ position: 'relative' }}
            onEdit={onEdit}
            onCopy={handleCopy}
            onExport={setExportPrompt}
            onViewHistory={setHistoryPromptId}
            onDelete={onDelete}
            onToggleExpand={toggleExpand}
          />
        ))}
      </div>
    </>
  );
}
