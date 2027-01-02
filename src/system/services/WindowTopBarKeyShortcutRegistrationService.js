// src/system/services/WindowTopBarKeyShortcutRegistrationService.js

export default class WindowTopBarKeyShortcutRegistrationService {
  constructor(windowElement) {
    this.shortcuts = new Map();
    this.isListening = false;
    this.isWindowFocused = false;
    this._windowElement = undefined;
    this.windowElement = windowElement;
  }

  get windowElement() {
    return this._windowElement;
  }

  set windowElement(element) {
    if (this._windowElement === element) return;

    if (this.isListening && this._windowElement) {
      this._detachFocusListeners();
    }

    this._windowElement = element;

    if (this.isListening && this._windowElement) {
      this._attachFocusListeners();
      this._syncFocusState();
    } else {
      this.isWindowFocused = false;
    }
  }

  register(key, callback) {
    this.shortcuts.set(key, callback);
    if (!this.isListening) {
      this.startListening();
    }
  }

  unregister(key) {
    this.shortcuts.delete(key);
    if (this.shortcuts.size === 0) {
      this.stopListening();
    }
  }

  startListening() {
    if (this.isListening) return;
    this.isListening = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this.handleKeyDown);
    }
    if (this._windowElement) {
      this._attachFocusListeners();
      this._syncFocusState();
    }
  }

  stopListening() {
    this.isListening = false;
    this.isWindowFocused = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.handleKeyDown);
    }
    if (this._windowElement) {
      this._detachFocusListeners();
    }
  }

  _attachFocusListeners() {
    this._windowElement.addEventListener('focusin', this.handleFocusIn);
    this._windowElement.addEventListener('focusout', this.handleFocusOut);
  }

  _detachFocusListeners() {
    this._windowElement.removeEventListener('focusin', this.handleFocusIn);
    this._windowElement.removeEventListener('focusout', this.handleFocusOut);
  }

  _syncFocusState() {
    this.isWindowFocused =
      typeof document !== 'undefined' &&
      Boolean(
        document.activeElement &&
        typeof this._windowElement?.contains === 'function' &&
        this._windowElement.contains(document.activeElement),
      );
  }

  handleKeyDown = (event) => {
    // Only handle shortcuts if this window is focused
    if (!this.isWindowFocused) return;

    const key = this.getKeyString(event);
    if (!key) return;
    const callback = this.shortcuts.get(key);
    if (callback) {
      event.preventDefault();
      event.stopPropagation();
      callback();
    }
  };

  handleFocusIn = () => {
    this.isWindowFocused = true;
  };

  handleFocusOut = (event) => {
    const nextTarget = event?.relatedTarget;
    if (
      typeof Node !== 'undefined' &&
      nextTarget instanceof Node &&
      typeof this._windowElement?.contains === 'function' &&
      this._windowElement.contains(nextTarget)
    ) {
      return;
    }
    this.isWindowFocused = false;
  };

  getKeyString(event) {
    let key = event?.key;
    if (!key) return '';

    const parts = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');

    // Handle special keys
    if (key === ' ') key = 'Space';
    else if (key.length === 1) key = key.toLowerCase();

    parts.push(key);
    return parts.join('+');
  }

  cleanup() {
    this.stopListening();
    this.shortcuts.clear();
  }
}
