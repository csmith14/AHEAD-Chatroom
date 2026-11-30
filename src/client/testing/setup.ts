// Runs before every client test file (see vitest.config.ts).
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup(); // automatic only when Vitest globals are enabled, which this project doesn't use
  localStorage.clear();
});
