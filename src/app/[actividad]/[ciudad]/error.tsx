"use client";

import { EmptyState } from "@/components/ui/EmptyState";

/** Solo se ve si falla la PRIMERA generación de la página (ver page.tsx). */
export default function ActividadCiudadError() {
  return (
    <EmptyState
      icon="📡"
      title="No se han podido obtener datos de esta zona ahora mismo."
      description="Inténtalo de nuevo en unos minutos."
      actionHref="/"
      actionLabel="Volver al inicio"
    />
  );
}
