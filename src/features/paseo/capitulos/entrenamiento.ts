import type { CapituloPaseo } from '../tipos';

export const ENTRENAMIENTO: CapituloPaseo = {
  id: 'entrenamiento',
  titulo: 'Entrenamiento',
  icono: 'fitness_center',
  resumen: 'Tus rutinas, cómo apuntar cada serie y qué significa cada técnica.',
  minutos: 10,
  pasos: [
    // ── Rutinas ──────────────────────────────────────────────────────────────
    {
      id: 'rutinas', escena: 'rutinas', objetivo: 'nav-rutinas',
      titulo: 'Rutinas: tus entrenos',
      texto: [
        'Aquí están todas tus sesiones. Te las monto yo y se reparten por la semana.',
        'La idea de este capítulo es una sola: en cada serie apuntas kilos, repeticiones y RIR. Con eso yo sé cómo vas y decido cuándo subirte.',
      ],
    },
    {
      id: 'resumen', escena: 'rutinas', objetivo: 'texto:Esta semana:^2',
      titulo: 'Cómo llevas la semana',
      texto: ['Arriba, cuántas sesiones te quedan y cuántas llevas hechas esta semana.'],
    },
    {
      id: 'vista', escena: 'rutinas', objetivo: '[aria-label="Vista"]',
      titulo: 'Programa y Progresión',
      texto: ['«Programa» son tus sesiones. «Progresión» es cómo evolucionan tus cargas con el tiempo; te la enseño al final de este capítulo.'],
    },
    {
      id: 'filtros', escena: 'rutinas', objetivo: 'texto:Completados (^2',
      titulo: 'Qué sesiones ves',
      texto: ['Por defecto ves las de esta semana. «Completados» te enseña las que ya has hecho y «Todos», el historial entero.'],
    },
    {
      id: 'tarjeta', escena: 'rutinas', objetivo: 'texto:Hoy toca la sesión completa^4',
      titulo: 'La sesión de hoy',
      texto: [
        'La de hoy sale enmarcada en dorado. Cada tarjeta te dice el día, cuántos ejercicios tiene y en qué estado está.',
        'Con «Empezar» abres la sesión. Si la dejas a medias, el botón pasa a «Continuar» y no pierdes nada de lo apuntado.',
      ],
    },
    {
      id: 'nota-dia', escena: 'rutinas', objetivo: 'texto:Hoy toca la sesión completa^div',
      titulo: 'La nota del día',
      texto: ['Cuando un día tiene algo especial, te lo dejo escrito aquí, con la chincheta. Léela siempre antes de empezar.'],
    },
    {
      id: 'estados', escena: 'rutinas', objetivo: 'texto:=Pierna A^4 || texto:Hoy toca la sesión completa^4',
      titulo: 'Los estados de una sesión',
      texto: ['Cada sesión lleva su etiqueta:'],
      puntos: [
        'Hoy: la que toca hoy.',
        'Pendiente: todavía no ha llegado su día.',
        'Completado: hecha. Con «Editar» corriges un dato que apuntaste mal.',
        'No hecho: se pasó el día y no la hiciste. Te sale «Recuperar» para hacerla ahora.',
      ],
      consejo: 'Si un día no puedes entrenar, no pasa nada: recupérala cuando puedas en vez de saltártela.',
    },
    {
      id: 'fuera', escena: 'rutinas', objetivo: 'texto:¿Entrenas fuera esta semana?^section',
      titulo: 'Si entrenas fuera de tu gimnasio',
      texto: [
        'De viaje, en un hotel, en otro gimnasio… Marca aquí las sesiones que vas a hacer fuera.',
        'Cuentan igual, pero sus pesos no se comparan con los de tu gimnasio: otra máquina no pesa lo mismo, y así no te estropea la progresión.',
      ],
    },

    // ── La sesión: lo común a todos los ejercicios ───────────────────────────
    {
      id: 'sesion', escena: 'sesion-1', objetivo: 'texto:series hechas^header',
      titulo: 'Dentro de la sesión',
      texto: [
        'Ves un ejercicio por pantalla y pasas al siguiente deslizando o con «Siguiente». Arriba, por cuál vas y cuántas series llevas del total.',
        'El cronómetro empieza al abrir la sesión. Si sales de la app y vuelves, sigue todo como lo dejaste.',
      ],
    },
    {
      id: 'ejercicio', escena: 'sesion-1', objetivo: 'texto:=Press banca^3',
      titulo: 'Qué te pido en cada ejercicio',
      texto: ['Debajo del nombre, lo pautado: series por repeticiones y el RIR. Aquí, 1 serie de 6-8 y 2 series de 10-12.'],
      puntos: [
        'Toca el nombre para ver el vídeo del ejercicio. Míralo la primera vez.',
        '«Historial» te enseña lo que has hecho en ese ejercicio las últimas veces.',
      ],
    },
    {
      id: 'grabar', escena: 'sesion-1', objetivo: 'texto:Tu entrenador quiere que grabes^div',
      titulo: 'Cuando te pido que te grabes',
      texto: ['Si ves este aviso, graba esa serie con el móvil y mándamela por WhatsApp. Es como te corrijo la técnica sin estar contigo.'],
    },
    {
      id: 'calentamiento', escena: 'sesion-1', objetivo: 'texto:W1^tr + texto:W3^tr',
      titulo: 'Las series de calentamiento',
      texto: [
        'Las filas con la llama son tu calentamiento: los kilos y las repeticiones para llegar preparado a la primera serie de verdad.',
        'No cuentan como series y no hay que marcarlas. Hazlas y pasa a la serie 01.',
      ],
    },
    {
      id: 'tabla', escena: 'sesion-1', objetivo: 'texto:Top set^tr',
      titulo: 'Una fila por serie',
      texto: [
        'Cada fila es una serie: peso, repeticiones y RIR. Ya viene rellena con lo que hiciste la última vez, así que tú solo cambias lo que haya cambiado.',
        'La etiqueta te recuerda qué serie es. «Top set» es la serie pesada: pocas repeticiones y cerca del límite.',
      ],
    },
    {
      id: 'backoff', escena: 'sesion-1', objetivo: 'texto:Back-off^tr',
      titulo: 'Las series «Back-off»',
      texto: ['Después de la serie pesada, bajas el peso y haces más repeticiones. El rango y el RIR de cada serie los tienes arriba, junto al nombre.'],
    },
    {
      id: 'rir', escena: 'sesion-1', objetivo: 'texto:RIR 0: no te quedaba^div',
      titulo: 'El RIR, lo más importante que apuntas',
      texto: ['RIR son las repeticiones que te quedaban en la recámara al terminar la serie. Lo eliges en la fila, debajo del peso.'],
      puntos: [
        'RIR 2: podías hacer dos más con buena técnica.',
        'RIR 0: no te quedaba ninguna y paraste ahí.',
        'FALLO: intentaste otra y no salió. No es lo mismo que RIR 0.',
      ],
      consejo: 'Apunta lo que pasó de verdad, no lo que te pedí. Si te pido RIR 2 y te quedaban 4, pon 4: así sé que toca subirte el peso.',
    },
    {
      id: 'marcar', escena: 'sesion-1', objetivo: '[aria-label="Marcar serie como hecha"]',
      titulo: 'Marca la serie al terminarla',
      texto: [
        'Cuando acabes la serie, corrige el peso y las repeticiones si hace falta, elige el RIR y toca el círculo.',
        'Hazlo serie a serie, en el momento. Si lo dejas para el final, no te vas a acordar.',
      ],
    },
    {
      id: 'descanso', escena: 'sesion-descanso', objetivo: 'texto:=Descanso^3',
      titulo: 'El descanso empieza solo',
      texto: [
        'Al marcar la serie arranca la cuenta atrás con el descanso que te he puesto. «+15s» te da un poco más si lo necesitas.',
        'Respeta el descanso: recortarlo te quita repeticiones en la serie siguiente.',
      ],
      consejo: 'Entrando por el navegador, deja la app abierta durante el descanso: con el móvil bloqueado no avisa.',
    },
    {
      id: 'no-hecho', escena: 'sesion-1', objetivo: 'texto:¿No lo has hecho?^div',
      titulo: 'Si un ejercicio no lo haces',
      texto: ['Dime por qué con un toque: la máquina estaba ocupada, te molestaba algo, no tenías tiempo… Así no se queda como un hueco sin explicar y puedo buscarte alternativa.'],
    },
    {
      id: 'nota', escena: 'sesion-1', objetivo: 'texto:Tu nota (opcional) + css:textarea',
      titulo: 'Tu nota del ejercicio',
      texto: [
        'Si notas algo, escríbelo aquí: una molestia, que el peso se te quedó corto, que en tu gimnasio no está esa máquina.',
        'Lo leo y te contesto. No puedes cambiar un ejercicio por tu cuenta: dímelo en la nota y te lo cambio yo.',
      ],
    },
    {
      id: 'indicaciones', escena: 'sesion-1', objetivo: 'texto:Escápulas atrás^div',
      titulo: 'Mis indicaciones',
      texto: ['Con la chincheta, lo que quiero que tengas en la cabeza mientras haces ese ejercicio. Son pocas palabras: léelas antes de la primera serie.'],
    },

    // ── Ejercicio a ejercicio: lo que cambia ─────────────────────────────────
    {
      id: 'respuesta', escena: 'sesion-2', objetivo: 'texto:Tu nota de la última vez^2',
      titulo: 'Te contesto donde lo vas a ver',
      texto: [
        'La semana pasada Marcos me dejó una nota en este ejercicio. Hoy, al volver a hacerlo, le sale su nota y mi respuesta justo encima de la tabla.',
        'Por eso las notas sirven: no se pierden en un chat.',
      ],
    },
    {
      id: 'recomendacion', escena: 'sesion-3', objetivo: 'texto:te recomienda^2',
      titulo: 'Cuándo subir el peso',
      texto: [
        'No tienes que decidirlo tú. Cuando llegas al tope de repeticiones con margen, la app te sube el peso en la tabla y te lo dice aquí.',
        'Si el salto al siguiente peso es muy grande, te pide primero más repeticiones con el mismo.',
      ],
    },
    {
      id: 'dropset', escena: 'sesion-3', objetivo: 'texto:Última serie: 2 bajadas^div',
      titulo: 'Técnicas: la insignia te dice cuál y cuándo',
      texto: [
        'Algunos ejercicios llevan una técnica de intensidad. La insignia te dice cuál es y en qué serie va, casi siempre la última.',
        'Esta es un drop set: al acabar la última serie, sin descansar, bajas el peso y sigues.',
      ],
    },
    {
      id: 'bajadas', escena: 'sesion-3', objetivo: 'texto:Sin descanso · −25 %^2',
      titulo: 'Drop set: apunta cada bajada',
      texto: [
        'Haces la última serie, bajas el peso un 25 % y sigues hasta el fallo. Y otra vez. Cada bajada tiene su fila, con el peso ya calculado.',
        'Las bajadas cuentan para los kilos que mueves, pero no son series nuevas.',
      ],
    },
    {
      id: 'myoreps', escena: 'sesion-4', objetivo: 'texto:Última serie: activación^div',
      titulo: 'Myo-reps',
      texto: [
        'La última serie es la de activación: 12-15 repeticiones, cerca del fallo.',
        'Después descansas 20 segundos, haces 3-5 repeticiones, otros 20 segundos, otras 3-5… Así hasta 3-5 miniseries, o hasta que no llegues a 3.',
      ],
    },
    {
      id: 'miniseries', escena: 'sesion-4', objetivo: 'texto:20 s entre miniseries^2',
      titulo: 'Myo-reps: apunta las miniseries',
      texto: ['Cada miniserie, en su casilla: solo las repeticiones, el peso es el mismo. Con el «+» añades otra si la haces.'],
    },
    {
      id: 'fallo', escena: 'sesion-5', objetivo: 'texto:Última serie: hasta que la técnica se rompa^div',
      titulo: 'Al fallo',
      texto: [
        'Esta serie no va a un número de repeticiones: va hasta que la técnica se rompa.',
        'Apunta las repeticiones que salgan y en el RIR marca FALLO. La fila se pone en rojo: está bien, es lo que toca.',
      ],
    },
    {
      id: 'amrap', escena: 'sesion-6', objetivo: 'texto:Última serie: todas las repeticiones^div',
      titulo: 'AMRAP',
      texto: [
        'Significa «todas las repeticiones que puedas», con buena técnica. Suele ir en semanas de test.',
        'Me sirve para medir cómo vas de fuerza: apunta el número exacto que saques.',
      ],
    },

    // ── Cierre ───────────────────────────────────────────────────────────────
    {
      id: 'cierre-ejercicio', escena: 'sesion-cierre', objetivo: 'texto:cerrado^2 + texto:Volumen^2',
      titulo: 'Al terminar cada ejercicio',
      texto: [
        'Cuando marcas todas las series, el ejercicio se cierra y te dice cómo ha ido frente a la última vez. Si has batido un récord, sale aquí.',
        'Con «Editar» lo vuelves a abrir si apuntaste algo mal.',
      ],
      consejo: '«Igual que la última vez» no es estancarse. Lo que cuenta es cómo vas en varias semanas.',
    },
    {
      id: 'que-te-paro', escena: 'sesion-cierre', objetivo: 'texto:¿Qué te ha parado^1',
      titulo: '¿Qué te ha parado?',
      texto: ['Un toque y me dices por qué acabó la última serie. No es lo mismo que te pare el músculo que el agarre, el aire o una molestia: según lo que marques, ajusto una cosa u otra.'],
    },
    {
      id: 'nota-coach', escena: 'sesion-cierre', objetivo: 'texto:Nota para tu coach^1',
      titulo: 'Y si quieres, una nota rápida',
      texto: ['Puedes escribirme o tocar una de las frases hechas: «Me sobró una rep», «Molestia leve», «Buena técnica», «Mucho peso». Con eso me vale.'],
    },
    {
      id: 'terminar', escena: 'sesion-6', objetivo: 'texto:=Terminar sesión^button',
      titulo: 'Terminar la sesión',
      texto: ['En el último ejercicio aparece «Terminar sesión». Dale siempre: es lo que guarda el entreno y me lo manda. Si cierras la app sin terminar, se queda como borrador.'],
    },
    {
      id: 'resumen-final', escena: 'sesion-fin', objetivo: 'hoja>texto:kg movidos^2',
      titulo: 'Tu resumen',
      texto: ['Al terminar ves lo que has hecho: series, kilos movidos y cuánto ha durado.'],
    },
    {
      id: 'cansancio', escena: 'sesion-fin', objetivo: 'hoja>texto:¿Cómo de cansado sales?^1',
      titulo: 'Una última pregunta',
      texto: ['Cómo de cansado sales, de 0 a 10. Es un toque, y con eso vigilo que la carga de la semana no se te vaya de las manos.'],
    },
    {
      id: 'progresion', escena: 'progresion', objetivo: 'texto:1RM est.^2',
      titulo: 'Progresión: cómo suben tus cargas',
      texto: ['Aquí ves tu evolución. Eliges qué mirar: los kilos totales, tu fuerza máxima estimada en un ejercicio, las repeticiones o las series.'],
      consejo: 'Los días que sientas que no avanzas, mira esta gráfica. Suele decir otra cosa.',
    },
    {
      id: 'sesiones', escena: 'progresion', objetivo: 'texto:=Sesiones^1',
      titulo: 'Todas tus sesiones',
      texto: ['Debajo, cada sesión que has hecho con su duración, sus series, sus repeticiones y los kilos movidos.'],
    },
    {
      id: 'novedades', escena: 'rutinas',
      titulo: 'Cuando cambio algo de tu entreno',
      texto: [
        'Si una semana te subo una serie, te cambio el RIR o toca descarga, al empezar la sesión te sale un aviso con lo que cambia, y esos ejercicios llevan la marca «Nuevo».',
        'Léelo y dale a «Entendido». No tienes que hacer nada más.',
      ],
    },
  ],
};
