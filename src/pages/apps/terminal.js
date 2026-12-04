// src/pages/apps/terminal.js

import { useState, useRef, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

const COMMANDS = {
  help: {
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
  mkdir      - Create a directory
  cat        - Display file contents
  neofetch   - Display system information
  history    - Show command history
  about      - About OrbitOS Terminal

Type 'help' for more information.`;
    },
  },
  clear: {
    description: 'Clear the terminal screen',
    execute: () => null, // Special handling in component
  },
  echo: {
    description: 'Print text to the terminal',
    execute: (args) => args.join(' '),
  },
  date: {
    description: 'Display current date and time',
    execute: () => new Date().toString(),
  },
  whoami: {
    description: 'Display current user',
    execute: (args, user) => user || 'guest',
  },
  pwd: {
    description: 'Print working directory',
    execute: (args, user, cwd) => cwd,
  },
  ls: {
    description: 'List files and directories',
    execute: (args, user, cwd) => {
      const directories = {
        '/': ['home', 'usr', 'bin', 'etc', 'var', 'tmp'],
        '/home': ['documents', 'downloads', 'pictures', 'music', 'videos'],
        '/home/documents': ['notes.txt', 'readme.md', 'project.js'],
        '/home/downloads': ['file1.zip', 'image.png'],
        '/home/pictures': ['photo1.jpg', 'photo2.png'],
      };

      const files = directories[cwd] || ['Permission denied'];
      return files.join('  ');
    },
  },
  cd: {
    description: 'Change directory',
    execute: (args, user, cwd) => {
      if (!args[0]) return 'cd: missing operand';

      const target = args[0];

      if (target === '..') {
        const parts = cwd.split('/').filter((p) => p);
        parts.pop();
        return { type: 'cd', path: '/' + parts.join('/') || '/' };
      }

      if (target === '/') {
        return { type: 'cd', path: '/' };
      }

      if (target.startsWith('/')) {
        return { type: 'cd', path: target };
      }

      const newPath = cwd === '/' ? `/${target}` : `${cwd}/${target}`;
      return { type: 'cd', path: newPath };
    },
  },
  mkdir: {
    description: 'Create a directory',
    execute: (args) => {
      if (!args[0]) return 'mkdir: missing operand';
      return `Created directory: ${args[0]}`;
    },
  },
  cat: {
    description: 'Display file contents',
    execute: (args) => {
      if (!args[0]) return 'cat: missing operand';

      const files = {
        'notes.txt':
          'This is a sample note file.\nWelcome to OrbitOS Terminal!',
        'readme.md':
          '# OrbitOS\n\nA Web OS-style application built with Next.js',
        'project.js': 'console.log("Hello from OrbitOS!");',
      };

      return files[args[0]] || `cat: ${args[0]}: No such file or directory`;
    },
  },
  neofetch: {
    description: 'Display system information',
    execute: (args, user) => {
      return `
   ⠀⠀⠀⣀⣀⣀⣀⠀⠀       ${user || 'guest'}@orbitos
 ⢀⣴⠾⠛⠉⠉⠉⠛⠷⣦⡀     ─────────────────
 ⣾⠋⠀⠀⠀⠀⠀⠀⠀⠀⠙⣷    OS: OrbitOS Web
⢸⡇⠀⠀⣠⣤⣤⣤⣄⠀⠀⢸⡇   Kernel: Next.js 15
⢸⡇⠀⠀⠙⠿⠿⠿⠋⠀⠀⢸⡇   Shell: OrbitOS Terminal
 ⣷⡀⠀⠀⠀⠀⠀⠀⠀⠀⣸⠇   Theme: ${localStorage.getItem('theme') || 'dark'}
 ⠈⠻⣦⣀⣀⣀⣀⣠⣴⠟⠁    Uptime: ${Math.floor(performance.now() / 1000)}s
   ⠀⠉⠛⠛⠛⠛⠉⠀⠀      Browser: ${navigator.userAgent.split(' ').pop()}
`;
    },
  },
  history: {
    description: 'Show command history',
    execute: (args, user, cwd, history) => {
      return history.map((cmd, i) => `  ${i + 1}  ${cmd}`).join('\n');
    },
  },
  about: {
    description: 'About OrbitOS Terminal',
    execute: () => {
      return `OrbitOS Terminal v1.0.0

A web-based terminal emulator for OrbitOS.
Built with React and Next.js.

Type 'help' to see available commands.`;
    },
  },
};

export default function Terminal() {
  const { theme } = useTheme();
  const { user } = useAuth();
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
    const username = user?.username || 'guest';
    return `${username}@orbitos:${currentDir}$`;
  };

  const executeCommand = (commandLine) => {
    const trimmed = commandLine.trim();
    if (!trimmed) return;

    // Add to history
    setCommandHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);

    // Add command to output
    setOutput((prev) => [
      ...prev,
      {
        type: 'command',
        prompt: getPrompt(),
        content: trimmed,
      },
    ]);

    // Parse command and arguments
    const [cmd, ...args] = trimmed.split(/\s+/);
    const command = COMMANDS[cmd.toLowerCase()];

    if (cmd.toLowerCase() === 'clear') {
      setOutput([]);
      return;
    }

    if (!command) {
      setOutput((prev) => [
        ...prev,
        {
          type: 'error',
          content: `${cmd}: command not found. Type 'help' for available commands.`,
        },
      ]);
      return;
    }

    // Execute command
    const result = command.execute(
      args,
      user?.username,
      currentDir,
      commandHistory,
    );

    // Handle special command results
    if (result && typeof result === 'object' && result.type === 'cd') {
      setCurrentDir(result.path);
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

  return (
    <div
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
                <span className="text-green-400">{line.prompt}</span>
                <span className={appTheme.text}>{line.content}</span>
              </div>
            )}

            {line.type === 'output' && (
              <pre className={`whitespace-pre-wrap ${appTheme.text}`}>
                {line.content}
              </pre>
            )}

            {line.type === 'error' && (
              <div className="text-red-400">{line.content}</div>
            )}

            {line.type === 'system' && (
              <div className="text-blue-400">{line.content}</div>
            )}
          </div>
        ))}
      </div>

      {/* Command Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t px-4 py-2"
        style={{ borderColor: 'rgba(255,255,255,0.1)' }}
      >
        <span className="text-green-400 whitespace-nowrap">{getPrompt()}</span>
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
