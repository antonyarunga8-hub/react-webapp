import pino from 'pino';
import { isTest } from './config.js';
export const log = pino({ level: process.env.LOG_LEVEL || (isTest ? 'silent' : 'info'), redact: ['*.password', '*.token', '*.authorization', '*.otp', 'req.headers.cookie', 'req.headers.authorization'] });
