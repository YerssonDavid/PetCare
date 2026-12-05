import { z } from 'zod';

export const descriptionLimit = 2000;
export const offeringDescriptionSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa una descripción.')
  .max(descriptionLimit, `La descripción no puede superar los ${descriptionLimit} caracteres.`);
