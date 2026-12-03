import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { useState } from 'react';
import { useOwnerId } from '../../../app/useOwnerId';
import { api } from '../../../shared/api/client';
import type { components } from '../../../shared/api/generated';
import { ApiError } from '../../../shared/api/http';
import { offeringQuery, ownerKeys, petsQuery, slotsQuery } from '../../../shared/api/queries';
import { categoryLabels, requestSchema } from '../../../shared/api/schemas';
import { isFutureSlot, money, slotDate, time } from '../../../shared/lib/format';
import {
  Button,
  ButtonLink,
  EmptyState,
  Field,
  Loading,
  Notice,
  PageHeading,
  QueryError,
} from '../../../shared/ui/components';
import { Icon } from '../../../shared/ui/Icon';
import { OfferingVisual } from './OfferingVisual';
import { requestFormSchema } from './validation';
import ui from '../../../shared/ui/ui.module.css';
import styles from './Offerings.module.css';

function RequestForm({
  ownerId,
  offeringId,
  product,
  price,
  offeringName,
  providerName,
}: {
  ownerId: string;
  offeringId: string;
  product: boolean;
  price: number;
  offeringName: string;
  providerName: string;
}) {
  const [step, setStep] = useState(0);
  const [date, setDate] = useState('');
  const pets = useQuery(petsQuery(ownerId));
  const slots = useQuery({
    ...slotsQuery(ownerId, offeringId),
    staleTime: 0,
    refetchInterval: 30_000,
  });
  const client = useQueryClient();
  const navigate = useNavigate();
  const schema = requestFormSchema(product);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    trigger,
    control,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { petId: '', slotId: '', ...(product ? { purchaseType: 'RETIRO' } : {}) },
  });
  const [petId, slotId, purchaseType] = useWatch({
    control,
    name: ['petId', 'slotId', 'purchaseType'],
  });
  const mutation = useMutation({
    mutationFn: (body: components['schemas']['CreateServiceRequestRequest']) =>
      api('/service-requests', requestSchema, { method: 'POST', body }),
    onSuccess: (response) => {
      void client.invalidateQueries({ queryKey: ownerKeys.requests(ownerId) });
      void client.invalidateQueries({ queryKey: ownerKeys.offerings(ownerId) });
      navigate(`/solicitudes?creada=${encodeURIComponent(response.id)}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setStep(1);
        setValue('slotId', '');
        void slots.refetch();
        void client.invalidateQueries({ queryKey: ownerKeys.offerings(ownerId) });
        void client.invalidateQueries({ queryKey: ownerKeys.requests(ownerId) });
      }
    },
  });
  if (pets.isPending || slots.isPending)
    return <Loading>Consultando mascotas y disponibilidad…</Loading>;
  if (pets.isError) return <QueryError error={pets.error} retry={() => void pets.refetch()} />;
  if (slots.isError) return <QueryError error={slots.error} retry={() => void slots.refetch()} />;
  if (!pets.data.length)
    return (
      <EmptyState
        title="Primero, tu compañero"
        action={<ButtonLink to="/mascotas?nueva=1">Registrar mascota</ButtonLink>}
      >
        Necesitas registrar una mascota para crear una solicitud.
      </EmptyState>
    );
  const available = slots.data.filter((slot) => isFutureSlot(slot.date, slot.startTime));
  if (!available.length)
    return (
      <EmptyState
        title="Aún no hay franjas disponibles"
        action={
          <Button variant="secondary" onClick={() => void slots.refetch()}>
            Consultar de nuevo
          </Button>
        }
      >
        Vuelve más adelante para encontrar un horario para tu mascota.
      </EmptyState>
    );
  const selectedPet = pets.data.find((pet) => pet.id === petId);
  const selectedSlot = available.find((slot) => slot.id === slotId);
  const dates = [...new Set(available.map((slot) => slot.date))].sort();
  const selectedDate = date || dates[0];
  return (
    <form
      className={ui.form}
      noValidate
      onSubmit={(event) => {
        if (step !== 2) {
          event.preventDefault();
          return;
        }
        void handleSubmit((values) => {
          if (
            !available.some(
              (slot) => slot.id === values.slotId && isFutureSlot(slot.date, slot.startTime),
            )
          ) {
            setError('slotId', { message: 'Esa franja ya no está disponible. Selecciona otra.' });
            void slots.refetch();
            return;
          }
          const body: components['schemas']['CreateServiceRequestRequest'] = {
            petId: values.petId,
            slotId: values.slotId,
            ...(product && values.purchaseType ? { purchaseType: values.purchaseType } : {}),
          };
          mutation.mutate(body);
        })(event);
      }}
    >
      <ol className={styles.steps} aria-label="Pasos de la solicitud">
        {['Mascota', 'Fecha y hora', 'Resumen'].map((label, index) => (
          <li key={label} aria-current={step === index ? 'step' : undefined}>
            <span>{index < step ? '✓' : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {mutation.isError && <Notice>{mutation.error.message}</Notice>}
      {step === 0 && (
        <>
          <fieldset aria-describedby={errors.petId ? 'request-pet-error' : undefined}>
            <legend>¿A quién vamos a cuidar?</legend>
            <p className={ui.muted}>Selecciona una mascota para este cuidado.</p>
            <div className={styles.petChoices}>
              {pets.data.map((pet) => (
                <label key={pet.id} className={styles.petChoice}>
                  <input type="radio" value={pet.id} {...register('petId')} />
                  <span>
                    <Icon name="paw" size={30} />
                    <strong>{pet.name}</strong>
                    <small>
                      {pet.age} {pet.age === 1 ? 'año' : 'años'}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            {errors.petId && (
              <p id="request-pet-error" className={ui.fieldError}>
                {errors.petId.message}
              </p>
            )}
          </fieldset>
          <Link to="/mascotas?nueva=1">Agregar otra mascota</Link>
          {product && (
            <Field
              id="request-purchase"
              label="¿Cómo quieres recibirlo?"
              error={errors.purchaseType?.message}
            >
              <select id="request-purchase" {...register('purchaseType')}>
                <option value="RETIRO">Retiro con el proveedor</option>
                <option value="ENTREGA">Entrega</option>
              </select>
            </Field>
          )}
          <Button
            type="button"
            onClick={() =>
              void trigger(product ? ['petId', 'purchaseType'] : ['petId']).then((valid) => {
                if (valid) setStep(1);
              })
            }
          >
            Continuar
          </Button>
        </>
      )}
      {step === 1 && (
        <>
          <Field id="request-date" label="Elige una fecha">
            <input
              id="request-date"
              type="date"
              value={selectedDate}
              min={dates[0]}
              max={dates[dates.length - 1]}
              onChange={(event) => {
                setDate(event.target.value);
                setValue('slotId', '');
              }}
            />
          </Field>
          {!available.some((slot) => slot.date === selectedDate) && (
            <p className={ui.muted}>
              No hay horarios disponibles para esta fecha. Selecciona otra.
            </p>
          )}
          <fieldset aria-describedby={errors.slotId ? 'request-slot-error' : 'slot-timezone'}>
            <legend>{product ? 'Horario de retiro o entrega' : 'Elige una franja'}</legend>
            <p id="slot-timezone" className={ui.muted}>
              Todos los horarios corresponden a Bogotá.
            </p>
            <div className={styles.slots}>
              {available
                .filter((slot) => slot.date === selectedDate)
                .map((slot) => (
                  <label key={slot.id} className={styles.slot}>
                    <input
                      type="radio"
                      value={slot.id}
                      aria-invalid={!!errors.slotId}
                      {...register('slotId')}
                    />
                    <span>
                      <strong>{slotDate(slot.date)}</strong>
                      <small>
                        {time(slot.startTime)}–{time(slot.endTime)}
                      </small>
                    </span>
                  </label>
                ))}
            </div>
            {errors.slotId && (
              <p id="request-slot-error" className={ui.fieldError}>
                {errors.slotId.message}
              </p>
            )}
          </fieldset>
          <Button
            type="button"
            onClick={() =>
              void trigger('slotId').then((valid) => {
                if (valid) setStep(2);
              })
            }
          >
            Continuar
          </Button>
          <Button type="button" variant="secondary" onClick={() => setStep(0)}>
            Volver al paso anterior
          </Button>
        </>
      )}
      {step === 2 && (
        <>
          <div className={styles.summary}>
            <h3>Revisa tu solicitud</h3>
            <p>
              Mascota: <strong>{selectedPet?.name}</strong>
            </p>
            <p>
              Servicio o producto: <strong>{offeringName}</strong>
            </p>
            <p>
              Proveedor: <strong>{providerName}</strong>
            </p>
            <p>
              Fecha: <strong>{selectedSlot && slotDate(selectedSlot.date)}</strong>
            </p>
            <p>
              Hora:{' '}
              <strong>
                {selectedSlot && `${time(selectedSlot.startTime)}–${time(selectedSlot.endTime)}`}
              </strong>
            </p>
            {product && (
              <p>
                Entrega: <strong>{purchaseType === 'ENTREGA' ? 'Entrega' : 'Retiro'}</strong>
              </p>
            )}
            <div className={ui.spread}>
              <span>Total</span>
              <strong className={ui.price}>{money(price)}</strong>
            </div>
            <p>La solicitud quedará pendiente de respuesta del proveedor.</p>
          </div>
          <Button full disabled={mutation.isPending}>
            {mutation.isPending
              ? 'Enviando solicitud…'
              : product
                ? 'Solicitar producto'
                : 'Solicitar servicio'}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setStep(1)}>
            Volver al paso anterior
          </Button>
        </>
      )}
    </form>
  );
}

function OfferingDetail({ id }: { id: string }) {
  const ownerId = useOwnerId();
  const query = useQuery(offeringQuery(ownerId, id));
  if (query.isPending) return <Loading>Cargando el detalle…</Loading>;
  if (query.isError) return <QueryError error={query.error} retry={() => void query.refetch()} />;
  const offering = query.data;
  const product = offering.type === 'PRODUCTO';
  const telephone = offering.providerPhone?.replace(/[^+\d]/g, '');
  return (
    <>
      <Link className={ui.back} to="/servicios">
        <Icon name="back" size={17} />
        Volver al catálogo
      </Link>
      <PageHeading
        eyebrow={categoryLabels[offering.category]}
        title={offering.name}
        description={
          product
            ? 'Un producto pensado para su bienestar.'
            : 'Un cuidado especial, en buenas manos.'
        }
      />
      <div className={styles.detailGrid}>
        <article className={ui.card}>
          <OfferingVisual imageUrl={offering.imageUrl} product={product} large />
          <h2>Acerca de {product ? 'este producto' : 'este servicio'}</h2>
          <p className={styles.description}>{offering.description}</p>
          <hr className={ui.divider} />
          <h3>Condiciones y recomendaciones</h3>
          <p className={styles.description}>
            {offering.conditions || 'El proveedor no ha indicado condiciones adicionales.'}
          </p>
          <div className={styles.provider}>
            <span className={ui.eyebrow}>TU PROVEEDOR</span>
            <strong>{offering.providerName}</strong>
            {telephone && (
              <p>
                <a href={`tel:${telephone}`}>
                  <Icon name="phone" size={16} />
                  {offering.providerPhone}
                </a>
              </p>
            )}
          </div>
        </article>
        <section className={ui.card} aria-labelledby="request-heading">
          <div className={ui.spread}>
            <h2 id="request-heading">Organiza su próximo cuidado</h2>
            <span className={ui.badge}>{product ? 'Producto' : 'Servicio'}</span>
          </div>
          <p className={ui.muted}>Selecciona tu mascota y el horario que mejor les funcione.</p>
          <RequestForm
            key={id}
            ownerId={ownerId}
            offeringId={id}
            product={product}
            price={offering.price}
            offeringName={offering.name}
            providerName={offering.providerName}
          />
        </section>
      </div>
    </>
  );
}

export function OfferingPage() {
  const { id } = useParams();
  if (!id || !z.uuid().safeParse(id).success)
    return (
      <EmptyState
        title="No encontramos esta publicación"
        action={<ButtonLink to="/servicios">Volver al catálogo</ButtonLink>}
      >
        El enlace no tiene un identificador válido.
      </EmptyState>
    );
  return <OfferingDetail id={id} />;
}
