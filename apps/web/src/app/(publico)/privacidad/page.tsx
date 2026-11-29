import Link from "next/link";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";

export default function PrivacidadPage() {
  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-10 devup-vista-enter">
        <section className="grid gap-3 max-w-4xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-400">
            Privacidad y Protección de Datos
          </span>
          <h1 className="text-4xl sm:text-5xl font-semibold text-white">
            Política de <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl">Privacidad.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            DevUP está diseñado bajo el principio de mínima exposición: lo que puede quedarse en tu equipo, se queda en tu equipo.
          </p>
        </section>

        <div className="grid gap-5 lg:grid-cols-2 devup-stagger">
          <article className="devup-bento rounded-2xl p-6 grid gap-2">
            <h2 className="text-lg font-semibold text-white">Qué datos guardamos en la nube</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Únicamente tu correo, nombre/perfil, organizaciones, tableros sincronizados y los archivos que decidas subir explícitamente a S3 (verificados por hash SHA-256 para evitar duplicidad).
            </p>
          </article>
          <article className="devup-bento rounded-2xl p-6 grid gap-2">
            <h2 className="text-lg font-semibold text-white">Qué nunca sale de tu PC sin tu permiso</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Tus archivos `.env`, claves privadas, repositorios locales no vinculados y consultas procesadas en modo local con Atenea (Ollama).
            </p>
          </article>
          <article className="devup-bento rounded-2xl p-6 grid gap-2">
            <h2 className="text-lg font-semibold text-white">Aislamiento y cifrado</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Cada organización está aislada a nivel de base de datos con PostgreSQL RLS. En Desktop, tu sesión se almacena cifrada con el almacén seguro del sistema operativo.
            </p>
          </article>
          <article className="devup-bento rounded-2xl p-6 grid gap-2">
            <h2 className="text-lg font-semibold text-white">Tus derechos</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Puedes exportar tus datos o solicitar la eliminación completa de tu cuenta y archivos S3 en cualquier momento. Revisa también los{" "}
              <Link href="/terminos" className="text-sky-300 underline hover:text-white">
                Términos y Condiciones
              </Link>.
            </p>
          </article>
        </div>
      </main>

      <FooterPublico />
    </div>
  );
}
