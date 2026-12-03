import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  ButtonLink,
  EmptyState,
  Field,
  Loading,
  Notice,
  PageHeading,
  QueryError,
} from './components';

describe('shared interface', () => {
  it('renders form errors, actions and navigation', () => {
    const click = vi.fn();
    render(
      <MemoryRouter>
        <PageHeading
          eyebrow="Cuenta"
          title="Mascotas"
          description="Tus compañeros"
          action={<Button onClick={click}>Agregar</Button>}
        />
        <Field id="name" label="Nombre" error="Obligatorio">
          <input id="name" />
        </Field>
        <ButtonLink to="/mascotas" variant="secondary">
          Ver mascotas
        </ButtonLink>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument();
    expect(screen.getByText('Obligatorio')).toHaveAttribute('id', 'name-error');
    expect(screen.getByRole('link', { name: 'Ver mascotas' })).toHaveAttribute('href', '/mascotas');
  });
  it('communicates loading, success, errors and empty results', () => {
    const retry = vi.fn();
    render(
      <>
        <Loading />
        <Notice type="success">Guardado</Notice>
        <EmptyState title="Sin mascotas" action={<button>Crear</button>}>
          Agrega una mascota
        </EmptyState>
        <QueryError error={new Error('Sin conexión')} retry={retry} />
      </>,
    );
    expect(screen.getByText('Guardado')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión');
    expect(screen.getByRole('heading', { name: 'Sin mascotas' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
