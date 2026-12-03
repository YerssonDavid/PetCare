import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ThemeToggle } from '../../app/ThemeToggle';
import { publicOfferingsQuery } from '../../shared/api/queries';
import { categories, categoryLabels } from '../../shared/api/schemas';
import { money } from '../../shared/lib/format';
import { Brand } from '../../shared/ui/Brand';
import { Button, ButtonLink, EmptyState, Loading, QueryError } from '../../shared/ui/components';
import { Icon } from '../../shared/ui/Icon';
import { useSession } from '../auth/useSession';
import { OfferingVisual } from '../owner/offerings/OfferingVisual';
import styles from './LandingPage.module.css';

const descriptions = {
  VETERINARIA: 'Consultas y vacunas para acompañar sus primeros cuidados.',
  PELUQUERIA: 'Baño y corte para mantener su higiene y comodidad.',
  PASEO: 'Actividad y compañía para crear una rutina saludable.',
  CUIDADO_TEMPORAL: 'Compañía y atención cuando no puedas estar en casa.',
};

export function PublicHeader() {
  const session = useSession();
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link to="/" aria-label="PetCare, página principal">
          <Brand />
        </Link>
        <nav className={styles.navigation} aria-label="Navegación pública">
          <Link to="/">Servicios</Link>
          <Link to="/solicitudes">Mis citas</Link>
        </nav>
        <div className={styles.headerActions}>
          <ThemeToggle />
          {session ? (
            <Link to={session.role === 'PROVIDER' ? '/proveedor' : '/inicio'}>Mi espacio</Link>
          ) : (
            <>
              <Link to="/login">Iniciar sesión</Link>
              <Link to="/registro">Registrarse</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function LandingPage() {
  const [params, setParams] = useSearchParams();
  const category = params.get('categoria') || '';
  const search = params.get('q') || '';
  const query = useQuery(publicOfferingsQuery());
  const offerings = query.data?.filter(
    (item) =>
      (!category || item.category === category) &&
      `${item.name} ${item.description}`
        .toLocaleLowerCase('es')
        .includes(search.trim().toLocaleLowerCase('es')),
  );
  return (
    <div className={`prototype ${styles.page}`}>
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className={styles.hero}>
          <div className={styles.container}>
            <h1>Su bienestar, en buenas manos.</h1>
            <p>
              ¿Tu primera mascota? Encuentra el servicio que necesita y empieza a cuidarla con
              confianza.
            </p>
            <form
              className={styles.searchForm}
              onSubmit={(event) => {
                event.preventDefault();
                const value =
                  new FormData(event.currentTarget).get('search')?.toString().trim() || '';
                setParams(value ? { q: value } : {});
              }}
            >
              <label htmlFor="landing-search">¿Qué cuidado necesitas?</label>
              <div>
                <input
                  key={search}
                  id="landing-search"
                  name="search"
                  defaultValue={search}
                  placeholder="Servicio o producto"
                  type="search"
                />
                <Button>Buscar servicios</Button>
              </div>
            </form>
          </div>
        </section>
        <div className={styles.container}>
          <section className={styles.section} aria-labelledby="categories-title">
            <h2 id="categories-title">Un cuidado para cada necesidad</h2>
            <div className={styles.categories}>
              {categories.map((item) => (
                <Link
                  key={item}
                  to={`/?categoria=${item}#servicios`}
                  className={styles.category}
                  aria-current={category === item ? 'true' : undefined}
                >
                  <Icon name="heart" size={20} />
                  <h3>{categoryLabels[item]}</h3>
                  <p>{descriptions[item]}</p>
                </Link>
              ))}
            </div>
          </section>
          <section id="servicios" className={styles.section} aria-labelledby="services-title">
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="services-title">Servicios destacados</h2>
                <p>Conoce a quienes pueden acompañarte en su cuidado.</p>
              </div>
              {(category || search) && <Link to="/#servicios">Ver todos</Link>}
            </div>
            {query.isPending ? (
              <Loading>Buscando cuidados para tu mascota…</Loading>
            ) : query.isError ? (
              <QueryError error={query.error} retry={() => void query.refetch()} />
            ) : !offerings?.length ? (
              <EmptyState title="No encontramos servicios">
                Prueba otra búsqueda o vuelve a consultar más adelante.
              </EmptyState>
            ) : (
              <div className={styles.cards}>
                {offerings.map((offering) => (
                  <article key={offering.id} className={styles.card}>
                    <OfferingVisual
                      imageUrl={offering.imageUrl}
                      product={offering.type === 'PRODUCTO'}
                    />
                    <h3>{offering.name}</h3>
                    <p>{offering.description}</p>
                    <strong>{money(offering.price)}</strong>
                    <ButtonLink to={`/servicios/${offering.id}`} variant="secondary">
                      Ver detalles
                    </ButtonLink>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <div>
            <Brand />
            <p>Su bienestar, en buenas manos. Encuentra el cuidado que tu mascota necesita.</p>
            <small>© {new Date().getFullYear()} PetCare</small>
          </div>
          <div>
            <strong>Servicios</strong>
            {categories.map((item) => (
              <Link key={item} to={`/?categoria=${item}#servicios`}>
                {categoryLabels[item]}
              </Link>
            ))}
          </div>
          <div>
            <strong>PetCare</strong>
            <Link to="/registro/proveedor">Soy proveedor</Link>
            <Link to="/registro">Crear cuenta</Link>
          </div>
          <div>
            <strong>Contacto</strong>
            <a href="https://github.com/YerssonDavid/PetCare">Proyecto PetCare</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
