import Link from "next/link";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";

export default function TerminosPage() {
  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-10 devup-vista-enter">
        <section className="grid gap-3 max-w-4xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
            Marco Legal · Última actualización: Noviembre 2026
          </span>
          <h1 className="text-4xl sm:text-5xl font-semibold text-white">
            Términos y <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl">Condiciones.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Estos términos regulan el uso de <strong className="text-white">DevUP Web</strong> (`devup.hytrex.co`) y <strong className="text-white">DevUp Desktop</strong> (Windows y macOS). Están escritos en lenguaje claro, sin letra pequeña oculta.
          </p>
        </section>

        <div className="grid gap-5 lg:grid-cols-2 devup-stagger">
          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">1. Modelo Local-First y Servicios en Nube</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              La capa <strong className="text-white">Local Gratis (\$0/mes)</strong> se ejecuta directamente en tu computador (repositorios, Cerebro Markdown, DevDrawer local, Guardrails y Atenea/Ollama). Los planes de pago (<strong className="text-white">DevUP Cloud desde \$3.99/mes</strong>, <strong className="text-white">Equipo</strong> y <strong className="text-white">Empresa</strong>) habilitan sincronización en nube, almacenamiento S3 deduplicado por SHA-256, espacios compartidos en DevVerse y cómputo asistido en nuestros servidores.
            </p>
          </article>

          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">2. Propiedad Intelectual de tu Código y Datos</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Conservas el <strong className="text-white">100% de la propiedad</strong> sobre tu código fuente, diagramas de DevDrawer, notas PKM, archivos subidos a S3 y datasets de Fine-tuning. DevUP nunca entrena modelos propios ni de terceros con tu código ni con tus documentos privados.
            </p>
          </article>

          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">3. Agentes IA, Suscripciones Externas y Guardrails</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              DevUP orquesta tus propias suscripciones y herramientas (Claude, Gemini, Codex, Ollama, MCP). Aunque incluimos <strong className="text-white">Guardrails</strong> para prevenir fugas de secretos y comandos destructivos, tú eres responsable final de revisar y aprobar cambios antes de desplegar en producción.
            </p>
          </article>

          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">4. Facturación, Límites y Cancelación</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Los planes nube se renuevan mensualmente y puedes cancelar en cualquier momento sin penalización. Al cancelar, mantienes acceso completo a tu entorno <strong className="text-white">Local Gratis</strong> y dispones de 30 días para exportar tus archivos almacenados en S3 y respaldos.
            </p>
          </article>

          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">5. Uso Aceptable y Control Comercial</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Si utilizas el módulo de <strong className="text-white">Ventas y Control de Clientes</strong> para gestionar mensualidades o habilitar/inhabilitar plataformas de tus propios clientes, eres responsable de los acuerdos comerciales y notificaciones legales que mantengas con ellos.
            </p>
          </article>

          <article className="devup-bento rounded-2xl p-6 grid gap-2.5">
            <h2 className="text-lg font-semibold text-white">6. Disponibilidad, Seguridad y Contacto</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Aplicamos aislamiento estricto Row-Level Security (RLS) en PostgreSQL y cifrado en tránsito (TLS) y en credenciales locales. Para consultas legales, soporte o solicitud de eliminación definitiva de cuenta, contáctanos desde tu panel o revisa nuestra{" "}
              <Link href="/privacidad" className="text-sky-300 underline hover:text-white">
                Política de Privacidad
              </Link>.
            </p>
          </article>
        </div>
      </main>

      <FooterPublico />
    </div>
  );
}
