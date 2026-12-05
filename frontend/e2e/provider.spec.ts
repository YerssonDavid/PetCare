import { expect, test } from '@playwright/test';

const providerId = '11111111-1111-4111-8111-111111111111';
const offeringId = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';
const petId = '44444444-4444-4444-8444-444444444444';
const offering = {
  id: offeringId,
  providerId,
  name: 'Consulta',
  description: 'a'.repeat(2000),
  price: 10000.5,
  category: 'VETERINARIA',
  type: 'SERVICIO',
};
const pet = { id: petId, name: 'Luna', typePet: 'PERRO', age: 3 };
const received = {
  id: requestId,
  pet,
  ownerEmail: 'owner@example.com',
  offeringName: 'Consulta',
  offeringDescription: 'Consulta general',
  offeringType: 'SERVICIO',
  date: '2099-12-20',
  startTime: '10:00:00',
  endTime: '11:00:00',
  price: 10000,
  status: 'PENDIENTE',
  requestedAt: '2026-11-19T10:00:00',
};

test('provider can register, publish, create a slot and respond to a request', async ({ page }) => {
  let published = false;
  let accepted = false;
  let currentDescription = offering.description;
  await page.route('**://*/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    const method = route.request().method();
    const reply = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === '/registry/provider') {
      expect(route.request().postDataJSON()).toMatchObject({
        nameCommercial: 'Clínica',
        typeProvider: 'CLINICA',
        experienceYears: 4,
      });
      return reply({ id: providerId }, 201);
    }
    if (path === '/auth/login') {
      const claims = Buffer.from(
        JSON.stringify({
          sub: providerId,
          role: 'PROVIDER',
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ).toString('base64url');
      return reply({ token: `e30.${claims}.signature`, refreshToken: 'refresh' });
    }
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    if (path === '/services' && method === 'GET')
      return reply(published ? [{ ...offering, description: currentDescription }] : []);
    if (path === '/services' && method === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({
        name: 'Consulta',
        description: offering.description,
        price: 10000.5,
        type: 'SERVICIO',
      });
      published = true;
      return reply({ id: offeringId }, 201);
    }
    if (path === `/services/${offeringId}` && method === 'PATCH') {
      expect(route.request().postDataJSON()).toEqual({ description: 'b'.repeat(2000) });
      currentDescription = 'b'.repeat(2000);
      return route.fulfill({ status: 204 });
    }
    if (path === `/services/${offeringId}/slots`) {
      expect(route.request().postDataJSON()).toEqual({
        date: '2099-12-20',
        startTime: '10:00',
        endTime: '11:00',
      });
      return reply({ id: offeringId }, 201);
    }
    if (path === '/service-requests/received')
      return reply([{ ...received, status: accepted ? 'ACEPTADO' : 'PENDIENTE' }]);
    if (path === `/service-requests/${requestId}/accept`) {
      expect(method).toBe('PATCH');
      accepted = true;
      return reply({
        id: requestId,
        petName: pet.name,
        offeringName: 'Consulta',
        offeringType: 'SERVICIO',
        providerName: 'Clínica',
        date: received.date,
        startTime: received.startTime,
        endTime: received.endTime,
        price: 10000,
        status: 'ACEPTADO',
        requestedAt: received.requestedAt,
      });
    }
    return reply({ detail: `Ruta no prevista: ${method} ${path}` }, 404);
  });

  await page.goto('/registro/proveedor');
  await page.getByLabel('Nombre comercial').fill('Clínica');
  await page.getByLabel('Tipo de proveedor').selectOption('CLINICA');
  await page.getByLabel('Correo electrónico').fill('vet@example.com');
  await page.getByLabel('Teléfono').fill('3001234567');
  await page.getByLabel('Contraseña', { exact: true }).fill('password123');
  await page.getByLabel('Ciudad').fill('Bogotá');
  await page.getByLabel('Años de experiencia').fill('4');
  await page.getByRole('button', { name: 'Registrarse', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?registro=proveedor/);
  await page.getByLabel('Correo electrónico').fill('vet@example.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(/\/proveedor$/);
  await page.getByRole('link', { name: 'Mis publicaciones y horarios' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Consulta');
  const descriptionInput = page.getByLabel('Descripción', { exact: true });
  await descriptionInput.fill(offering.description);
  await descriptionInput.press('End');
  await descriptionInput.press('x');
  await expect(descriptionInput).toHaveValue(offering.description);
  await expect(page.getByText('2000 / 2000 caracteres')).toBeVisible();
  const priceInput = page.getByLabel('Precio (COP)');
  for (const invalidPrice of ['-1', 'abc', '10.00', '10,123']) {
    await priceInput.fill(invalidPrice);
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    expect(published).toBe(false);
    expect(await priceInput.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(
      false,
    );
  }
  await priceInput.fill('10000');
  await priceInput.blur();
  await expect(priceInput).toHaveValue(/^\$\s*10\.000$/);
  await priceInput.focus();
  await expect(priceInput).toHaveValue('10000');
  await priceInput.fill('$10.000,50');
  await priceInput.blur();
  await expect(priceInput).toHaveValue(/^\$\s*10\.000,50$/);
  await priceInput.focus();
  await expect(priceInput).toHaveValue('10000,50');
  await priceInput.blur();
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.getByText('Publicación creada correctamente.')).toBeVisible();
  await expect(page.getByText(/\$\s*10\.000,50 · Servicio/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Editar publicación' }).click();
  const editDescription = page.getByLabel('Descripción de la publicación');
  await expect(editDescription).toHaveValue(offering.description);
  await editDescription.fill('Cambio cancelado');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  expect(currentDescription).toBe(offering.description);
  await page.getByRole('button', { name: 'Editar publicación' }).click();
  await expect(editDescription).toHaveValue(offering.description);
  await editDescription.fill('b'.repeat(2000));
  await editDescription.press('End');
  await editDescription.press('x');
  await expect(editDescription).toHaveValue('b'.repeat(2000));
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Descripción actualizada correctamente.')).toBeVisible();
  await expect(page.locator('article').getByText('b'.repeat(2000), { exact: true })).toBeVisible();
  await page.getByLabel('Fecha', { exact: true }).fill('2099-12-20');
  await page.getByLabel('Hora de inicio').fill('10:00');
  await page.getByLabel('Hora de finalización').fill('11:00');
  await page.getByRole('button', { name: 'Crear franja' }).click();
  await expect(page.getByText('Franja creada correctamente.')).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Mostrar navegación' });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('link', { name: 'Solicitudes recibidas', exact: true }).click();
  await page.getByRole('button', { name: 'Aceptar', exact: true }).click();
  await expect(page.getByText('Estado: Aceptada')).toBeVisible();
});
