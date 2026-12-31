// src/pages/apps/terminal.js

import { useState, useRef, useEffect } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { isBinaryUploadType } from '@/lib/uploadLimits';

const VALID_DIRS = new Set(['/', '/home']);
const DARK_THEMES = new Set(['dark', 'highContrast', 'nord', 'dracula']);

/**
 * Splits a command line into arguments, respecting single and double quotes.
 */
export function tokenizeCommand(line) {
  const tokens = [];
  let current = '';
  let quote = null;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < line.length) {
        i += 1;
        current += line[i];
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

/**
 * Normalizes virtual directory paths against the current working directory.
 */
export function normalizeVirtualPath(current, target) {
  if (!target || target === '~') return '/home';
  const expanded = target.startsWith('~/')
    ? `/home/${target.slice(2)}`
    : target;

  if (expanded === '/') return '/';
  if (expanded === '.') return current;

  const baseParts =
    expanded.startsWith('/') || current === '/'
      ? []
      : current.split('/').filter(Boolean);

  for (const part of expanded.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }

  return baseParts.length === 0 ? '/' : `/${baseParts.join('/')}`;
}

function stripWorkspacePrefix(target) {
  if (target.startsWith('/home/')) return target.slice('/home/'.length);
  if (target.startsWith('~/')) return target.slice('~/'.length);
  return target;
}

function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function longestCommonPrefix(values) {
  if (values.length === 0) return '';
  let prefix = values[0];
  for (let i = 1; i < values.length; i += 1) {
    while (!values[i].startsWith(prefix) && prefix.length > 0) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

function quoteIfNeeded(name) {
  return /\s/.test(name) ? `"${name}"` : name;
}

/**
 * Computes Tab autocompletion for command names and cached workspace filenames.
 */
export function getTabCompletion(
  input,
  currentDir,
  commandNames,
  fileNames = [],
) {
  const hasTrailingSpace = /\s$/.test(input);
  const trimmedStart = input.trimStart();

  if (!trimmedStart) {
    return { nextInput: input, candidates: commandNames };
  }

  const firstSpaceIdx = trimmedStart.search(/\s/);
  if (firstSpaceIdx === -1 && !hasTrailingSpace) {
    const prefix = trimmedStart.toLowerCase();
    const matches = commandNames.filter((cmd) => cmd.startsWith(prefix));
    if (matches.length === 1) {
      return { nextInput: `${matches[0]} `, candidates: [] };
    }
    if (matches.length > 1) {
      const lcp = longestCommonPrefix(matches);
      return {
        nextInput: lcp.length > prefix.length ? lcp : input,
        candidates: matches,
      };
    }
    return { nextInput: input, candidates: [] };
  }

  const cmdToken = trimmedStart.slice(0, firstSpaceIdx).toLowerCase();
  const lastSpaceIdx = input.search(/\S+$/);
  const prefixStart =
    hasTrailingSpace || lastSpaceIdx === -1 ? input.length : lastSpaceIdx;
  const beforeArg = input.slice(0, prefixStart);
  const rawArg = input.slice(prefixStart);
  const argQuote =
    rawArg.startsWith('"') || rawArg.startsWith("'") ? rawArg[0] : '';
  const argPrefix = argQuote ? rawArg.slice(1) : rawArg;

  const pool =
    cmdToken === 'cd' && currentDir === '/'
      ? ['home']
      : Array.from(new Set(fileNames));

  let matches = pool.filter((name) => name.startsWith(argPrefix));
  if (matches.length === 0) {
    const lower = argPrefix.toLowerCase();
    matches = pool.filter((name) => name.toLowerCase().startsWith(lower));
  }

  if (matches.length === 1) {
    return {
      nextInput: `${beforeArg}${quoteIfNeeded(matches[0])}`,
      candidates: [],
    };
  }
  if (matches.length > 1) {
    const lcp = longestCommonPrefix(matches);
    const nextArg = lcp.length > argPrefix.length ? quoteIfNeeded(lcp) : rawArg;
    return {
      nextInput: `${beforeArg}${nextArg}`,
      candidates: matches,
    };
  }
  return { nextInput: input, candidates: [] };
}

const COMMANDS = new Map([
  ['help', { execute: () => ({ key: 'terminal.helpOutput' }) }],
  ['clear', { execute: () => null }],
  ['echo', { execute: (args) => args.join(' ') }],
  ['date', { execute: () => new Date().toString() }],
  ['whoami', { execute: (args, user) => user || 'guest' }],
  ['pwd', { execute: (args, user, cwd) => cwd }],
  [
    'cd',
    {
      execute: (args, user, cwd) => {
        const target = args[0] || '~';
        const newPath = normalizeVirtualPath(cwd, target);
        if (!VALID_DIRS.has(newPath)) {
          return { key: 'terminal.cdNoSuchFile', vars: { target } };
        }
        return { type: 'cd', path: newPath };
      },
    },
  ],
  [
    'about',
    {
      execute: (args, user, cwd, history, theme) => ({
        key: 'terminal.aboutOutput',
        vars: { theme },
      }),
    },
  ],
  [
    'history',
    {
      execute: (args, user, cwd, history) => {
        if (history.length === 0) {
          return { key: 'terminal.historyEmpty' };
        }
        return history.map((cmd, i) => `  ${i + 1}  ${cmd}`).join('\n');
      },
    },
  ],
  ['ls', { async: true }],
  ['cat', { async: true }],
  ['touch', { async: true }],
  ['rm', { async: true }],
  ['search', { async: true }],
  ['grep', { async: true }],
]);

const COMMAND_NAMES = Array.from(COMMANDS.keys());

export default function Terminal() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const { user } = useAuth();
  const appTheme = theme.app;

  const [currentDir, setCurrentDir] = useState('/home');
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [output, setOutput] = useState([
    { type: 'system', key: 'terminal.welcomeTitle' },
    { type: 'system', key: 'terminal.welcomeHint' },
  ]);
  const [input, setInput] = useState('');

  const inputRef = useRef(null);
  const outputRef = useRef(null);
  const filesCacheRef = useRef([]);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Pre-warm the filename cache for Tab completion when signed in.
  useEffect(() => {
    if (
      !user ||
      typeof fetch !== 'function' ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/files?meta=1');
        if (!res?.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.files)) {
          filesCacheRef.current = data.files;
        }
      } catch {
        // Silent pre-warm failure; explicit file commands surface errors.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const getPrompt = () => {
    const username = user?.username || 'guest';
    return `${username}@orbitos:${currentDir}$`;
  };

  const appendLine = (entry) => {
    setOutput((prev) => [...prev, entry]);
  };

  const appendError = (key, vars) => {
    appendLine({ type: 'error', key, vars });
  };

  const appendOutput = (content) => {
    appendLine({ type: 'output', content });
  };

  const appendOutputKey = (key, vars) => {
    appendLine({ type: 'output', key, vars });
  };

  const requestWorkspace = async (url, options) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { error: { key: 'terminal.errors.offline' } };
    }
    if (!user) {
      return { error: { key: 'terminal.errors.signIn' } };
    }
    try {
      const res = await fetch(url, options);
      if (res.status === 401) {
        return { error: { key: 'terminal.errors.signIn' } };
      }
      if (res.status === 503) {
        return { error: { key: 'terminal.errors.storageUnavailable' } };
      }
      if (!res.ok) {
        return {
          error: {
            key: 'terminal.errors.requestFailed',
            vars: { status: res.status },
          },
        };
      }
      return { ok: true, res };
    } catch {
      return { error: { key: 'terminal.errors.network' } };
    }
  };

  const fetchFilesMeta = async () => {
    const result = await requestWorkspace('/api/files?meta=1');
    if (result.error) return result;
    const data = await result.res.json();
    const files = Array.isArray(data?.files) ? data.files : [];
    filesCacheRef.current = files;
    return { files };
  };

  const fetchFileText = async (file) => {
    const result = await requestWorkspace(
      `/api/files/${encodeURIComponent(file._id)}`,
    );
    if (result.error) return result;
    const text = await result.res.text();
    return { text };
  };

  const handleLs = async (args) => {
    const detailed = args.includes('-l') || args.includes('-la');
    const pathArg = args.find((arg) => !arg.startsWith('-'));

    if (!pathArg && currentDir === '/') {
      appendOutput('home/');
      return;
    }

    if (pathArg) {
      const resolved = normalizeVirtualPath(currentDir, pathArg);
      if (resolved === '/') {
        appendOutput('home/');
        return;
      }
      if (resolved !== '/home') {
        const meta = await fetchFilesMeta();
        if (meta.error) {
          appendError(meta.error.key, meta.error.vars);
          return;
        }
        const match = meta.files.find(
          (f) => f.name === stripWorkspacePrefix(pathArg),
        );
        if (!match) {
          appendError('terminal.lsNoSuchFile', { path: pathArg });
          return;
        }
        appendOutput(
          detailed
            ? `${formatFileSize(match.size).padStart(8)}  ${match.name}`
            : match.name,
        );
        return;
      }
    }

    const meta = await fetchFilesMeta();
    if (meta.error) {
      appendError(meta.error.key, meta.error.vars);
      return;
    }
    if (meta.files.length === 0) {
      appendOutputKey('terminal.lsEmpty');
      return;
    }
    if (detailed) {
      appendOutput(
        meta.files
          .map((f) => `${formatFileSize(f.size).padStart(8)}  ${f.name}`)
          .join('\n'),
      );
      return;
    }
    appendOutput(meta.files.map((f) => f.name).join('  '));
  };

  const handleCat = async (args) => {
    if (!args[0]) {
      appendError('terminal.catMissingOperand');
      return;
    }
    const targetName = stripWorkspacePrefix(args[0]);
    const meta = await fetchFilesMeta();
    if (meta.error) {
      appendError(meta.error.key, meta.error.vars);
      return;
    }
    const file = meta.files.find((f) => f.name === targetName);
    if (!file) {
      appendError('terminal.catNoSuchFile', { target: args[0] });
      return;
    }
    if (isBinaryUploadType(file.mimeType)) {
      appendError('terminal.catBinaryFile', {
        name: file.name,
        mimeType: file.mimeType,
      });
      return;
    }
    const contentRes = await fetchFileText(file);
    if (contentRes.error) {
      appendError(contentRes.error.key, contentRes.error.vars);
      return;
    }
    if (contentRes.text === '') {
      appendOutputKey('terminal.catEmptyFile');
      return;
    }
    appendOutput(contentRes.text);
  };

  const handleTouch = async (args) => {
    if (!args[0]) {
      appendError('terminal.touchMissingOperand');
      return;
    }
    const name = stripWorkspacePrefix(args[0]);
    if (!name || name === '.' || name === '..' || name.includes('/')) {
      appendError('terminal.touchInvalidName', { name: args[0] });
      return;
    }

    const meta = await fetchFilesMeta();
    if (meta.error) {
      appendError(meta.error.key, meta.error.vars);
      return;
    }
    const existing = meta.files.find((f) => f.name === name);
    if (existing) {
      appendOutputKey('terminal.touchExists', { name });
      return;
    }

    const createdRes = await requestWorkspace('/api/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, content: '', mimeType: 'text/plain' }),
    });
    if (createdRes.error) {
      appendError(createdRes.error.key, createdRes.error.vars);
      return;
    }
    const data = await createdRes.res.json();
    if (data?.file) {
      filesCacheRef.current = [data.file, ...filesCacheRef.current];
    }
    appendOutputKey('terminal.touchCreated', { name });
  };

  const handleRm = async (args) => {
    if (!args[0]) {
      appendError('terminal.rmMissingOperand');
      return;
    }
    const targetName = stripWorkspacePrefix(args[0]);
    const meta = await fetchFilesMeta();
    if (meta.error) {
      appendError(meta.error.key, meta.error.vars);
      return;
    }
    const file = meta.files.find((f) => f.name === targetName);
    if (!file) {
      appendError('terminal.rmNoSuchFile', { target: args[0] });
      return;
    }
    const deleteRes = await requestWorkspace(
      `/api/files/${encodeURIComponent(file._id)}`,
      { method: 'DELETE' },
    );
    if (deleteRes.error) {
      appendError(deleteRes.error.key, deleteRes.error.vars);
      return;
    }
    filesCacheRef.current = filesCacheRef.current.filter(
      (f) => String(f._id) !== String(file._id),
    );
    appendOutputKey('terminal.rmDeleted', { name: file.name });
  };

  const handleSearch = async (args) => {
    const query = args.join(' ').trim();
    if (!query) {
      appendError('terminal.searchMissingQuery');
      return;
    }
    const res = await requestWorkspace(
      `/api/files?search=${encodeURIComponent(query)}`,
    );
    if (res.error) {
      appendError(res.error.key, res.error.vars);
      return;
    }
    const data = await res.res.json();
    const files = Array.isArray(data?.files) ? data.files : [];
    if (files.length === 0) {
      appendOutputKey('terminal.searchNoMatches', { query });
      return;
    }
    appendOutput(files.map((f) => f.name).join('\n'));
  };

  const handleGrep = async (args) => {
    const pattern = args[0];
    if (!pattern) {
      appendError('terminal.grepMissingPattern');
      return;
    }
    const targetArg = args[1];
    const meta = await fetchFilesMeta();
    if (meta.error) {
      appendError(meta.error.key, meta.error.vars);
      return;
    }

    let targets = meta.files;
    if (targetArg) {
      const targetName = stripWorkspacePrefix(targetArg);
      const found = meta.files.find((f) => f.name === targetName);
      if (!found) {
        appendError('terminal.catNoSuchFile', { target: targetArg });
        return;
      }
      if (isBinaryUploadType(found.mimeType)) {
        appendError('terminal.catBinaryFile', {
          name: found.name,
          mimeType: found.mimeType,
        });
        return;
      }
      targets = [found];
    } else {
      targets = targets.filter((f) => !isBinaryUploadType(f.mimeType));
    }

    const needle = pattern.toLowerCase();
    const matches = [];
    for (const file of targets) {
      const contentRes = await fetchFileText(file);
      if (contentRes.error) {
        appendError(contentRes.error.key, contentRes.error.vars);
        return;
      }
      const lines = contentRes.text.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (line.toLowerCase().includes(needle)) {
          matches.push(
            targetArg
              ? `${idx + 1}: ${line}`
              : `${file.name}:${idx + 1}: ${line}`,
          );
        }
      });
    }

    if (matches.length === 0) {
      appendOutputKey('terminal.grepNoMatches', { pattern });
      return;
    }
    appendOutput(matches.join('\n'));
  };

  const executeAsyncCommand = async (commandName, args) => {
    if (commandName === 'ls') return handleLs(args);
    if (commandName === 'cat') return handleCat(args);
    if (commandName === 'touch') return handleTouch(args);
    if (commandName === 'rm') return handleRm(args);
    if (commandName === 'search') return handleSearch(args);
    if (commandName === 'grep') return handleGrep(args);
    return undefined;
  };

  const executeCommand = (commandLine) => {
    const trimmed = commandLine.trim();
    if (!trimmed) return;

    setOutput((prev) => [
      ...prev,
      { type: 'command', prompt: getPrompt(), content: trimmed },
    ]);

    const updatedHistory = [...commandHistory, trimmed];
    setCommandHistory(updatedHistory);
    setHistoryIndex(-1);

    const [cmd, ...args] = tokenizeCommand(trimmed);
    const commandName = cmd.toLowerCase();

    if (commandName === 'clear') {
      setOutput([]);
      return;
    }

    // Use Map.has to avoid prototype pollution
    if (!COMMANDS.has(commandName)) {
      appendError('terminal.commandNotFound', { command: cmd });
      return;
    }

    const command = COMMANDS.get(commandName);
    if (command.async) {
      void executeAsyncCommand(commandName, args);
      return;
    }

    const result = command.execute(
      args,
      user?.username,
      currentDir,
      updatedHistory,
      theme.id,
    );

    if (result && typeof result === 'object' && result.type === 'cd') {
      setCurrentDir(result.path);
      return;
    }
    if (result && typeof result === 'object' && result.key) {
      appendOutputKey(result.key, result.vars);
      return;
    }
    if (result) {
      appendOutput(result);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeCommand(input);
    setInput('');
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      setOutput([]);
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const fileNames = filesCacheRef.current.map((f) => f.name);
      const { nextInput, candidates } = getTabCompletion(
        input,
        currentDir,
        COMMAND_NAMES,
        fileNames,
      );
      setInput(nextInput);
      if (candidates.length > 1) {
        appendOutput(candidates.join('  '));
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;

      const newIndex =
        historyIndex === -1
          ? commandHistory.length - 1
          : Math.max(0, historyIndex - 1);

      setHistoryIndex(newIndex);
      setInput(commandHistory[newIndex]);
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === -1) return;

      const newIndex = historyIndex + 1;

      if (newIndex >= commandHistory.length) {
        setHistoryIndex(-1);
        setInput('');
      } else {
        setHistoryIndex(newIndex);
        setInput(commandHistory[newIndex]);
      }
    }
  };

  const handleTerminalClick = () => {
    inputRef.current?.focus();
  };

  const isDark = DARK_THEMES.has(theme.id);
  const promptColor = isDark ? 'text-green-400' : 'text-green-600';
  const errorColor = isDark ? 'text-red-400' : 'text-red-600';
  const systemColor = isDark ? 'text-blue-400' : 'text-blue-600';

  return (
    <div
      dir="ltr"
      className={`flex h-full flex-col ${appTheme.bg} font-mono text-sm`}
      onClick={handleTerminalClick}
    >
      {/* Terminal Output */}
      <div
        ref={outputRef}
        className="flex-1 overflow-y-auto p-4 pb-2"
        style={{ scrollbarWidth: 'thin' }}
      >
        {output.map((line, index) => {
          const text = line.key ? t(line.key, line.vars) : line.content;
          return (
            <div key={index} className="mb-1">
              {line.type === 'command' && (
                <div className="flex gap-2">
                  <span className={promptColor}>{line.prompt}</span>
                  <span className={appTheme.text}>{text}</span>
                </div>
              )}

              {line.type === 'output' && (
                <pre className={`whitespace-pre-wrap ${appTheme.text}`}>
                  {text}
                </pre>
              )}

              {line.type === 'error' && (
                <div className={errorColor}>{text}</div>
              )}

              {line.type === 'system' && (
                <div className={systemColor}>{text}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Command Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t px-4 py-2"
        style={{
          borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        }}
      >
        <span className={`${promptColor} whitespace-nowrap`}>
          {getPrompt()}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t('terminal.inputLabel')}
          className={`flex-1 border-0 bg-transparent outline-none ${appTheme.text}`}
          autoComplete="off"
          spellCheck="false"
        />
      </form>
    </div>
  );
}
