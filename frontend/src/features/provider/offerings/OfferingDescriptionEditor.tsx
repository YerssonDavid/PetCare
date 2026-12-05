import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '../../auth/useSession';
import { api } from '../../../shared/api/client';
import type { components } from '../../../shared/api/generated';
import type { Offering } from '../../../shared/api/schemas';
import { Button, Field, Notice } from '../../../shared/ui/components';
import { descriptionLimit, offeringDescriptionSchema } from './validation';
import ui from '../../../shared/ui/ui.module.css';

type UpdateOfferingDescriptionRequest = Pick<
  components['schemas']['PublishOfferingRequest'],
  'description'
>;

export function OfferingDescriptionEditor({ offering }: { offering: Offering }) {
  const session = useSession();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState(offering.description);
  const [error, setError] = useState<string>();
  const fieldId = `edit-description-${offering.id}`;
  const mutation = useMutation({
    mutationFn: (body: UpdateOfferingDescriptionRequest) =>
      api(`/services/${encodeURIComponent(offering.id)}`, z.null(), { method: 'PATCH', body }),
    onSuccess: (_response, body) => {
      client.setQueryData<Offering[]>(['provider', session?.id, 'offerings'], (offerings) =>
        offerings?.map((item) =>
          item.id === offering.id ? { ...item, description: body.description } : item,
        ),
      );
      void client.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === 'provider' &&
            queryKey[1] === session?.id &&
            queryKey[2] === 'offerings') ||
          (queryKey[0] === 'public' &&
            (queryKey[1] === 'offerings' ||
              (queryKey[1] === 'offering' && queryKey[2] === offering.id))) ||
          (queryKey[0] === 'owner' && queryKey[2] === 'offerings'),
      });
      setEditing(false);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    const result = offeringDescriptionSchema.safeParse(description);
    if (!result.success) {
      setError(result.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    mutation.mutate({ description: result.data });
  }

  if (!editing)
    return (
      <div className={ui.stack}>
        {mutation.isSuccess && (
          <Notice type="success">Descripción actualizada correctamente.</Notice>
        )}
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setDescription(offering.description);
              setError(undefined);
              mutation.reset();
              setEditing(true);
            }}
          >
            Editar publicación
          </Button>
        </div>
      </div>
    );

  return (
    <form
      className={ui.form}
      onSubmit={submit}
      aria-label={`Editar descripción de ${offering.name}`}
    >
      {mutation.isError && <Notice>{mutation.error.message}</Notice>}
      <Field id={fieldId} label="Descripción de la publicación" error={error}>
        <textarea
          id={fieldId}
          name="description"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            setError(undefined);
          }}
          maxLength={descriptionLimit}
          aria-describedby={`${fieldId}-count${error ? ` ${fieldId}-error` : ''}`}
          aria-invalid={!!error}
          disabled={mutation.isPending}
          required
          autoFocus
        />
        <small id={`${fieldId}-count`} className={ui.muted}>
          {description.length} / {descriptionLimit} caracteres
        </small>
      </Field>
      <div className={ui.row}>
        <Button disabled={mutation.isPending}>
          {mutation.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={mutation.isPending}
          onClick={() => setEditing(false)}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
