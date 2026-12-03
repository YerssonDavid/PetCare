import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './validation';

describe('account validation', () => {
  it('trims valid account information', () => {
    expect(
      registerSchema.parse({
        name: ' Ana ',
        email: ' ana@example.com ',
        phone: ' 3001234567 ',
        password: 'password',
      }),
    ).toEqual({ name: 'Ana', email: 'ana@example.com', phone: '3001234567', password: 'password' });
  });
  it('rejects malformed account information', () => {
    const result = registerSchema.safeParse({
      name: ' ',
      email: 'invalid',
      phone: 'abc',
      password: 'short',
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining(['name', 'email', 'phone', 'password']),
      );
  });
  it('requires a valid email and a nonempty password on login', () => {
    expect(loginSchema.safeParse({ email: 'bad', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'ana@example.com', password: 'x' }).success).toBe(true);
  });
});
