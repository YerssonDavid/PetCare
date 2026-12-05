import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authSession } from '../features/auth/session';
import { tokenPair } from '../test/tokens';
import { App } from './App';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

describe('application journeys', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
    vi.stubGlobal('scrollTo', vi.fn());
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(callback, 0),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    authSession.clear();
    localStorage.clear();
  });

  it('opens the public catalog and navigates to registration', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json([]));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/');
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Su bienestar, en buenas manos.' }),
    ).toBeInTheDocument();
    await screen.findByText('No encontramos servicios');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/services',
      expect.not.objectContaining({
        headers: expect.objectContaining({ Authorization: expect.anything() }),
      }),
    );
    fireEvent.click(screen.getByRole('link', { name: 'Registrarse' }));
    expect(await screen.findByRole('heading', { name: 'Crear tu cuenta' })).toBeInTheDocument();
  });

  it('validates owner registration and redirects after successful creation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ id: '11111111-1111-4111-8111-111111111111' }, 201));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/registro');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByText('Ingresa tu nombre.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '3001234567' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByText(/Tu cuenta está lista/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/registry/owner',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('preserves login input when authentication fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ detail: 'Credenciales incorrectas' }, 401)),
    );
    window.history.replaceState({}, '', '/login');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'incorrecta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas');
    expect(screen.getByLabelText('Correo electrónico')).toHaveValue('ana@example.com');
  });

  it('reports a provider registration error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ detail: 'Correo ya registrado' }, 409)),
    );
    window.history.replaceState({}, '', '/registro/proveedor');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Nombre comercial'), { target: { value: 'Clínica' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'vet@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '3001234567' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: 'Bogotá' } });
    fireEvent.change(screen.getByLabelText('Años de experiencia'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo ya registrado');
  });

  it('shows a useful not-found page for unknown routes', () => {
    window.history.replaceState({}, '', '/no-existe');
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Esta página no está disponible' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a PetCare' })).toHaveAttribute('href', '/');
  });

  it('authenticates an owner, shows empty dashboard states and navigates to pets', async () => {
    let petCreated = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/login')) return json(tokenPair());
        if (url.endsWith('/registry/pet')) {
          petCreated = true;
          return json({ id: '22222222-2222-4222-8222-222222222222' }, 201);
        }
        if (url.endsWith('/pets'))
          return json(
            petCreated
              ? [
                  {
                    id: '22222222-2222-4222-8222-222222222222',
                    name: 'Luna',
                    typePet: 'PERRO',
                    age: 3,
                  },
                ]
              : [],
          );
        if (url.endsWith('/service-requests/mine')) return json([]);
        return json({}, 404);
      }),
    );
    window.history.replaceState({}, '', '/login');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(
      await screen.findByRole('heading', { name: /Su bienestar comienza/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Tu familia empieza aquí')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Mis mascotas' }));
    expect(await screen.findByRole('heading', { name: 'Mis mascotas' })).toBeInTheDocument();
    expect(await screen.findByText('Presenta a tu primer compañero')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar mascota' }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Luna' } });
    fireEvent.change(screen.getByLabelText('Edad en años'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar mascota' }));
    expect(await screen.findByRole('heading', { name: 'Luna' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => expect(authSession.getSnapshot()).toBeNull());
  });

  it('lets an owner request a service through pet, time and summary steps', async () => {
    const petId = '22222222-2222-4222-8222-222222222222';
    const offeringId = '33333333-3333-4333-8333-333333333333';
    const slotId = '44444444-4444-4444-8444-444444444444';
    const offering = {
      id: offeringId,
      providerId: '66666666-6666-4666-8666-666666666666',
      name: 'Consulta',
      description: 'Consulta general',
      price: 25000,
      category: 'VETERINARIA',
      type: 'SERVICIO',
    };
    const slot = { id: slotId, date: '2099-12-20', startTime: '10:00:00', endTime: '11:00:00' };
    const request = {
      id: '55555555-5555-4555-8555-555555555555',
      petName: 'Luna',
      offeringName: 'Consulta',
      offeringType: 'SERVICIO',
      providerName: 'Clínica',
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      price: 25000,
      status: 'PENDIENTE',
      requestedAt: '2026-11-19T10:00:00-05:00',
    };
    const fetchMock = vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith('/auth/login')) return json(tokenPair());
      if (url.endsWith('/pets'))
        return json([{ id: petId, name: 'Luna', typePet: 'GATO', age: 3 }]);
      if (url.endsWith('/slots/free')) return json([slot]);
      if (url.endsWith(`/services/${offeringId}`))
        return json({ ...offering, providerName: 'Clínica', freeSlots: [slot] });
      if (url.endsWith('/service-requests') && options.method === 'POST') return json(request, 201);
      if (url.endsWith('/service-requests/mine')) return json([request]);
      if (url.endsWith('/history'))
        return json({
          requestId: request.id,
          offeringName: 'Consulta',
          offeringDescription: 'Consulta general',
          offeringType: 'SERVICIO',
          pet: { id: petId, name: 'Luna', typePet: 'GATO', age: 3 },
          entries: [{ status: 'PENDIENTE', changedAt: request.requestedAt }],
        });
      return json({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', `/servicios/${offeringId}`);
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Iniciar sesión para solicitar' }));
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Luna/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(await screen.findByRole('radio', { name: /10:00/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Revisa tu solicitud')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar servicio' }));
    expect(await screen.findByText(/Solicitud creada/)).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(
      ([url, options]) => url.endsWith('/service-requests') && options.method === 'POST',
    );
    expect(JSON.parse(String(call?.[1].body))).toEqual({ petId, slotId });
    fireEvent.click(await screen.findByRole('link', { name: /Ver historial/ }));
    expect(
      await screen.findByRole('heading', { name: 'Historial de solicitud' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Actualizaciones')).toBeInTheDocument();
  });

  it('filters the owner catalog and shows an empty result', async () => {
    const offering = {
      id: '33333333-3333-4333-8333-333333333333',
      providerId: '66666666-6666-4666-8666-666666666666',
      name: 'Consulta',
      description: 'Consulta general',
      price: 25000,
      category: 'VETERINARIA',
      type: 'SERVICIO',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/login')) return json(tokenPair());
        if (url.includes('/services')) return json([offering]);
        return json([]);
      }),
    );
    window.history.replaceState({}, '', '/login?redirect=%2Fservicios');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Consulta' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'peluquería' } });
    expect(screen.getByText('No encontramos coincidencias')).toBeInTheDocument();
  });

  it('shows populated dashboard and filters requests by status', async () => {
    const request = {
      id: '55555555-5555-4555-8555-555555555555',
      petName: 'Luna',
      offeringName: 'Consulta',
      offeringType: 'PRODUCTO',
      providerName: 'Clínica',
      date: '2099-12-20',
      startTime: '10:00:00',
      endTime: '11:00:00',
      price: 25000,
      status: 'RECHAZADO',
      purchaseType: 'ENTREGA',
      rejectionReason: 'Sin disponibilidad',
      requestedAt: '2026-11-19T10:00:00-05:00',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/login')) return json(tokenPair());
        if (url.endsWith('/pets'))
          return json([
            { id: '22222222-2222-4222-8222-222222222222', name: 'Luna', typePet: 'GATO', age: 3 },
          ]);
        if (url.endsWith('/service-requests/mine')) return json([request]);
        return json([], 200);
      }),
    );
    window.history.replaceState({}, '', '/login');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Luna' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Mis solicitudes' }));
    expect(await screen.findByText(/Motivo de rechazo/)).toHaveTextContent('Sin disponibilidad');
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'ACEPTADO' } });
    expect(screen.getByText('Sin solicitudes en este estado')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: '' } });
    expect(screen.getByText('Entrega')).toBeInTheDocument();
  });

  it('registers a provider with the required information', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ id: '11111111-1111-4111-8111-111111111111' }, 201));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/registro/proveedor');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Nombre comercial'), { target: { value: 'Clínica' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'vet@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '3001234567' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: 'Bogotá' } });
    fireEvent.change(screen.getByLabelText('Años de experiencia'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByText(/cuenta de proveedor está lista/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/registry/provider',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('lets a provider publish a service and respond to a request', async () => {
    const providerId = '11111111-1111-4111-8111-111111111111';
    const offeringId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const pet = {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Luna',
      typePet: 'PERRO',
      age: 3,
    };
    const offering = {
      id: offeringId,
      providerId,
      name: 'Consulta',
      description: 'Consulta general',
      price: 10000,
      category: 'VETERINARIA',
      type: 'SERVICIO',
    };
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
    let published = false;
    let accepted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, options: RequestInit) => {
        if (url.endsWith('/auth/login')) return json(tokenPair({ role: 'PROVIDER' }));
        if (url.endsWith('/services') && options.method === 'POST') {
          expect(JSON.parse(String(options.body))).toMatchObject({
            description: 'a'.repeat(2000),
            price: 10000.5,
          });
          published = true;
          return json({ id: offeringId }, 201);
        }
        if (url.endsWith('/services')) return json(published ? [offering] : []);
        if (url.endsWith('/slots') && options.method === 'POST')
          return json({ id: offeringId }, 201);
        if (url.endsWith('/service-requests/received'))
          return json([{ ...received, status: accepted ? 'ACEPTADO' : 'PENDIENTE' }]);
        if (url.endsWith('/history'))
          return json({
            requestId,
            offeringName: 'Consulta',
            offeringDescription: 'Consulta general',
            offeringType: 'SERVICIO',
            pet,
            entries: [{ status: 'PENDIENTE', changedAt: received.requestedAt }],
          });
        if (url.endsWith('/accept')) {
          accepted = true;
          return json({
            id: requestId,
            petName: 'Luna',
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
        return json({}, 404);
      }),
    );
    window.history.replaceState({}, '', '/login');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'vet@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Mis publicaciones y horarios' }));
    fireEvent.change(screen.getByLabelText('Nombre', { exact: true }), {
      target: { value: 'Consulta' },
    });
    fireEvent.change(screen.getByLabelText('Descripción', { exact: true }), {
      target: { value: 'a'.repeat(2000) },
    });
    expect(screen.getByText('2000 / 2000 caracteres')).toBeInTheDocument();
    const priceInput = screen.getByLabelText('Precio (COP)');
    fireEvent.change(priceInput, { target: { value: '$10.000,50' } });
    fireEvent.blur(priceInput);
    expect(priceInput).toHaveDisplayValue(/^\$\s*10\.000,50$/);
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Publicación creada correctamente.')).toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText('Fecha', { exact: true }), {
      target: { value: '2099-12-20' },
    });
    fireEvent.change(screen.getByLabelText('Hora de inicio'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Hora de finalización'), { target: { value: '11:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear franja' }));
    expect(await screen.findByText('Franja creada correctamente.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Solicitudes recibidas' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Ver historial' }));
    expect(
      await screen.findByRole('heading', { name: 'Historial de solicitud' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Volver a solicitudes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    expect(screen.getByRole('dialog', { name: '¿Rechazar esta solicitud?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    expect(await screen.findByText('Estado: Aceptada')).toBeInTheDocument();
  });
});
