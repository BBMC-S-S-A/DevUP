import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import type { ReactNode } from "react";
import "./landing.css";

const editorialSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["italic"],
  variable: "--fuente-serif",
  display: "swap",
});

const SITIO = process.env.NEXT_PUBLIC_SITE_URL ?? "https://devup.hytrex.co";

const TITULO = "DevUP · Núcleo de desarrollo, agentes IA y equipos";
const DESCRIPCION =
  "Proyectos, DevDrawer, agentes IA con Guardrails, oficinas virtuales DevVerse y control de clientes en una plataforma local-first que ahorra hasta 80% de tokens en nube.";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: { absolute: TITULO },
  description: DESCRIPCION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_ES",
    url: "/",
    siteName: "DevUP",
    title: TITULO,
    description: DESCRIPCION,
  },
  twitter: { card: "summary_large_image", title: TITULO, description: DESCRIPCION },
};

export default function LayoutPublico({ children }: { children: ReactNode }) {
  return <div className={`devup-landing ${editorialSerif.variable}`}>{children}</div>;
}
