import { writeFileSync } from 'node:fs';
import { openapiDocument } from '../src/openapi.js';

writeFileSync(new URL('../openapi.json', import.meta.url), JSON.stringify(openapiDocument(), null, 2) + '\n');
process.exit(0);
