/** Last messages from the console providers, so automated tests can read them. Memory only. */
export interface OutboxMessage { channel: 'email' | 'sms' | 'push'; to: string; text: string; html?: string }
const messages: OutboxMessage[] = [];
export const outbox = {
  push(m: OutboxMessage) {
    messages.push(m);
    if (messages.length > 200) messages.shift();
  },
  all: () => [...messages],
  clear: () => { messages.length = 0; },
};
