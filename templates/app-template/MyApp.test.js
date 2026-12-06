// templates/app-template/MyApp.test.js
// Test template for OrbitOS apps

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MyApp from '@/pages/apps/myapp';

// Mock window.confirm and window.alert
global.confirm = jest.fn();
global.alert = jest.fn();

// Mock ThemeContext
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'light',
      name: 'Light',
      app: {
        bg: 'bg-white',
        text: 'text-black',
        text_subtle: 'text-gray-500',
        toolbar: 'bg-gray-100',
        toolbarButton: 'hover:bg-gray-200',
        border: 'border-gray-300',
        hover: 'bg-gray-50',
      },
      window: {
        border: 'border-gray-300',
      },
    },
  }),
}));

// Mock AppContext
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: {
      activeApp: 'myapp',
      openApps: [],
      nextZIndex: 1000,
    },
    dispatch: jest.fn(),
  }),
}));

describe('MyApp', () => {
  beforeEach(() => {
    // Clear mocks before each test
    jest.clearAllMocks();
    
    // Clear localStorage
    localStorage.clear();
  });

  it('renders with initial state', () => {
    render(<MyApp />);
    
    // Check that the app renders
    expect(screen.getByText(/my app/i)).toBeInTheDocument();
    
    // Check for key UI elements
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
  });

  it('handles user input', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    
    fireEvent.change(input, { target: { value: 'Test input' } });
    
    expect(input.value).toBe('Test input');
  });

  it('adds items when button is clicked', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    const addButton = screen.getByRole('button', { name: /add/i });
    
    // Type and add an item
    fireEvent.change(input, { target: { value: 'First item' } });
    fireEvent.click(addButton);
    
    // Check that item appears
    expect(screen.getByText('First item')).toBeInTheDocument();
    
    // Input should be cleared
    expect(input.value).toBe('');
  });

  it('adds items when Enter key is pressed', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    
    fireEvent.change(input, { target: { value: 'Enter item' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    expect(screen.getByText('Enter item')).toBeInTheDocument();
  });

  it('deletes items', () => {
    render(<MyApp />);
    
    // Add an item first
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item to delete' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    expect(screen.getByText('Item to delete')).toBeInTheDocument();
    
    // Delete it
    const deleteButton = screen.getByRole('button', { name: /delete/i });
    fireEvent.click(deleteButton);
    
    expect(screen.queryByText('Item to delete')).not.toBeInTheDocument();
  });

  it('prompts confirmation before clearing all', () => {
    global.confirm.mockReturnValue(false);
    
    render(<MyApp />);
    
    // Add items
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item 1' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Try to clear
    const clearButton = screen.getByRole('button', { name: /clear all/i });
    fireEvent.click(clearButton);
    
    // Should prompt
    expect(global.confirm).toHaveBeenCalledWith(
      expect.stringContaining('clear all')
    );
    
    // Should not clear (user said no)
    expect(screen.getByText('Item 1')).toBeInTheDocument();
  });

  it('clears all items when confirmed', () => {
    global.confirm.mockReturnValue(true);
    
    render(<MyApp />);
    
    // Add items
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item 1' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'Item 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Clear
    const clearButton = screen.getByRole('button', { name: /clear all/i });
    fireEvent.click(clearButton);
    
    // Items should be gone
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Item 2')).not.toBeInTheDocument();
  });

  it('disables clear button when no items', () => {
    render(<MyApp />);
    
    const clearButton = screen.getByRole('button', { name: /clear all/i });
    
    expect(clearButton).toBeDisabled();
  });

  it('saves data to localStorage', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    
    fireEvent.change(input, { target: { value: 'Persist me' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Check localStorage
    const saved = localStorage.getItem('orbitos-myapp-data');
    expect(saved).toBeTruthy();
    
    const parsed = JSON.parse(saved);
    expect(parsed[0].text).toBe('Persist me');
  });

  it('loads data from localStorage on mount', () => {
    // Pre-populate localStorage
    const mockData = [
      {
        id: 1,
        text: 'Loaded item',
        timestamp: new Date().toISOString(),
      },
    ];
    
    localStorage.setItem('orbitos-myapp-data', JSON.stringify(mockData));
    
    render(<MyApp />);
    
    expect(screen.getByText('Loaded item')).toBeInTheDocument();
  });

  it('handles Ctrl+S keyboard shortcut', () => {
    render(<MyApp />);
    
    // Add item to enable save
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Trigger save with keyboard
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    
    // Check that save was triggered (button should show "Saving...")
    waitFor(() => {
      expect(screen.getByText(/saving/i)).toBeInTheDocument();
    });
  });

  it('handles Ctrl+N keyboard shortcut to focus input', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    
    // Blur input first
    input.blur();
    
    // Trigger shortcut
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true });
    
    // Input should be focused
    expect(document.activeElement).toBe(input);
  });

  it('shows empty state when no items', () => {
    render(<MyApp />);
    
    expect(screen.getByText(/no items yet/i)).toBeInTheDocument();
  });

  it('displays item count', () => {
    render(<MyApp />);
    
    expect(screen.getByText(/0 items/i)).toBeInTheDocument();
    
    // Add items
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item 1' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    expect(screen.getByText(/1 item$/i)).toBeInTheDocument(); // "1 item" (singular)
    
    fireEvent.change(input, { target: { value: 'Item 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    expect(screen.getByText(/2 items/i)).toBeInTheDocument(); // "2 items" (plural)
  });

  it('shows modified indicator', () => {
    render(<MyApp />);
    
    // Initially not modified
    expect(screen.queryByText(/•/)).not.toBeInTheDocument();
    
    // Add item
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Item' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should show modified indicator
    expect(screen.getByText(/•/)).toBeInTheDocument();
  });

  it('formats timestamps correctly', () => {
    render(<MyApp />);
    
    const input = screen.getByPlaceholderText(/type something/i);
    fireEvent.change(input, { target: { value: 'Timestamped item' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    
    // Should show a formatted timestamp (e.g., "Dec 6, 03:30 PM")
    const timestamp = screen.getByText(/\w+ \d+, \d+:\d+ \w+/);
    expect(timestamp).toBeInTheDocument();
  });
});
