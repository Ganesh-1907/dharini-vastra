import pino from 'pino';
import { isTest } from '../env.js';

export const log = pino({ level: isTest ? 'silent' : 'info', redact: ['password', '*.password', 'authorization'] });
