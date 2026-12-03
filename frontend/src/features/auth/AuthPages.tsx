import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { ThemeToggle } from '../../app/ThemeToggle';
import { Icon } from '../../shared/ui/Icon';
import { Brand } from '../../shared/ui/Brand';
import { Button, Field, Notice } from '../../shared/ui/components';
import { api } from '../../shared/api/client';
import { registerResponseSchema } from '../../shared/api/schemas';
import type { components } from '../../shared/api/generated';
import { authSession } from './session';
import { useSession } from './useSession';
import { loginSchema, registerSchema } from './validation';
import ui from '../../shared/ui/ui.module.css';
import styles from './AuthPages.module.css';

function postLoginPath(search: string, role: 'USER' | 'PROVIDER' = 'USER') {
  const redirect = new URLSearchParams(search).get('redirect');
  if (role === 'PROVIDER') {
    return redirect && /^\/proveedor(?:[/?#]|$)/.test(redirect) && !redirect.includes('\\')
      ? redirect
      : '/proveedor';
  }
  return redirect &&
    /^\/(inicio|mascotas|servicios|solicitudes)(?:[/?#]|$)/.test(redirect) &&
    !redirect.includes('\\')
    ? redirect
    : '/inicio';
}

export function AuthLayout() {
  const session = useSession();
  const location = useLocation();
  if (session) return <Navigate to={postLoginPath(location.search, session.role)} replace />;
  return (
    <main id="main-content" tabIndex={-1} className={`prototype ${styles.layout}`}>
      <section className={styles.brandPanel}>
        <div>
          <Link to="/" className={styles.brandLink} aria-label="PetCare, página principal">
            <Brand />
          </Link>
          <span className={styles.brandEyebrow}>EL CUIDADO EMPIEZA AQUÍ</span>
          <h1>
            {location.pathname === '/login'
              ? 'Qué bueno tenerte de vuelta.'
              : 'Su bienestar, en buenas manos.'}
          </h1>
          <p>
            Encuentra y gestiona servicios de cuidado para tus mascotas con información clara y
            confirmaciones organizadas.
          </p>
        </div>
        <span className={styles.academicProject}>
          Contigo en cada etapa · Veterinaria · Peluquería · Paseo · Cuidado temporal
        </span>
      </section>
      <section
        className={`${styles.formPanel} ${location.pathname.startsWith('/registro') ? styles.registrationPanel : styles.loginPanel}`}
      >
        <div className={styles.themeRow}>
          <Link to="/" className={styles.homeLink}>
            <Icon name="back" size={16} />
            Volver a PetCare
          </Link>
          <ThemeToggle />
        </div>
        <div className={styles.formContent}>
          {location.pathname === '/login' && (
            <nav className={styles.tabs} aria-label="Acceso a PetCare">
              <NavLink to={`/login${location.search}`}>Iniciar sesión</NavLink>
              <NavLink to={`/registro${location.search}`}>Crear cuenta</NavLink>
            </nav>
          )}
          <Outlet />
        </div>
      </section>
    </main>
  );
}

export function LoginPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  return (
    <>
      <h1>
        <span className={styles.loginMobile}>Bienvenido nuevamente</span>
        <span className={styles.loginDesktop}>Iniciar sesión</span>
      </h1>
      <p className={styles.intro}>
        <span className={styles.loginMobile}>
          Ingresa con el correo y la contraseña de tu cuenta.
        </span>
        <span className={styles.loginDesktop}>Entra para cuidar de quien más quieres.</span>
      </p>
      <form
        className={ui.form}
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setError('');
          queryClient.clear();
          try {
            await authSession.login(values);
            navigate(postLoginPath(location.search, authSession.getSnapshot()?.role), {
              replace: true,
            });
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'No pudimos iniciar sesión.');
          }
        })}
      >
        {params.get('registro') === 'completo' && (
          <Notice type="success">
            Tu cuenta está lista. Inicia sesión para registrar tu primera mascota.
          </Notice>
        )}
        {params.get('registro') === 'proveedor' && (
          <Notice type="success">
            Tu cuenta de proveedor está lista. Inicia sesión para continuar.
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        <Field id="login-email" label="Correo electrónico" error={errors.email?.message}>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            placeholder="correo@ejemplo.com"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            {...register('email')}
          />
        </Field>
        <Field id="login-password" label="Contraseña" error={errors.password?.message}>
          <div className={styles.passwordWrap}>
            <input
              id="login-password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              className={styles.passwordToggle}
              aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
            >
              <span className={styles.loginMobile}>{visible ? 'Ocultar' : 'Mostrar'}</span>
              <span className={styles.loginDesktop}>
                <Icon name="eye" size={18} />
              </span>
            </button>
          </div>
        </Field>
        <div className={styles.loginDesktop}>
          <button type="button" className={styles.disabledLink} disabled>
            ¿Olvidaste tu contraseña?
          </button>
        </div>
        <Button full disabled={isSubmitting}>
          {isSubmitting ? 'Iniciando sesión…' : 'Iniciar sesión'}
        </Button>
      </form>
      <p className={`${styles.footnote} ${styles.loginMobile}`}>
        <button type="button" className={styles.disabledLink} disabled>
          ¿Olvidaste tu contraseña?
        </button>
      </p>
      <p className={styles.footnote}>
        <span className={styles.loginMobile}>
          ¿Es tu primera visita?{' '}
          <Link to={`/registro${location.search}`}>Crea tu cuenta de propietario</Link>
        </span>
        <span className={styles.loginDesktop}>
          ¿No tienes cuenta? <Link to={`/registro${location.search}`}>Regístrate</Link>
        </span>
      </p>
    </>
  );
}

export function RegisterPage() {
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });
  return (
    <>
      <h1>Crear tu cuenta</h1>
      <p className={styles.registerIntro}>Elige cómo quieres formar parte de PetCare.</p>
      <nav className={styles.roles} aria-label="Tipo de cuenta">
        <Link to="/registro" aria-current="page">
          Propietario<small>Busco servicios</small>
        </Link>
        <Link to="/registro/proveedor">
          Proveedor<small>Ofrezco servicios</small>
        </Link>
      </nav>
      <form
        className={`${ui.form} ${styles.registerForm}`}
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setError('');
          const body: components['schemas']['RegisterOwnerRequest'] = values;
          try {
            await api('/registry/owner', registerResponseSchema, {
              method: 'POST',
              body,
              public: true,
            });
            const params = new URLSearchParams(location.search);
            params.set('registro', 'completo');
            navigate(`/login?${params.toString()}`, { replace: true });
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'No pudimos crear tu cuenta.');
          }
        })}
      >
        {error && <Notice>{error}</Notice>}
        <Field id="register-name" label="Nombre completo" error={errors.name?.message}>
          <input
            id="register-name"
            autoComplete="name"
            placeholder="¿Cómo te llamas?"
            maxLength={100}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'register-name-error' : undefined}
            {...register('name')}
          />
        </Field>
        <Field id="register-email" label="Correo electrónico" error={errors.email?.message}>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="correo@ejemplo.com"
            maxLength={150}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
            {...register('email')}
          />
        </Field>
        <Field id="register-phone" label="Teléfono" error={errors.phone?.message}>
          <input
            id="register-phone"
            type="tel"
            autoComplete="tel"
            placeholder="Ej. 300 123 4567"
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'register-phone-error' : undefined}
            {...register('phone')}
          />
        </Field>
        <Field id="register-password" label="Contraseña" error={errors.password?.message}>
          <div className={styles.passwordWrap}>
            <input
              id="register-password"
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              maxLength={72}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              className={styles.passwordToggle}
              aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
            >
              <Icon name="eye" size={18} />
            </button>
          </div>
        </Field>
        <Button full className={styles.registerButton} disabled={isSubmitting}>
          {isSubmitting ? 'Creando tu cuenta…' : 'Registrarse'}
        </Button>
      </form>
      <p className={styles.footnote}>
        ¿Ya tienes cuenta? <Link to={`/login${location.search}`}>Inicia sesión</Link>
      </p>
    </>
  );
}
