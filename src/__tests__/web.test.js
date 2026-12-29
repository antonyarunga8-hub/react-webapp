import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fromMinor, money, toMinor } from '../lib/format';
import { api, ApiError } from '../lib/api';
import { RichText, Dialog, Field } from '../components/ui';
import { safePath } from '../pages/AuthPages';
import { fromInput, toInput } from '../workspace/fields';
import { TEMPLATES, render as draw } from '../marketing/templates';

const answer = (status, body, type = 'application/json') => { global.fetch = jest.fn(async () => ({ ok: status < 300, status, headers: { get: () => type }, json: async () => body })); };

test('money is exact and never guesses', () => {
  expect(money(1499900, 'INR')).toMatch(/14,999/); expect(toMinor('249.50', 'INR')).toBe(24950); expect(toMinor('0.29', 'INR')).toBe(29); expect(toMinor('1,499', 'INR')).toBe(149900);
  for (const bad of ['', 'abc', '1.234', '1e5']) expect(toMinor(bad, 'INR')).toBeNull();
  for (const n of [1, 10, 99, 100, 123456]) expect(toMinor(fromMinor(n, 'INR'), 'INR')).toBe(n);
});
test('the API client explains failures and spots a missing backend', async () => {
  answer(400, { error: { code: 'invalid', message: 'Check the form.', fields: { name: 'Required' } } }); await expect(api('/x')).rejects.toMatchObject({ code: 'invalid', fields: { name: 'Required' } });
  answer(200, null, 'text/html'); await expect(api('/checkout', { method: 'POST', body: {} })).rejects.toMatchObject({ code: 'not_configured' });
  global.fetch = jest.fn(async () => { throw new TypeError('network'); }); await expect(api('/x')).rejects.toBeInstanceOf(ApiError);
  const out = jest.fn(); window.addEventListener('apse:signed-out', out); answer(401, { error: { code: 'unauthenticated', message: 'Sign in.' } }); await expect(api('/x')).rejects.toBeTruthy(); expect(out).toHaveBeenCalledTimes(1);
});
test('sign-in only returns to pages on this site', () => {
  expect(safePath('/my-orders?order=1')).toBe('/my-orders?order=1'); for (const p of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', null, undefined, {}]) expect(safePath(p)).toBeNull();
});
test('page text can never become markup or a script link', () => {
  const { container } = render(<MemoryRouter><RichText text={'## Title\n\n<script>x</script> **bold** [ok](/retail) [bad](javascript:alert(1))'} /></MemoryRouter>);
  expect(container.querySelector('script')).toBeNull(); expect([...container.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/retail']); expect(screen.getByText('bold').tagName).toBe('STRONG');
});
test('fields connect their hint and error, and dialogs close with Escape', async () => {
  const close = jest.fn(); render(<Dialog title="Test" onClose={close}><Field label="Name" hint="As on the card" error="Fill this in" required /></Dialog>);
  const i = screen.getByLabelText('Name'); expect(i).toHaveAccessibleDescription('As on the card Fill this in'); expect(i).toBeInvalid(); await waitFor(() => expect(i).toHaveFocus()); fireEvent.keyDown(i, { key: 'Escape' }); expect(close).toHaveBeenCalled();
});
test('workspace forms convert values both ways', () => {
  const f = (type, x) => ({ name: 'a', label: 'A', type, ...x });
  expect(fromInput(f('money'), '12.50')).toBe(1250); expect(fromInput(f('bps'), '18')).toBe(1800); expect(toInput(f('bps'), 1250)).toBe('12.5'); expect(fromInput(f('tags'), 'a, b,,')).toEqual(['a', 'b']); expect(fromInput(f('text'), ' ')).toBeNull();
  expect(fromInput({ name: 'options', label: 'O', type: 'json' }, [['Size', 'L'], ['', 'x']])).toEqual({ Size: 'L' }); expect(() => fromInput(f('money'), 'ten')).toThrow(/amount/); expect(() => fromInput(f('json'), '{')).toThrow(/JSON/);
  const at = '2027-01-05T09:30:00.000Z'; expect(fromInput(f('datetime'), toInput(f('datetime'), at))).toBe(at);
});
test('every template draws, escapes text and shrinks long headlines to fit', () => {
  for (const [k, t] of Object.entries(TEMPLATES)) { const s = draw(k, { text: { headline: 'A much longer headline than anyone should write, but someone will <b>&</b>' } }), doc = new DOMParser().parseFromString(s, 'image/svg+xml'); expect(doc.querySelector('parsererror')).toBeNull(); expect(s).not.toMatch(/<b>|NaN|undefined/); const h = doc.querySelector('#headline'), lines = h.querySelectorAll('tspan').length; expect(Number(h.getAttribute('y')) + (lines - 1) * Number(h.getAttribute('font-size'))).toBeLessThan(t.h); }
});
