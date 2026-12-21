import { setupServer } from 'msw/node';
import { afterAll, afterEach } from 'vitest';

export const server = setupServer();

server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
