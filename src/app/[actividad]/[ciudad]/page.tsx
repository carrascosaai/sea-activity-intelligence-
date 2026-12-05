import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMunicipalityBySlug, SEO_ACTIVITIES } from "@/lib/municipalities";
import { getActivity } from "@/lib/activities";
import { getDailySnapshots } from "@/lib/forecast";
import { scoreCondition } from "@/lib/scoring/engine";
import { findClosestHourIndex, computeBestWindow, buildHourlyScores } from "@/lib/scoring/dayScores";
import { currentHourMadrid, formatDayLabel, formatHourLabel, todayISO } from "@/lib/time";
import { BAND_META } from "@/lib/bandLabels";
import { BandPill } from "@/components/ui/ScoreBadge";
import { BandDot } from "@/components/ui/BandDot";
import { ActivityBadge } from "@/components/ui/ActivityBadge";
import { SafetyNotice } from "@/components/SafetyNotice";
import type { ActivityId, SkillLevel } from "@/lib/types";

// ISR: cada página se genera la primera vez que alguien la pide y se sirve ya
// hecha durante 6 horas. Antes se calculaban TODAS las playas del municipio
// (hasta 89) en cada visita; los robots recorrieron las ~320 URLs del sitemap
// sin parar, se agotó la CPU gratuita de Vercel y pausaron la cuenta entera.
// No bajar estos límites sin medir el consumo. Los datos al momento están en
// /resultado, que es a donde enlaza cada playa.
//
// Ojo: `revalidate` tiene que ser un número literal (no una expresión), y los
// fetch de esta página usan el mismo valor (REVALIDATE_SECONDS).
export const revalidate = 21600;
const REVALIDATE_SECONDS = 21600;
const MAX_BEACHES_ANALYZED = 6;
export const dynamicParams = true;

/** Vacío a propósito: no se genera nada en el build, solo bajo demanda. */
export function generateStaticParams() {
  return [];
}

const LEVELS_TO_SHOW: SkillLevel[] = ["principiante", "intermedio", "avanzado"];

function isSeoActivity(id: string): id is (typeof SEO_ACTIVITIES)[number] {
  return (SEO_ACTIVITIES as readonly string[]).includes(id);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ actividad: string; ciudad: string }>;
}): Promise<Metadata> {
  const { actividad, ciudad } = await params;
  if (!isSeoActivity(actividad)) return { title: "No encontrado" };
  const municipality = getMunicipalityBySlug(ciudad);
  if (!municipality) return { title: "No encontrado" };

  const activity = getActivity(actividad as ActivityId);
  const title = `${activity.name} en ${municipality.name} hoy — condiciones y mejor hora`;
  const description = `¿Se puede hacer ${activity.name.toLowerCase()} hoy en ${municipality.name}? Viento, oleaje y la mejor hora de hoy, con datos reales, en las playas de la zona.`;
  return { title, description, openGraph: { title, description } };
}

export default async function ActividadCiudadPage({
  params,
}: {
  params: Promise<{ actividad: string; ciudad: string }>;
}) {
  const { actividad, ciudad } = await params;
  if (!isSeoActivity(actividad)) notFound();
  const municipality = getMunicipalityBySlug(ciudad);
  if (!municipality) notFound();

  const activityId = actividad as ActivityId;
  const activity = getActivity(activityId);
  const dateISO = todayISO();
  const hour = currentHourMadrid();
  const calculatedAt = `${formatDayLabel(dateISO)} a las ${String(hour).padStart(2, "0")}:00`;

  // Las destacadas primero; el resto solo se enlaza (sin calcular nada).
  const sortedBeaches = [...municipality.beaches].sort((a, b) => Number(!!b.popular) - Number(!!a.popular));
  const analyzed = sortedBeaches.slice(0, MAX_BEACHES_ANALYZED);
  const notAnalyzed = sortedBeaches.slice(MAX_BEACHES_ANALYZED);
  const resultHref = (slug: string) => `/resultado?activity=${activityId}&location=${slug}&level=intermedio&when=now`;

  const beachResults = (
    await Promise.all(
      analyzed.map(async (beach) => {
        try {
          const snapshots = await getDailySnapshots(beach, dateISO, { revalidateSeconds: REVALIDATE_SECONDS });
          if (snapshots.length === 0) return null;
          const idx = findClosestHourIndex(
            snapshots.map((s) => ({ time: s.time, score: 0, band: "peligrosa" as const, snapshot: s })),
            hour
          );
          const snapshot = snapshots[idx];
          const scoresByLevel = Object.fromEntries(
            LEVELS_TO_SHOW.map((level) => [level, scoreCondition(activityId, level, snapshot)])
          ) as Record<SkillLevel, ReturnType<typeof scoreCondition>>;
          const bestWindow = computeBestWindow(buildHourlyScores(snapshots, activityId, "intermedio"));
          return { beach, snapshot, scoresByLevel, bestWindow };
        } catch {
          return null;
        }
      })
    )
  ).filter((r): r is NonNullable<typeof r> => r !== null);

  // Lanzar (en vez de pintar "sin datos") hace que ISR siga sirviendo la última
  // versión buena y no guarde 6 horas una página vacía. Ver error.tsx.
  if (beachResults.length === 0) {
    throw new Error(`Sin datos de previsión para ${activityId}/${municipality.slug}`);
  }

  beachResults.sort((a, b) => b.scoresByLevel.intermedio.score - a.scoresByLevel.intermedio.score);
  const headline = beachResults[0];
  const headlineMeta = BAND_META[headline.scoresByLevel.intermedio.band];

  return (
    <div className="flex-1 max-w-xl w-full mx-auto px-5 py-8">
      <div className="text-center mb-6">
        <p className="text-xs uppercase tracking-wide text-muted">
          {municipality.name} · {municipality.province}
        </p>
        <h1 className="text-2xl font-bold mt-1 flex items-center justify-center gap-2.5">
          <ActivityBadge emoji={activity.emoji} category={activity.category} size="md" />
          {activity.name} en {municipality.name}
        </h1>
        <p className="text-sm text-muted mt-1">Previsión del {calculatedAt}</p>
        {notAnalyzed.length > 0 && (
          <p className="text-xs text-muted mt-0.5">
            Comparadas {analyzed.length} de las {municipality.beaches.length} playas de la zona
          </p>
        )}
      </div>

      <div className={`rounded-xl border ${headlineMeta.ringClass} ${headlineMeta.bgClass} p-6 flex flex-col items-center text-center gap-2`}>
        <BandPill band={headline.scoresByLevel.intermedio.band} />
        <p className="text-4xl font-bold tabular-nums">{headline.scoresByLevel.intermedio.score}/100</p>
        <p className="text-sm font-medium">{headline.beach.name}</p>
        {headline.bestWindow && (
          <p className="text-xs text-muted">
            Mejor momento hoy: {formatHourLabel(headline.bestWindow.startTime)}–{formatHourLabel(headline.bestWindow.endTime)}
          </p>
        )}
        <Link
          href={resultHref(headline.beach.slug)}
          prefetch={false}
          rel="nofollow"
          className="mt-2 text-sm text-accent hover:underline font-medium"
        >
          Ver los datos de ahora mismo →
        </Link>
      </div>

      <div className="mt-6">
        <h2 className="text-sm font-semibold text-muted mb-2 uppercase tracking-wide">Según tu nivel ({headline.beach.name})</h2>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS_TO_SHOW.map((level) => {
            const r = headline.scoresByLevel[level];
            const meta = BAND_META[r.band];
            return (
              <div key={level} className="rounded-xl bg-surface-2 border border-border px-3 py-3 text-center">
                <p className="text-[11px] text-muted capitalize">{level}</p>
                <p className={`text-lg font-bold ${meta.textClass}`}>{r.score}</p>
              </div>
            );
          })}
        </div>
      </div>

      {beachResults.length > 1 && (
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-muted mb-2 uppercase tracking-wide">
            {notAnalyzed.length > 0 ? "Playas comparadas" : `Todas las playas de ${municipality.name}`}
          </h2>
          <div className="flex flex-col gap-2">
            {beachResults.map(({ beach, scoresByLevel }) => {
              const r = scoresByLevel.intermedio;
              const meta = BAND_META[r.band];
              return (
                <Link
                  key={beach.slug}
                  href={resultHref(beach.slug)}
                  prefetch={false}
                  rel="nofollow"
                  className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 hover:border-accent/50 transition-colors"
                >
                  <span className="font-medium">{beach.name}</span>
                  <span className={`font-bold flex items-center gap-1.5 ${meta.textClass}`}>
                    <BandDot band={r.band} /> {r.score}/100
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {notAnalyzed.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-muted uppercase tracking-wide">
            Más playas en {municipality.name} ({notAnalyzed.length})
          </summary>
          <div className="flex flex-wrap gap-2 mt-3">
            {notAnalyzed.map((beach) => (
              <Link
                key={beach.slug}
                href={resultHref(beach.slug)}
                prefetch={false}
                rel="nofollow"
                className="text-xs rounded-full border border-border px-3 py-1.5 text-muted hover:text-foreground hover:border-accent/50 transition-colors"
              >
                {beach.name}
              </Link>
            ))}
          </div>
        </details>
      )}

      <div className="mt-6">
        <h2 className="text-sm font-semibold text-muted mb-2 uppercase tracking-wide">Otros deportes en {municipality.name}</h2>
        <div className="flex flex-wrap gap-2">
          {SEO_ACTIVITIES.filter((a) => a !== activityId).map((a) => (
            <Link
              key={a}
              href={`/${a}/${municipality.slug}`}
              prefetch={false}
              className="text-xs rounded-full border border-border pl-1.5 pr-3 py-1.5 text-muted hover:text-foreground hover:border-accent/50 transition-colors inline-flex items-center gap-1.5"
            >
              <ActivityBadge emoji={getActivity(a as ActivityId).emoji} category={getActivity(a as ActivityId).category} size="sm" />
              {getActivity(a as ActivityId).name}
            </Link>
          ))}
        </div>
      </div>

      <SafetyNotice />
    </div>
  );
}
