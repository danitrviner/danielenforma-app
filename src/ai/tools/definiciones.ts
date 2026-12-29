// Definiciones de las tools del asistente (JSON Schema para la Messages API)
// y la etiqueta de estado que ve el coach mientras una se ejecuta. Mantener el
// orden y el contenido estables: forman parte del prefijo cacheado del prompt.
// Sin lógica: lo que ejecuta cada tool vive en lectores.ts / propuestas.ts y
// lo despacha despachador.ts.

// Objetivo del día y comidas de una dieta, en gramos (10-2026). Compartido por
// propose_diet_update y las dietas nuevas de propose_nutrition_program.
const ESQUEMA_OBJETIVO = {
  type: 'object',
  description: 'Objetivo del día en GRAMOS; las kcal salen solas (P×4 + HC×4 + G×9). Ej. {"proteina_g":160,"hidratos_g":220,"grasa_g":70} ≈ 2150 kcal. Criterio de Dani: proteína 1,6-2,2 g/kg de peso (2,0-2,4 en déficit profundo), grasa ≥ 0,6 g/kg y ≥ 15 % de las kcal, déficit ≤ 700 kcal frente al gasto salvo pérdida acelerada; fuera de eso la propuesta se rechaza o vuelve con aviso.',
  properties: {
    proteina_g: { type: 'number' },
    hidratos_g: { type: 'number' },
    grasa_g: { type: 'number' },
    kcal: { type: 'number', description: 'Opcional: si la mandas, se comprueba que cuadre con los gramos' },
  },
  required: ['proteina_g', 'hidratos_g', 'grasa_g'],
} as const;

const ESQUEMA_COMIDAS = {
  type: 'array',
  description: 'Solo si Dani lo pide: comidas con sus alimentos. Lo que sumen —con los macros REALES de cada cosa— debe cuadrar con el objetivo (±10 %). Cada alimento es UNA de estas cuatro cosas: un alimento del banco (foodLabel), un alimento propio del atleta (alimento_propio_id), una receta (receta_id) o un producto suelto con los datos de su etiqueta (producto).',
  items: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            foodLabel: { type: 'string', description: 'Etiqueta EXACTA de get_food_library (o de un alimento propio del atleta)' },
            alimento_propio_id: { type: 'string', description: 'Id de un alimento que el atleta se guardó (get_alimentos_atleta). Con gramos.' },
            receta_id: { type: 'string', description: 'Id de una receta del atleta (get_recetas_atleta) o del recetario (get_recetario). Con raciones (por defecto 1).' },
            producto: {
              type: 'object',
              description: 'Un producto que no está en ningún sitio, con lo que pone su etiqueta (por ejemplo, de una foto que pasa Dani). Con gramos.',
              properties: {
                nombre: { type: 'string' },
                por100g: {
                  type: 'object',
                  properties: { kcal: { type: 'number' }, p: { type: 'number', description: 'Proteína, g por 100 g' }, hc: { type: 'number', description: 'Hidratos, g por 100 g' }, g: { type: 'number', description: 'Grasa, g por 100 g' } },
                  required: ['p', 'hc', 'g'],
                },
              },
              required: ['nombre', 'por100g'],
            },
            gramos: { type: 'number', description: 'Gramos del alimento' },
            raciones: { type: 'number', description: 'Raciones de una receta (0,25 a 4), o de un alimento sin pesar (medidas caseras)' },
          },
        },
      },
    },
    required: ['name', 'items'],
  },
} as const;

// Definiciones que se envían a la API en cada petición. Mantener el orden y el
// contenido estables: forman parte del prefijo cacheado del prompt.
export const TOOL_DEFINITIONS = [
  {
    name: 'get_client_brief',
    description:
      'TODO el contexto de un cliente en UNA llamada, según la tarea: estado del montaje por fases, ficha viva, resumen (peso, adherencia, dietas, mesociclo), el alta entera, el plan (roadmap, periodización, tareas), la dieta activa, los entrenos de las últimas 4 semanas, los check-ins, las tendencias de cuestionarios y lo que Dani corrige a mano. Es la PRIMERA llamada de "montar el primer mes", "preparar la revisión" y "montar el mes siguiente"; sustituye a encadenar get_client_overview + get_onboarding + get_athlete_dossier + get_plan_context + get_diet + get_training_history + get_checkins una a una. Después de esto no vuelvas a pedir esas piezas por separado: ya las tienes.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        tarea: {
          type: 'string',
          enum: ['mes_nuevo', 'revision', 'renovar_mes'],
          description: 'Qué vas a hacer con el cliente: decide qué secciones trae el brief. "mes_nuevo" = alta + ficha + estado; "revision" = plan en marcha + entrenos + check-ins + cuestionarios; "renovar_mes" = todo.',
        },
      },
      required: ['athlete_email', 'tarea'],
    },
  },
  {
    name: 'list_clients',
    description:
      'Lista todos los clientes con su estado de un vistazo: último check-in, check-ins pendientes de feedback, peso actual/objetivo y % de setup. Úsala para preguntas tipo "¿qué clientes necesitan atención?" o para resolver un nombre a su email.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_client_overview',
    description:
      'Resumen completo de un cliente: perfil, onboarding relevante, tendencia de peso (28 días), kcal de mantenimiento estimadas, adherencia (entrenos + check-ins, 4 semanas), dietas activas y mesociclo actual (con su tipo de bloque, la hipótesis de cada zona prioritaria y el mapa de respuesta del atleta si hay cierres firmados). Punto de partida antes de analizar o proponer nada.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente (resuélvelo antes con list_clients si solo tienes el nombre)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_onboarding',
    description:
      'El alta ENTERA del atleta, tal y como la contestó él: salud (lesión actual con su intensidad y los gestos que le duelen, lesiones pasadas, medicación, cirugías), disponibilidad real (días que puede entrenar por semana y minutos por sesión), material, ejercicios que le gustan y los que odia, técnica y experiencia, nutrición (comidas al día, apetito, relación con la comida, suplementos, alimentos que le gustan/no le gustan/alergias), descanso y estrés, hasta dónde quiere cambiar sus hábitos y en qué áreas se deja ayudar, qué espera de su entrenador, y las respuestas a las preguntas propias de la plantilla de Dani. get_client_overview solo trae un resumen: llama a ESTA antes de montarle el plan por primera vez, antes de proponer ejercicios y siempre que el porqué de una decisión esté en su historia y no en sus números.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_training_history',
    description:
      'Métricas de entrenamiento de un cliente calculadas por el motor determinista: sesiones, tonelaje vs ventana anterior, rendimiento por grupo muscular y por ejercicio (e1RM con la fórmula de CDG, PRs). Ventana en semanas terminando hoy. `ejerciciosCambiados` dice qué ejercicios pautados cambió el atleta por una variante en la sesión («solo hoy»), por cuál y qué días: los números ya cuentan el que hizo de verdad.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        weeks: { type: 'number', description: 'Semanas hacia atrás (por defecto 4, máx 16)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_revision_engine',
    description:
      'La Revisión del atleta tal y como la ve Dani en su pantalla: patrones de movimiento, qué ejercicio sube y cuál baja, series por grupo contra lo programado, sueño/estrés/agujetas crónicas, lo que ha comido frente a su cupo y los TITULARES ya ordenados por lo que cambia una decisión. Es la PRIMERA llamada de la tarea "revision", después de get_client_brief. Usa esto en vez de get_training_history + get_checkins por separado: son los mismos datos pasados por el mismo motor que ve Dani, así que lo que le digas al cliente coincide con lo que él tiene delante en el vídeo. En `entreno.ejerciciosCambiados` van los ejercicios pautados que el atleta cambió por una variante en la sesión, por cuál y qué días; si uno se repite, pregúntale por qué (máquina ocupada, molestia) antes de proponer cambiarlo en el plan.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        periodo: {
          type: 'string',
          enum: ['7d', '14d', 'bloque'],
          description: 'Ventana a revisar. Por defecto el bloque en curso si lo hay, y si no 7 días.',
        },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_volume_suggestion',
    description:
      'El reparto de series por grupo que propone el MOTOR de Dani, con el porqué de cada número. Es el mismo que sale al pulsar «Sugerir volumen» en el editor de mesociclos: parte de los umbrales por grupo de su doctrina, de los días que entrena, del reparto elegido y de lo que pasó en el bloque anterior (series hechas, progresión, y lo que el atleta pidió priorizar al cerrarlo). Llámala ANTES de propose_mesocycle y usa sus números como punto de partida en vez de inventarlos: si te desvías de uno, di por qué.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        dias_por_semana: { type: 'number', description: 'Sesiones del microciclo. Por defecto las del bloque en curso, o 4.' },
        nivel: { type: 'string', enum: ['principiante', 'intermedio', 'avanzado'], description: 'Por defecto, el del alta.' },
        intencion: {
          type: 'string',
          enum: ['conservador', 'estandar', 'agresivo'],
          description: 'Cuánto apretar. Por defecto "estandar". Una recuperación mala lo fuerza a conservador solo.',
        },
        prioridades: {
          type: 'object',
          description: 'Grupos a subir o bajar: { "pecho": "alta", "gemelo": "baja" }. Lo que no se diga queda en "media".',
        },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_diet',
    description:
      'Dietas del cliente: objetivo del día en kcal y gramos de proteína, hidratos y grasa, lo que suman los alimentos colocados en sus comidas (si los hay) y la periodización nutricional (fases) si existe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_checkins',
    description:
      'Últimos check-ins de un cliente (id, peso, ánimo, adherencia autodeclarada, notas y si ya tienen feedback del coach) más sus respuestas recientes de cuestionarios, cada una con su response_id (el que pide propose_respuesta_revision) y si Dani ya la contestó. Usa el id del check-in devuelto aquí para draft_checkin_feedback.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        limit: { type: 'number', description: 'Cuántos check-ins devolver (por defecto 8, máx 20)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_questionnaire_trends',
    description:
      'Series semanales (media + nº de respuestas por semana) de las preguntas numéricas/escala/medida de los cuestionarios de un cliente — sueño, estrés, dolor, DOM\'s, motivación, perímetros, etc. A diferencia de get_checkins (que solo da las últimas respuestas sueltas), esto da tendencia en el tiempo. Úsala para detectar patrones (ej. estrés subiendo, sueño empeorando) antes de escribir un reporte o proponer un cambio.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        question_ids: { type: 'array', items: { type: 'string' }, description: 'Limita a estos ids de pregunta (opcional; si se omite, devuelve todas las graficables con datos en la ventana)' },
        weeks: { type: 'number', description: 'Semanas hacia atrás (por defecto 8, máx 26)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'generate_report_draft',
    description:
      'Genera un borrador de reporte de entrenamiento con el motor determinista de la app (mismos números que "Análisis > Reportes") y lo guarda como draft — el atleta NUNCA lo ve hasta que Dani lo revise y lo envíe manualmente desde esa pantalla. Aporta SIEMPRE un `intro` personalizado y humano para ESE atleta (mira antes get_client_overview / get_training_history / get_checkins para anclarlo en su semana, su objetivo y algo concreto suyo; sigue las reglas de "Cómo escribir"). El resto de datos vienen del motor.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        period_days: { type: 'number', description: 'Ventana del reporte: 7 o 14 días (por defecto 7)' },
        intro: { type: 'string', description: 'Texto de introducción en español para el reporte (opcional; si se omite se usa el narrativo automático de la app)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_food_library',
    description:
      'Lista los alimentos generales de la app: etiqueta exacta, grupo, ración habitual y kcal/macros por 100 g y por ración. Úsala SIEMPRE antes de poner alimentos en una dieta — foodLabel debe coincidir EXACTO con una de estas etiquetas.',
    input_schema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['OMNIVORO', 'VEGANO', 'SIN_PESAR'], description: 'Filtra por modo de dieta' },
        grupo: { type: 'string', enum: ['hidratos', 'proteinas', 'grasas', 'mixtos'], description: 'Filtra por grupo' },
      },
      required: [],
    },
  },
  {
    name: 'propose_diet_update',
    description:
      'Crea una PROPUESTA de dieta (nueva o ajuste de una existente) con su objetivo del día en gramos de proteína, hidratos y grasa. En las comidas caben alimentos del banco (foodLabel), alimentos propios del atleta (alimento_propio_id, de get_alimentos_atleta), recetas suyas o del recetario (receta_id) y productos sueltos con sus valores por 100 g (producto, p. ej. de una etiqueta o una captura); la respuesta dice cuánto suman las comidas con sus macros reales frente al objetivo. Se valida automáticamente (gramos, kcal, alimentos reconocidos, comidas vs objetivo); si hay errores los recibes de vuelta para corregir antes de reintentar. Si AJUSTAS las kcal de una dieta que ya lleva (base_diet_id), se aplica la regla de Dani y lo que no la cumple se rechaza: solo con adherencia de las dos últimas semanas de al menos el 70 %, en pasos de 50 y nunca más de 400 de golpe. NUNCA se guarda como dieta real: Dani la aprueba o rechaza desde el panel.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        base_diet_id: { type: 'string', description: 'Id de la dieta que se ajusta (opcional; omítelo si es una dieta nueva)' },
        name: { type: 'string', description: 'Nombre de la dieta' },
        objetivo: ESQUEMA_OBJETIVO,
        meals: ESQUEMA_COMIDAS,
        rationale: { type: 'string', description: 'Justificación breve para Dani (no la ve el atleta)' },
        expediente_datos: { type: 'string', description: 'En qué datos concretos te has apoyado (qué has mirado y qué has visto). Se guarda con la propuesta.' },
        expediente_huecos: { type: 'string', description: 'Qué NO sabías al proponer esto y has tenido que asumir.' },
        expediente_preguntas: { type: 'array', items: { type: 'string' }, description: 'Preguntas que quedan abiertas después de esta propuesta.' },
        expediente_esperado: { type: 'string', description: 'Qué esperas ver, en cuánto tiempo, y qué harías si no pasa.' },
      },
      required: ['athlete_email', 'name', 'objetivo'],
    },
  },
  {
    name: 'search_knowledge',
    description:
      'Busca en la bóveda de metodología del coach (apuntes internos de entrenamiento y nutrición basados en evidencia) por palabras clave. Consúltala para fundamentar decisiones de entrenamiento/nutrición con el criterio propio de Dani antes de proponer dietas, mesociclos o escribir reportes. IMPORTANTE: los apuntes son material interno de cursos — PARAFRASEA y aplica los principios, nunca copies el texto literal ni lo cites hacia el atleta.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Términos de búsqueda, ej. "descanso entre series hipertrofia" o "proteína recomposición"' },
        folder: { type: 'string', enum: ['entrenamiento', 'nutricion'], description: 'Limita a un área (opcional)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_exercise_library',
    description:
      'Lista los ejercicios disponibles (nombre, grupo muscular, tipo, material). Úsala como referencia al planificar el reparto de volumen; el mesociclo se define por SERIES por grupo muscular, no por ejercicios concretos.',
    input_schema: {
      type: 'object',
      properties: {
        muscle_group: { type: 'string', description: 'Filtra por grupo muscular (ej. pecho, dorsal, cuadriceps…)' },
      },
      required: [],
    },
  },
  {
    name: 'get_exercise_usage',
    description:
      'Cómo programa Dani DE VERDAD, sacado de las rutinas que ya ha montado él. Por grupo muscular: qué ejercicios elige y con qué frecuencia, en qué posición de la sesión los pone, y las series/reps/RIR y descanso que les suele poner. Con athlete_email lo acota a ese atleta (lo que ya ha hecho con él) y añade lo que el atleta odia o prefiere. Sin él, es el patrón de Dani con toda su cartera. Llámala SIEMPRE antes de proponer ejercicios concretos: el catálogo (get_exercise_library) dice qué existe, esto dice qué usa él.',
    input_schema: {
      type: 'object',
      properties: {
        muscle_group: { type: 'string', description: 'Filtra por grupo muscular (ej. pecho, dorsal, cuadriceps…)' },
        athlete_email: { type: 'string', description: 'Opcional: acota a las rutinas de ese atleta' },
      },
      required: [],
    },
  },
  {
    name: 'get_coach_adjustments',
    description:
      'Qué corrige Dani a mano DESPUÉS de aprobar tus propuestas, en toda su cartera: los retoques uno a uno y los patrones que se repiten (ej. "dorsal: sube series sobre lo propuesto (5 veces)"). Es la señal más honesta de su criterio — no lo que dice que quiere, lo que corrige. Llámala antes de proponer un mesociclo, un bloque o una dieta: si un patrón lleva repitiéndose, aplícalo YA en la propuesta en vez de hacérselo corregir otra vez. Con athlete_email lo acota a ese atleta.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Opcional: solo los ajustes hechos en ese atleta' },
      },
      required: [],
    },
  },
  {
    name: 'calcular_reparto',
    description:
      'La CALCULADORA DE REPARTO de Dani (la misma de Mesociclo › Distribución): le das los días de la semana que entrena el atleta y cuántas veces por semana quieres tocar cada grupo, y devuelve 3-4 repartos que cumplen esas frecuencias EXACTAS (empuje/tirón/pierna, torso/pierna, torso/pierna/brazo-hombro, por patrones, cuerpo completo), con las series de cada sesión, los avisos (sesiones demasiado largas, grupos en días seguidos) y cuál encaja mejor. Si el atleta ya tiene mesociclo, también su reparto actual medido contra lo que pides. Frecuencias «y media» (1,5×) dan un ciclo de 14 días con los mismos días las dos semanas. Úsala SIEMPRE antes de proponer un mesociclo para decidir el reparto, en vez de elegirlo de memoria; luego pasa el "reparto" de la opción elegida a propose_mesocycle.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Opcional: toma las series del bloque en curso, su fecha de inicio y lo compara con su reparto actual.' },
        dias_semana: { type: 'array', items: { type: 'string' }, description: 'Días en que entrena: ["L","M","X","V","S"] (también "lunes"…).' },
        frecuencias: { type: 'object', description: 'Veces por semana por grupo, en pasos de 0,5: {"pecho":1.5,"dorsal":2,…}. Los grupos que no pongas salen de su volumen (series ÷ 6). 0 = ese grupo no entra.' },
        series: { type: 'object', description: 'Opcional: series semanales por grupo {"pecho":12,…}. Por defecto, las del mesociclo en curso del atleta.' },
        max_series_sesion: { type: 'number', description: 'Tope de series de una sesión (por defecto 23, el de Dani).' },
        max_series_grupo_sesion: { type: 'number', description: 'Tope de series de un grupo en una sesión (por defecto 8).' },
      },
      required: ['dias_semana', 'frecuencias'],
    },
  },
  {
    name: 'list_mis_repartos',
    description: 'Los repartos que Dani ha guardado en «Mis repartos» (Mesociclo › Distribución) para reutilizar. Cada uno va en la misma forma que acepta propose_mesocycle en "reparto". Míralos antes de inventar uno: si alguno encaja, úsalo y dilo.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'propose_mesocycle',
    description:
      'Crea una PROPUESTA de mesociclo (bloque de entrenamiento) con series semanales objetivo por grupo muscular. Se valida automáticamente (grupos válidos, series 0–25, volumen razonable para los días). NUNCA se crea el mesociclo real: Dani lo aprueba o rechaza desde el panel. Antes conviene mirar get_training_history y, si hubo bloque anterior, get_cierre_bloque (qué se apostó en cada zona y qué salió): el bloque nuevo arranca donde acabó el anterior. Cada grupo lleva uno de cuatro niveles en priority (alta = especializar, media = desarrollar, baja = mantener a la mitad, ignorar = fuera). La hipótesis de cada zona prioritaria (a qué se apuesta y con qué mejora medible se dará por buena) la fija Dani al abrir el bloque: escríbesela tú en rationale y en expediente_esperado. Aquí no se programan descargas: van por señales, no por calendario. Solo defines el reparto de volumen; los entrenamientos concretos (ejercicios por día) los materializa Dani después en la app.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        weeks: { type: 'number', description: 'Duración en semanas (1–24). Por defecto 12, el bloque estándar de Dani (8 en un primer bloque); menos de 8 solo con un motivo que digas en rationale.' },
        days_per_week: { type: 'number', description: 'Sesiones por ciclo (1–14). Hasta 7 es una semana normal; por encima, el ciclo se repite cada N días. Con reparto, las sesiones de su ciclo (10 en uno de 14 días con 5 días/semana).' },
        objective: { type: 'string', description: 'Objetivo del bloque, ej. "Hipertrofia — énfasis espalda"' },
        start_date: { type: 'string', description: 'Fecha de inicio YYYY-MM-DD (opcional; por defecto hoy)' },
        tipo_bloque: {
          type: 'string', enum: ['primer', 'desarrollo', 'especializacion', 'mantenimiento'],
          description: 'Tipo de bloque. "primer": el primero del atleta, para aprender los ejercicios y encontrar el punto de partida (8 semanas, sin grupos en "alta"). "desarrollo": sube el estímulo de las zonas prioritarias (lo normal, hasta 3; con 4 o más la app avisa pero no lo impide) y sostiene el resto. "especializacion": todo a UNA zona; lo habitual es llevar el resto a "baja" para dejarle sitio, pero eso lo decide Dani: recomiéndalo en rationale, no lo des por hecho. "mantenimiento": conservar lo ganado con la mitad de trabajo, sin prioridades. Ponlo siempre y di en rationale por qué ese.',
        },
        semana1_reducida: { type: 'boolean', description: 'Empezar con la semana 1 reducida (un 5-10 % por debajo de donde acabó el bloque anterior). Por defecto NO: el bloque arranca donde acabó el anterior. Ponla a true solo si hay ejercicios nuevos o vuelve de un parón de más de 3 semanas, y dilo en rationale. En un primer bloque va encendida sola.' },
        reparto: {
          type: 'object',
          description: 'Opcional pero recomendado: el reparto de días, tal cual lo devuelven calcular_reparto o list_mis_repartos: {"nombre":"…","dias":[{"tipo":"Empuje","grupos":["pecho","triceps"]},{"tipo":"Descanso"},…],"frecuencias":{…}}. Un elemento por día del ciclo, en orden; los libres con tipo "Descanso". Con él, days_per_week tiene que ser su número de sesiones, el ciclo dura sus días y la distribución de series sale ya hecha.',
        },
        groups: {
          type: 'object',
          description: 'Series semanales objetivo por grupo muscular. Solo incluye los grupos que se entrenan. Ej: {"pecho":{"series":12,"priority":"alta"},"dorsal":{"series":14,"priority":"media"},"gemelo":{"series":4,"priority":"baja"},"antebrazo":{"series":0,"priority":"ignorar"}}. Grupos válidos: pecho, dorsal, trapecio, deltoide_ant, deltoide_lat, deltoide_post, biceps, triceps, antebrazo, cuadriceps, isquios, gluteo, aductores, gemelo, core, lumbares, rotadores.',
          additionalProperties: {
            type: 'object',
            properties: {
              series: { type: 'number' },
              priority: { type: 'string', enum: ['alta', 'media', 'baja', 'ignorar'], description: 'alta = especializar (zona prioritaria del bloque) · media = desarrollar · baja = mantener, con la MITAD de las series que hacía · ignorar = 0 series, fuera del bloque.' },
            },
            required: ['series'],
          },
        },
        rationale: { type: 'string', description: 'Justificación breve para Dani (no la ve el atleta)' },
        expediente_datos: { type: 'string', description: 'En qué datos concretos te has apoyado (qué has mirado y qué has visto). Se guarda con la propuesta.' },
        expediente_huecos: { type: 'string', description: 'Qué NO sabías al proponer esto y has tenido que asumir.' },
        expediente_preguntas: { type: 'array', items: { type: 'string' }, description: 'Preguntas que quedan abiertas después de esta propuesta.' },
        expediente_esperado: { type: 'string', description: 'Qué esperas ver, en cuánto tiempo, y qué harías si no pasa.' },
      },
      required: ['athlete_email', 'days_per_week', 'objective', 'groups'],
    },
  },
  {
    name: 'propose_workout_days',
    description:
      'Crea una PROPUESTA con las SESIONES completas de un mesociclo que YA existe: cada día con sus ejercicios en orden, series, reps, RIR y descanso. Nunca se guarda sola — Dani la revisa, la edita si quiere y la aprueba; al aprobar, cada día se guarda como la rutina de ese día del mesociclo (si ya había una, se reescribe conservando su id, así el calendario del atleta no se rompe). Antes de llamarla, OBLIGATORIO: get_onboarding (material, minutos por sesión, lesiones, ejercicios que odia) y get_exercise_usage (qué ejercicios elige Dani y con qué series/reps/RIR). Los nombres de ejercicio deben coincidir EXACTO con el catálogo; si no, la tool te devuelve los errores y las alternativas para que corrijas.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Mesociclo al que pertenecen las sesiones. Si lo omites se usa el más reciente del atleta y se te dice cuál.' },
        days: {
          type: 'array',
          description: 'Una entrada por sesión del microciclo. Puedes mandar solo algunos días si solo cambias esos.',
          items: {
            type: 'object',
            properties: {
              day_index: { type: 'number', description: 'Sesión del ciclo, empezando en 0' },
              name: { type: 'string', description: 'Nombre de la sesión ("Torso", "Empuje"). Si falta, se nombra como lo hace la app.' },
              exercises: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    exercise: { type: 'string', description: 'Nombre EXACTO del catálogo (get_exercise_library)' },
                    sets: { type: 'number', description: 'Series efectivas, 1–10' },
                    reps: { type: 'string', description: 'Rango ("8-10"), número ("12") o "AMRAP"' },
                    rir: { type: 'number', description: 'Reps en reserva, 0–5' },
                    rest_seconds: { type: 'number', description: 'Descanso entre series, 0–600' },
                    notes: { type: 'string', description: 'Nota corta para el atleta (opcional): un matiz de ejecución, no un párrafo' },
                    tecnica: { type: 'string', enum: ['myoreps', 'dropset', 'amrap', 'ninguna'], description: 'Técnica de intensidad (opcional). Si la omites y la sesión ya existía, el ejercicio CONSERVA la técnica que tenía; "ninguna" la quita. El fallo no es técnica: va en el RIR (0).' },
                    tecnica_series: { description: 'En qué series va la técnica (opcional): "ultima" (por defecto), "todas" o una lista de números de serie (1 = la primera).', anyOf: [{ type: 'string', enum: ['ultima', 'todas'] }, { type: 'array', items: { type: 'number' } }] },
                  },
                  required: ['exercise', 'sets', 'reps', 'rir'],
                },
              },
            },
            required: ['day_index', 'exercises'],
          },
        },
        rationale: { type: 'string', description: 'Por qué estas sesiones y no otras. Para Dani, no lo ve el atleta.' },
        expediente_datos: { type: 'string' },
        expediente_huecos: { type: 'string' },
        expediente_preguntas: { type: 'array', items: { type: 'string' } },
        expediente_esperado: { type: 'string' },
      },
      required: ['athlete_email', 'days'],
    },
  },
  {
    name: 'propose_periodization_block',
    description:
      'Crea una PROPUESTA de bloque completo periodizado (Bloque H2.1): el mesociclo (igual que propose_mesocycle: tipo de bloque, cuatro niveles por grupo y semana 1 reducida solo si toca) MÁS la cadencia de revisiones (check-ins) que se programarán automáticamente durante el bloque. Al aprobar, Dani obtiene de golpe el mesociclo y todas sus revisiones ya en el calendario — nada se aplica sin su aprobación. NO incluye las reglas de progresión por ejercicio ni cambios de dieta: esos se configuran después, cuando el mesociclo ya tiene entrenamientos generados. Usa get_training_history y get_questionnaire_trends antes de proponer, para que la cadencia de revisiones responda a cómo le ha ido al atleta, no a un patrón genérico. Las descargas y las semanas puente NO se programan aquí por calendario: se deciden por señales cuando aparecen (propose_week_plan) y quitan volumen, nunca intensidad.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        weeks: { type: 'number', description: 'Duración en semanas (1–24). Por defecto 12, el bloque estándar de Dani (8 en un primer bloque); menos de 8 solo con un motivo que digas en rationale.' },
        days_per_week: { type: 'number', description: 'Sesiones por ciclo (1–14). Hasta 7 es una semana normal; por encima, el ciclo se repite cada N días. Con reparto, las sesiones de su ciclo (10 en uno de 14 días con 5 días/semana).' },
        objective: { type: 'string', description: 'Objetivo del bloque, ej. "Hipertrofia — énfasis espalda"' },
        start_date: { type: 'string', description: 'Fecha de inicio YYYY-MM-DD (opcional; por defecto hoy)' },
        deload_week: { type: 'number', description: 'En desuso: se sigue aceptando por compatibilidad, pero NO lo uses al crear un bloque. La descarga no va por calendario.' },
        tipo_bloque: {
          type: 'string', enum: ['primer', 'desarrollo', 'especializacion', 'mantenimiento'],
          description: 'Tipo de bloque. "primer": el primero del atleta, para aprender los ejercicios y encontrar el punto de partida (8 semanas, sin grupos en "alta"). "desarrollo": sube el estímulo de las zonas prioritarias (lo normal, hasta 3; con 4 o más la app avisa pero no lo impide) y sostiene el resto. "especializacion": todo a UNA zona; lo habitual es llevar el resto a "baja" para dejarle sitio, pero eso lo decide Dani: recomiéndalo en rationale, no lo des por hecho. "mantenimiento": conservar lo ganado con la mitad de trabajo, sin prioridades. Ponlo siempre y di en rationale por qué ese.',
        },
        semana1_reducida: { type: 'boolean', description: 'Empezar con la semana 1 reducida (un 5-10 % por debajo de donde acabó el bloque anterior). Por defecto NO: el bloque arranca donde acabó el anterior. Ponla a true solo si hay ejercicios nuevos o vuelve de un parón de más de 3 semanas, y dilo en rationale. En un primer bloque va encendida sola.' },
        review_cadence_weeks: { type: 'number', description: 'Cada cuántas semanas se programa una revisión durante el bloque (ej. 2 = una cada 2 semanas). La primera cae en esa misma semana, la última no más tarde que el fin del bloque.' },
        review_type: { type: 'string', enum: ['revision', 'cuestionario', 'foto'], description: 'Tipo de revisión a programar en la cadencia.' },
        groups: {
          type: 'object',
          description: 'Series semanales objetivo por grupo muscular y su nivel (priority). Incluye los grupos que se entrenan y los que el bloque ignora a propósito. Grupos válidos: pecho, dorsal, trapecio, deltoide_ant, deltoide_lat, deltoide_post, biceps, triceps, antebrazo, cuadriceps, isquios, gluteo, aductores, gemelo, core, lumbares, rotadores.',
          additionalProperties: {
            type: 'object',
            properties: {
              series: { type: 'number' },
              priority: { type: 'string', enum: ['alta', 'media', 'baja', 'ignorar'], description: 'alta = especializar (zona prioritaria del bloque) · media = desarrollar · baja = mantener, con la MITAD de las series que hacía · ignorar = 0 series, fuera del bloque.' },
            },
            required: ['series'],
          },
        },
        rationale: { type: 'string', description: 'Justificación breve para Dani, incluyendo la hipótesis de cada zona prioritaria (a qué se apuesta y con qué mejora medible se dará por buena) y cómo debería subir el estímulo por escalones — no la ve el atleta.' },
        expediente_datos: { type: 'string', description: 'En qué datos concretos te has apoyado (qué has mirado y qué has visto). Se guarda con la propuesta.' },
        expediente_huecos: { type: 'string', description: 'Qué NO sabías al proponer esto y has tenido que asumir.' },
        expediente_preguntas: { type: 'array', items: { type: 'string' }, description: 'Preguntas que quedan abiertas después de esta propuesta.' },
        expediente_esperado: { type: 'string', description: 'Qué esperas ver, en cuánto tiempo, y qué harías si no pasa.' },
      },
      required: ['athlete_email', 'weeks', 'days_per_week', 'objective', 'groups', 'review_cadence_weeks', 'review_type'],
    },
  },
  {
    name: 'draft_checkin_feedback',
    description:
      'Crea una PROPUESTA de feedback para un check-in concreto. NO se envía al atleta directamente: queda pendiente de aprobación de Dani en el panel del asistente. Usa get_checkins primero para obtener el check_in_id exacto.',
    input_schema: {
      type: 'object',
      properties: {
        check_in_id: { type: 'string', description: 'Id exacto del check-in (de get_checkins)' },
        athlete_email: { type: 'string' },
        feedback: { type: 'string', description: 'Texto del feedback dirigido al atleta, en español, tono cercano y profesional' },
        rationale: { type: 'string', description: 'Justificación breve para Dani (no la ve el atleta)' },
        expediente_datos: { type: 'string', description: 'En qué datos concretos te has apoyado (qué has mirado y qué has visto). Se guarda con la propuesta.' },
        expediente_huecos: { type: 'string', description: 'Qué NO sabías al proponer esto y has tenido que asumir.' },
        expediente_preguntas: { type: 'array', items: { type: 'string' }, description: 'Preguntas que quedan abiertas después de esta propuesta.' },
        expediente_esperado: { type: 'string', description: 'Qué esperas ver, en cuánto tiempo, y qué harías si no pasa.' },
      },
      required: ['check_in_id', 'athlete_email', 'feedback'],
    },
  },
  {
    name: 'propose_respuesta_revision',
    description:
      'Crea una PROPUESTA de respuesta a una REVISIÓN (cuestionario) del atleta: lo que Dani le contesta en su app. Es el canal vivo (el check-in de peso ya casi no se usa). NO se envía sola: queda pendiente de Dani. El response_id sale de get_client_brief / get_checkins (respuestas de cuestionarios). Escribe uno o dos párrafos, en segunda persona, como Dani en primera persona, sobre SU semana con SUS números (solo lo paraCliente de los titulares y lo que él contó); sin consejos médicos ni mención al asistente.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        response_id: { type: 'string', description: 'Id exacto de la respuesta de cuestionario' },
        texto: { type: 'string', description: 'La respuesta al atleta, en español' },
        rationale: { type: 'string', description: 'Justificación breve para Dani (no la ve el atleta)' },
        expediente_datos: { type: 'string', description: 'En qué datos concretos te has apoyado. Se guarda con la propuesta.' },
        expediente_huecos: { type: 'string', description: 'Qué NO sabías al proponer esto.' },
        expediente_preguntas: { type: 'array', items: { type: 'string' }, description: 'Preguntas que quedan abiertas.' },
        expediente_esperado: { type: 'string', description: 'Qué esperas ver, en cuánto tiempo.' },
      },
      required: ['athlete_email', 'response_id', 'texto'],
    },
  },
  {
    name: 'propose_mensaje_atleta',
    description:
      'Crea una PROPUESTA de mensaje del coach al atleta fuera de la revisión (qué cambia esta semana, una pregunta por sus faltas, la vuelta de un viaje). Lo lee en su Inicio, firmado por Dani. NO se envía solo. Un párrafo, en segunda persona, con SU dato concreto; sin consejos médicos ni mención al asistente.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        texto: { type: 'string', description: 'El mensaje, en español' },
        motivo: { type: 'string', enum: ['semana_nueva', 'perdidas', 'peso_sin_registrar', 'dolor', 'viaje', 'otro'] },
        semana: { type: 'number', description: 'Semana del bloque a la que se refiere, si aplica' },
        rationale: { type: 'string', description: 'Justificación breve para Dani (no la ve el atleta)' },
      },
      required: ['athlete_email', 'texto', 'motivo'],
    },
  },
  {
    name: 'get_cdg_semana',
    description:
      'Lee el bloque en CDG (Índice de Hipertrofia): por zona, el IEM programado esta semana, el realizado la semana pasada, las agujetas vigentes (1-5), el contexto de la semana (sueño, estrés, motivación, fatiga al salir) y la PROPUESTA del protocolo freno/acelerador para la semana que viene. Con el tipo de bloque y la hipótesis de cada zona prioritaria (su techo del bloque incluido). Son los números de Mesociclo › Seguimiento: no los recalcules. Úsala antes de propose_progresion_iem y cuando haya una molestia o agujetas altas.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Opcional: por defecto el mesociclo en curso.' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_progresion_iem',
    description:
      'PROPONE la progresión de una semana del bloque por IEM: el motor CDG calcula los cambios por ejercicio (serie de más, RIR de menos) para subir o bajar cada zona el % que marca el protocolo, respetando el tiempo de sesión del atleta y el MRV por grupo. Crea una propuesta weekPlan que Dani aprueba (o se aplica con aviso según la política). Tú NO eliges los porcentajes al alza: solo puedes descartar cambios (`descartar`) o ser más prudente (`pct_por_zona` igual o menor que el del motor). Llama antes a get_cdg_semana.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string' },
        semana: { type: 'number', description: 'Semana del bloque a programar; por defecto la siguiente a la actual.' },
        pct_por_zona: { type: 'object', description: 'Opcional: % por zona (clave de zona → número). Solo se acepta si es igual o más prudente que el del motor.', additionalProperties: { type: 'number' } },
        descartar: { type: 'array', items: { type: 'string' }, description: 'exerciseId (o "workoutId:exerciseId") que NO se tocan: molestia, ejercicio que el atleta no quiere subir…' },
        rationale: { type: 'string', description: 'Por qué, para Dani' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_alternativas_ejercicio',
    description:
      'Ejercicios equivalentes a uno dado: mismo grupo muscular, con el material del atleta, ordenados por el estímulo (IEM) que dan a la zona en una serie de referencia según el catálogo CDG. Con `evitar_articulacion` («hombro», «rodilla», «cadera», «columna», «codo») solo devuelve los que cargan claramente menos esa articulación. Úsala para cambiar un ejercicio por una molestia leve antes de propose_workout_days o propose_week_plan.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        exercise_id: { type: 'string' },
        ejercicio: { type: 'string', description: 'Nombre del ejercicio si no tienes el id' },
        evitar_articulacion: { type: 'string' },
        max: { type: 'number', description: 'Cuántas devolver (1-15, por defecto 8)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_cierre_bloque',
    description:
      'Lee el CIERRE de un bloque (por defecto el en curso o el último): sesiones programadas/completadas, series por grupo programadas vs realizadas, tonelaje y 1RM frente al bloque anterior, patrones de movimiento, récords, titulares y el borrador para el cliente. Trae también el tipo de bloque, la hipótesis de cada zona prioritaria (a qué se apostó y con qué % de RM se da por buena) y, si Dani ya firmó el cierre, qué pasó con cada una y el mapa de respuesta del atleta (qué le funciona a cada zona). Son los números de Mesociclo › Cierre. Úsala al acabar un bloque antes de proponer el siguiente, y en la revisión de fin de bloque.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Opcional: el bloque a cerrar.' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_resultado_esperado',
    description:
      'Las propuestas aplicadas de este atleta cuyo expediente decía qué ESPERÁBAMOS ver (peso, adherencia, un PR, agujetas) y todavía no se ha comprobado. Úsala en la revisión: compara cada `esperado` con los números de get_revision_engine y ciérralo con cerrar_esperado. Es la métrica de calidad del asistente: lo que no se cierra no se aprende.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'cerrar_esperado',
    description:
      'Cierra el `esperado` de una propuesta ya aplicada: si pasó lo que se esperaba (true), no pasó (false) o no se puede saber todavía (null), con una nota de una línea citando el dato. No cambia nada del plan del atleta.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        proposal_id: { type: 'string' },
        cumplio: { type: ['boolean', 'null'] },
        nota: { type: 'string' },
      },
      required: ['athlete_email', 'proposal_id', 'cumplio', 'nota'],
    },
  },
  {
    name: 'get_athlete_dossier',
    description:
      'Lee la FICHA VIVA del atleta: sus objetivos, dónde está hoy, qué esperamos ver en las próximas semanas, el foco de la siguiente revisión, las preguntas que quedaron abiertas y el historial de lo que se ha propuesto, aprobado y cambiado. OBLIGATORIO antes de proponer una dieta, un mesociclo o un bloque: es la memoria entre conversaciones, y sin ella repetirás lo que ya se probó y no funcionó.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'log_dossier_fact',
    description:
      'Apunta un HECHO en la ficha viva del atleta. No pide aprobación porque no es criterio: es algo que pasó o que el atleta dijo, y que se perdería al cerrar el chat (ej. "dice que en agosto su gimnasio cierra tres semanas", "probamos hip thrust en máquina y le sigue doliendo la cadera"). Las propuestas se apuntan solas: NO uses esta tool para registrar que has propuesto algo. Para lo que sea interpretación tuya (objetivos, evaluación, foco) usa propose_dossier_update.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        kind: { type: 'string', enum: ['cambio', 'observacion'], description: '"cambio" si algo cambió en su situación, "observacion" para lo demás' },
        text: { type: 'string', description: 'Una frase, concreta y con el dato dentro. Sin interpretación.' },
      },
      required: ['athlete_email', 'text'],
    },
  },
  {
    name: 'get_setup_status',
    description:
      'En qué punto del montaje está este cliente, por FASES: Alta (semana 0), Programación, Primeras semanas (días 0-28) y Consolidación (día 28+). Devuelve qué está hecho, qué falta, qué necesita atención y cuál es el siguiente paso — la misma checklist que Dani ve en la pestaña Setup. Empieza SIEMPRE por aquí cuando te pidan "monta el plan de X", "prepara la revisión de X" o "¿qué le falta a X?": dice en qué fase estás y evita que propongas la fase 3 cuando el alta todavía está a medias.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_plan_context',
    description:
      'Lee el PLAN del atleta más allá del mesociclo y la dieta: sus fases macro (roadmap), los hitos y objetivos que tiene puestos con fecha, la periodización nutricional en marcha (fases, semanas, kcal por fase, recargas) y las tareas pendientes. Consúltala antes de proponer hitos, fases de nutrición o días señalados: sin esto no sabes en qué punto del plan está ni qué tiene ya programado, y acabarás duplicando cosas.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_level_ladder',
    description:
      'PROPONE la escalera de niveles del atleta: la progresión con nombre que él ve en su road map ("Club" → "Hombre Sano" → "Hombre Fuerte"…), cada nivel con los criterios que hay que cumplir TODOS para desbloquearlo. Reemplaza la escalera actual entera, así que manda la escalera completa, no un nivel suelto. Los niveles ya conseguidos se conservan. Tipos de criterio: peso_perdido_kg (kg perdidos desde el peso inicial), sentadilla_xbw (e1RM del ejercicio ÷ peso corporal), pasos_media_diaria (media de 4 semanas) y manual (lo verifica Dani: dominadas, flexiones…). Mira antes get_plan_context y la escalera que ya tenga: si la de por defecto le sirve, dilo y no propongas por proponer.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        levels: {
          type: 'array',
          description: 'Los niveles en orden, del más fácil al más difícil. Entre 2 y 8.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Corto y con gancho, lo lee el atleta' },
              icon: { type: 'string', description: 'Nombre de icono de Material Symbols (ej. group, favorite, fitness_center). Opcional.' },
              criteria: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kind: { type: 'string', enum: ['peso_perdido_kg', 'sentadilla_xbw', 'pasos_media_diaria', 'manual'] },
                    label: { type: 'string', description: 'La frase que lee el atleta: "Sentadilla a 1.5x tu peso corporal"' },
                    target_value: { type: 'number', description: 'Obligatorio salvo en kind "manual"' },
                    exercise_name_match: { type: 'string', description: 'Solo con kind "sentadilla_xbw": trozo del nombre del ejercicio contra el que se mide' },
                  },
                  required: ['kind', 'label'],
                },
              },
            },
            required: ['name', 'criteria'],
          },
        },
        rationale: { type: 'string', description: 'Por qué esta escalera para esta persona. Para Dani.' },
      },
      required: ['athlete_email', 'levels'],
    },
  },
  {
    name: 'propose_roadmap_items',
    description:
      'PROPONE hitos y objetivos nuevos para el roadmap del atleta — lo que él ve en su app como el mapa de su plan. Se AÑADEN a los que ya tiene, no lo reemplazan. Úsala para dar horizonte ("primer dominada estricta", "test de 5RM en sentadilla el 14 de octubre") o para marcar el final de una etapa. No metas aquí los días señalados con instrucción concreta: para eso está propose_special_day.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        items: {
          type: 'array',
          description: 'Hitos u objetivos nuevos',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Corto y en su idioma, lo lee el atleta' },
              description: { type: 'string' },
              type: { type: 'string', enum: ['objetivo', 'hito', 'nota'] },
              lane: { type: 'string', enum: ['entreno', 'nutricion', 'movilidad', 'general'] },
              startDate: { type: 'string', description: 'YYYY-MM-DD' },
              targetDate: { type: 'string', description: 'YYYY-MM-DD' },
            },
            required: ['title', 'type', 'lane'],
          },
        },
        rationale: { type: 'string', description: 'Para Dani, no lo ve el atleta' },
      },
      required: ['athlete_email', 'items'],
    },
  },
  {
    name: 'propose_nutrition_program',
    description:
      'PROPONE la periodización nutricional entera: la cadena de fases (déficit 8 semanas → mantenimiento 2 → superávit 12), con sus kcal objetivo, y las recargas sueltas con la nota que el atleta lee ese día. Cada fase va enlazada a una dieta: usa dietId si ya existe una que sirva (mírala con get_diet), o manda la dieta completa en diet y se creará al aprobar. Reemplaza la periodización anterior: manda el plan completo, no un trozo.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        start_date: { type: 'string', description: 'YYYY-MM-DD; por defecto hoy' },
        phases: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              weeks: { type: 'number' },
              phase_type: { type: 'string', enum: ['deficit', 'mantenimiento', 'superavit'] },
              objetivo: {
                type: 'string',
                enum: ['volumen', 'deficit', 'deficit_acelerado', 'salida_deficit', 'mantenimiento', 'recomposicion'],
                description: 'Objetivo corporal de la fase. Decide el rango con el que se verifica el peso: volumen +0,25–0,4 %/sem, déficit −0,4–0,6, déficit acelerado −0,6–1, salida de déficit 0–0,2, mantenimiento y recomposición ±1 kg. Mándalo siempre; phase_type se deduce de él.',
              },
              target_kcal: { type: 'number' },
              target_weight: { type: 'number', description: 'kg al final de la fase' },
              target_rate_kg_week: { type: 'number', description: 'Ritmo objetivo en kg por semana, con signo (−0.5 = bajar medio kilo, 0.2 = subir). Es lo que dibuja la línea de ritmo de la gráfica de peso. Si va con target_weight, la duración de la fase se recalcula al aprobar desde el peso y el ritmo.' },
              diet_id: { type: 'string', description: 'Dieta existente del atleta' },
              diet: {
                type: 'object',
                description: 'Dieta nueva para esta fase, mismo formato que propose_diet_update',
                properties: {
                  name: { type: 'string' },
                  objetivo: ESQUEMA_OBJETIVO,
                  meals: ESQUEMA_COMIDAS,
                },
                required: ['name', 'objetivo'],
              },
            },
            required: ['name', 'weeks'],
          },
        },
        refeed_days: {
          type: 'array',
          description: 'Recargas sueltas: el día, y lo que el atleta lee ese día',
          items: {
            type: 'object',
            properties: {
              date: { type: 'string', description: 'YYYY-MM-DD' },
              note: { type: 'string', description: 'Lo que lee el atleta ese día' },
            },
            required: ['date'],
          },
        },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'phases'],
    },
  },
  {
    name: 'propose_special_day',
    description:
      'PROPONE un día señalado. Al aprobarlo pasan tres cosas a la vez: aparece como hito en el roadmap del atleta (lo ve venir), le llega como tarea con fecha, y ese día lee tu nota encima de su entrenamiento. Es la herramienta para que la programación se note VIVA: un AMRAP para revisar técnica e intensidad, una toma de marcas, una subida de peso obligatoria, un test. No la uses para el trabajo normal del mesociclo: solo para lo que quieres que el atleta note.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD. Cae mejor en un día que ya tenga entreno asignado.' },
        kind: { type: 'string', enum: ['amrap', 'marcas', 'subida', 'otro'] },
        title: { type: 'string', description: 'Corto, lo lee el atleta: "Toma de marcas — press banca"' },
        athlete_note: { type: 'string', description: 'Lo que lee ese día encima de su sesión. Concreto y accionable: qué hace, cómo lo registra y por qué.' },
        description: { type: 'string', description: 'Detalle del hito en el roadmap (opcional)' },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'date', 'kind', 'title', 'athlete_note'],
    },
  },
  {
    name: 'propose_week_plan',
    description:
      'PROPONE la programación SEMANA A SEMANA de un mesociclo ya creado (con sus sesiones) y/o de la periodización nutricional: semanas de descarga (series a la mitad), semanas de test (AMRAP), RIR que baja a lo largo del bloque, +1 serie cada N semanas, cambios de un ejercicio desde una semana (p. ej. pasar a top set + back-off, o SUSTITUIRLO por otro con `sustituto` cuando hay una molestia leve), y en nutrición ± gramos de un macro desde una semana, semanas de mantenimiento, suplementación y pasos por semana. Las semanas del mesociclo son semanas DE CICLO (vueltas del microciclo); las de nutrición, semanas del programa desde su inicio. Úsala después de propose_mesocycle/propose_workout_days y propose_nutrition_program, no en su lugar.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Opcional: por defecto el mesociclo en curso (o el último).' },
        semanas_descarga: { type: 'array', items: { type: 'number' } },
        semanas_test: { type: 'array', items: { type: 'number' } },
        rir: { type: 'object', properties: { desde: { type: 'number' }, hasta: { type: 'number' } }, description: 'RIR de la primera y la última semana; se reparte entre las que no son descarga' },
        series: { type: 'object', properties: { cada: { type: 'number' }, hasta: { type: 'number' } }, description: '+1 serie cada `cada` semanas hasta la semana `hasta`' },
        cambios: {
          type: 'array',
          description: 'Cambios de un ejercicio concreto desde una semana (o solo esa, con solo=true): su prescripción y/o el ejercicio que lo sustituye',
          items: {
            type: 'object',
            properties: {
              ejercicio: { type: 'string', description: 'Nombre del ejercicio tal y como está en las rutinas del mesociclo' },
              semana: { type: 'number', description: 'Semana de ciclo desde la que vale. Si la omites, la semana en curso del mesociclo.' },
              solo: { type: 'boolean' },
              sustituto: { type: 'string', description: 'Ejercicio que lo SUSTITUYE desde esa semana (molestia leve, material): nombre EXACTO del catálogo, elegido entre los que devuelve get_alternativas_ejercicio. Sin series/reps/RIR conserva los del ejercicio que sale.' },
              series: { type: 'number' }, reps: { type: 'string' }, rir: { type: 'number' }, descanso_seg: { type: 'number' },
              bloques: { type: 'array', items: { type: 'object', properties: { etiqueta: { type: 'string' }, series: { type: 'number' }, reps: { type: 'string' }, rir: { type: 'number' } }, required: ['series', 'reps', 'rir'] } },
            },
            required: ['ejercicio'],
          },
        },
        nutricion: {
          type: 'object',
          properties: {
            ajustes: { type: 'array', items: { type: 'object', properties: {
              semana: { type: 'number' }, solo: { type: 'boolean' },
              franja: { type: 'number', description: '1=Desayuno 2=Media mañana 3=Comida 4=Merienda 5=Cena; sin ella, la comida con más de ese macro' },
              macro: { type: 'string', enum: ['HC', 'PROT', 'GRASA'] }, gramos: { type: 'number', description: 'Gramos de ese macro al día (25 g de HC o P ≈ 100 kcal; 11 g de grasa ≈ 100 kcal), negativo para quitar' },
            }, required: ['semana', 'macro', 'gramos'] } },
            semanas_mantenimiento: { type: 'array', items: { type: 'number' } },
            suplementos: { type: 'array', items: { type: 'object', properties: {
              nombre: { type: 'string' }, dosis: { type: 'string' }, momento: { type: 'string' }, desde: { type: 'number' }, hasta: { type: 'number' },
            }, required: ['nombre'] } },
            pasos_por_semana: { type: 'array', items: { type: 'object', properties: { semana: { type: 'number' }, pasos: { type: 'number' } }, required: ['semana', 'pasos'] } },
          },
        },
        rationale: { type: 'string' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_dossier_update',
    description:
      'PROPONE cambiar los campos de juicio de la ficha viva (objetivos, evaluación, qué esperamos, foco de la siguiente revisión, preguntas abiertas). No se aplica solo: Dani lo aprueba desde el panel, igual que una dieta. Manda solo los campos que cambian, con el texto COMPLETO que debe quedar (sustituye, no se acumula). Úsala al cerrar un análisis o tras aprobar un bloque, no en cada mensaje.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        objetivos: { type: 'string', description: 'Los objetivos del atleta, con sus palabras' },
        evaluacion: { type: 'string', description: 'Dónde está hoy: fuerza, composición, adherencia, contexto' },
        esperado: { type: 'string', description: 'Qué esperamos ver en las próximas semanas, con cifras si las hay' },
        foco: { type: 'string', description: 'En qué hay que fijarse en la siguiente revisión' },
        preguntas_abiertas: { type: 'array', items: { type: 'string' }, description: 'Lo que falta saber, y a quién preguntárselo' },
        rationale: { type: 'string', description: 'Por qué cambia, para Dani' },
      },
      required: ['athlete_email'],
    },
  },
  // ── Lo demás que se programa al atleta ────────────────────────────────────
  {
    name: 'propose_setup_config',
    description:
      'PROPONE la configuración del plan que no es ni entreno ni dieta, y que la checklist de Setup pide: fecha de inicio y duración del plan, peso objetivo, objetivo diario de PASOS, qué dietas quedan activas y el CALENDARIO semanal de dietas, el CUESTIONARIO periódico con su cadencia, las FOTOS de seguimiento, los ejercicios elegibles para retos de carga y el programa de CARDIO (Zona 2 o VO₂máx). Manda solo los campos que toque cambiar. Sin esto, un plan queda a medias aunque el mesociclo y la dieta estén: el atleta no tiene pasos, ni calendario de comidas, ni cuestionario, ni fotos.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        plan_start_date: { type: 'string', description: 'YYYY-MM-DD — cuándo arranca su plan' },
        plan_duration_months: { type: 'number', description: 'Meses de plan contratados (1-24)' },
        target_weight: { type: 'number', description: 'Peso objetivo en kg' },
        step_goal: { type: 'number', description: 'Pasos diarios objetivo (1000-30000)' },
        active_diet_names: { type: 'array', items: { type: 'string' }, description: 'Nombres EXACTOS de las dietas que quedan activas en su registro diario. Se resuelven a id al aprobar.' },
        weekly_schedule: {
          type: 'object',
          description: 'Calendario semanal de dietas: {"mon":"Día de entreno","tue":"Día de descanso",...}. null en un día = libre. Los nombres tienen que ser los de active_diet_names o dietas suyas ya existentes.',
        },
        questionnaire: {
          type: 'object',
          description: 'Cuestionario periódico a asignar.',
          properties: {
            title: { type: 'string', description: 'Título EXACTO de un cuestionario de Dani (si no existe, la tool te devuelve la lista de los que hay)' },
            schedule: { type: 'object', description: '{"type":"weekdays","weekdays":[1]} | {"type":"interval","interval_days":14} | {"type":"monthly","day_of_month":1} | {"type":"plan_week","plan_week":2} | {"type":"mesocycle_end"} | {"type":"once"}' },
            start_date: { type: 'string', description: 'YYYY-MM-DD' },
          },
        },
        photos: {
          type: 'object',
          description: 'Fotos de seguimiento periódicas.',
          properties: {
            schedule: { type: 'object', description: 'Mismo formato que questionnaire.schedule' },
            start_date: { type: 'string' },
            views: { type: 'array', items: { type: 'string', enum: ['front', 'side', 'back'] } },
          },
        },
        lift_exercise_names: { type: 'array', items: { type: 'string' }, description: 'Ejercicios del catálogo en los que se pueden proponer retos de carga (sus básicos reales, no los del libro)' },
        cardio: {
          type: 'object',
          description: 'Programa de cardio progresivo.',
          properties: {
            kind: { type: 'string', enum: ['zona2', 'vo2max'] },
            protocol_id: { type: 'string', description: 'Solo vo2max: noruego4x4 | billat30_30 | sprints30_90' },
            base_minutes: { type: 'number', description: 'Solo zona2: minutos de la semana 1 (10-120)' },
            start_date: { type: 'string', description: 'YYYY-MM-DD' },
          },
        },
        rationale: { type: 'string' },
        expediente_datos: { type: 'string' },
        expediente_huecos: { type: 'string' },
        expediente_preguntas: { type: 'array', items: { type: 'string' } },
        expediente_esperado: { type: 'string' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_publish_block',
    description:
      'PROPONE volcar al calendario del atleta las sesiones de un mesociclo: crea las asignaciones de cada día y cada vuelta, con las fechas que salen del propio mesociclo. Es el paso que hace que el atleta VEA sus entrenos; sin él, el mesociclo y las sesiones existen pero su calendario está vacío. Va SIEMPRE después de propose_workout_days, y su propuesta se aprueba después de la de las sesiones.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Opcional: si falta, el mesociclo más reciente del atleta' },
        rationale: { type: 'string' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_challenge_options',
    description:
      'Los RETOS que el motor de la app propone para este atleta esta semana, con sus datos reales (memoria de 4 semanas, dificultad adaptativa, hitos redondos), más el reto que ya tiene puesto y cómo le fue en los últimos. Llámala antes de proponer un reto: las opciones vienen calculadas con sus pasos, sus marcas y su adherencia, no inventadas.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_weekly_challenge',
    description:
      'PROPONE el reto de la semana del atleta. Copia kind, title, description y metric de una opción de get_challenge_options salvo que tengas un motivo para cambiarlo. Al aprobar, sustituye al reto de esa semana (el automático incluido) y el atleta lo ve en su road map.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        kind: { type: 'string', enum: ['pasos_media', 'pasos_total', 'carga_ejercicio', 'reps_ejercicio', 'adherencia_dieta', 'peso_objetivo', 'entrenos_completados', 'series_grupo', 'cardio_zona2', 'racha_registro', 'custom'] },
        title: { type: 'string', description: 'Título corto, lo ve el atleta' },
        description: { type: 'string', description: 'Lo que lee el atleta: qué tiene que hacer, con su número dentro' },
        metric: {
          type: 'object',
          description: 'Cómo se mide.',
          properties: {
            unit: { type: 'string', description: 'pasos | kg | % | sesiones | series | min | días' },
            target: { type: 'number' },
            baseline: { type: 'number', description: 'De dónde parte (media previa, peso actual…)' },
            exercise_name: { type: 'string', description: 'carga_ejercicio / reps_ejercicio: nombre del catálogo' },
            at_weight: { type: 'number', description: 'reps_ejercicio: peso al que hay que sacar las reps' },
            muscle_group: { type: 'string', description: 'series_grupo: clave del grupo muscular' },
          },
        },
        difficulty: { type: 'string', enum: ['suave', 'justo', 'ambicioso'] },
        is_milestone: { type: 'boolean' },
        today: { type: 'string', description: 'YYYY-MM-DD de la semana a la que va el reto (por defecto hoy)' },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'kind', 'title', 'description', 'metric'],
    },
  },
  {
    name: 'propose_workout_template',
    description:
      'PROPONE una PLANTILLA de rutina del coach: una sesión con sus ejercicios, series, reps, RIR y descansos, SIN atleta ni mesociclo. Al aprobar se guarda en las rutinas de Dani y puede reutilizarla con cualquier cliente. Úsala cuando te pida "hazme una plantilla de torso", "guárdame esta sesión" o quiera dejar montado un día tipo; para las sesiones de un cliente concreto, propose_workout_days.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'El cliente desde cuyo contexto se propone (la plantilla no es suya; sirve para saber a quién enseñarle la propuesta)' },
        name: { type: 'string', description: 'Nombre de la plantilla, ej. "Torso A — fuerza"' },
        exercises: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              exercise: { type: 'string', description: 'Nombre EXACTO del catálogo' },
              sets: { type: 'number' },
              reps: { type: 'string', description: '"8-10", "AMRAP", "12"' },
              rir: { type: 'number', description: '0-5' },
              rest_seconds: { type: 'number' },
              notes: { type: 'string' },
            },
            required: ['exercise', 'sets', 'reps', 'rir'],
          },
        },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'name', 'exercises'],
    },
  },
  {
    name: 'propose_mesocycle_template',
    description:
      'PROPONE una PLANTILLA de mesociclo (biblioteca de plantillas del coach): una o varias etapas encadenadas, cada una con sus semanas, días, reparto de series por grupo y, si quieres, las sesiones con sus ejercicios. Al aprobar queda en Entrenamientos › Plantillas y Dani la aplica a cualquier atleta en dos clics. Úsala para bloques que va a repetir ("plantilla de definición 8 semanas"), no para el plan de un cliente concreto.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Desde qué cliente se propone (la plantilla no es suya)' },
        name: { type: 'string' },
        description: { type: 'string' },
        stages: {
          type: 'array',
          description: 'Las etapas en orden.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              weeks: { type: 'number' },
              days_per_week: { type: 'number' },
              groups: { type: 'object', description: 'Igual que en propose_mesocycle: {"pecho":{"series":12,"priority":"alta"},…}' },
              reparto: { type: 'object', description: 'Opcional: el reparto de días de la etapa, igual que en propose_mesocycle (de calcular_reparto o list_mis_repartos). days_per_week = sus sesiones.' },
              deload_week: { type: 'number' },
              review_cadence_weeks: { type: 'number' },
              review_type: { type: 'string', enum: ['revision', 'cuestionario', 'foto'] },
              days: {
                type: 'array',
                description: 'Opcional: las sesiones de la etapa, en orden.',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    exercises: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          exercise: { type: 'string' },
                          sets: { type: 'number' },
                          reps: { type: 'string' },
                          rir: { type: 'number' },
                          rest_seconds: { type: 'number' },
                          notes: { type: 'string' },
                        },
                        required: ['exercise', 'sets', 'reps', 'rir'],
                      },
                    },
                  },
                  required: ['exercises'],
                },
              },
            },
            required: ['name', 'weeks', 'days_per_week', 'groups'],
          },
        },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'name', 'stages'],
    },
  },
  {
    name: 'add_coach_task',
    description:
      'Deja una NOTA PENDIENTE para Dani en la pestaña Setup del cliente. No pide aprobación y no la ve el atleta: es un recordatorio suyo. Úsala cuando encuentres algo que TÚ no puedes arreglar y él sí — un alta a medias (no dijo los días que entrena, ni el material, ni contestó lo de las lesiones), un peso inicial que falta, una foto que no subió, una pregunta que hay que hacerle al atleta. Una nota por cosa, con el dato concreto dentro. No repitas una que ya exista.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        title: { type: 'string', description: 'Qué falta, concreto: "Preguntarle cuántos días puede entrenar de verdad (en el alta puso 5 pero entrena 3)"' },
        phase: { type: 'string', enum: ['alta', 'programacion', 'primeras_semanas', 'consolidacion'], description: 'De qué fase del montaje es' },
        due_date: { type: 'string', description: 'YYYY-MM-DD, si tiene fecha tope' },
      },
      required: ['athlete_email', 'title'],
    },
  },
  {
    name: 'get_proposal_feedback',
    description:
      'Tus propuestas de este atleta que siguen PENDIENTES, con los COMENTARIOS que Dani les ha escrito en la pantalla de Propuestas. Un comentario no es un rechazo: es «esto está casi, pero cámbiame esto». Llámala cuando te pida rehacer, ajustar o atender sus comentarios, y vuelve a proponer con la corrección DENTRO, diciendo en una línea qué has cambiado por cada comentario. Lo que no comentó, no lo toques.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_progress_metrics',
    description:
      'El PROGRESO medido del atleta, lo mismo que Dani ve en Cliente › Revisión › El cuerpo: perímetros corporales con su cambio desde la primera medición (y si ese cambio supera el error de medición o es ruido), % de grasa y masa magra estimados (US Navy), índices antropométricos, y sueño, estrés y agujetas crónicas por separado. El entrenamiento y las marcas van en get_training_history; esto es el CUERPO. Míralo en una revisión antes de decir si algo está funcionando: el peso solo no distingue perder grasa de perder músculo.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_nutrition_analysis',
    description:
      'El análisis nutricional del atleta tal y como lo ve Dani en Cliente › Revisión › Adherencia y hábitos: adherencia a la dieta, cumplimiento de pasos, desviación de macros del plan frente a su objetivo, tendencia de peso y alertas. Úsalo en las revisiones antes de tocar la dieta: ajustar kcal sin mirar la adherencia es cambiar un plan que quizá no se está siguiendo.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_recetas_atleta',
    description:
      'Las recetas que el ATLETA se ha creado él en la app («tostadas con frambuesa», «hamburguesa de pollo»), con sus ingredientes en gramos y las kcal y macros de una ración. No es el recetario común ni get_food_library. Úsala cuando Dani o el atleta nombren un plato suyo, o antes de opinar sobre lo que come. Con «buscar» filtra por nombre o ingrediente.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        buscar: { type: 'string', description: 'Opcional: palabras del nombre o de un ingrediente' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'buscar_en_diario',
    description:
      'El DIARIO de comidas del atleta, entrada a entrada, con gramos, kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de CADA entrada. Tres usos: con «texto» busca un alimento, marca o plato («¿ha registrado alguna vez X?») y devuelve todas las veces, paginadas; con «fecha» devuelve un día entero, comida a comida, con su total y su objetivo; sin nada devuelve lo que más registra. Un plato de receta trae sus «ingredientes» con los macros de cada uno. null en un macro = el producto no lo declara (no es 0). Nada se corta: si hay más, pide la «pagina» siguiente. Ventana por defecto: 90 días (máximo 365). Totales y medias por día: resumen_diario.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        texto: { type: 'string', description: 'Qué buscar: alimento, marca o nombre de un plato. Sin tildes ni mayúsculas exactas.' },
        fecha: { type: 'string', description: 'YYYY-MM-DD: devuelve ese día entero (ignora texto y dias)' },
        dias: { type: 'number', description: 'Cuántos días hacia atrás mirar (por defecto 90, máximo 365)' },
        pagina: { type: 'number', description: 'Página de resultados, desde 1 (40 entradas por página)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'resumen_diario',
    description:
      'Totales POR DÍA del diario del atleta entre dos fechas: kcal y gramos de proteína, hidratos y grasa comidos cada día frente al objetivo de ese día, la media de los días con registro, cuántos días cayeron en objetivo y qué días no tienen registro. Es lo mismo que Dani ve en Revisión › Adherencia y hábitos. Por defecto, los últimos 14 días; máximo 92 por llamada.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        desde: { type: 'string', description: 'YYYY-MM-DD (por defecto, 14 días antes de «hasta»)' },
        hasta: { type: 'string', description: 'YYYY-MM-DD (por defecto, hoy)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_recetario',
    description:
      'El RECETARIO común (el que ven todos los atletas, sin las recetas retiradas) más las recetas que Dani ha creado. Cada receta con su id, grupo, kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de una ración, ingredientes y etiquetas (favorita de Dani, editada). Filtra por «texto» (nombre o ingrediente), «grupo», «comida» o «solo_favoritas»; con «id» sale la ficha entera con los pasos. 20 por página: si hay más, pide la «pagina» siguiente. No son las recetas que un atleta se ha creado él (get_recetas_atleta).',
    input_schema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Palabras del nombre o de un ingrediente' },
        grupo: { type: 'string', description: 'Grupo del recetario (si no existe, la respuesta lista los que hay)' },
        comida: { type: 'number', description: '1 desayuno, 2 media mañana, 3 comida, 4 merienda, 5 cena' },
        solo_favoritas: { type: 'boolean', description: 'Solo las favoritas de Dani (las que el generador de menús pone delante)' },
        id: { type: 'string', description: 'Id de una receta: devuelve su ficha entera' },
        pagina: { type: 'number', description: 'Página, desde 1' },
        athlete_email: { type: 'string', description: 'Con él, en vez del recetario salen SOLO los platos de ese atleta: los que se creó él y los privados que le dejó Dani' },
      },
      required: [],
    },
  },
  {
    name: 'propose_receta_update',
    description:
      'Crea una PROPUESTA sobre una receta: nueva de Dani (sin «id»), o cambio de una existente (con «id» de get_recetario): nombre, ingredientes con sus gramos y si es favorita de Dani. Los macros NO se pasan: se calculan de los ingredientes contra el catálogo por 100 g; si un ingrediente no se reconoce lo recibes de vuelta para corregirlo. En una receta del recetario común el cambio se guarda como corrección de Dani por encima de la original (la ven todos los atletas al aprobarla) y no se pueden cambiar «comidas» ni «pasos». «favorita» la adelanta en el generador de menús.  PLATO PRIVADO: con «athlete_email» el plato es solo de ese atleta (le sale en Mis recetas, en su diario y en su menú; nadie más lo ve ni entra en el menú de otros). Un ingrediente que no está en el catálogo va libre con { nombre, por100g, gramos }; un plato preparado entero (p. ej. de un servicio externo) va con «macros_por_racion» + «gramos_racion», sin reconstruirlo. «origen» («Wetaca») se pone delante del nombre. Nada cambia hasta que Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id de la receta a cambiar (omítelo para crear una nueva)' },
        athlete_email: { type: 'string', description: 'Solo para un plato PRIVADO de ese atleta. Sin él, la receta es de Dani o del recetario' },
        origen: { type: 'string', description: 'De dónde sale el plato («Wetaca»). Opcional' },
        macros_por_racion: {
          type: 'object',
          description: 'Plato entero sin desglosar: kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de UNA ración. Con gramos_racion. No se combina con ingredientes',
          properties: { kcal: { type: 'number' }, p: { type: 'number' }, hc: { type: 'number' }, g: { type: 'number' } },
          required: ['p', 'hc', 'g'],
        },
        gramos_racion: { type: 'number', description: 'Lo que pesa una ración del plato (con macros_por_racion)' },
        nombre: { type: 'string' },
        ingredientes: {
          type: 'array',
          description: 'TODOS los ingredientes de la receta (sustituyen a los que hubiera), para UNA ración',
          items: {
            type: 'object',
            properties: {
              alimento: { type: 'string', description: 'Nombre del alimento tal como está en el catálogo (p. ej. «pechuga de pollo»). O bien nombre + por100g' },
              nombre: { type: 'string', description: 'Ingrediente LIBRE que no está en el catálogo (con por100g)' },
              por100g: {
                type: 'object',
                description: 'Valores por 100 g, de su etiqueta',
                properties: { kcal: { type: 'number', description: 'Opcional: si falta se calcula' }, p: { type: 'number' }, hc: { type: 'number' }, g: { type: 'number' } },
                required: ['p', 'hc', 'g'],
              },
              gramos: { type: 'number' },
            },
            required: ['gramos'],
          },
        },
        comidas: { type: 'array', items: { type: 'number' }, description: 'Solo recetas de Dani: 1 desayuno, 2 media mañana, 3 comida, 4 merienda, 5 cena' },
        pasos: { type: 'array', items: { type: 'string' }, description: 'Solo recetas de Dani: la elaboración, paso a paso' },
        que_comprar: {
          type: 'array',
          description: 'Solo recetas de Dani: el apartado «Qué comprar», un elemento por producto del súper. Sustituye al que hubiera; vacío lo quita. NO va dentro de «pasos»',
          items: {
            type: 'object',
            properties: {
              producto: { type: 'string', description: 'Qué es, en corto («Pasta», «Tomate frito»)' },
              marcas: {
                type: 'array',
                description: 'El nombre tal como viene en el envase, uno por supermercado',
                items: { type: 'object', properties: { super: { type: 'string', description: '«Mercadona», «Lidl», «Carrefour»…' }, nombre: { type: 'string' } }, required: ['super', 'nombre'] },
              },
              mirar: { type: 'string', description: 'En qué fijarse en la etiqueta, en una frase' },
            },
            required: ['producto'],
          },
        },
        favorita: { type: 'boolean', description: 'true la marca como favorita de Dani; false la desmarca' },
        paquete: { type: 'string', description: 'Id o nombre de un paquete de recetas (get_paquetes): al aprobarla, la receta entra en él. Si no hay ninguno con ese nombre, se crea. No para platos de un atleta' },
        rationale: { type: 'string', description: 'Por qué, en una frase' },
      },
      required: ['rationale'],
    },
  },
  {
    name: 'get_paquetes',
    description:
      'Los PAQUETES DE RECETAS de Dani (Recetas del atleta › paquetes): conjuntos de recetas con nombre que se asignan a los atletas para que su menú salga de ellas (p. ej. «Iniciación»). Cada uno con su id, para qué comidas es, si es a mano o por reglas y sus recetas (id y nombre). Con «id» (o el nombre), solo ese.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id o nombre de un paquete' } },
      required: [],
    },
  },
  {
    name: 'propose_paquete',
    description:
      'Crea una PROPUESTA para crear un paquete de recetas (sin «id», con «nombre» y al menos una receta) o cambiar uno (con «id»): meter y sacar recetas por su id de get_recetario, renombrarlo o cambiar sus comidas. Solo recetas que ya existen: para una receta que estás proponiendo, pon «paquete» en propose_receta_update y entra sola al aprobarla. Nada cambia hasta que Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id (o nombre) del paquete a cambiar; omítelo para crear uno' },
        nombre: { type: 'string', description: 'Nombre del paquete nuevo, o el nombre nuevo si lo renombras' },
        comidas: { type: 'array', items: { type: 'number' }, description: 'Para qué comidas es: 1 desayuno, 2 media mañana, 3 comida, 4 merienda, 5 cena. Sin ella, cualquiera' },
        anadir_recetas: { type: 'array', items: { type: 'string' }, description: 'Ids de recetas que entran' },
        quitar_recetas: { type: 'array', items: { type: 'string' }, description: 'Ids de recetas que salen' },
        rationale: { type: 'string' },
      },
      required: ['rationale'],
    },
  },
  {
    name: 'get_menu_a_medida',
    description:
      'Las comidas del menú del atleta (posición, nombre, lo que le toca de kcal y macros en cada una) y las OPCIONES que tiene cerradas en cada comida: las recetas entre las que rota su menú semanal y las únicas que le salen al pulsar «cambiar» en Mi menú. Es lo mismo que «A medida» en Dietas › Menú. Mírala antes de propose_menu_opciones.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_menu_opciones',
    description:
      'Crea una PROPUESTA con las opciones de una o varias comidas del menú del atleta: la lista cerrada de recetas entre las que elige («cambiar» en Mi menú solo le ofrece esas, y su menú semanal rota entre ellas). Cada receta va por id: del recetario (get_recetario) o del propio atleta, incluidos los platos privados que le dejó Dani (get_recetario con athlete_email). Se comprueba cada opción contra lo que le toca en esa comida: cuánto se desvía del día con la ración que usaría el menú (se rechaza por encima del ±10 %), alergias y salud, y avisa de la que más se desvía y de las cortas de proteína. Solo cambia las comidas que mandes; «recetas: []» quita la lista de esa comida. No es propose_diet_update (ahí los alimentos de una comida se SUMAN). Nada cambia hasta que Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        comidas: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              comida: { type: 'string', description: 'Nombre de la comida tal como sale en get_menu_a_medida («Comida», «Cena»), o su posición (1, 2, 3…)' },
              recetas: { type: 'array', items: { type: 'string' }, description: 'Ids de las recetas entre las que elige. Vacío = quitar la lista' },
            },
            required: ['comida', 'recetas'],
          },
        },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'comidas', 'rationale'],
    },
  },
  {
    name: 'get_alimentos_atleta',
    description:
      'Los ALIMENTOS PROPIOS del atleta: productos que él ha creado o escaneado en la app («Mis alimentos»), con su id y sus kcal y gramos de proteína (p), hidratos (hc) y grasa (g) por 100 g. Úsalos en propose_diet_update con «alimento_propio_id». Con «texto» filtra por nombre.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        texto: { type: 'string', description: 'Opcional: palabras del nombre' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_alimento_atleta',
    description:
      'Crea una PROPUESTA para añadir un alimento a «Mis alimentos» del atleta (un producto con sus valores por 100 g, por ejemplo leídos de una etiqueta o de una captura que pase Dani). Al aprobarla el atleta lo encuentra en su buscador. Si ya tiene uno con ese nombre te lo dice y no lo duplica. Para ponerlo además en su dieta, usa propose_diet_update con «producto» (no hace falta crearlo antes).',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        nombre: { type: 'string', description: 'Nombre del producto, con marca si la tiene' },
        por100g: {
          type: 'object',
          description: 'Valores por 100 g (o 100 ml)',
          properties: {
            kcal: { type: 'number', description: 'Opcional: si falta se calcula de los gramos' },
            p: { type: 'number', description: 'Proteína, g' },
            hc: { type: 'number', description: 'Hidratos, g' },
            g: { type: 'number', description: 'Grasa, g' },
          },
          required: ['p', 'hc', 'g'],
        },
        unidad: { type: 'string', description: "'g' (por defecto) o 'ml'" },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'nombre', 'por100g', 'rationale'],
    },
  },
  {
    name: 'get_tareas_atleta',
    description:
      'Lo que Dani le ha PEDIDO al atleta en sus revisiones (las tareas de «Te lo pedí en la revisión» de su Inicio): las pendientes con su id, fecha tope y cuántas veces lleva si es de varias, y las últimas hechas con el día y quién la marcó. No trae los avisos automáticos de la app. Mírala cuando Dani pregunte qué le pidió a alguien o si lo ha hecho, y siempre antes de propose_tareas_atleta.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_tareas_atleta',
    description:
      'Crea una PROPUESTA con tareas que Dani le pide al atleta («mándame un vídeo de la sentadilla de lado», «pésate tres días esta semana») y/o da por hechas las que ya tenía. Úsala SOLO cuando Dani lo pida o lo haya dicho en su revisión: no inventes tareas. El título lo lee el atleta: en primera persona y con las palabras de Dani, una cosa concreta por tarea, sin mencionar al asistente. Como mucho 8 de una vez. Al aprobarla le salen las primeras en su Inicio, las marca él y le llega un aviso; con fecha tope le avisa además esa mañana. No es add_coach_task (eso es una nota para Dani) ni propose_mensaje_atleta (un mensaje no se marca como hecho).',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        tareas: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              titulo: { type: 'string', description: 'Qué tiene que hacer, hasta 90 caracteres: «Mándame un vídeo de la sentadilla de lado»' },
              detalle: { type: 'string', description: 'Opcional, una línea más: «con el móvil a la altura de la cadera»' },
              fecha_tope: { type: 'string', description: 'Opcional, YYYY-MM-DD. Solo si Dani dio un día' },
              veces: { type: 'number', description: 'Opcional: cuántas veces hay que hacerla («pésate tres días» = 3)' },
              exercise_id: { type: 'string', description: 'Opcional: el ejercicio del que habla (id de get_exercise_library)' },
              clip: {
                type: 'object',
                description: 'Opcional: dónde lo dice Dani en el vídeo de la revisión',
                properties: { video_id: { type: 'string' }, t: { type: 'number', description: 'Segundo del vídeo' } },
                required: ['video_id', 't'],
              },
            },
            required: ['titulo'],
          },
        },
        cerrar: { type: 'array', items: { type: 'string' }, description: 'Ids (de get_tareas_atleta) de las pendientes que Dani da por hechas' },
        fecha_revision: { type: 'string', description: 'Opcional, YYYY-MM-DD: la revisión en la que se pidieron. Por defecto, hoy' },
        rationale: { type: 'string' },
      },
      required: ['athlete_email', 'rationale'],
    },
  },
  {
    name: 'get_notas_revision',
    description:
      'Las NOTAS DE REVISIÓN de un atleta, en tres listas: «le_pedi» (sus tareas y cómo van), «prometi_cambiar» (lo que Dani dijo que cambiaría y aún no ha hecho) y «para_el_proximo_clip» (lo que quiere tratar en la siguiente revisión). Las dos últimas son privadas de Dani: el atleta no las ve. Llámala antes de preparar una revisión, para saber qué quedó pendiente de la anterior, y antes de apuntar una nota, para no repetirla.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'add_nota_revision',
    description:
      'Apunta una NOTA PRIVADA de la revisión de un atleta. No pide aprobación porque el atleta no la ve. «promesa» = algo que Dani prometió cambiar («cambiarle la sentadilla por prensa si sigue la molestia»); «proximo» = algo para mirar o preguntar en el próximo clip («mirar si la 2.ª serie de press ya no se cae»). Úsala SOLO con lo que Dani haya dicho: no inventes notas. Una cosa por nota, con sus palabras. Si lo que dijo es algo que tiene que hacer el ATLETA, no va aquí: es propose_tareas_atleta.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        tipo: { type: 'string', enum: ['promesa', 'proximo'] },
        texto: { type: 'string', description: 'Hasta 160 caracteres, una sola cosa' },
        fecha: { type: 'string', description: 'Opcional, YYYY-MM-DD: la revisión de la que sale. Por defecto hoy' },
        exercise_id: { type: 'string', description: 'Opcional: el ejercicio del que habla (id de get_exercise_library)' },
        clip: {
          type: 'object',
          description: 'Opcional: dónde lo dice Dani en el vídeo',
          properties: { video_id: { type: 'string' }, t: { type: 'number', description: 'Segundo del vídeo' } },
          required: ['video_id', 't'],
        },
      },
      required: ['athlete_email', 'tipo', 'texto'],
    },
  },
  {
    name: 'cerrar_nota_revision',
    description:
      'Cierra una nota de revisión (id de get_notas_revision): hecha —Dani ya cambió lo que prometió, o ya lo trató en el clip— o descartada si ya no viene a cuento. No toca el plan del atleta ni le avisa. Para dar por hecha una TAREA del atleta es propose_tareas_atleta con «cerrar».',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        nota_id: { type: 'string' },
        descartar: { type: 'boolean', description: 'true = ya no viene a cuento (deja de salir). Por defecto se marca como hecha' },
      },
      required: ['athlete_email', 'nota_id'],
    },
  },
  {
    name: 'get_preparacion_revision',
    description:
      'La PREPARACIÓN guardada de la revisión de un atleta en el ciclo que se revisa ahora (y la del ciclo anterior): veredicto, lo que pide, lo que no cuadra, lo que solo decide Dani, el resumen de WhatsApp y el último clip. Es lo que Dani ve en Revisiones junto a los números. Llámala antes de guardar, para no repetir ni pisar lo que ya hay.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'guardar_preparacion_revision',
    description:
      'Guarda la PREPARACIÓN de la revisión de un atleta para que Dani la tenga en Revisiones. No pide aprobación porque el atleta no la ve nunca: es criterio de coach. Manda SOLO las secciones que traes; las demás se conservan (una lista vacía sí borra esa sección). «veredicto»: tres frases como mucho, con los números del motor (get_revision_engine), no unos tuyos. «lo_que_pide»: lo que el atleta pide, con sus palabras. «no_cuadra»: lo que dice frente a lo que hay en la app, solo si cambia algo. «solo_tu»: lo clínico, el dinero y las renovaciones; se LISTAN, no se propone nada sobre ellos. «whatsapp»: SOLO lo operativo del chat (lo que cuenta que cambia una decisión, a qué se comprometió, cuántos vídeos y audios hay sin ver); nunca quién es, su vida personal ni nada delicado: eso se queda en la ficha de la bóveda. «clip»: el último vídeo de Dani, en tres líneas; la transcripción no se copia. No inventes: lo que no sepas no se manda.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        ciclo: { type: 'string', description: 'Opcional, YYYY-MM-DD. Por defecto el ciclo que se revisa ahora; solo vale ese o el anterior' },
        veredicto: { type: 'array', items: { type: 'string' }, description: 'Hasta 3 frases de 280 caracteres' },
        lo_que_pide: { type: 'array', items: { type: 'string' }, description: 'Hasta 4 frases de 200 caracteres' },
        no_cuadra: {
          type: 'array',
          description: 'Hasta 5',
          items: {
            type: 'object',
            properties: {
              dice: { type: 'string', description: 'Lo que dice él (o lo que dijo Dani): «Dice 4 entrenos»' },
              hay: { type: 'string', description: 'Lo que hay en la app: «la app tiene 3»' },
              nota: { type: 'string', description: 'Opcional: el detalle que ayuda a decidir' },
            },
            required: ['dice', 'hay'],
          },
        },
        solo_tu: {
          type: 'array',
          description: 'Hasta 6',
          items: {
            type: 'object',
            properties: {
              tipo: { type: 'string', enum: ['clinico', 'dinero', 'renovacion', 'otro'] },
              titulo: { type: 'string' },
              detalle: { type: 'string' },
            },
            required: ['tipo', 'titulo'],
          },
        },
        whatsapp: {
          type: 'object',
          properties: {
            fecha: { type: 'string', description: 'YYYY-MM-DD: el día en que se leyó el chat. Por defecto hoy' },
            cuenta: { type: 'array', items: { type: 'string' }, description: 'Hasta 5 líneas de 200 caracteres' },
            compromisos: {
              type: 'array',
              description: 'Hasta 5: a qué se comprometió y cómo va',
              items: {
                type: 'object',
                properties: { texto: { type: 'string' }, estado: { type: 'string', description: 'Opcional: «sin llegar», «lleva 1 de 3»' } },
                required: ['texto'],
              },
            },
            videos_sin_ver: { type: 'number', description: 'Si no se sabe, NO se manda: sin dato no es cero' },
            audios_sin_oir: { type: 'number', description: 'Igual. Los audios no se reproducen para contarlos: escucharlos los marca como oídos' },
          },
        },
        clip: {
          type: 'object',
          properties: {
            video_id: { type: 'string' },
            fecha: { type: 'string', description: 'YYYY-MM-DD del vídeo' },
            duracion_seg: { type: 'number' },
            le_dijiste: { type: 'array', items: { type: 'string' }, description: 'De 1 a 3 líneas de 200 caracteres' },
          },
          required: ['video_id', 'fecha', 'le_dijiste'],
        },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_resumen_tecnico',
    description:
      'Las CORRECCIONES TÉCNICAS que tiene un atleta en cada ejercicio (lo que lee bajo la cabecera del ejercicio al entrenar), y la lista de los ejercicios de sus rutinas de estas semanas con su id. Llámala antes de dejarle correcciones: para saber qué tenía ya y para usar el exercise_id correcto.',
    input_schema: {
      type: 'object',
      properties: { athlete_email: { type: 'string' } },
      required: ['athlete_email'],
    },
  },
  {
    name: 'propose_resumen_tecnico',
    description:
      'Crea una PROPUESTA con las correcciones técnicas de UN ejercicio para un atleta («lleva el codo hacia la cadera al bajar», «no bloquees arriba: para un dedo antes»). Úsala SOLO con lo que Dani haya corregido en su revisión: no inventes técnica. Las lee el atleta mientras entrena: una corrección por línea, hasta 90 caracteres, en imperativo y con las palabras de Dani, sin mencionar al asistente. Lo más importante primero: ve tres sin tocar nada. SUSTITUYE las que tuviera en ese ejercicio (las que sigan valiendo van otra vez). Lista vacía = quitarle el resumen. Un ejercicio por llamada.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        exercise_id: { type: 'string', description: 'Id del ejercicio (de get_resumen_tecnico › ejercicios_de_ahora)' },
        claves: { type: 'array', items: { type: 'string' }, description: 'Las correcciones, por orden de importancia. Como mucho 12' },
        fecha_revision: { type: 'string', description: 'Opcional, YYYY-MM-DD: la revisión de la que salen. Por defecto hoy' },
        clip: {
          type: 'object',
          description: 'Opcional: el tramo del vídeo de la revisión donde Dani corrige este ejercicio',
          properties: { video_id: { type: 'string' }, start: { type: 'number', description: 'Segundo en que empieza' }, end: { type: 'number', description: 'Segundo en que acaba' } },
          required: ['video_id', 'start', 'end'],
        },
        rationale: { type: 'string', description: 'De dónde salen (qué dijo Dani, en qué vídeo)' },
      },
      required: ['athlete_email', 'exercise_id', 'claves', 'rationale'],
    },
  },
  {
    name: 'get_calendario_revisiones',
    description:
      'El calendario de revisiones de Dani: qué día de la semana revisa a cada cliente (el que tiene elegido en su ficha; lunes si no se ha elegido) y la fecha de su próxima revisión, con cuándo se le abre, cuándo caduca, si está en pausa y si ya la ha enviado. Sin parámetros: todos los clientes activos o pausados y cuántos hay por día. Con «dia» (lunes…domingo, hoy, mañana o una fecha YYYY-MM-DD): solo los que se revisan ese día. Con «cliente» (nombre o email): la próxima revisión de ese cliente. Úsala para «¿quién tiene revisión el martes?» o «¿cuándo le toca a X?». Solo lectura.',
    input_schema: {
      type: 'object',
      properties: {
        dia: { type: 'string', description: 'lunes…domingo, «hoy», «mañana» o una fecha YYYY-MM-DD' },
        cliente: { type: 'string', description: 'Nombre o email (o un trozo) para quedarse con un cliente' },
      },
      required: [],
    },
  },
  {
    name: 'get_cobros',
    description:
      'El dinero del CRM de Dani, en euros. Sin parámetros: quién debe (pendiente e impagado, días de retraso, próximo cobro) y qué servicios vencen en los próximos 30 días. Con «athlete_email» (cliente con cuenta) o «contacto» (nombre de un contacto sin cuenta): sus servicios y todos sus pagos, cada uno con su id. El CRM es un registro que Dani lleva a mano: no hay pasarela de pago.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente si tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM, SOLO si no tiene cuenta en la app' },
      },
      required: [],
    },
  },
  {
    name: 'propose_registrar_cobro',
    description:
      'Crea una PROPUESTA para anotar un cobro en el CRM. Con «pago_id» (de get_cobros) marca esa cuota como pagada; sin él apunta un pago suelto nuevo ya cobrado, con «importe» y «concepto». No cobra nada ni avisa al cliente: solo lo anota, y solo cuando Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente si tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM, SOLO si no tiene cuenta en la app' },
        pago_id: { type: 'string', description: 'Id del pago pendiente que se cobra (get_cobros)' },
        importe: { type: 'number', description: 'Euros. Solo para un pago suelto, sin pago_id' },
        concepto: { type: 'string', description: 'Solo para un pago suelto, sin pago_id' },
        es_otro_cobro: { type: 'boolean', description: 'true solo si el pago suelto coincide en importe con una cuota pendiente y aun así es un cobro aparte' },
        fecha_cobro: { type: 'string', description: 'YYYY-MM-DD (por defecto hoy; nunca futura)' },
        metodo: { type: 'string', enum: ['transferencia', 'tarjeta', 'bizum', 'efectivo', 'stripe', 'otro'] },
        rationale: { type: 'string' },
      },
      required: ['rationale'],
    },
  },
  {
    name: 'propose_renovacion',
    description:
      'Crea una PROPUESTA de servicio nuevo en el CRM con sus cuotas: una renovación (marca el servicio anterior como renovado), un alta de servicio o una ampliación. «importe» es el total en euros; «cuotas» lo reparte en pagos mensuales. No alarga el plan de entrenamiento de la app ni cobra nada: anota el servicio y los pagos pendientes cuando Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente si tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM, SOLO si no tiene cuenta en la app' },
        tipo: { type: 'string', enum: ['renovacion', 'alta', 'upsell'], description: 'Por defecto renovacion' },
        nombre: { type: 'string', description: 'Nombre del servicio (por defecto, el del servicio que renueva)' },
        importe: { type: 'number', description: 'Total del servicio en euros' },
        meses: { type: 'number', description: 'Duración en meses (3 trimestral, 6 semestral, 12 anual)' },
        cuotas: { type: 'number', description: 'En cuántos pagos mensuales se reparte (por defecto 1)' },
        fecha_inicio: { type: 'string', description: 'YYYY-MM-DD (por defecto, el día siguiente al fin del servicio que renueva, o hoy)' },
        primer_cobro: { type: 'string', description: 'YYYY-MM-DD de la primera cuota (por defecto, fecha_inicio)' },
        ya_cobrado: { type: 'boolean', description: 'true si las cuotas con fecha de hoy o anterior ya están cobradas' },
        renueva_servicio_id: { type: 'string', description: 'Id del servicio que renueva (por defecto, el que tiene en curso)' },
        rationale: { type: 'string' },
      },
      required: ['importe', 'meses', 'rationale'],
    },
  },
  {
    name: 'propose_alta',
    description:
      'Crea una PROPUESTA de ALTA de cliente en el CRM: la persona y su primer servicio con sus cuotas. Con «nuevo» crea el contacto (alguien que aún no está en el CRM; comprueba que no esté ya); con athlete_email o contacto da de alta a alguien que ya estaba (un lead o una baja pasa a activo). «importe» es el total en euros; «cuotas» lo reparte en pagos mensuales; «ya_cobrado» marca como cobradas las cuotas con fecha de hoy o anterior. No crea su cuenta en la app ni le manda la invitación, y no cobra nada: lo anota cuando Dani la apruebe. Si ya tiene un servicio en curso no es un alta: usa propose_renovacion.',
    input_schema: {
      type: 'object',
      properties: {
        nuevo: {
          type: 'object',
          description: 'La persona, SOLO si aún no está en el CRM',
          properties: {
            nombre: { type: 'string', description: 'Nombre y apellidos' },
            email: { type: 'string' },
            telefono: { type: 'string', description: 'Con o sin prefijo, p. ej. "+34 612345678"' },
            origen: { type: 'string', enum: ['instagram', 'referido', 'ads', 'whatsapp', 'otro'] },
            notas: { type: 'string' },
          },
          required: ['nombre'],
        },
        athlete_email: { type: 'string', description: 'Email del cliente si ya tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM que ya existe y no tiene cuenta en la app' },
        nombre: { type: 'string', description: 'Nombre del servicio (por defecto «Asesoría N meses»)' },
        importe: { type: 'number', description: 'Total del servicio en euros' },
        meses: { type: 'number', description: 'Duración en meses (3 trimestral, 6 semestral, 12 anual)' },
        cuotas: { type: 'number', description: 'En cuántos pagos mensuales se reparte (por defecto 1)' },
        fecha_inicio: { type: 'string', description: 'YYYY-MM-DD (por defecto, hoy)' },
        primer_cobro: { type: 'string', description: 'YYYY-MM-DD de la primera cuota (por defecto, fecha_inicio)' },
        ya_cobrado: { type: 'boolean', description: 'true si las cuotas con fecha de hoy o anterior ya están cobradas' },
        metodo: { type: 'string', enum: ['transferencia', 'tarjeta', 'bizum', 'efectivo', 'stripe', 'otro'], description: 'Cómo pagó lo ya cobrado' },
        rationale: { type: 'string' },
      },
      required: ['importe', 'meses', 'rationale'],
    },
  },
  {
    name: 'propose_baja',
    description:
      'Crea una PROPUESTA para anotar la BAJA de un cliente en el CRM (estado, fecha y motivo). Solo la anota: no le quita el acceso a la app, no lo archiva, no toca sus pagos ni le avisa. Nada cambia hasta que Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente si tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM, SOLO si no tiene cuenta en la app' },
        motivo: { type: 'string', enum: ['precio', 'resultados', 'tiempo_disponibilidad', 'insatisfaccion', 'lesion_salud', 'otro'] },
        detalle: { type: 'string', description: 'Obligatorio si el motivo es "otro"' },
        fecha: { type: 'string', description: 'YYYY-MM-DD (por defecto hoy; nunca futura)' },
        rationale: { type: 'string' },
      },
      required: ['motivo', 'rationale'],
    },
  },
  {
    name: 'propose_archivar',
    description:
      'Crea una PROPUESTA para ARCHIVAR (o desarchivar) a un cliente en el CRM: sale de la lista de Clientes y, si tiene cuenta en la app, se le cierra la sesión al abrirla. No anota la baja (eso es propose_baja), no borra nada ni toca sus pagos, y se puede deshacer. El bloqueo completo de la cuenta solo lo hace el botón Archivar de Clientes. Nada cambia hasta que Dani la apruebe.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Email del cliente si tiene cuenta en la app' },
        contacto: { type: 'string', description: 'Nombre del contacto del CRM, SOLO si no tiene cuenta en la app' },
        desarchivar: { type: 'boolean', description: 'true para sacarlo del archivo' },
        rationale: { type: 'string' },
      },
      required: ['rationale'],
    },
  },
  {
    name: 'propose_ejercicio',
    description:
      'Crea una PROPUESTA de EJERCICIO NUEVO en la Biblioteca de Dani (lo mismo que «Nuevo ejercicio»). Antes busca en get_exercise_library que no exista: si hay uno con el mismo nombre no crea nada y te da su id. El ejercicio no existe hasta que Dani apruebe; después ya se puede usar en rutinas o como sustituto.',
    input_schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', description: 'Nombre tal como lo verá el atleta, ej. «Press inclinado en máquina convergente»' },
        grupo: { type: 'string', enum: ['pecho', 'dorsal', 'trapecio', 'deltoide_ant', 'deltoide_lat', 'deltoide_post', 'biceps', 'triceps', 'antebrazo', 'cuadriceps', 'isquios', 'gluteo', 'aductores', 'gemelo', 'core', 'lumbares', 'rotadores'], description: 'Grupo PRINCIPAL (obligatorio en fuerza)' },
        secundarios: { type: 'array', items: { type: 'string' }, description: 'Grupos que también trabaja (mismos valores que grupo); cuentan media serie' },
        tipo: { type: 'string', enum: ['fuerza', 'cardio', 'estiramiento', 'pliometría'], description: 'Por defecto fuerza' },
        material: { type: 'array', items: { type: 'string' }, description: 'Material necesario, ej. ["polea"], ["mancuernas", "banco"]' },
        instrucciones: { type: 'string', description: 'Cómo se hace, en pocas líneas; lo ve cualquier atleta' },
        video_url: { type: 'string', description: 'Enlace https al vídeo de técnica, si lo hay' },
        curva: { type: 'string', enum: ['estiramiento', 'acortamiento', 'campana'], description: 'Dónde carga más en el recorrido' },
        peso_corporal: { type: 'boolean', description: 'true si mueve su propio peso (dominadas, fondos…)' },
        unilateral: { type: 'boolean', description: 'true si se trabaja un lado cada vez' },
        rationale: { type: 'string' },
      },
      required: ['nombre', 'rationale'],
    },
  },
  {
    name: 'get_sesiones_mesociclo',
    description:
      'Las SESIONES de un mesociclo del atleta y su CALENDARIO PUBLICADO: lista de sus mesociclos con id, número y fechas; del elegido (por defecto el que está en curso) cada sesión con sus ejercicios, series, reps, RIR y descanso; las fechas publicadas (cuántas, primera y última, por estado, las de las últimas 2 semanas y las próximas) y su cardio activo.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        mesocycle_id: { type: 'string', description: 'Id del mesociclo (por defecto el que está en curso)' },
        numero: { type: 'number', description: 'O el número del mesociclo (Meso 1, Meso 2…)' },
        hasta: { type: 'string', description: 'YYYY-MM-DD: hasta dónde listar las próximas sesiones (por defecto, 14 días)' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_fotos_progreso',
    description:
      'Las FOTOS DE PROGRESO del atleta: todas las fechas con sus vistas (front, side, back) y, de las tandas elegidas, las url de cada imagen. Por defecto la primera y la última tanda, para comparar. Las url hay que descargarlas para ver la foto.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        cuales: { type: 'string', enum: ['primera_y_ultima', 'ultimas', 'todas'], description: 'Qué tandas traer con url (por defecto primera_y_ultima; ultimas = las 3 últimas)' },
        fecha: { type: 'string', description: 'YYYY-MM-DD: solo la tanda de ese día' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_historial_peso',
    description:
      'El HISTORIAL DE PESO de la báscula que registra el atleta en la app, por meses (media, nº de registros, fase de nutrición de ese mes y cambio frente al mes anterior), con sus fases de nutrición fechadas y el cambio medio al mes sin contar las fases de pérdida de grasa. Sin athlete_email: lo mismo resumido para todos los clientes (kg/mes de cada uno y la media global), para preguntas como «cuánto suben al mes fuera de definición».',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Opcional: sin él, todos los clientes' },
        desde: { type: 'string', description: 'YYYY-MM-DD: solo registros desde esa fecha' },
      },
      required: [],
    },
  },
  {
    name: 'get_historial_ejercicio',
    description:
      'El HISTORIAL de UN ejercicio del atleta, sesión a sesión: fecha, cada serie con kg, reps y RIR (o fallo), las bajadas/miniseries de dropset y myoreps, la mejor serie del día y su nota. Úsalo cuando pregunten por las reps y kilos reales de un ejercicio concreto («¿cómo van sus dominadas?», «qué peso movió en sentadilla las últimas semanas»): get_training_history solo da totales por grupo y los ejercicios con más tonelaje. El nombre se busca sin caja ni acentos; si encaja con varios, salen todos separados.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        ejercicio: { type: 'string', description: 'Nombre del ejercicio (o su id), p. ej. «Dominadas»' },
        desde: { type: 'string', description: 'YYYY-MM-DD: solo sesiones desde esa fecha' },
        max_sesiones: { type: 'number', description: 'Cuántas sesiones traer, de la más reciente hacia atrás (por defecto 20, máximo 60)' },
      },
      required: ['athlete_email', 'ejercicio'],
    },
  },
  {
    name: 'get_informe_historial',
    description:
      'El HISTORIAL del atleta reunido en una llamada, para traspasos e informes largos («pásame todo lo que ha hecho para su entrenador nuevo»): TODOS sus mesociclos con fechas, tipo de fase, estado y cuáles se solapan; series registradas por grupo muscular semana a semana; cómo ha ido cada ejercicio de la primera sesión a la última (mejor serie y % de cambio); las fases de nutrición con fechas y lo que ha comido de media cada mes. Solo lo registrado en la app. Para el peso mes a mes usa get_historial_peso; para un ejercicio serie a serie, get_historial_ejercicio.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string' },
        semanas: { type: 'number', description: 'Cuántas semanas hacia atrás (por defecto 12, máximo 52)' },
        desde: { type: 'string', description: 'YYYY-MM-DD: en vez de semanas, desde esa fecha' },
        parte: { type: 'string', enum: ['resumen', 'series', 'ejercicios'], description: 'resumen (por defecto): mesociclos, nutrición, medias de series por grupo y los 10 ejercicios más hechos. series: series por grupo muscular semana a semana. ejercicios: todos los ejercicios, de la primera sesión a la última.' },
        pagina: { type: 'number', description: 'Solo en parte «ejercicios», si hay más de una página' },
      },
      required: ['athlete_email'],
    },
  },
  {
    name: 'get_batchcooking',
    description:
      'Quién usa el menú en formato BATCHCOOKING (cocinar la semana de una vez): si lo pidió en el alta y si su menú publicado y su borrador están generados en batch. Sin athlete_email: solo los clientes activos que lo tienen o lo pidieron.',
    input_schema: {
      type: 'object',
      properties: {
        athlete_email: { type: 'string', description: 'Opcional: sin él, todos los que lo usan' },
      },
      required: [],
    },
  },
];

// Etiqueta que el panel muestra mientras corre cada tool.
export function toolStatusLabel(name: string, input: Record<string, unknown>): string {
  const who = typeof input.athlete_email === 'string' ? ` de ${input.athlete_email}` : '';
  switch (name) {
    case 'get_client_brief': return `Leyendo todo el expediente${who}…`;
    case 'list_clients': return 'Consultando la lista de clientes…';
    case 'get_client_overview': return `Consultando la ficha${who}…`;
    case 'get_onboarding': return `Leyendo el alta${who}…`;
    case 'get_training_history': return `Analizando entrenamientos${who}…`;
    case 'get_historial_ejercicio': return `Leyendo el historial del ejercicio${who}…`;
    case 'get_informe_historial': return `Reuniendo el historial${who}…`;
    case 'get_diet': return `Consultando dietas${who}…`;
    case 'get_checkins': return `Consultando check-ins${who}…`;
    case 'get_questionnaire_trends': return `Consultando tendencias de cuestionarios${who}…`;
    case 'generate_report_draft': return `Generando borrador de reporte${who}…`;
    case 'draft_checkin_feedback': return `Redactando propuesta de feedback${who}…`;
    case 'get_food_library': return 'Consultando la librería de alimentos…';
    case 'propose_diet_update': return `Preparando propuesta de dieta${who}…`;
    case 'search_knowledge': return `Consultando la bóveda${typeof input.query === 'string' ? `: "${input.query}"` : ''}…`;
    case 'get_exercise_library': return 'Consultando la librería de ejercicios…';
    case 'get_exercise_usage': return 'Mirando cómo programas tú…';
    case 'get_coach_adjustments': return 'Repasando lo que sueles corregir…';
    case 'propose_mesocycle': return `Preparando propuesta de mesociclo${who}…`;
    case 'calcular_reparto': return `Calculando repartos por frecuencia${who}…`;
    case 'list_mis_repartos': return 'Mirando tus repartos guardados…';
    case 'propose_workout_days': return `Montando las sesiones${who}…`;
    case 'propose_periodization_block': return `Preparando propuesta de bloque completo${who}…`;
    case 'get_setup_status': return `Viendo en qué fase está${who}…`;
    case 'get_plan_context': return `Mirando el plan${who}…`;
    case 'propose_level_ladder': return `Preparando la escalera de niveles${who}…`;
    case 'propose_roadmap_items': return `Preparando hitos${who}…`;
    case 'propose_nutrition_program': return `Preparando la periodización nutricional${who}…`;
    case 'propose_special_day': return `Preparando un día señalado${who}…`;
    case 'propose_week_plan': return `Programando las semanas del bloque${who}…`;
    case 'get_athlete_dossier': return `Leyendo la ficha${who}…`;
    case 'log_dossier_fact': return `Apuntando en la ficha${who}…`;
    case 'propose_dossier_update': return `Preparando cambios de la ficha${who}…`;
    case 'propose_setup_config': return `Configurando el plan${who}…`;
    case 'propose_publish_block': return `Preparando la publicación del bloque${who}…`;
    case 'get_challenge_options': return `Mirando los retos posibles${who}…`;
    case 'propose_weekly_challenge': return `Preparando el reto de la semana${who}…`;
    case 'propose_workout_template': return 'Montando una plantilla de rutina…';
    case 'propose_mesocycle_template': return 'Montando una plantilla de mesociclo…';
    case 'add_coach_task': return `Apuntándote una tarea${who}…`;
    case 'get_nutrition_analysis': return `Analizando la nutrición${who}…`;
    case 'get_progress_metrics': return `Mirando cómo cambia el cuerpo${who}…`;
    case 'get_proposal_feedback': return `Leyendo tus comentarios${who}…`;
    case 'get_recetas_atleta': return `Leyendo sus recetas${who}…`;
    case 'buscar_en_diario': return `Buscando en su diario de comidas${who}…`;
    case 'resumen_diario': return `Sumando su diario día a día${who}…`;
    case 'get_recetario': return 'Consultando el recetario…';
    case 'propose_receta_update': return 'Preparando propuesta de receta…';
    case 'get_menu_a_medida': return `Leyendo las opciones de su menú${who}…`;
    case 'propose_menu_opciones': return `Preparando las opciones de su menú${who}…`;
    case 'get_alimentos_atleta': return `Leyendo sus alimentos propios${who}…`;
    case 'propose_alimento_atleta': return `Preparando alimento propio${who}…`;
    case 'get_calendario_revisiones': return 'Consultando el calendario de revisiones…';
    case 'get_tareas_atleta': return `Mirando lo que le pediste${who}…`;
    case 'propose_tareas_atleta': return `Preparando sus tareas${who}…`;
    case 'get_resumen_tecnico': return `Leyendo sus correcciones técnicas${who}…`;
    case 'propose_resumen_tecnico': return `Preparando sus correcciones técnicas${who}…`;
    case 'get_notas_revision': return `Leyendo tus notas de revisión${who}…`;
    case 'add_nota_revision': return `Apuntando una nota${who}…`;
    case 'cerrar_nota_revision': return `Cerrando una nota${who}…`;
    case 'get_preparacion_revision': return `Leyendo la preparación de su revisión${who}…`;
    case 'guardar_preparacion_revision': return `Guardando la preparación de su revisión${who}…`;
    case 'get_cobros': return `Consultando los cobros${who}…`;
    case 'propose_registrar_cobro': return `Preparando el cobro${who}…`;
    case 'propose_renovacion': return `Preparando la renovación${who}…`;
    case 'propose_alta': return `Preparando el alta${who}…`;
    case 'propose_baja': return `Preparando la baja${who}…`;
    case 'propose_archivar': return `Preparando el archivado${who}…`;
    case 'propose_ejercicio': return 'Preparando el ejercicio nuevo…';
    case 'get_paquetes': return 'Consultando los paquetes de recetas…';
    case 'propose_paquete': return 'Preparando el paquete de recetas…';
    case 'get_sesiones_mesociclo': return `Leyendo las sesiones del mesociclo${who}…`;
    case 'get_fotos_progreso': return `Buscando las fotos de progreso${who}…`;
    case 'get_historial_peso': return `Leyendo el historial de peso${who}…`;
    case 'get_batchcooking': return `Mirando quién usa batchcooking${who}…`;
    default: return `Ejecutando ${name}…`;
  }
}
