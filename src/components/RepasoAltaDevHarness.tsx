import React, { useState } from 'react';
import { AtlasLogo, Button, Icon, SearchField, SegmentedControl, Wordmark } from './ui';
import FotoDeReceta from './FotoDeReceta';

/* ═══════════════════════════════════════════════════════════════════════════
   MAQUETAS del repaso de recetas dentro del alta — ruta `/dev/repaso-alta`,
   solo en desarrollo (12-2026, Dani).

   Aquí no hay lógica: son las variantes visuales de las pantallas nuevas,
   calcadas del asistente de alta (AthleteOnboardingWizard), del repaso de
   platos (ArranqueDeGustos) y de «Mis caprichos» (MisCaprichosPanel), para
   elegir antes de construir. Datos de ejemplo, nada se guarda.
   ═══════════════════════════════════════════════════════════════════════════ */

const FOTO = (id: string) => `https://s3.eu-west-3.amazonaws.com/storage.getindya.com/recipes/images/recipe_${id}.jpg`;

interface Plato { id: string; nombre: string; macros: string; min: number; foto: string; motivo?: string; ingredientes: string[] }
const COMIDAS: Plato[] = [
  { id: 'c1', nombre: 'Curry de lentejas con zanahoria y calabacín', macros: '314 kcal · P 15 · HC 49 · G 7 g', min: 25, foto: FOTO('paYLeoV8LZUdZqYM1Ed7'), motivo: 'Lleva calabacín, que te gusta', ingredientes: ['Lentejas', 'Zanahoria', 'Calabacín', 'Curry', 'Leche de coco'] },
  { id: 'c2', nombre: 'Arroz con pollo, curry, calabaza y cilantro', macros: '480 kcal · P 26 · HC 64 · G 13 g', min: 30, foto: FOTO('7Fc3MmCbCJVn7cgrixXq'), motivo: 'Lleva pollo y arroz, que te gustan', ingredientes: ['Arroz', 'Pollo', 'Calabaza', 'Curry', 'Cilantro'] },
  { id: 'c3', nombre: 'Ensalada de garbanzos, salmón, rúcula y rábanos', macros: '385 kcal · P 31 · HC 33 · G 15 g', min: 10, foto: FOTO('cns9707PTEeonmE9FAgy'), ingredientes: ['Garbanzos', 'Salmón', 'Rúcula', 'Rábanos', 'Aceite de oliva'] },
  { id: 'c4', nombre: 'Pasta con albóndigas de pollo', macros: '668 kcal · P 42 · HC 72 · G 23 g', min: 35, foto: FOTO('6yzVEk3mrFzJgRaFHOLa'), motivo: 'Lleva pollo, que te gusta', ingredientes: ['Pasta', 'Pollo picado', 'Tomate', 'Cebolla', 'Queso'] },
  { id: 'c5', nombre: 'Salmón con salsa teriyaki', macros: '373 kcal · P 32 · HC 14 · G 21 g', min: 20, foto: FOTO('g5euwGe76QeX1WiEkscE'), ingredientes: ['Salmón', 'Salsa teriyaki', 'Sésamo', 'Cebolleta'] },
  { id: 'c6', nombre: 'Quinoa con garbanzos, kale y boniato', macros: '389 kcal · P 13 · HC 63 · G 10 g', min: 30, foto: FOTO('bdR2CuqBJ8cPJ0RoZUhZ'), ingredientes: ['Quinoa', 'Garbanzos', 'Kale', 'Boniato'] },
];
const FORMAS: Plato[] = [COMIDAS[0], COMIDAS[2], COMIDAS[5]];

const TANDAS = [
  { id: 'desayuno', titulo: 'Desayunos', n: 16 },
  { id: 'comida', titulo: 'Comidas', n: 20 },
  { id: 'merienda', titulo: 'Meriendas', n: 12 },
  { id: 'cena', titulo: 'Cenas', n: 20 },
  { id: 'dulce', titulo: 'Dulces', n: 12 },
  { id: 'fruta', titulo: 'Fruta', n: 0 },
  { id: 'capricho', titulo: 'Caprichos', n: 0 },
];
const TOTAL = TANDAS.reduce((s, t) => s + t.n, 0);
const HECHAS_ANTES = 16; // los desayunos

/* ── La carcasa del asistente de alta, calcada ─────────────────────────────── */

function Movil({ letra, nombre, nota, children }: { letra: string; nombre: string; nota: string; children: React.ReactNode }) {
  return (
    <div className="w-[390px] flex-none">
      <div className="mb-2">
        <p className="font-sans font-bold text-title-s text-ink"><span className="text-accent-ink">{letra}</span> · {nombre}</p>
        <p className="font-sans text-caption text-ink-3 min-h-[2.6em]">{nota}</p>
      </div>
      <div className="h-[800px] rounded-surface border border-strong overflow-hidden">{children}</div>
    </div>
  );
}

function Alta({ titulo, subtitulo, children, siguiente = 'Siguiente', sinSiguiente = false }: {
  titulo: string; subtitulo?: string; children: React.ReactNode; siguiente?: string; sinSiguiente?: boolean;
}) {
  return (
    <div className="h-full bg-bg flex flex-col relative overflow-hidden">
      <div className="flex-none w-full px-6 pt-8">
        <div className="flex items-center gap-2 mb-2">
          <AtlasLogo alt="En Forma" className="w-7 h-7 object-contain" />
          <Wordmark />
          <span className="ml-auto font-mono text-caption uppercase tracking-widest text-ink-2">Paso 18 de 20</span>
        </div>
        <div className="h-1.5 bg-track rounded-full overflow-hidden">
          <div className="h-full bg-accent rounded-full" style={{ width: '90%' }} />
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="min-h-full w-full px-6 py-6 flex flex-col justify-center">
          <div className="space-y-4">
            <div>
              <h2 className="font-sans font-bold text-title-l text-ink tracking-tight">{titulo}</h2>
              {subtitulo && <p className="text-body-s text-ink-2 mt-1">{subtitulo}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
      <div className="flex-none w-full px-6 pt-3 pb-6 flex gap-3">
        <Button variant="ghost" size="l">Atrás</Button>
        {!sinSiguiente && <Button variant="primary" size="l" className="flex-1">{siguiente}</Button>}
      </div>
    </div>
  );
}

/* ── Piezas calcadas del repaso de platos ──────────────────────────────────── */

function Tarjeta({ p, etiqueta, baja = false }: { p: Plato; etiqueta: string; baja?: boolean }) {
  return (
    <div className="bg-surface border border-hairline rounded-surface overflow-hidden">
      <div className={`relative w-full bg-raised ${baja ? 'aspect-[16/6]' : 'aspect-[16/10]'}`}>
        <FotoDeReceta src={p.foto} alt={p.nombre} className="absolute inset-0 w-full h-full object-cover"
          fallback={<div className="absolute inset-0 flex items-center justify-center"><Icon name="restaurant" size="xl" className="text-ink-3" /></div>} />
        <div className="absolute inset-0 bg-gradient-to-t from-veil/85 via-veil/15 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <span className="font-sans text-caption text-on-veil-2 uppercase tracking-wider">{etiqueta} · {p.min} min</span>
          <p className="font-sans font-bold text-title-s text-on-veil leading-tight">{p.nombre}</p>
        </div>
      </div>
      <div className="p-3">
        <p className="font-mono text-caption text-ink-2">{p.macros}</p>
        {p.motivo && <p className="font-mono text-caption text-accent-ink mt-1">{p.motivo}</p>}
      </div>
    </div>
  );
}

function TresBotones({ alPulsar }: { alPulsar: () => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {[
        { titulo: 'No la quiero', icono: 'block', clase: 'bg-surface border-danger text-danger' },
        { titulo: 'Vale', icono: 'check', clase: 'bg-surface border-control-line text-ink' },
        { titulo: 'Siempre', icono: 'favorite', clase: 'bg-accent border-accent-press text-on-accent' },
      ].map(b => (
        <button key={b.titulo} type="button" onClick={alPulsar} className={`flex flex-col items-center gap-1 py-3 rounded-control border font-sans text-label font-bold transition-colors ${b.clase}`}>
          <Icon name={b.icono} size="l" />{b.titulo}
        </button>
      ))}
    </div>
  );
}

function PieDeRepaso({ hechas, total, texto }: { hechas: number; total: number; texto: string }) {
  return (
    <div>
      <div className="h-1.5 rounded-full bg-raised overflow-hidden">
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((hechas / total) * 100)}%` }} />
      </div>
      <div className="flex items-center justify-between mt-2">
        <button className="font-sans text-caption text-info hover:text-ink">Atrás</button>
        <span className="font-mono text-caption text-ink-3">{texto}</span>
        <button className="font-sans text-caption text-ink-3 hover:text-ink">Seguir luego</button>
      </div>
    </div>
  );
}

/* ═══ 1. El repaso ═════════════════════════════════════════════════════════ */

function RepasoA() {
  const [i, setI] = useState(6);
  const p = COMIDAS[i % COMIDAS.length];
  return (
    <Alta titulo="Tus platos" subtitulo="Dinos qué te comerías en cada comida. Con esto sale tu primer menú." sinSiguiente>
      <div className="flex flex-wrap justify-center gap-1.5">
        {TANDAS.map(t => (
          <span key={t.id} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-control border font-sans text-caption font-bold ${t.id === 'comida' ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-hairline text-ink-2'}`}>
            {t.id === 'desayuno' && <Icon name="check" size="s" className="text-success" />}{t.titulo}
          </span>
        ))}
      </div>
      <Tarjeta p={p} etiqueta="Comida" />
      <TresBotones alPulsar={() => setI(i + 1)} />
      <PieDeRepaso hechas={HECHAS_ANTES + i} total={TOTAL} texto={`${HECHAS_ANTES + i} de ${TOTAL}`} />
    </Alta>
  );
}

function RepasoB() {
  const [i, setI] = useState(6);
  const p = COMIDAS[i % COMIDAS.length];
  return (
    <Alta titulo="Tus comidas" subtitulo="¿Te lo comerías a mediodía?" sinSiguiente>
      <div>
        <div className="flex gap-1">
          {TANDAS.filter(t => t.n > 0).map(t => (
            <div key={t.id} className="h-1.5 rounded-full bg-raised overflow-hidden" style={{ flexGrow: t.n }}>
              <div className="h-full bg-accent" style={{ width: t.id === 'desayuno' ? '100%' : t.id === 'comida' ? `${Math.min(100, (i / 20) * 100)}%` : '0%' }} />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="font-sans text-caption font-bold text-ink">Comidas · {Math.min(i + 1, 20)} de 20</span>
          <span className="font-mono text-caption text-ink-3">Después: meriendas</span>
        </div>
      </div>
      <Tarjeta p={p} etiqueta="Comida" />
      <TresBotones alPulsar={() => setI(i + 1)} />
      <div className="flex items-center justify-between">
        <button className="font-sans text-caption text-info hover:text-ink">Atrás</button>
        <button className="font-sans text-caption text-ink-3 hover:text-ink">Seguir luego</button>
      </div>
    </Alta>
  );
}

type Marca = 'vale' | 'siempre' | 'no';
function RepasoC() {
  const [marcas, setMarcas] = useState<Record<string, Marca>>({ c2: 'siempre', c5: 'no' });
  const sig: Record<Marca, Marca> = { vale: 'siempre', siempre: 'no', no: 'vale' };
  return (
    <Alta titulo="Tus comidas" subtitulo="Un toque: la quieres siempre. Dos toques: no la quieres. Lo que no toques, vale." sinSiguiente>
      <div className="grid grid-cols-2 gap-2">
        {COMIDAS.map(p => {
          const m = marcas[p.id] ?? 'vale';
          return (
            <button key={p.id} type="button" onClick={() => setMarcas({ ...marcas, [p.id]: sig[m] })}
              className={`relative aspect-[4/3] rounded-control overflow-hidden border-2 text-left ${m === 'siempre' ? 'border-accent' : m === 'no' ? 'border-danger' : 'border-hairline'}`}>
              <FotoDeReceta src={p.foto} alt={p.nombre} className={`absolute inset-0 w-full h-full object-cover ${m === 'no' ? 'opacity-30 grayscale' : ''}`}
                fallback={<div className="absolute inset-0 bg-raised" />} />
              <div className="absolute inset-0 bg-gradient-to-t from-veil/90 via-veil/10 to-transparent" />
              {m !== 'vale' && (
                <span className={`absolute top-1.5 right-1.5 flex items-center justify-center w-7 h-7 rounded-full ${m === 'siempre' ? 'bg-accent text-on-accent' : 'bg-danger text-on-accent'}`}>
                  <Icon name={m === 'siempre' ? 'favorite' : 'block'} size="s" />
                </span>
              )}
              <p className="absolute bottom-0 left-0 right-0 p-2 font-sans font-bold text-caption text-on-veil leading-tight">{p.nombre}</p>
            </button>
          );
        })}
      </div>
      <Button variant="primary" fullWidth>Siguientes 6</Button>
      <PieDeRepaso hechas={12} total={20} texto="Comidas · 12 de 20" />
    </Alta>
  );
}

/** La elegida (10-12): una comida cada vez + cuarto botón «Con cambios». */
function RepasoD() {
  const [i, setI] = useState(2);
  const [abierto, setAbierto] = useState(false);
  const [quita, setQuita] = useState<string[]>([]);
  const p = COMIDAS[i % COMIDAS.length];
  const siguiente = () => { setI(i + 1); setAbierto(false); setQuita([]); };
  const lista = quita.map(q => q.toLowerCase());
  const sin = lista.length <= 1 ? lista.join('') : `${lista.slice(0, -1).join(', ')} ni ${lista[lista.length - 1]}`;
  return (
    <Alta titulo="Tus comidas" subtitulo="¿Te lo comerías a mediodía?" sinSiguiente>
      <div>
        <div className="flex gap-1">
          {TANDAS.filter(t => t.n > 0).map(t => (
            <div key={t.id} className="h-1.5 rounded-full bg-raised overflow-hidden" style={{ flexGrow: t.n }}>
              <div className="h-full bg-accent" style={{ width: t.id === 'desayuno' ? '100%' : t.id === 'comida' ? `${Math.min(100, (i / 20) * 100)}%` : '0%' }} />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="font-sans text-caption font-bold text-ink">Comidas · {Math.min(i + 1, 20)} de 20</span>
          <span className="font-mono text-caption text-ink-3">Después: meriendas</span>
        </div>
      </div>
      <Tarjeta p={p} etiqueta="Comida" baja={abierto} />
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { titulo: 'No', icono: 'block', clase: 'bg-surface border-danger text-danger', alPulsar: siguiente },
          { titulo: 'Con cambios', icono: 'swap_horiz', clase: abierto ? 'bg-raised border-accent text-accent-ink' : 'bg-surface border-control-line text-ink', alPulsar: () => setAbierto(!abierto) },
          { titulo: 'Vale', icono: 'check', clase: 'bg-surface border-control-line text-ink', alPulsar: siguiente },
          { titulo: 'Siempre', icono: 'favorite', clase: 'bg-accent border-accent-press text-on-accent', alPulsar: siguiente },
        ].map(b => (
          <button key={b.titulo} type="button" onClick={b.alPulsar}
            className={`flex flex-col items-center justify-start gap-1 py-3 rounded-control border font-sans text-caption font-bold leading-tight transition-colors ${b.clase}`}>
            <Icon name={b.icono} size="l" />{b.titulo}
          </button>
        ))}
      </div>
      {abierto ? (
        <div className="p-3 bg-bg border border-hairline rounded-control space-y-2">
          <p className="font-sans text-body-s text-ink">¿Qué le quitarías o cambiarías?</p>
          <div className="flex flex-wrap gap-1.5">
            {p.ingredientes.map(a => {
              const on = quita.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} onClick={() => setQuita(antes => (antes.includes(a) ? antes.filter(x => x !== a) : [...antes, a]))}
                  className={`px-3 py-2 rounded-control border font-sans text-label transition-colors ${on ? 'bg-surface border-danger text-danger line-through' : 'bg-raised border-strong text-ink-2'}`}>{a}</button>
              );
            })}
          </div>
          <Button variant="primary" fullWidth disabled={quita.length === 0} onClick={siguiente}>{quita.length === 0 ? 'Toca lo que cambiarías' : `Me vale sin ${sin}`}</Button>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <button className="font-sans text-caption text-info hover:text-ink">Atrás</button>
          <button className="font-sans text-caption text-ink-3 hover:text-ink">Seguir luego</button>
        </div>
      )}
    </Alta>
  );
}

/* ═══ 2. Entre tandas: preguntas y nota de Dani ════════════════════════════ */

function Pregunta({ titulo, detalle, opciones, elegida, alElegir, children }: {
  titulo: string; detalle: string; opciones: string[]; elegida: number; alElegir: (i: number) => void; children?: React.ReactNode;
}) {
  return (
    <div className="p-3 bg-bg border border-hairline rounded-control">
      <p className="font-sans text-body-s text-ink">{titulo}</p>
      <p className="font-mono text-caption text-ink-3">{detalle}</p>
      <div className="flex flex-wrap gap-1.5 mt-2">
        {opciones.map((o, i) => (
          <button key={o} onClick={() => alElegir(i)} aria-pressed={elegida === i}
            className={`px-3 py-2 rounded-control border font-sans text-label font-bold transition-colors ${elegida === i ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-strong text-ink-2 hover:text-ink'}`}>{o}</button>
        ))}
      </div>
      {children}
    </div>
  );
}

const NOTA_LEGUMBRE = 'Es de lo que más llena con menos calorías y de donde más fibra sacas. Si te sienta pesada suele ser por comer poca: se empieza con media ración y el cuerpo se acostumbra en un par de semanas.';

function PausaA() {
  const [leg, setLeg] = useState(0);
  const [pas, setPas] = useState(0);
  return (
    <Alta titulo="Comidas, hecho" subtitulo="Antes de pasar a las meriendas, dos preguntas." siguiente="Seguir con las meriendas">
      <Pregunta titulo="Legumbres: has dejado fuera casi todas" detalle="1 de 5 platos" opciones={['No me gustan', 'Depende del plato', 'Sí me gustan']} elegida={leg} alElegir={setLeg}>
        {leg === 0 && (
          <div className="flex items-start gap-2 mt-3 pt-3 border-t border-hairline">
            <Icon name="info" size="s" className="mt-0.5 flex-shrink-0 text-accent-ink" />
            <p className="font-sans text-caption text-ink-2"><b className="text-ink">Dani te recomienda no quitarlas.</b> {NOTA_LEGUMBRE} Si aun así no las quieres, no saldrán.</p>
          </div>
        )}
      </Pregunta>
      <Pregunta titulo="Pasta: las has elegido todas" detalle="4 de 4 platos" opciones={['Quiero más de estas', 'Solo a veces']} elegida={pas} alElegir={setPas} />
      <p className="font-mono text-caption text-ink-3 text-center">4 siempre · 11 valen · 5 no</p>
    </Alta>
  );
}

function PausaB() {
  const [leg, setLeg] = useState(-1);
  const [pas, setPas] = useState(0);
  return (
    <Alta titulo="Comidas, hecho" subtitulo="Antes de pasar a las meriendas, dos preguntas." siguiente="Seguir con las meriendas">
      <div className="bg-surface border border-accent/25 rounded-surface p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-accent text-on-accent font-sans font-bold text-label">D</span>
          <div>
            <p className="font-sans font-bold text-label text-ink leading-tight">Dani · sobre las legumbres</p>
            <p className="font-mono text-caption text-ink-3">Has dejado fuera 4 de 5 platos</p>
          </div>
        </div>
        <p className="font-sans text-body-s text-ink-2">{NOTA_LEGUMBRE}</p>
        <p className="font-sans text-caption uppercase text-ink-3">Tres formas de empezar</p>
        <div className="grid grid-cols-3 gap-2">
          {FORMAS.map((p, i) => (
            <div key={p.id} className="space-y-1">
              <div className="relative aspect-square rounded-control overflow-hidden bg-raised">
                <FotoDeReceta src={p.foto} alt={p.nombre} className="absolute inset-0 w-full h-full object-cover" fallback={<div className="absolute inset-0 bg-raised" />} />
              </div>
              <p className="font-sans text-caption text-ink-2 leading-tight">{['En curry', 'En ensalada', 'Con quinoa'][i]}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {['Las pruebo así', 'No las quiero'].map((o, i) => (
            <button key={o} onClick={() => setLeg(i)} aria-pressed={leg === i}
              className={`px-3 py-2.5 rounded-control border font-sans text-label font-bold transition-colors ${leg === i ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-strong text-ink-2 hover:text-ink'}`}>{o}</button>
          ))}
        </div>
      </div>
      <Pregunta titulo="Pasta: las has elegido todas" detalle="4 de 4 platos" opciones={['Quiero más de estas', 'Solo a veces']} elegida={pas} alElegir={setPas} />
    </Alta>
  );
}

/* ═══ 3. «Dani te recomienda» ══════════════════════════════════════════════ */

interface Recom { id: string; icono: string; titulo: string; porque: string; empezar: string; objetivo?: string }
const RECOMS: Recom[] = [
  { id: 'legumbre', icono: 'grain', titulo: 'Legumbre', porque: 'Fibra y proteína en el mismo plato, y llena mucho.', empezar: '2-3 veces a la semana', objetivo: 'Casi a diario' },
  { id: 'carne', icono: 'swap_horiz', titulo: 'Menos carne', porque: 'Cambiar parte de la carne por legumbre o pescado.', empezar: 'Cambiar 1 ración a la semana', objetivo: 'Carne roja, máximo 2 a la semana' },
  { id: 'fruta', icono: 'nutrition', titulo: 'Fruta entera', porque: 'Entera llena más que en zumo.', empezar: '2-3 piezas al día' },
  { id: 'verdura', icono: 'eco', titulo: 'Verdura', porque: 'Medio plato de verdura: comes más cantidad con menos calorías.', empezar: 'En la comida y en la cena' },
  { id: 'integral', icono: 'bakery_dining', titulo: 'Integral', porque: 'Pan, arroz o pasta integral en vez de blanco.', empezar: 'En 1-2 comidas al día' },
  { id: 'secos', icono: 'psychiatry', titulo: 'Frutos secos o semillas', porque: 'Grasa con fibra. Medida, no a ojo.', empezar: 'Un puñado al día' },
];
type Nivel = 'no' | 'empezar' | 'objetivo';
const INICIO: Record<string, Nivel> = { legumbre: 'empezar', carne: 'empezar', fruta: 'empezar', verdura: 'empezar', integral: 'no', secos: 'empezar' };
const SUB = 'Lo que yo pondría en tu menú. Tú decides qué entra y a qué ritmo; lo puedes cambiar cuando quieras.';

function RecomA() {
  const [n, setN] = useState(INICIO);
  return (
    <Alta titulo="Dani te recomienda" subtitulo={SUB} siguiente="Guardar y seguir">
      <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline bg-surface">
        {RECOMS.map(r => (
          <div key={r.id} className="p-3 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-sans font-bold text-label text-ink">{r.titulo}</p>
              <p className="font-mono text-caption text-accent-ink text-right">{n[r.id] === 'no' ? 'No entra' : n[r.id] === 'objetivo' ? r.objetivo : r.empezar}</p>
            </div>
            <SegmentedControl label={r.titulo} value={n[r.id]} onChange={v => setN({ ...n, [r.id]: v as Nivel })}
              options={r.objetivo
                ? [{ value: 'no', label: 'No' }, { value: 'empezar', label: 'Empezar' }, { value: 'objetivo', label: 'Objetivo' }]
                : [{ value: 'no', label: 'No' }, { value: 'empezar', label: 'Sí' }]} />
          </div>
        ))}
      </div>
    </Alta>
  );
}

function RecomB() {
  const [n, setN] = useState(INICIO);
  const opcion = (r: Recom, nivel: Nivel, cabecera: string, texto: string) => (
    <button type="button" onClick={() => setN({ ...n, [r.id]: n[r.id] === nivel ? 'no' : nivel })} aria-pressed={n[r.id] === nivel}
      className={`flex-1 p-2.5 rounded-control border text-left transition-colors ${n[r.id] === nivel ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-hairline text-ink-2'}`}>
      <span className="block font-sans text-caption uppercase tracking-wider opacity-80">{cabecera}</span>
      <span className="block font-sans font-bold text-label leading-tight">{texto}</span>
    </button>
  );
  return (
    <Alta titulo="Dani te recomienda" subtitulo={SUB} siguiente="Guardar y seguir">
      <div className="space-y-2">
        {RECOMS.map(r => (
          <div key={r.id} className="bg-surface border border-hairline rounded-surface p-3 space-y-2">
            <div className="flex items-start gap-2">
              <Icon name={r.icono} size="m" className="mt-0.5 flex-shrink-0 text-accent-ink" />
              <div className="min-w-0">
                <p className="font-sans font-bold text-label text-ink leading-tight">{r.titulo}</p>
                <p className="font-sans text-caption text-ink-3">{r.porque}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {opcion(r, 'empezar', r.objetivo ? 'Para empezar' : 'Sí, ponlo', r.empezar)}
              {r.objetivo && opcion(r, 'objetivo', 'Objetivo', r.objetivo)}
            </div>
            {n[r.id] === 'no' && <p className="font-mono text-caption text-ink-3">Ahora no entra en tu menú.</p>}
          </div>
        ))}
      </div>
    </Alta>
  );
}

function RecomC() {
  const [ritmo, setRitmo] = useState('empezar');
  const [si, setSi] = useState<Record<string, boolean>>({ legumbre: true, carne: true, fruta: true, verdura: true, integral: false, secos: true });
  return (
    <Alta titulo="Dani te recomienda" subtitulo={SUB} siguiente="Guardar y seguir">
      <div className="space-y-1.5">
        <p className="font-sans text-caption uppercase text-ink-3">A qué ritmo</p>
        <SegmentedControl label="Ritmo" value={ritmo} onChange={setRitmo} options={[{ value: 'empezar', label: 'Poco a poco' }, { value: 'objetivo', label: 'Directo al objetivo' }]} />
        <p className="font-sans text-caption text-ink-3">{ritmo === 'empezar' ? 'Empiezas suave y tu entrenador lo sube contigo.' : 'Tu menú sale ya como debería quedar.'}</p>
      </div>
      <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline bg-surface">
        {RECOMS.map(r => (
          <button key={r.id} type="button" onClick={() => setSi({ ...si, [r.id]: !si[r.id] })} aria-pressed={si[r.id]} className="flex w-full items-center gap-3 p-3 text-left">
            <span className={`flex items-center justify-center w-6 h-6 rounded-control border flex-shrink-0 ${si[r.id] ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-strong text-transparent'}`}>
              <Icon name="check" size="s" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block font-sans font-bold text-label leading-tight ${si[r.id] ? 'text-ink' : 'text-ink-3'}`}>{r.titulo}</span>
              <span className="block font-mono text-caption text-ink-3">{ritmo === 'objetivo' && r.objetivo ? r.objetivo : r.empezar}</span>
            </span>
          </button>
        ))}
      </div>
    </Alta>
  );
}

/* ═══ 4. Fruta ═════════════════════════════════════════════════════════════ */

const FRUTAS = ['Plátano', 'Manzana', 'Naranja', 'Mandarina', 'Fresas', 'Arándanos', 'Kiwi', 'Pera', 'Melón', 'Sandía', 'Piña', 'Uvas', 'Melocotón', 'Mango', 'Cerezas'];
type Gusto = 'nada' | 'gusta' | 'no';
const GUSTOS_INICIO: Record<string, Gusto> = { Plátano: 'gusta', Fresas: 'gusta', Kiwi: 'no', Manzana: 'gusta', Melón: 'no' };

function Leyenda({ g }: { g: Record<string, Gusto> }) {
  const cuantas = (x: Gusto) => Object.values(g).filter(v => v === x).length;
  return (
    <div className="flex gap-3 font-mono text-label">
      <span className="flex items-center gap-1 text-warning"><Icon name="star" size="s" filled />{cuantas('gusta')} me gustan</span>
      <span className="flex items-center gap-1 text-danger"><Icon name="thumb_down" size="s" />{cuantas('no')} no quiero</span>
    </div>
  );
}

function FrutaA() {
  const [g, setG] = useState(GUSTOS_INICIO);
  const sig: Record<Gusto, Gusto> = { nada: 'gusta', gusta: 'no', no: 'nada' };
  return (
    <Alta titulo="Tu fruta" subtitulo="Con fruta se cierran tus comidas. Un toque: te gusta. Dos toques: no la quieres.">
      <Leyenda g={g} />
      <div className="flex flex-wrap gap-2">
        {FRUTAS.map(f => {
          const e = g[f] ?? 'nada';
          return (
            <button key={f} type="button" onClick={() => setG({ ...g, [f]: sig[e] })}
              className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-control border font-sans text-body-s transition-colors ${e === 'gusta' ? 'bg-accent border-accent-press text-on-accent' : e === 'no' ? 'bg-surface border-danger text-danger line-through' : 'bg-surface border-hairline text-ink-2'}`}>
              {e === 'gusta' && <Icon name="star" size="s" filled />}{e === 'no' && <Icon name="thumb_down" size="s" />}{f}
            </button>
          );
        })}
      </div>
    </Alta>
  );
}

function FrutaB() {
  const [g, setG] = useState(GUSTOS_INICIO);
  const poner = (f: string, x: Gusto) => setG({ ...g, [f]: g[f] === x ? 'nada' : x });
  return (
    <Alta titulo="Tu fruta" subtitulo="Con fruta se cierran tus comidas. Marca las que te gustan y las que no quieres.">
      <Leyenda g={g} />
      <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline bg-surface">
        {FRUTAS.slice(0, 9).map(f => {
          const e = g[f] ?? 'nada';
          return (
            <div key={f} className="flex items-center gap-2 px-3 py-2">
              <p className={`flex-1 font-sans text-label ${e === 'no' ? 'text-ink-3 line-through' : 'text-ink'}`}>{f}</p>
              <button type="button" aria-label={`Me gusta ${f}`} onClick={() => poner(f, 'gusta')}
                className={`flex items-center justify-center w-10 h-10 rounded-control border ${e === 'gusta' ? 'bg-warning/15 border-warning text-warning' : 'bg-raised border-hairline text-ink-3'}`}><Icon name="star" size="m" filled={e === 'gusta'} /></button>
              <button type="button" aria-label={`No quiero ${f}`} onClick={() => poner(f, 'no')}
                className={`flex items-center justify-center w-10 h-10 rounded-control border ${e === 'no' ? 'bg-danger/10 border-danger text-danger' : 'bg-raised border-hairline text-ink-3'}`}><Icon name="thumb_down" size="m" /></button>
            </div>
          );
        })}
      </div>
    </Alta>
  );
}

/* ═══ 5. Caprichos ═════════════════════════════════════════════════════════ */

const MIOS = [
  { nombre: 'Helado bombón (tipo Magnum)', racion: '1 helado (70 g) · 231 kcal', nota: 'El sábado con la peli' },
  { nombre: 'Chocolate negro 85 % en porciones (Mercadona)', racion: '1 porción (10 g) · 61 kcal' },
];
const GRUPOS = [
  { titulo: 'Chocolate y cacao', items: ['Chocolate negro 85 %', 'Chocolate con leche', 'Crema de cacao y avellanas'] },
  { titulo: 'Helados', items: ['Helado de vainilla', 'Helado bombón', 'Mini sorbetes de hielo'] },
  { titulo: 'Salado', items: ['Patatas fritas de bolsa', 'Pizza', 'Hamburguesa'] },
  { titulo: 'Con proteína', items: ['Natillas +Proteínas', 'Pudding High Protein'] },
];
const SUB_CAPRICHOS = 'Lo que te gustaría tener en tu plan: un dulce, un helado, unas patatas… Tu entrenador lo ve y lo encaja en tu menú.';

function FilaDeCapricho({ c }: { c: (typeof MIOS)[number] }) {
  return (
    <li className="flex items-start gap-2 rounded-control border border-hairline bg-bg px-3 py-2">
      <Icon name="cookie" size="s" className="mt-0.5 flex-shrink-0 text-accent-ink" />
      <div className="min-w-0 flex-1">
        <p className="font-sans text-label font-bold leading-tight text-ink">{c.nombre}</p>
        <p className="font-mono text-caption text-ink-3">{c.racion}</p>
        {c.nota && <p className="font-sans text-caption text-ink-2">«{c.nota}»</p>}
      </div>
      <span className="flex-shrink-0 text-ink-3"><Icon name="close" size="s" /></span>
    </li>
  );
}

function CaprichosA() {
  return (
    <Alta titulo="Tus caprichos" subtitulo={SUB_CAPRICHOS}>
      <ul className="space-y-1.5">{MIOS.map(c => <React.Fragment key={c.nombre}><FilaDeCapricho c={c} /></React.Fragment>)}</ul>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="flex items-center justify-center gap-1.5 rounded-control border border-dashed border-strong px-3 py-2.5 font-sans text-caption font-bold text-ink-2">
          <Icon name="search" size="s" />Buscar otro
        </button>
        <button type="button" className="flex items-center justify-center gap-1.5 rounded-control border border-dashed border-strong px-3 py-2.5 font-sans text-caption font-bold text-ink-2">
          <Icon name="qr_code_scanner" size="s" />Escanearlo
        </button>
      </div>
    </Alta>
  );
}

function CaprichosB() {
  const [sel, setSel] = useState<string[]>(['Helado bombón', 'Chocolate negro 85 %']);
  const [q, setQ] = useState('');
  return (
    <Alta titulo="Tus caprichos" subtitulo="Toca los que te gustaría tener en tu plan. Tu entrenador los encaja en tu menú.">
      <div className="flex items-end gap-2">
        <div className="flex-1"><SearchField label="Buscar capricho" placeholder="Helado, chocolate, patatas…" value={q} onChange={setQ} onCancel={() => setQ('')} /></div>
        <button type="button" aria-label="Escanear" className="flex items-center justify-center w-12 h-12 rounded-control border border-strong bg-raised text-ink"><Icon name="qr_code_scanner" size="m" /></button>
      </div>
      <p className="font-mono text-caption text-accent-ink">{sel.length} elegidos</p>
      {GRUPOS.map(gr => (
        <div key={gr.titulo} className="space-y-1.5">
          <p className="font-sans text-caption uppercase text-ink-3">{gr.titulo}</p>
          <div className="flex flex-wrap gap-1.5">
            {gr.items.map(it => {
              const on = sel.includes(it);
              return (
                <button key={it} type="button" aria-pressed={on} onClick={() => setSel(on ? sel.filter(x => x !== it) : [...sel, it])}
                  className={`px-3 py-2 rounded-control border font-sans text-label transition-colors ${on ? 'bg-accent border-accent-press text-on-accent font-bold' : 'bg-surface border-hairline text-ink-2'}`}>{it}</button>
              );
            })}
          </div>
        </div>
      ))}
    </Alta>
  );
}

function CaprichosC() {
  const [q, setQ] = useState('magnum');
  return (
    <Alta titulo="Tus caprichos" subtitulo="Buscando uno que no está en la lista.">
      <button type="button" className="flex items-center gap-1 font-sans text-caption font-bold text-ink-2"><Icon name="arrow_back" size="s" />Volver</button>
      <SearchField label="Buscar capricho" placeholder="Helado, chocolate, patatas…" value={q} onChange={setQ} onCancel={() => setQ('')} />
      <button type="button" className="flex w-full items-center gap-2 rounded-control border border-dashed border-strong px-3 py-2.5 text-left font-sans text-caption text-ink-2">
        <Icon name="qr_code_scanner" size="m" className="flex-shrink-0 text-accent-ink" />
        <span className="min-w-0">Lo tengo delante: <b className="text-ink">escanear el código de barras</b></span>
      </button>
      <button type="button" className="flex w-full items-center gap-2 rounded-control border border-dashed border-strong px-3 py-2.5 text-left font-sans text-caption text-ink-2">
        <Icon name="edit_note" size="m" className="flex-shrink-0 text-accent-ink" />
        <span className="min-w-0">Apuntar <b className="text-ink">«{q}»</b> tal cual, a tu manera</span>
      </button>
      <ul className="space-y-0.5">
        {[['Helado bombón (tipo Magnum)', '1 helado (70 g) · 231 kcal'], ['Mini bombón helado sin azúcares añadidos (Mercadona)', '1 mini bombón (40 g) · 118 kcal']].map(([n, r]) => (
          <li key={n} className="flex w-full items-center gap-3 rounded-control px-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-sans text-label leading-tight text-ink">{n}</p>
              <p className="font-mono text-caption text-ink-3">{r}</p>
            </div>
            <Icon name="add" size="m" className="text-ink-3" />
          </li>
        ))}
      </ul>
    </Alta>
  );
}

/* ═══ 6. Cuando rechaza muchas ═════════════════════════════════════════════ */

const MOTIVOS = [
  { id: 'ingredientes', icono: 'thumb_down', titulo: 'Llevan cosas que no me gustan', hace: 'Te pregunto cuáles y quito esos platos de golpe.' },
  { id: 'elaboradas', icono: 'schedule', titulo: 'Son muy elaboradas', hace: 'Te enseño solo platos de menos de 15 minutos.' },
  { id: 'sencillos', icono: 'rice_bowl', titulo: 'Prefiero platos sencillos, de los de siempre', hace: 'Cambio a platos básicos: pollo con arroz, tortilla, ensalada…' },
  { id: 'lomismo', icono: 'repeat', titulo: 'En esta comida siempre como lo mismo', hace: 'Me lo escribes y tu entrenador te la monta a medida.' },
  { id: 'cambiaria', icono: 'swap_horiz', titulo: 'Me gustan, pero les cambiaría algo', hace: 'Entonces di «Vale»: luego cambias el ingrediente que quieras.' },
];

function MuchasA() {
  const [sel, setSel] = useState<string[]>(['ingredientes']);
  return (
    <Alta titulo="Paramos un momento" subtitulo="Has dicho que no a 7 de las últimas 10 comidas. Para no seguir a ciegas: ¿qué es lo que no te cuadra? Puedes marcar varias." siguiente="Seguir">
      <div className="space-y-2">
        {MOTIVOS.map(m => {
          const on = sel.includes(m.id);
          return (
            <button key={m.id} type="button" aria-pressed={on} onClick={() => setSel(on ? sel.filter(x => x !== m.id) : [...sel, m.id])}
              className={`flex w-full items-start gap-3 p-3 rounded-control border text-left transition-colors ${on ? 'bg-accent border-accent-press text-on-accent' : 'bg-surface border-hairline text-ink-2'}`}>
              <Icon name={m.icono} size="m" className="mt-0.5 flex-shrink-0" />
              <span className="min-w-0">
                <span className="block font-sans font-bold text-label leading-tight">{m.titulo}</span>
                <span className="block font-sans text-caption opacity-80">{m.hace}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Alta>
  );
}

const REPETIDOS: [string, number][] = [['Garbanzos', 4], ['Salmón', 3], ['Curry', 3], ['Calabacín', 2], ['Quinoa', 2], ['Rúcula', 2]];

function MuchasB() {
  const [no, setNo] = useState<string[]>(['Salmón', 'Curry']);
  return (
    <Alta titulo="¿Es por algo de esto?" subtitulo="En las 7 comidas que has dejado fuera se repiten estos alimentos. Marca los que no quieres y dejan de salirte." siguiente="Quitar y ver otras">
      <div className="flex flex-wrap gap-2">
        {REPETIDOS.map(([a, n]) => {
          const on = no.includes(a);
          return (
            <button key={a} type="button" aria-pressed={on} onClick={() => setNo(on ? no.filter(x => x !== a) : [...no, a])}
              className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-control border font-sans text-body-s transition-colors ${on ? 'bg-surface border-danger text-danger' : 'bg-surface border-hairline text-ink-2'}`}>
              {on && <Icon name="thumb_down" size="s" />}{a}<span className="font-mono text-caption opacity-70">en {n}</span>
            </button>
          );
        })}
      </div>
      <p className="font-mono text-caption text-accent-ink">Con salmón y curry fuera se van 312 platos de tu lista.</p>
      <button type="button" className="w-full font-sans text-caption text-info hover:text-ink">No es por los alimentos</button>
    </Alta>
  );
}

function MuchasC() {
  const [t, setT] = useState('Pollo a la plancha con arroz y ensalada. Algún día pasta con atún.');
  return (
    <Alta titulo="¿Qué sueles comer a mediodía?" subtitulo="Solo te han valido 3 comidas de 20. Cuéntanos lo que comes de verdad y tu entrenador te monta esta comida a tu medida." siguiente="Guardar y seguir">
      <textarea value={t} onChange={e => setT(e.target.value)} rows={4}
        className="w-full bg-surface border border-hairline focus:border-accent/60 rounded-surface px-4 py-3 text-title-s text-ink outline-none resize-none" />
      <div className="flex items-start gap-2 rounded-control border border-hairline bg-bg p-3">
        <Icon name="info" size="s" className="mt-0.5 flex-shrink-0 text-accent-ink" />
        <p className="font-sans text-caption text-ink-2">Con 3 platos esta comida se repetirá mucho. Si prefieres más variedad, mira otros 10.</p>
      </div>
      <Button variant="secondary" fullWidth>Ver 10 comidas más</Button>
    </Alta>
  );
}

/* ═══ 7. Que sepa que las puede variar ═════════════════════════════════════ */

const SE_PUEDE = [
  { icono: 'swap_horiz', titulo: 'Cambiar un ingrediente', texto: 'Si no tienes uno o no te apetece, lo cambias por otro parecido.' },
  { icono: 'restaurant', titulo: 'Cambiar la comida entera', texto: 'Si un día no te apetece, eliges otra con macros parecidos.' },
  { icono: 'thumb_down', titulo: 'Quitar un alimento para siempre', texto: 'Tocas el ingrediente y deja de salirte en cualquier receta.' },
];

function VariarA() {
  return (
    <Alta titulo="No busques la receta perfecta" subtitulo="Vas a ver unos 80 platos. Di que vale a lo que te comerías aunque le cambiases algo: después, en tu menú, vas a poder:" siguiente="Empezar">
      <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline bg-surface">
        {SE_PUEDE.map(x => (
          <div key={x.titulo} className="flex items-start gap-3 p-3">
            <Icon name={x.icono} size="m" className="mt-0.5 flex-shrink-0 text-accent-ink" />
            <div className="min-w-0">
              <p className="font-sans font-bold text-label text-ink leading-tight">{x.titulo}</p>
              <p className="font-sans text-caption text-ink-3">{x.texto}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="font-sans text-caption text-ink-3">«No la quiero» déjalo para lo que no te comerías de ninguna forma.</p>
    </Alta>
  );
}

function VariarB() {
  const [i, setI] = useState(2);
  const p = COMIDAS[i % COMIDAS.length];
  return (
    <Alta titulo="Tus comidas" subtitulo="¿Te lo comerías a mediodía?" sinSiguiente>
      <Tarjeta p={p} etiqueta="Comida" />
      <div className="flex items-center gap-2 rounded-control bg-accent/7 border border-accent/22 px-3 py-2">
        <Icon name="swap_horiz" size="s" className="flex-shrink-0 text-accent-ink" />
        <p className="font-sans text-caption text-ink-2">¿Te vale pero le cambiarías algo? Di <b className="text-ink">Vale</b>: en tu menú cambias el ingrediente que quieras.</p>
      </div>
      <TresBotones alPulsar={() => setI(i + 1)} />
      <PieDeRepaso hechas={7} total={20} texto="Comidas · 7 de 20" />
    </Alta>
  );
}

const INGREDIENTES = ['Garbanzos', 'Salmón', 'Rúcula', 'Rábanos', 'Aceite de oliva'];

function VariarC() {
  const [abierto, setAbierto] = useState(true);
  const [quita, setQuita] = useState<string[]>(['Salmón']);
  return (
    <Alta titulo="Tus comidas" subtitulo="¿Te lo comerías a mediodía?" sinSiguiente>
      <Tarjeta p={COMIDAS[2]} etiqueta="Comida" />
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { titulo: 'No', icono: 'block', clase: 'bg-surface border-danger text-danger' },
          { titulo: 'Con cambios', icono: 'swap_horiz', clase: abierto ? 'bg-raised border-accent text-accent-ink' : 'bg-surface border-control-line text-ink' },
          { titulo: 'Vale', icono: 'check', clase: 'bg-surface border-control-line text-ink' },
          { titulo: 'Siempre', icono: 'favorite', clase: 'bg-accent border-accent-press text-on-accent' },
        ].map(b => (
          <button key={b.titulo} type="button" onClick={() => b.titulo === 'Con cambios' && setAbierto(!abierto)}
            className={`flex flex-col items-center gap-1 py-3 rounded-control border font-sans text-caption font-bold transition-colors ${b.clase}`}>
            <Icon name={b.icono} size="l" />{b.titulo}
          </button>
        ))}
      </div>
      {abierto && (
        <div className="p-3 bg-bg border border-hairline rounded-control space-y-2">
          <p className="font-sans text-body-s text-ink">¿Qué le cambiarías?</p>
          <div className="flex flex-wrap gap-1.5">
            {INGREDIENTES.map(a => {
              const on = quita.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} onClick={() => setQuita(on ? quita.filter(x => x !== a) : [...quita, a])}
                  className={`px-3 py-2 rounded-control border font-sans text-label transition-colors ${on ? 'bg-surface border-danger text-danger line-through' : 'bg-raised border-strong text-ink-2'}`}>{a}</button>
              );
            })}
          </div>
          <Button variant="primary" fullWidth>Me vale sin salmón</Button>
        </div>
      )}
    </Alta>
  );
}

/* ═══ La página ════════════════════════════════════════════════════════════ */

function Seccion({ id, numero, titulo, children }: { id: string; numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-4">
      <h2 className="font-sans font-bold text-title-l text-ink">{numero}. {titulo}</h2>
      <div className="flex flex-wrap gap-8">{children}</div>
    </section>
  );
}

export default function RepasoAltaDevHarness() {
  return (
    <div className="min-h-screen bg-bg p-8 space-y-14">
      <div>
        <h1 className="font-sans font-bold text-display text-ink">Repaso de recetas en el alta · maquetas</h1>
        <p className="font-sans text-body-s text-ink-2">Paso nuevo tras «Cómo cocinas». Datos de ejemplo; se puede tocar.</p>
      </div>
      <Seccion id="repaso" numero={1} titulo="El repaso de platos">
        <Movil letra="A" nombre="Como hoy, con sus comidas" nota="La pantalla actual tal cual; solo cambian las tandas y el total."><RepasoA /></Movil>
        <Movil letra="B" nombre="Una comida cada vez" nota="Sin la fila de tandas: barra por tramos y cuenta de la comida en curso."><RepasoB /></Movil>
        <Movil letra="C" nombre="De seis en seis" nota="Rejilla: solo toca lo que quiere siempre o no quiere. Más rápido con 80."><RepasoC /></Movil>
        <Movil letra="✓" nombre="Elegida: una a una con «Con cambios»" nota="La B con el cuarto botón. Al tocarlo pregunta qué ingrediente quitaría."><RepasoD /></Movil>
      </Seccion>
      <Seccion id="pausa" numero={2} titulo="Entre tandas: preguntas y nota de Dani">
        <Movil letra="A" nombre="Nota dentro de la pregunta" nota="La nota sale al marcar «No me gustan»."><PausaA /></Movil>
        <Movil letra="B" nombre="Tarjeta de Dani" nota="La recomendación sustituye a la pregunta y propone tres formas de probarla."><PausaB /></Movil>
      </Seccion>
      <Seccion id="recom" numero={3} titulo="«Dani te recomienda»">
        <Movil letra="A" nombre="Un selector por fila" nota="No · Empezar · Objetivo en cada recomendación."><RecomA /></Movil>
        <Movil letra="B" nombre="Dos opciones con su cifra" nota="Cada nivel enseña lo que significa antes de elegirlo."><RecomB /></Movil>
        <Movil letra="C" nombre="Un ritmo para todo" nota="Elige el ritmo una vez y desmarca lo que no quiera."><RecomC /></Movil>
      </Seccion>
      <Seccion id="fruta" numero={4} titulo="Fruta">
        <Movil letra="A" nombre="Fichas" nota="Como las fichas del alta: un toque, dos toques."><FrutaA /></Movil>
        <Movil letra="B" nombre="Lista con dos botones" nota="Como el panel de gustos por grupos."><FrutaB /></Movil>
      </Seccion>
      <Seccion id="caprichos" numero={5} titulo="Caprichos, con buscar y escanear">
        <Movil letra="A" nombre="Como «Mis caprichos»" nota="El panel actual, con el escáner al lado de buscar."><CaprichosA /></Movil>
        <Movil letra="B" nombre="Sugeridos a un toque" nota="Los habituales ya a la vista; buscador y escáner arriba."><CaprichosB /></Movil>
        <Movil letra="C" nombre="El buscador" nota="Lo que se abre al buscar en A: resultados, escanear o apuntarlo a mano."><CaprichosC /></Movil>
      </Seccion>
      <Seccion id="muchas" numero={6} titulo="Cuando rechaza muchas (salta con 6 «no» en las últimas 8)">
        <Movil letra="A" nombre="Preguntar el porqué" nota="Cada motivo cambia lo que ve después."><MuchasA /></Movil>
        <Movil letra="B" nombre="Directo a los alimentos" nota="Enseña lo que se repite en lo rechazado y lo quita de golpe."><MuchasB /></Movil>
        <Movil letra="C" nombre="Que lo escriba" nota="Si al acabar la comida le valen menos de 5: lo cuenta y lo monta el coach."><MuchasC /></Movil>
      </Seccion>
      <Seccion id="variar" numero={7} titulo="Que sepa que las puede variar">
        <Movil letra="A" nombre="Aviso antes de empezar" nota="Pantalla previa al primer plato."><VariarA /></Movil>
        <Movil letra="B" nombre="Recordatorio en la tarjeta" nota="Una línea fija encima de los botones."><VariarB /></Movil>
        <Movil letra="C" nombre="Botón «Con cambios»" nota="Cuarto botón: dice qué le quitaría, y eso también es dato."><VariarC /></Movil>
      </Seccion>
    </div>
  );
}
