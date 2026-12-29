import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'util';

// The router expects these; the test browser lacks them.
Object.assign(global, { TextDecoder, TextEncoder });
