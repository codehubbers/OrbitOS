// src/pages/apps/terminal.js

import { useState, useRef, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import appRegistry from '@/system/services/AppRegistry';

const getUsername = (user) => user?.username || 'guest';

const COMMANDS = new Map([
  [
    'help',
    {
      description: 'Display available commands',
      execute: () => {
        return `Available commands:
  help       - Display this help message
  clear      - Clear the terminal screen
  echo       - Print text to the terminal
  date       - Display current date and time
  whoami     - Display current user
  pwd        - Print working directory
  ls         - List files and directories
  cd         - Change directory
  open       - Launch an application
  neofetch   - Display system information
  theme      - Change OrbitOS theme
  about      - About OrbitOS Terminal
  history    - Show command history

Type 'help' for more information.

Note: This is a simulated terminal environment.
File operations are demonstrations only.`;
      },
    },
  ],
  [
    'clear',
    {
      description: 'Clear the terminal screen',
      execute: () => null, // Special handling in component
    },
  ],
  [
    'echo',
    {
      description: 'Print text to the terminal',
      execute: (args) => ({
        content: args.join(' '),
        colored: false,
      }),
    },
  ],
  [
    'date',
    {
      description: 'Display current date and time',
      execute: () => new Date().toString(),
    },
  ],
  [
    'whoami',
    {
      description: 'Display current user',
      execute: (args, user) => getUsername(user),
    },
  ],
  [
    'pwd',
    {
      description: 'Print working directory',
      execute: (args, user, cwd) => cwd,
    },
  ],
  [
    'ls',
    {
      description: 'List files and directories',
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
          return `ls: cannot access '${cwd}': No such file or directory`;
        }
        return files.join('  ');
      },
    },
  ],
  [
    'cd',
    {
      description: 'Change directory',
      execute: (args, user, cwd) => {
        if (!args[0]) return 'cd: missing operand';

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
          return `cd: ${target}: No such file or directory`;
        }

        return { type: 'cd', path: newPath };
      },
    },
  ],
  [
    'open',
    {
      description: 'Launch an application',
      execute: (args, user, cwd, history, theme, switchTheme, dispatch) => {
        if (!args[0]) return 'open: missing operand';

        const app = appRegistry
          .getAllApps()
          .find((app) => app.id === args[0].trim().toLowerCase());
        if (app === undefined) return `open: app '${args[0]}' does not exist`;

        dispatch({
          type: 'OPEN_APP',
          payload: app,
        });
      },
    },
  ],
  [
    'theme',
    {
      description: 'Change OrbitOS theme',
      execute: (args, user, cwd, history, theme, switchTheme) => {
        if (!args[0]) return `Current theme: ${theme}`;

        if (!switchTheme(args[0])) return 'Invalid theme';
      },
    },
  ],
  [
    'neofetch',
    {
      description: 'Display system information',
      execute: (args, user, cwd, history, theme) => {
        if (args.length > 0) return "neofetch doesn't accept any arguments";

        const width = window.screen.width;
        const height = window.screen.height;

        let browser = 'unknown';
        const ua = navigator.userAgent;

        if (ua.includes('Edg/')) browser = 'Edge';
        else if (ua.includes('Firefox/')) browser = 'Firefox';
        else if (ua.includes('Chrome/')) browser = 'Chrome';
        else if (ua.includes('Safari/')) browser = 'Safari';

        const username = getUsername(user);

        const systemInfo = [
          [null, `[g]${username}[/g]@[g]orbitos[/g]`],
          [null, '-'.repeat(username.length + 8)],
          ['OS', 'OrbitOS'],
          ['Terminal', 'OrbitOS Terminal'],
          ['Browser', browser],
          ['Resolution', `${width}x${height}`],
          ['Theme', theme],
          [null, ''],
          [
            null,
            '[r]██[/r][b]██[/b][g]██[/g][y]██[/y][c]██[/c][m]██[/m][w]██[/w][k]██[/k]',
          ],
          [
            null,
            '[r]██[/r][b]██[/b][g]██[/g][y]██[/y][c]██[/c][m]██[/m][w]██[/w][k]██[/k]',
          ],
        ];

        const logo = `             [b]@@@@@@@@@@[/b]
           [b]@@@@@@@@@@@@@@[/b]       [c]***[/c]
         [b]@@@@@@@@@@@@@@@@@@[/b][c]**********[/c]
        [b]@@@@@@@@@@@@@@@@@@@@[/b]      [c]***[/c]
        [b]@@@@@@@@@@@@@@@@@@@@[/b]    [c]****[/c]
       [b]:@@@@@@@@@@@@@@@@@@@@[/b] [c]****[/c]
     [c]**%[/c][b]@@@@@@@@@@@@@@@@@[/b][c]*****[/c]
   [c]***[/c]  [b]@@@@@@@@@@@@@[/b][c]*****[/c][b]@@[/b]
 [c]**[/c]     [b]@@@@@@@[/b][c]******[/c][b]@@@@@@@[/b]
[c]***[/c]     [c]********[/c][b]@@@@@@@@@@@[/b]
[c]**********[/c][b]@@@@@@@@@@@@@@@%[/b]
            [b]*@@@@@@@@@@[/b]
`;

        const logoLines = logo.trimEnd().split('\n');
        const infoLines = systemInfo.map(([label, value]) =>
          label !== null ? `[g]${label}:[/g] ${value}` : value,
        );

        const gap = 3;
        const maxLength =
          Math.max(
            ...logoLines.map((line) => line.replace(/\[\/?[bc]]/g, '').length),
          ) + gap;

        /** @type {number[]} */
        const paddings = logoLines.map(
          (line) => maxLength - line.replace(/\[\/?[bc]]/g, '').length,
        );

        return Array.from(
          { length: Math.max(logoLines.length, infoLines.length) },
          (_, i) =>
            (logoLines[i] ?? '') +
            ' '.repeat(paddings[i]) +
            (infoLines[i] ?? ''),
        ).join('\n');
      },
    },
  ],
  [
    'about',
    {
      description: 'About OrbitOS Terminal',
      execute: (args, user, cwd, history, theme) => {
        return `OrbitOS Terminal v1.0.0

A simulated terminal environment for OrbitOS.
Built with React and Next.js.

Current theme: ${theme}
Type 'help' to see available commands.

Note: This is a demonstration environment.
Commands simulate a filesystem but do not perform real operations.`;
      },
    },
  ],
  [
    'history',
    {
      description: 'Show command history',
      execute: (args, user, cwd, history) => {
        if (history.length === 0) {
          return 'No commands in history.';
        }
        return {
          content: history.map((cmd, i) => `  ${i + 1}  ${cmd}`).join('\n'),
          colored: false,
        };
      },
    },
  ],
]);

export default function Terminal() {
  const { theme, switchTheme } = useTheme();
  const { user } = useAuth();
  const { dispatch } = useApp();
  const appTheme = theme.app;

  const [currentDir, setCurrentDir] = useState('/home');
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [output, setOutput] = useState([
    {
      type: 'system',
      content: 'Welcome to OrbitOS Terminal v1.0.0',
    },
    {
      type: 'system',
      content: "Type 'help' for available commands.",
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
    const username = getUsername(user);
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
          content: `${cmd}: command not found. Type 'help' for available commands.`,
        },
      ]);
      return;
    }

    const command = COMMANDS.get(commandName);

    // Execute command with updated history
    const result = command.execute(
      args,
      user,
      currentDir,
      updatedHistory,
      theme.id,
      switchTheme,
      dispatch,
    );

    // Handle special command results
    if (result && typeof result === 'object' && result.type === 'cd') {
      setCurrentDir(result.path);
      return;
    }

    // Handle output with options
    if (result && typeof result === 'object') {
      setOutput((prev) => [
        ...prev,
        {
          type: 'output',
          content: result.content,
          colored: result.colored,
        },
      ]);
    } else if (result) {
      setOutput((prev) => [
        ...prev,
        {
          type: 'output',
          content: result,
          colored: true, // default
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
  const outputColor = appTheme.text;
  const promptColor = theme.id === 'dark' ? 'text-green-400' : 'text-green-600';
  const errorColor = theme.id === 'dark' ? 'text-red-400' : 'text-red-600';
  const systemColor = theme.id === 'dark' ? 'text-blue-400' : 'text-blue-600';

  /**
   * Converts text color markers into React elements
   * with the corresponding theme-aware text colors.
   *
   * Uses short color tags (e.g. [r]...[/r]).
   *
   * Available colors: [r]Red [g]Green [b]Blue
   * [k]Black [w]White [y]Yellow [m]Magenta [c]Cyan.
   *
   * @param {string} text - The terminal text to parse.
   * @param {string} theme - The current theme ID.
   * @returns {string[][]} - An array of (text, color) pairs.
   */
  const colorize = (text, theme) => {
    const colors = {
      k: theme === 'dark' ? 'text-gray-600' : 'text-black',
      w: theme === 'dark' ? 'text-white' : 'text-gray-600',
      r: theme === 'dark' ? 'text-red-500' : 'text-red-600',
      g: theme === 'dark' ? 'text-green-500' : 'text-green-600',
      b: theme === 'dark' ? 'text-blue-500' : 'text-blue-600',
      y: theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600',
      m: theme === 'dark' ? 'text-purple-400' : 'text-purple-600',
      c: theme === 'dark' ? 'text-cyan-500' : 'text-cyan-600',
    };

    const regex = /\[([kwrgbymc])](.*?)\[\/\1]/g;
    const parts = [];

    let lastIndex = 0;
    for (const match of text.matchAll(regex)) {
      // Uncolored text before this match
      const plainText = text.slice(lastIndex, match.index);
      parts.push([plainText, outputColor]);

      const color = colors[match[1]] ?? outputColor;
      parts.push([match[2], color]);

      lastIndex = match.index + match[0].length;
    }

    // Remaining uncolored text
    parts.push([text.slice(lastIndex), outputColor]);
    return parts;
  };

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
        {output.map((line, index) => (
          <div key={index} className="mb-1">
            {line.type === 'command' && (
              <div className="flex gap-2">
                <span className={promptColor}>{line.prompt}</span>
                <span className={appTheme.text}>{line.content}</span>
              </div>
            )}

            {line.type === 'output' && (
              <pre className="whitespace-pre-wrap">
                {line.colored ? (
                  colorize(line.content, theme.id).map(
                    ([text, color], index) => (
                      <span key={index} className={color}>
                        {text}
                      </span>
                    ),
                  )
                ) : (
                  <span>{line.content}</span>
                )}
              </pre>
            )}

            {line.type === 'error' && (
              <div className={errorColor}>{line.content}</div>
            )}

            {line.type === 'system' && (
              <div className={systemColor}>{line.content}</div>
            )}
          </div>
        ))}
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
          className={`flex-1 border-0 bg-transparent outline-none ${appTheme.text}`}
          autoComplete="off"
          spellCheck="false"
        />
      </form>
    </div>
  );
}
