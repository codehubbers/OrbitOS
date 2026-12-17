// Hello OrbitOS - Example App
// This is a simple third-party app demonstrating the OrbitOS package structure

import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState('');

  return (
    <div className="flex h-full flex-col bg-gradient-to-br from-blue-50 to-purple-50 p-6">
      {/* Header */}
      <div className="mb-6 text-center">
        <h1 className="mb-2 text-3xl font-bold text-gray-800">
          👋 Hello, OrbitOS!
        </h1>
        <p className="text-gray-600">
          This is a third-party app running in OrbitOS
        </p>
      </div>

      {/* Counter Section */}
      <div className="mb-6 rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-4 text-xl font-semibold text-gray-700">Counter</h2>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setCount(count - 1)}
            className="rounded-lg bg-red-500 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-600"
          >
            -
          </button>
          <span className="text-4xl font-bold text-gray-800">{count}</span>
          <button
            type="button"
            onClick={() => setCount(count + 1)}
            className="rounded-lg bg-green-500 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-600"
          >
            +
          </button>
        </div>
      </div>

      {/* Message Section */}
      <div className="mb-6 rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-4 text-xl font-semibold text-gray-700">Message</h2>
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type a message..."
          className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
        {message && (
          <p className="mt-4 text-center text-lg text-gray-700">
            You typed: <strong>{message}</strong>
          </p>
        )}
      </div>

      {/* Info Section */}
      <div className="mt-auto rounded-lg bg-blue-100 p-4 text-sm text-blue-800">
        <p className="mb-1">
          <strong>App ID:</strong> hello-orbit
        </p>
        <p className="mb-1">
          <strong>Version:</strong> 1.0.0
        </p>
        <p>
          <strong>Permissions:</strong> ui
        </p>
      </div>
    </div>
  );
}
