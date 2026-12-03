import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { publicOfferingQuery } from '../../shared/api/queries';
import { categoryLabels } from '../../shared/api/schemas';
import { money } from '../../shared/lib/format';
import { ButtonLink, EmptyState, Loading, QueryError } from '../../shared/ui/components';
import { OfferingVisual } from '../owner/offerings/OfferingVisual';
import { PublicHeader } from './LandingPage';
import styles from './LandingPage.module.css';

function Detail({ id }: { id: string }) {
  const query = useQuery(publicOfferingQuery(id));
  if (query.isPending) return <Loading>Cargando el detalle…</Loading>;
  if (query.isError) return <QueryError error={query.error} retry={() => void query.refetch()} />;
  const offering = query.data;
  return (
    <>
      <Link to="/#servicios">← Volver a servicios</Link>
      <h1>{offering.name}</h1>
      <p>{categoryLabels[offering.category]}</p>
      <div className={styles.detailGrid}>
        <article className={styles.detailPanel}>
          <OfferingVisual
            imageUrl={offering.imageUrl}
            product={offering.type === 'PRODUCTO'}
            large
          />
          <h2>Acerca de esta publicación</h2>
          <p>{offering.description}</p>
          <h3>Condiciones y recomendaciones</h3>
          <p>{offering.conditions || 'El proveedor no ha indicado condiciones adicionales.'}</p>
          <h3>Proveedor</h3>
          <p>{offering.providerName}</p>
          {offering.providerPhone && <p>{offering.providerPhone}</p>}
        </article>
        <section className={styles.detailPanel}>
          <h2>Organiza su próximo cuidado</h2>
          <p>{money(offering.price)}</p>
          <p>
            Inicia sesión para seleccionar tu mascota y solicitar este{' '}
            {offering.type === 'PRODUCTO' ? 'producto' : 'servicio'}.
          </p>
          <ButtonLink to={`/login?redirect=${encodeURIComponent(`/servicios/${id}`)}`}>
            Iniciar sesión para solicitar
          </ButtonLink>
        </section>
      </div>
    </>
  );
}

export function PublicOfferingPage() {
  const { id } = useParams();
  return (
    <div className={`prototype ${styles.page}`}>
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className={`${styles.container} ${styles.detail}`}>
        {id && z.uuid().safeParse(id).success ? (
          <Detail id={id} />
        ) : (
          <EmptyState
            title="No encontramos esta publicación"
            action={<ButtonLink to="/">Volver al catálogo</ButtonLink>}
          >
            El enlace no tiene un identificador válido.
          </EmptyState>
        )}
      </main>
    </div>
  );
}
