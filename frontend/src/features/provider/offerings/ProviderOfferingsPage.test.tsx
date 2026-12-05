import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authSession } from '../../auth/session';
import { ownerKeys, publicOfferingQuery, publicOfferingsQuery } from '../../../shared/api/queries';
import type { Offering } from '../../../shared/api/schemas';
import { deferred, ownerId, tokenPair } from '../../../test/tokens';
import { ProviderOfferingsPage } from './ProviderOfferingsPage';

const firstOffering: Offering = {
  id: '22222222-2222-4222-8222-222222222222',
  providerId: ownerId,
  name: 'Consulta',
  description: 'Consulta general',
  price: 10000,
  category: 'VETERINARIA',
  type: 'SERVICIO',
};
const secondOffering: Offering = {
  ...firstOffering,
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Alimento',
  description: 'Alimento para mascotas',
  type: 'PRODUCTO',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function setup(patchReply = async () => new Response(null, { status: 204 })) {
  let offerings = [firstOffering, secondOffering];
  const tokens = tokenPair({ role: 'PROVIDER' });
  const fetchMock = vi.fn(async (url: string, options: RequestInit = {}) => {
    if (url.endsWith('/auth/login')) return json(tokens);
    if (options.method === 'PATCH') {
      const response = await patchReply();
      if (response.ok) {
        const body = JSON.parse(String(options.body)) as { description: string };
        offerings = offerings.map((item) =>
          url.endsWith(`/services/${item.id}`) ? { ...item, description: body.description } : item,
        );
      }
      return response;
    }
    if (url.endsWith('/services')) return json(offerings);
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  await authSession.login({ email: 'provider@example.test', password: 'password123' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ProviderOfferingsPage />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Consulta', level: 3 });
  const firstCard = within(
    screen.getByRole('heading', { name: 'Consulta', level: 3 }).closest('article')!,
  );
  const secondCard = within(
    screen.getByRole('heading', { name: 'Alimento', level: 3 }).closest('article')!,
  );
  const patches = () => fetchMock.mock.calls.filter(([, options]) => options?.method === 'PATCH');
  return { client, firstCard, secondCard, patches, tokens };
}

afterEach(() => authSession.clear());

describe('provider description editing', () => {
  it('sends only the description to the selected offering ID and accepts an empty 204 response', async () => {
    const user = userEvent.setup();
    const { client, firstCard, secondCard, patches, tokens } = await setup();
    const publicListKey = publicOfferingsQuery().queryKey;
    const publicDetailKey = publicOfferingQuery(secondOffering.id).queryKey;
    const ownerDetailKey = ownerKeys.detail('another-owner', secondOffering.id);
    for (const key of [publicListKey, publicDetailKey, ownerDetailKey])
      client.setQueryData(key, {});

    await user.click(secondCard.getByRole('button', { name: 'Editar publicación' }));
    const form = secondCard.getByRole('form', { name: 'Editar descripción de Alimento' });
    const description = within(form).getByLabelText('Descripción de la publicación');
    expect(description).toHaveValue(secondOffering.description);
    await user.clear(description);
    await user.type(description, 'Nueva descripción del alimento');
    await user.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await secondCard.findByText('Descripción actualizada correctamente.'),
    ).toBeInTheDocument();
    expect(secondCard.getByText('Nueva descripción del alimento')).toBeInTheDocument();
    expect(firstCard.getByText(firstOffering.description)).toBeInTheDocument();
    expect(patches()).toHaveLength(1);
    const [url, options] = patches()[0]!;
    expect(url).toBe(`/api/services/${secondOffering.id}`);
    expect(JSON.parse(String(options?.body))).toEqual({
      description: 'Nueva descripción del alimento',
    });
    expect(options?.headers).toMatchObject({ Authorization: `Bearer ${tokens.token}` });
    for (const key of [publicListKey, publicDetailKey, ownerDetailKey])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('discards cancelled changes without making a request', async () => {
    const user = userEvent.setup();
    const { firstCard, patches } = await setup();
    await user.click(firstCard.getByRole('button', { name: 'Editar publicación' }));
    await user.clear(firstCard.getByLabelText('Descripción de la publicación'));
    await user.type(
      firstCard.getByLabelText('Descripción de la publicación'),
      'Cambio sin guardar',
    );
    await user.click(firstCard.getByRole('button', { name: 'Cancelar' }));
    expect(firstCard.getByText(firstOffering.description)).toBeInTheDocument();
    expect(patches()).toHaveLength(0);
    await user.click(firstCard.getByRole('button', { name: 'Editar publicación' }));
    expect(firstCard.getByLabelText('Descripción de la publicación')).toHaveValue(
      firstOffering.description,
    );
  });

  it.each([400, 403, 404, 500])(
    'preserves the draft and displays a %s API error',
    async (status) => {
      const user = userEvent.setup();
      const { firstCard } = await setup(async () =>
        json({ detail: 'No se pudo actualizar' }, status),
      );
      await user.click(firstCard.getByRole('button', { name: 'Editar publicación' }));
      const input = firstCard.getByLabelText('Descripción de la publicación');
      await user.clear(input);
      await user.type(input, 'Descripción pendiente');
      await user.click(firstCard.getByRole('button', { name: 'Guardar cambios' }));
      expect(await firstCard.findByRole('alert')).toHaveTextContent('No se pudo actualizar');
      expect(input).toHaveValue('Descripción pendiente');
      expect(firstCard.getByText(firstOffering.description)).toBeInTheDocument();
      expect(firstCard.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
    },
  );

  it('rejects blank or overlong descriptions and accepts exactly 2000 characters', async () => {
    const user = userEvent.setup();
    const { firstCard, patches } = await setup();
    await user.click(firstCard.getByRole('button', { name: 'Editar publicación' }));
    const input = firstCard.getByLabelText('Descripción de la publicación');
    fireEvent.change(input, { target: { value: '   ' } });
    await user.click(firstCard.getByRole('button', { name: 'Guardar cambios' }));
    expect(firstCard.getByText('Ingresa una descripción.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'a'.repeat(2001) } });
    await user.click(firstCard.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      firstCard.getByText('La descripción no puede superar los 2000 caracteres.'),
    ).toBeInTheDocument();
    expect(patches()).toHaveLength(0);
    fireEvent.change(input, { target: { value: 'a'.repeat(2000) } });
    expect(firstCard.getByText('2000 / 2000 caracteres')).toBeInTheDocument();
    await user.click(firstCard.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await firstCard.findByText('Descripción actualizada correctamente.'),
    ).toBeInTheDocument();
    expect(JSON.parse(String(patches()[0]?.[1]?.body))).toEqual({ description: 'a'.repeat(2000) });
  });

  it('disables the editor and both actions while the request is pending', async () => {
    const pending = deferred<Response>();
    const user = userEvent.setup();
    const { firstCard, patches } = await setup(() => pending.promise);
    await user.click(firstCard.getByRole('button', { name: 'Editar publicación' }));
    const input = firstCard.getByLabelText('Descripción de la publicación');
    await user.clear(input);
    await user.type(input, 'Descripción actualizada');
    await user.click(firstCard.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(input).toBeDisabled();
    expect(firstCard.getByRole('button', { name: 'Guardando…' })).toBeDisabled();
    expect(firstCard.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    pending.resolve(new Response(null, { status: 204 }));
    expect(
      await firstCard.findByText('Descripción actualizada correctamente.'),
    ).toBeInTheDocument();
  });
});
