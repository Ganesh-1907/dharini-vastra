import { writeFileSync } from 'node:fs';

// The test payment address exists only with the mock provider, and the store's code needs its types.
process.env.PAYMENT_PROVIDER = 'mock';
const { openapiDocument } = await import('../src/openapi.js');

writeFileSync(new URL('../openapi.json', import.meta.url), JSON.stringify(openapiDocument(), null, 2) + '\n');
process.exit(0);
