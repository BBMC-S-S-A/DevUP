"use client";

import { useEffect, useState } from "react";

export function NumeroAnimado({
  valor,
  sufijo = "",
  prefijo = "",
  duracion = 650,
  className = "",
}: {
  valor: number;
  sufijo?: string;
  prefijo?: string;
  duracion?: number;
  className?: string;
}) {
  const [actual, setActual] = useState(0);

  useEffect(() => {
    let raf = 0;
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracion);
      const eased = 1 - Math.pow(1 - t, 3);
      setActual(Math.round(valor * eased));
      if (t < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [valor, duracion]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefijo}
      {actual}
      {sufijo}
    </span>
  );
}
