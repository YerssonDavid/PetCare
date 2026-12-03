import { describe, expect, it } from 'vitest';
import { petFormSchema } from './validation';

describe('pet validation', () => {
  const pet = { name: ' Luna ', typePet: 'GATO', age: 3, description: ' tranquila ' };
  it('trims valid details', () => {
    expect(petFormSchema.parse(pet)).toMatchObject({ name: 'Luna', description: 'tranquila' });
  });
  it.each([
    { name: '' },
    { age: -1 },
    { age: 1.5 },
    { typePet: 'DRAGON' },
    { description: 'x'.repeat(501) },
  ])('rejects invalid details %o', (invalid) => {
    expect(petFormSchema.safeParse({ ...pet, ...invalid }).success).toBe(false);
  });
});
