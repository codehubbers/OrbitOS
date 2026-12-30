// src/pages/apps/terminal.js

import { useState, useRef, useEffect } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

const COMMANDS = new Map([
  [
    'help',
    {
      execute: () => ({ key: 'terminal.helpOutput' }),
    },
  ],
  [
    'clear',
    {
      execute: () => null, // Special handling in component
    },
  ],
  [
    'echo',
    {
      execute: (args) => args.join(' '),
    },
  ],
  [
    'date',
    {
      execute: () => new Date().toString(),
    },
  ],
  [
    'whoami',
    {
      execute: (args, user) => user || 'guest',
    },
  ],
  [
    'pwd',
    {
      execute: (args, user, cwd) => cwd,
    },
  ],
  [
    'ls',
    {
      execute: (args, user, cwd) => {
        const directories = {
          '/': ['home'],
          '/home': ['documents', 'downloads', 'pictures', 'music', 'videos'],
          '/home/documents': ['notes.txt', 'readme.md', 'project.js'],
          '/home/downloads': ['file1.zip', 'image.png'],
          '/home/pictures': ['photo1.jpg', 'photo2.png'],
          '/home/music': ['song1.mp3', 'song2.mp3'],
          '/home/videos': ['video1.mp4', 'video2.mp4'],
        };

        const files = directories[cwd];
        if (!files) {
          return { key: 'terminal.lsNoSuchFile', vars: { path: cwd } };
        }
        return files.join('  ');
      },
    },
  ],
  [
    'cd',
    {
      execute: (args, user, cwd) => {
        if (!args[0]) return { key: 'terminal.cdMissingOperand' };

        const target = args[0];

        // Normalize path
        const normalizePath = (current, target) => {
          if (target === '/') return '/';
          if (target === '.') return current;

          let parts =
            current === '/' ? [] : current.split('/').filter((p) => p);

          if (target.startsWith('/')) {
            // For absolute paths, start from root and normalize all segments
            parts = [];
            target.split('/').forEach((part) => {
              if (part === '' || part === '.') {
                // Skip empty segments and current directory
              } else if (part === '..') {
                parts.pop();
              } else {
                parts.push(part);
              }
            });
          } else {
            // For relative paths, normalize from current directory
            target.split('/').forEach((part) => {
              if (part === '' || part === '.') {
                // Skip empty segments and current directory
              } else if (part === '..') {
                parts.pop();
              } else {
                parts.push(part);
              }
            });
          }

          return parts.length === 0 ? '/' : '/' + parts.join('/');
        };

        const newPath = normalizePath(cwd, target);

        // Validate path exists
        const validPaths = [
          '/',
          '/home',
          '/home/documents',
          '/home/downloads',
          '/home/pictures',
          '/home/music',
          '/home/videos',
        ];
        if (!validPaths.includes(newPath)) {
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
]);

export default function Terminal() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const { user } = useAuth();
  const appTheme = theme.app;

  const [currentDir, setCurrentDir] = useState('/home');
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [output, setOutput] = useState([
    {
      type: 'system',
      key: 'terminal.welcomeTitle',
    },
    {
      type: 'system',
      key: 'terminal.welcomeHint',
    },
  ]);
  const [input, setInput] = useState('');

  const inputRef = useRef(null);
  const outputRef = useRef(null);

  // Auto-scroll to bottom when output changes
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // Focus input on mount and when clicked
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const getPrompt = () => {
    const username = user?.username || 'guest';
    return `${username}@orbitos:${currentDir}$`;
  };

  const executeCommand = (commandLine) => {
    const trimmed = commandLine.trim();
    if (!trimmed) return;

    // Add command to output
    setOutput((prev) => [
      ...prev,
      {
        type: 'command',
        prompt: getPrompt(),
        content: trimmed,
      },
    ]);

    // Update history with current command
    const updatedHistory = [...commandHistory, trimmed];
    setCommandHistory(updatedHistory);
    setHistoryIndex(-1);

    // Parse command and arguments
    const [cmd, ...args] = trimmed.split(/\s+/);
    const commandName = cmd.toLowerCase();

    if (commandName === 'clear') {
      setOutput([]);
      return;
    }

    // Use Map.has to avoid prototype pollution
    if (!COMMANDS.has(commandName)) {
      setOutput((prev) => [
        ...prev,
        {
          type: 'error',
          key: 'terminal.commandNotFound',
          vars: { command: cmd },
        },
      ]);
      return;
    }

    const command = COMMANDS.get(commandName);

    // Execute command with updated history
    const result = command.execute(
      args,
      user?.username,
      currentDir,
      updatedHistory,
      theme.id,
    );

    // Handle special command results
    if (result && typeof result === 'object' && result.type === 'cd') {
      setCurrentDir(result.path);
      return;
    }

    if (result && typeof result === 'object' && result.key) {
      setOutput((prev) => [
        ...prev,
        {
          type: 'output',
          key: result.key,
          vars: result.vars,
        },
      ]);
      return;
    }

    if (result) {
      setOutput((prev) => [
        ...prev,
        {
          type: 'output',
          content: result,
        },
      ]);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeCommand(input);
    setInput('');
  };

  const handleKeyDown = (e) => {
    // Arrow up - previous command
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

    // Arrow down - next command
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

  // Theme-aware colors
  const promptColor = theme.id === 'dark' ? 'text-green-400' : 'text-green-600';
  const errorColor = theme.id === 'dark' ? 'text-red-400' : 'text-red-600';
  const systemColor = theme.id === 'dark' ? 'text-blue-400' : 'text-blue-600';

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
          borderColor:
            theme.id === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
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
