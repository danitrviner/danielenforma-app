/* ═══════════════════════════════════════════════════════════════════════════
   Preguntas frecuentes del atleta (02-12-2026)

   Salen de lo que los clientes preguntan de verdad por WhatsApp (Macal,
   Ospina, Fernando, Thomas, Tomi, Abraham, Pedro, Javi…, oct-nov 2026) y se
   responden con el criterio de Dani que ya está en los guiones del Training
   Lab (bóveda › Producto-EnForma-App) y en las pantallas de la app.

   Para añadir una pregunta: mételo en su tema. Cada respuesta es una lista de
   bloques: un texto es un párrafo; `{ lista: [...] }` son puntos. Habla Dani,
   en primera persona y de tú. Nunca «IA»: en pantalla es «el asistente».
   ═══════════════════════════════════════════════════════════════════════════ */

export type BloqueRespuesta = string | { lista: string[] };

export interface PreguntaFrecuente {
  id: string;
  pregunta: string;
  respuesta: BloqueRespuesta[];
}

export interface TemaFrecuente {
  id: string;
  titulo: string;
  icono: string;
  preguntas: PreguntaFrecuente[];
}

export const PREGUNTAS_FRECUENTES: TemaFrecuente[] = [
  {
    id: 'empezar',
    titulo: 'Antes de empezar',
    icono: 'rocket_launch',
    preguntas: [
      {
        id: 'cuando-plan',
        pregunta: '¿Cuándo tengo mi plan?',
        respuesta: [
          'Con lo que me has contado en el onboarding monto tu primer bloque de entrenamiento y tu plan de comida a mano, para ti. Suelo tardar entre 3 y 5 días desde que terminas el onboarding.',
          'Si ya te he dicho un día, lo ves arriba en esta pantalla («Lo tendrás el…»). Cuando esté listo, esta pantalla desaparece sola y te entra la app completa.',
          'Con el plan te mando por WhatsApp un vídeo donde te explico cómo lo he planteado y por qué. Míratelo antes del primer entreno.',
        ],
      },
      {
        id: 'mientras-tanto',
        pregunta: '¿Qué hago mientras espero?',
        respuesta: [
          'Tres cosas, y ninguna te lleva más de diez minutos:',
          { lista: [
            'Sube tus fotos de partida y apunta tu peso de hoy (lo tienes en «Mientras tanto», en esta misma pantalla).',
            'Lee estas preguntas. Te van a ahorrar muchas dudas la primera semana.',
            'Haz tu compra normal. No hace falta que compres nada especial: con lo que me pusiste en el onboarding ya monto el menú.',
          ] },
          'Y si tienes báscula de cocina y cinta métrica, mejor. Te explico por qué un poco más abajo.',
        ],
      },
      {
        id: 'bascula-cocina',
        pregunta: '¿Necesito una báscula de cocina?',
        respuesta: [
          'Sí, es muy importante. Las cantidades de tu plan van en gramos y a ojo nos equivocamos muchísimo, sobre todo con el aceite, el arroz, la pasta y los frutos secos. Una báscula de cocina cuesta unos 10-15 € y la vas a usar todos los días.',
          'No es para siempre. Al principio pesas para aprender cómo son tus raciones. Con unas semanas, ya sabes cuánto es una ración de arroz sin pesarla, y pesar pasa a ser algo que haces de vez en cuando para comprobar.',
          'Comiendo fuera no se pesa: lo apuntas a ojo con la opción de comer fuera. Un dato aproximado vale más que nada.',
        ],
      },
      {
        id: 'cinta-metrica',
        pregunta: 'No tengo cinta métrica, ¿qué hago con las medidas?',
        respuesta: [
          'Sáltate esa parte del onboarding sin problema, puedes rellenarla más tarde. Pero cómprate una: es una cinta de costura normal, de las de 1,5 metros, y cuesta un par de euros.',
          'Las medidas me dicen lo que la báscula no enseña. Puedes pesar lo mismo y tener 3 cm menos de cintura: eso es perder grasa y ganar músculo a la vez, y solo lo veo si te mides.',
          'Cómo medirte, en la pregunta «¿Cómo me tomo las medidas?» de Seguimiento.',
        ],
      },
      {
        id: 'instalar-app',
        pregunta: '¿Cómo instalo la app en el móvil?',
        respuesta: [
          'La app se usa desde el enlace que te mandé (en-forma-ivory.vercel.app) y se guarda en el móvil como si fuera una app más:',
          { lista: [
            'iPhone: ábrela en Safari, toca el botón de compartir (el cuadrado con la flecha) y elige «Añadir a pantalla de inicio».',
            'Android: ábrela en Chrome, toca los tres puntitos de arriba a la derecha y elige «Añadir a pantalla de inicio».',
          ] },
          'Te sale un icono en el móvil. Ábrela siempre desde ahí: así recibes las mejoras de la app el mismo día que las subo.',
        ],
      },
      {
        id: 'maquinas-onboarding',
        pregunta: 'En el onboarding no sé qué máquinas tiene mi gimnasio',
        respuesta: [
          'Es normal: cada marca le pone un nombre y una forma distinta. Marca las que se parezcan aunque no sean exactamente iguales. Si hace lo mismo (empujar, tirar, la misma postura), vale.',
          'No te agobies con que esté perfecto. La primera semana es de prueba, y si una máquina no está o no es lo que yo pensaba, me lo dices y la cambio en tu plan.',
          'Si quieres afinar más, hazles una foto a las máquinas y me las mandas por WhatsApp.',
        ],
      },
      {
        id: 'cambiar-onboarding',
        pregunta: 'Me he equivocado en algo del onboarding, ¿se puede cambiar?',
        respuesta: [
          'Sí, todo se puede cambiar. Lo que más se cambia es la comida: lo que no te gusta lo marcas en rojo y desaparece de tus menús. Cuando tengas el plan, lo cambias tú en Perfil › Preferencias.',
          'Para el resto (días que puedes entrenar, una lesión, el horario), escríbeme y lo ajusto.',
        ],
      },
      {
        id: 'training-lab',
        pregunta: '¿Dónde están los vídeos para aprender a usar la app?',
        respuesta: [
          'En el Training Lab: en la barra de abajo, el botón «+» del centro › Training Lab › «Primeros pasos». Son cuatro vídeos cortos: presentación, entrenamiento, alimentación y ajustes.',
          'Míratelos una o dos veces antes del primer entreno, apunta las dudas que te salgan y me las mandas todas juntas.',
          'Si te dice que no tienes acceso, cierra la app del todo y vuelve a abrirla. Te doy acceso cuando subo tu plan.',
        ],
      },
    ],
  },
  {
    id: 'entreno',
    titulo: 'Tu entrenamiento',
    icono: 'fitness_center',
    preguntas: [
      {
        id: 'leer-ejercicio',
        pregunta: '¿Cómo leo cada ejercicio?',
        respuesta: [
          'Arriba de cada ejercicio tienes cuatro cosas. Léelas antes de la primera serie:',
          { lista: [
            'Series × repeticiones: 3 × 8-12 son tres series en las que haces entre 8 y 12 repeticiones.',
            'RIR: dónde termina la serie (te lo explico en la siguiente pregunta).',
            'Descanso: al marcar el ✓ de una serie empieza a contar. Si estás listo antes, «Empezar ya».',
            'Vídeo y nota técnica: mira el vídeo la primera vez y lee mi indicación.',
          ] },
          'Debajo está la tabla: Serie, Peso, Reps, RIR y ✓. Apunta cada serie nada más terminarla, no al final del entreno.',
        ],
      },
      {
        id: 'rir',
        pregunta: '¿Qué es el RIR?',
        respuesta: [
          'RIR son las repeticiones que te quedaban en la recámara al parar. Es la forma de medir cuánto aprietas.',
          { lista: [
            'RIR 2: paras cuando podrías hacer dos más, limpias y con buena técnica.',
            'RIR 1: te quedaba una.',
            'RIR 0: haces la última que sale y paras. No intentas otra.',
            'FALLO: intentas una más y el peso te gana.',
          ] },
          'Lo que más pasa: apuntar RIR 1 cuando te quedaban 3 o 4. Casi todos creemos que estamos más cerca del final de lo que estamos. Si dudas entre RIR 1 y RIR 3, haz una más.',
          'Una pista que funciona: la primera repetición que sale claramente más lenta indica que te quedan unas 2-3. Si una repetición tarda el doble o se para a mitad, te quedan 0-1. Y si la última va igual de rápida que la primera, no estabas cerca.',
          'Apunta el RIR que de verdad te quedaba, aunque no coincida con el que te pedí. Con tus RIR reales ajusto tu plan. Si los maquillas, te programo mal.',
        ],
      },
      {
        id: 'rir-calibrar',
        pregunta: 'He visto el vídeo del RIR y aún no lo pillo. ¿Cómo aprendo a medirlo?',
        respuesta: [
          'Es normal: el RIR se aprende practicando, no viendo un vídeo. Haz este test una vez por sesión las primeras semanas, en la última serie de una máquina (prensa, extensión de cuádriceps, press en máquina, jalón o remo en máquina):',
          { lista: [
            'Carga un peso para unas 8-12 repeticiones.',
            'Cuando una repetición salga claramente más lenta, di en tu cabeza «me quedan X».',
            'Sigue, sin parar y con la misma técnica, hasta que no salga ni una más.',
            'Resta: si creías que te quedaban 2 y salieron 5, te equivocas en 3. A partir de ahí, en ese ejercicio haz unas cuantas más de las que te pide el cuerpo.',
          ] },
          'Apunta el resultado en «Tu nota» del ejercicio («creía 2, salieron 5»). Nunca hagas este test en sentadilla libre, peso muerto o press de banca con barra sin seguros.',
          'Y ojo: entender el RIR no es buscar el fallo en todas las series. Si te pido RIR 2, el peso tiene que ser uno con el que llegues al rango dejando 2 en la recámara, no uno con el que revientes.',
        ],
      },
      {
        id: 'que-peso',
        pregunta: '¿Qué peso cojo?',
        respuesta: [
          'El que te deja dentro del rango de repeticiones con el RIR que te pido. Ni el de la semana pasada ni el del que entrena al lado.',
          { lista: [
            'La primera vez: elige uno con el que creas que llegas a la parte baja del rango. Si te pasas o te quedas corto, ajusta en la siguiente serie. Esa primera sesión sirve para encontrar tu peso.',
            'Desde la segunda vez, la app ya trae los kilos de la última vez. Solo corriges lo que cambie.',
            'Si te pasas del rango y aún te sobraba, la app te propone subir («Poner X kg»). Un toque y lo cambia.',
            'Si no llegas al mínimo del rango con buena técnica, baja un escalón en la siguiente serie. Bajar no es retroceder: es hacer la serie que te toca.',
          ] },
          'Para progresar: con el mismo peso, ve subiendo repeticiones semana a semana. Cuando llegas arriba del rango, subes un poco el peso y vuelves a la parte baja.',
        ],
      },
      {
        id: 'orden-series',
        pregunta: '¿Empiezo con poco peso y voy subiendo, o al revés?',
        respuesta: [
          'Al revés. Primero calientas (las filas amarillas, que no cuentan como series) y después la serie más pesada del día va la primera, porque es cuando estás más fresco.',
          { lista: [
            'Top set: la serie pesada. Pocas repeticiones y cerca del fallo, por ejemplo 6-8 a RIR 1.',
            'Back-off: las que van detrás. Bajas el peso y haces más repeticiones, por ejemplo 10-12 a RIR 2.',
          ] },
          'La app te pone una etiqueta en cada serie con su rango. Bajar el peso en las back-off es lo que toca, no rendirse.',
          'Si un ejercicio no lleva top set ni back-off, todas sus series van con el mismo rango y suele bastar con mantener el peso o bajarlo un poco si no llegas.',
        ],
      },
      {
        id: 'calentar',
        pregunta: '¿Cómo caliento? ¿Puedo correr o hacer elíptica antes?',
        respuesta: [
          'Sí. 5-10 minutos suaves de cinta, elíptica, bici o un trote ligero están bien para entrar en calor, y si te gusta trotar, perfecto. Algo de movilidad de la zona que vas a entrenar también ayuda.',
          'Después, antes del primer ejercicio, haz las series de calentamiento que te marca la app (filas amarillas). Si son automáticas, se calculan con el peso de tu primera serie; si te las pongo yo, llevan kilos concretos. No cuentan como series de trabajo.',
          'Lo que no te recomiendo es meter una carrera larga o cardio intenso de pierna justo antes de entrenar pierna, ni el día anterior: llegas con las piernas cansadas y rindes menos.',
        ],
      },
      {
        id: 'tecnicas',
        pregunta: '¿Qué significan las insignias (drop set, myo-reps, al fallo, AMRAP)?',
        respuesta: [
          'Cuando un ejercicio lleva una técnica, sale una insignia que dice cuál y en qué serie va. Casi siempre en la última. Si no hay insignia, la serie es normal.',
          { lista: [
            'Drop set: acabas la serie, bajas el peso sin descansar y sigues hasta el fallo. La app ya te pone el peso bajado. Apunta cada bajada en su fila de «Bajadas hechas».',
            'Myo-reps: una serie de 12-15 repeticiones cerca del fallo. Descansas 20 segundos, haces 3-5, otros 20 segundos, y así hasta 3-5 miniseries o hasta que no llegues al mínimo. Cada miniserie con «Añadir miniserie».',
            'Al fallo: la serie va hasta que la técnica se rompa, no hasta un número. Apunta las que salgan y en el RIR marca FALLO.',
            'AMRAP: todas las repeticiones que puedas con buena técnica. Me sirve para medir cómo vas.',
          ] },
        ],
      },
      {
        id: 'grabarse',
        pregunta: '¿Tengo que grabarme? ¿Qué grabo y cómo te lo mando?',
        respuesta: [
          'Sí, sobre todo al principio. El vídeo es lo que más cambia una técnica, también en gente que lleva años entrenando.',
          { lista: [
            'Qué serie: la última de cada ejercicio, que es donde se ve si la técnica aguanta cansado. La primera semana, de todos los ejercicios, hasta que hayamos pasado una vez por todos.',
            'Ángulo: en diagonal, ni de frente ni de lado puro. Así veo a la vez la profundidad, la postura y el esfuerzo.',
            'Cuando un ejercicio sale con borde dorado y el aviso de grabar, ese lo grabas sí o sí.',
            'Cómo mandármelo: por WhatsApp, con una frase de lo que notas. También puedes subirlo en tu cuestionario semanal, en «Vídeo de técnica».',
          ] },
          'Cuando la técnica ya está, dejo de pedirte vídeos salvo los ejercicios nuevos o si veo algo raro. Si se te olvida una semana, no pasa nada: la siguiente lo retomas.',
        ],
      },
      {
        id: 'maquina-no-esta',
        pregunta: 'La máquina no está, está rota u ocupada. ¿Qué hago?',
        respuesta: [
          'Depende de si es hoy o siempre.',
          { lista: [
            'Si es hoy (rota, en mantenimiento u ocupada): primero mira si puedes cambiar el orden y hacerla más tarde. Si no, haz un ejercicio que haga el mismo movimiento y trabaje el mismo músculo. Por ejemplo: prensa ocupada → hack o pendular; sin jalón → dominada asistida; sin press de pecho en máquina → press con mancuernas; sin remo en máquina → remo en polea o con apoyo en el pecho.',
            'Si es siempre (tu gimnasio no la tiene o te cambias de gimnasio): mándame por WhatsApp cuál es y la cambio yo en tu plan.',
          ] },
          'Cómo apuntarlo: no metas los kilos del sustituto en el ejercicio original, porque no se pueden comparar y parecería que has subido o bajado. Marca las series con el ✓ y escribe en «Tu nota» lo que hiciste: «prensa rota, hice hack, 3 × 10 con 60 kg».',
          'Lo que no vale es entrenar otro músculo «para no perder el día»: un curl de bíceps no sustituye a un jalón. Y tú no cambias el ejercicio en la app; lo cambio yo y así tu progresión queda limpia.',
        ],
      },
      {
        id: 'no-me-gusta-ejercicio',
        pregunta: 'Un ejercicio me molesta, no me sale o me da vergüenza hacerlo en el gimnasio',
        respuesta: [
          'Dímelo, de verdad. Casi siempre hay otro ejercicio que trabaja lo mismo y te va mejor, y prefiero cambiarlo a que lo hagas a disgusto o lo dejes de hacer.',
          'Escríbelo en «Tu nota» del ejercicio o por WhatsApp: qué ejercicio es y qué te pasa (te molesta una articulación, no lo notas en el músculo, no tienes la máquina, no te sientes cómodo). Con eso lo cambio para la siguiente sesión.',
          'Si es una molestia, dime también dónde, cuándo aparece (en el ejercicio, después, por la noche) y del 0 al 10 cuánto duele.',
        ],
      },
      {
        id: 'sesion-a-medias',
        pregunta: 'No me ha dado tiempo a terminar la sesión',
        respuesta: [
          'No pasa nada. Lo que hayas hecho cuenta: marca solo las series que hiciste.',
          'Si te quedan uno o dos ejercicios, puedes hacerlos al día siguiente o al empezar la próxima sesión. Y si un día vas con prisa desde el principio, júntalos en superseries: una serie de un ejercicio, una serie del otro y descansas. Con músculos que no se pisen (por ejemplo, pecho con femoral) ganas mucho tiempo.',
          'Lo que nunca se recorta es el primer ejercicio del día, que es el principal. Si se te repite muchas semanas, dímelo y te hago sesiones más cortas.',
        ],
      },
      {
        id: 'dia-no-hecho',
        pregunta: 'Me sale un día como «No hecho» o he empezado un día más tarde',
        respuesta: [
          'Dale a «Recuperar» y te deja hacerlo. No pasa nada por empezar un día más tarde o mover un entreno: lo importante es hacer las sesiones de la semana, en el orden en que te las pongo.',
          'Si has cerrado una sesión sin querer antes de terminar, tampoco pasa nada: yo veo igual todo lo que apuntaste.',
        ],
      },
      {
        id: 'mas-dias',
        pregunta: 'Algunas semanas puedo entrenar más días de los que tengo, ¿qué hago?',
        respuesta: [
          'Dímelo y te preparo un día comodín: un entreno extra opcional para las semanas que tengas más tiempo. No te inventes una sesión ni repitas una de las tuyas sin hablarlo, porque descuadra lo que tengo programado para cada músculo.',
          'Y al revés: si una semana sabes que vas a poder menos (viaje, trabajo, turnos), avísame antes y la cuadramos.',
        ],
      },
      {
        id: 'cardio',
        pregunta: '¿Puedo hacer cardio, correr, nadar o hacer deporte?',
        respuesta: [
          'Sí. El cardio no está reñido con ganar músculo si se hace con cabeza:',
          { lista: [
            'Lo ideal: 2-3 sesiones de 20-40 minutos a intensidad suave o moderada (puedes hablar, aunque entrecortado). Bici, elíptica, cinta inclinada, nadar.',
            'Mejor después de las pesas o en otro momento del día.',
            'Evita cardio intenso de pierna (carreras largas, series) el día antes de entrenar pierna.',
            'Si haces un deporte (pádel, fútbol, escalada, natación), cuéntamelo para tenerlo en cuenta al repartir tus días.',
          ] },
          'Si notas que la pierna rinde peor o duermes peor, lo primero que se quita es el cardio intenso, nunca los pasos.',
        ],
      },
      {
        id: 'agujetas',
        pregunta: 'No tengo agujetas, ¿estoy entrenando mal?',
        respuesta: [
          'No. Las agujetas no son una medida de lo bien que has entrenado.',
          'Salen sobre todo cuando haces algo nuevo: un ejercicio, un recorrido o un volumen al que no estás acostumbrado. Por eso las tienes fuertes la primera semana y luego van bajando aunque sigas apretando igual. No es que deje de funcionar: es que tu cuerpo se ha adaptado.',
          'De hecho, el músculo crece más cuando las agujetas ya han bajado. Así que no las persigas. Lo que me dice que vas bien es que cumplas tus series y tu RIR y que los pesos o las repeticiones suban con las semanas.',
        ],
      },
      {
        id: 'entrenar-agujetas',
        pregunta: 'Tengo agujetas fuertes y me toca entrenar ese músculo',
        respuesta: [
          'Puedes entrenar. Calienta un poco más ese músculo y haz tu sesión normal.',
          'Con agujetas fuertes el músculo rinde algo menos, así que si no llegas a tus números, baja un poco el peso y mantén el RIR. Y apúntalo en tu cuestionario: si una zona tiene agujetas muy altas, yo freno la subida de esa zona la semana siguiente.',
          'Si el dolor es en una articulación, punzante o no se va con los días, eso no son agujetas: avísame.',
        ],
      },
      {
        id: 'cansado',
        pregunta: 'Estoy cansado o he dormido fatal, ¿voy a entrenar?',
        respuesta: [
          'Casi siempre: ve y decide allí. Las ganas suelen llegar después de empezar.',
          'Haz el calentamiento y la primera serie de trabajo. Si rindes normal, sigue con tu sesión. Si haces 2 repeticiones o más por debajo de la última vez con el mismo peso, es un día malo:',
          { lista: [
            'Baja un 5-10 % el peso para llegar al rango con el RIR que te marco.',
            'Quita la última serie de cada ejercicio.',
            'Apúntalo en «Tu nota»: «día malo, −10 %».',
          ] },
          'Una sesión recortada vale más que una saltada. Si te pasa dos sesiones seguidas, ya no es un día malo: avísame. Y si estás enfermo, mira la siguiente pregunta.',
        ],
      },
      {
        id: 'enfermo',
        pregunta: 'Estoy resfriado, enfermo o lesionado',
        respuesta: [
          'Una regla sencilla: si solo tienes síntomas de cuello para arriba (mocos, algo de garganta), puedes entrenar más suave si te encuentras con fuerzas. Si tienes fiebre, malestar general o síntomas de cuello para abajo (pecho, estómago, dolor de cuerpo), descansa hasta que se te pase.',
          'Al volver, el primer día haz una sesión de prueba más ligera. En una o dos semanas no pierdes lo ganado, aunque la báscula se mueva por agua.',
          'Si es una lesión o una molestia que no se va, avísame por WhatsApp con detalle y adaptamos los ejercicios. Y si el médico te dice algo, cuéntamelo para tenerlo en cuenta.',
        ],
      },
      {
        id: 'viaje',
        pregunta: 'Me voy de viaje o voy a entrenar en otro gimnasio',
        respuesta: [
          'Avísame unos días antes y dime qué vas a tener: hotel con gimnasio, solo mancuernas, nada. Te adapto la semana.',
          'Una semana fuera no te hace perder lo ganado. Con pocas pesas puedes mantener el esfuerzo: más repeticiones o más lento, llegando cerca del fallo.',
          'En otro gimnasio, si las máquinas son distintas, no compares los kilos con los de tu gimnasio y apúntalo en «Tu nota».',
        ],
      },
    ],
  },
  {
    id: 'comida',
    titulo: 'Tu alimentación',
    icono: 'restaurant',
    preguntas: [
      {
        id: 'como-funciona-plan',
        pregunta: '¿Cómo funciona mi plan de comida?',
        respuesta: [
          'Tienes un objetivo del día de kcal y macros (proteína, hidratos y grasa). Lo que cuenta es el total del día, no cada comida por separado: si una comida se te va, la siguiente lo equilibra.',
          'En Nutrición tienes tres pestañas:',
          { lista: [
            'Mi Menú: si te preparo menú semanal, qué comer cada día.',
            'Diario: apuntas lo que comes y ves lo que te queda del día.',
            'Recetas: miles de recetas, y te dice si te caben en lo que te queda.',
          ] },
          'El orden de prioridad es: primero las kcal y después la proteína. Si los hidratos o la grasa se desvían un poco, no pasa nada.',
          'Un truco: antes de cenar, mira lo que te queda del día y monta la cena con eso.',
        ],
      },
      {
        id: 'diario-o-menu',
        pregunta: '¿Tengo que seguir el menú al pie de la letra o puedo usar el diario?',
        respuesta: [
          'Las dos cosas valen. El menú es una guía para que no tengas que pensar, pero si prefieres comer otras cosas, apúntalas en el diario y procura cuadrar con tu objetivo del día. Te da mucha libertad.',
          'Si una comida del menú no te apetece, usa «Cambiar comida» y te da alternativas con macros parecidos que respetan tus alergias y gustos. Y si te falta un ingrediente, lo cambias por otro parecido.',
        ],
      },
      {
        id: 'cantidades-receta',
        pregunta: 'Las cantidades de las recetas me parecen muchas, ¿qué es el «x2»?',
        respuesta: [
          'Las cantidades que ves son para una ración, la tuya. No hagas caso al «x2» de la receta original: la app ya la ha ajustado a lo que te toca.',
          'Si aun así se te hace mucha comida, dímelo. Podemos meter una comida más al día para repartir mejor las kcal, o simplificar recetas. Las primeras semanas es normal que cueste: nos estamos adaptando al plan.',
        ],
      },
      {
        id: 'cambiar-alimentos',
        pregunta: 'Me salen alimentos que no me gustan o echo en falta alguno',
        respuesta: [
          'Lo que no te guste lo quitas tú en «Personalizar mi menú» (en Mi Menú): marca la receta como «No la quiero» o añade el alimento en «Alimentos que no quieres». Lo tienes explicado en el tema «Tu menú», más abajo.',
          'A veces es simplemente que algo se marcó sin querer en el onboarding: revisa también Perfil › Preferencias.',
          'Si quieres que meta algo concreto que no encuentras (huevos en el desayuno, avena, más fruta, un dulce), escríbemelo y lo añado. No esperes a la revisión para decírmelo: cuanto antes me lo digas, antes lo cambio.',
        ],
      },
      {
        id: 'dulce',
        pregunta: 'Me apetece dulce, sobre todo por la noche',
        respuesta: [
          'No hay nada prohibido. Si el dulce es parte de tu día, lo metemos en tu plan para que lo disfrutes sin culpa: dímelo y te lo cuadro.',
          'Si te pasa sobre todo por la noche, suele ser hambre acumulada. Asegúrate de comer suficiente proteína y algo que llene durante el día (verdura, fruta, legumbre) y deja margen en tus kcal para el postre.',
          'La fruta, un yogur con algo de chocolate negro o cacao, o un postre proteico también quitan el antojo y te dejan más margen.',
        ],
      },
      {
        id: 'comer-fuera',
        pregunta: '¿Qué hago cuando como fuera?',
        respuesta: [
          'Comer fuera no es un problema. En una semana haces unas 21 comidas; si 3 o 4 son fuera, el resto siguen siendo tuyas.',
          { lista: [
            'Antes: haz tus comidas normales ese día. No ahorres para llegar con hambre, que es la mejor forma de comerte el pan, el entrante y el postre.',
            'Plato principal: proteína y verdura. Carne o pescado a la plancha, al horno o guisado, con verdura o una guarnición. No tiene que ser lo más triste de la carta.',
            'Extras: pan, entrante frito, postre y alcohol. Elige uno o dos, los que más te apetezcan, no los cuatro.',
            'Para cuando estés lleno, no cuando se vacíe el plato.',
            'En casa de la familia, come lo mismo que todos: más de la proteína y la verdura, menos del acompañamiento.',
          ] },
          'Apúntalo en el diario con la opción de comer fuera, a ojo. Si quieres, mándame una foto del plato y te doy feedback.',
        ],
      },
      {
        id: 'alcohol-findes',
        pregunta: '¿Puedo tomar alcohol o postres el fin de semana?',
        respuesta: [
          'Sí. Tú decides, pero sabiendo esto: no hay una cantidad de alcohol que sea buena para la salud, y además empeora el sueño, la recuperación y el control de lo que comes. No te lo prohíbo; que sea una decisión, no algo que pasa solo.',
          'Si vas a beber:',
          { lista: [
            'Mejor menos días que menos copas: un día a la semana mejor que tres.',
            'Decide cuántas antes de salir y alterna cada una con agua o una sin alcohol.',
            'Una copa de vino o un destilado con refresco zero suman menos que la cerveza o los combinados con refresco normal. Y vigila el picoteo, que suele sumar más que la copa.',
            'Al día siguiente, normal: tus comidas de siempre, sin saltarte comidas ni meter cardio de castigo.',
          ] },
          'El fin de semana, mantén el desayuno de siempre, una comida en casa y tus pasos, sobre todo el domingo. Y si te pasas, la siguiente comida es la normal. Ni más ni menos. Compensar sale mal.',
        ],
      },
      {
        id: 'dias-descanso',
        pregunta: 'Los días que no entreno, ¿como menos?',
        respuesta: [
          'No, salvo que te lo paute yo. El músculo también se construye el día de descanso: ese día recuperas.',
          'Come el objetivo que te marque la app ese día. Si algunos días te sale más alto, son días de recarga y te avisa la propia app. Lo que no vale es recortar por tu cuenta y llegar con hambre al día siguiente.',
        ],
      },
      {
        id: 'pasos',
        pregunta: '¿Cuántos pasos tengo que hacer y dónde los apunto?',
        respuesta: [
          'Los pasos son una parte muy importante de tu gasto del día. Tu objetivo depende de dónde partas: mide tu media una semana y súmale 2.000-3.000. Para la mayoría son 8.000-10.000 al día. Si te pongo un número, sigue ese.',
          'Se apuntan en la tarjeta de pasos de Inicio. Si tienes la app instalada desde la tienda, se pueden conectar con Salud (iPhone) o Health Connect (Android). Desde la web se apuntan a mano: mira el número en tu móvil o reloj y ponlo.',
          'Si no tienes pulsera, el móvil cuenta pasos si lo llevas encima (en iPhone, app Salud; en Android, Google Fit o la app de salud de tu marca). Y si un día se te olvida apuntarlos, no pasa nada: pon tu media de la semana en el cuestionario.',
        ],
      },
      {
        id: 'suplementos',
        pregunta: '¿Tengo que tomar suplementos?',
        respuesta: [
          'No hace falta ninguno para que el plan funcione. Los dos que sí tienen sentido:',
          { lista: [
            'Creatina: unos 3-5 g todos los días, entrenes o no, a la hora que quieras. No es para los días de entreno: funciona porque se acumula en el músculo.',
            'Cafeína: antes de entrenar si te sienta bien, y nunca por la tarde-noche si te quita sueño.',
          ] },
          'La proteína en polvo es comida, no un suplemento mágico: solo si te cuesta llegar a tu proteína con comida normal. Antes de comprar cualquier otra cosa, pregúntame.',
        ],
      },
    ],
  },
  {
    id: 'menu',
    titulo: 'Tu menú',
    icono: 'menu_book',
    preguntas: [
      {
        id: 'ensename-gustos',
        pregunta: '¿Cómo le enseño a la app qué platos me gustan?',
        respuesta: [
          'Con «Personalizar mi menú», en Nutrición › Mi Menú. La primera vez te pide empezar por 40 platos; es lo primero que te recomiendo hacer cuando tengas el plan, porque tu menú sale de ahí.',
          { lista: [
            'Te enseña 40 recetas, una a una, con su foto.',
            'A cada una le das a «Siempre» (te encanta), «Vale» (te la comerías) o «No la quiero» (no te vuelve a salir). No pienses mucho: lo primero que te salga.',
            'Si te cansas, «Seguir luego» y lo retomas donde lo dejaste.',
            'Al final te hace un par de preguntas para confirmar lo que ha visto claro (por ejemplo, si no te gusta un alimento que se repite en las que has rechazado).',
          ] },
          'Cuando lo terminas, «Personalizar mi menú» te abre ya la lista de recetas de cada comida, donde cambias lo que has marcado y sigues afinando cuando quieras. Lo que guardes, tu próximo menú ya lo tiene en cuenta.',
        ],
      },
      {
        id: 'repaso-de-platos',
        pregunta: '¿Qué es el repaso de platos que me pide Mi menú?',
        respuesta: [
          'Es la forma de que tu menú salga a tu gusto desde el primer día. Ves unos 80 platos, repartidos por las comidas que haces, y a cada uno le dices:',
          { lista: [
            'No: no te lo comerías de ninguna forma.',
            'Con cambios: te vale quitándole algo, y marcas qué le quitarías.',
            'Vale: te lo comerías.',
            'Siempre: te encanta y quieres que salga a menudo.',
          ] },
          'No busques la receta perfecta: después, en tu menú, puedes cambiar un ingrediente, cambiar la comida entera o quitar un alimento para siempre. Si dices que no a muchos seguidos, la app para y te pregunta qué no te cuadra para enseñarte otros.',
          'Al terminar eliges tu fruta y tus caprichos, y ves las recomendaciones de Dani (más legumbre, fruta, verdura…) con dos ritmos: «para empezar» y «objetivo». Tú decides qué entra y lo puedes cambiar cuando quieras.',
          'Son unos diez minutos y se guarda solo: si lo dejas a medias, sigues donde lo dejaste.',
        ],
      },
      {
        id: 'personalizar-menu',
        pregunta: '¿Puedo elegir yo las recetas de mi menú?',
        respuesta: [
          'Sí. En Nutrición › Mi Menú tienes «Personalizar mi menú». Ahí ves las recetas que te pueden salir en cada comida (desayuno, comida, cena…), cada una con tres botones:',
          { lista: [
            'Siempre (corazón): te gusta mucho y quieres que salga a menudo.',
            'Vale: te parece bien que salga de vez en cuando.',
            'No la quiero: no te vuelve a salir.',
          ] },
          'Arriba eliges la comida, y tienes un buscador para encontrar una receta concreta. Si prefieres ir rápido, «Una a una» te las enseña de una en una con tres botones grandes. En «Te pueden gustar» te propone recetas parecidas a las que ya has marcado.',
          'Nada se cambia hasta que le das a «Guardar».',
        ],
      },
      {
        id: 'sorprendeme-o-solo',
        pregunta: '¿Qué diferencia hay entre «Sorpréndeme» y «Solo las que elija»?',
        respuesta: [
          'Es cómo se elige cada comida, y lo decides comida por comida:',
          { lista: [
            'Sorpréndeme: el menú va rotando entre todas las recetas que valen y repite más las que tienes con corazón. Es lo mejor si te gusta variar.',
            'Solo las que elija: en esa comida solo salen las que has marcado como «Siempre». Es lo mejor si siempre desayunas lo mismo o tienes muy claras tus cenas.',
          ] },
          'Con «Solo las que elija», marca varias recetas con corazón en esa comida. Si no marcas ninguna, esa comida sale como siempre; si marcas solo una, comerás lo mismo todos los días. Debajo del botón te lo recuerda.',
        ],
      },
      {
        id: 'alimento-no-quiero',
        pregunta: 'No quiero un alimento en ninguna receta, ¿tengo que ir una a una?',
        respuesta: [
          'No. En «Personalizar mi menú», en «Alimentos que no quieres», escribe el alimento (atún, coliflor, champiñones…). Todas las recetas que lo llevan dejan de salirte en todas tus comidas. Al lado ves cuántas quita.',
          'También puedes tocar un ingrediente dentro de una receta para decir que no te gusta: deja de salirte en cualquier receta.',
          'Si un alimento te sienta mal o eres alérgico, dímelo a mí también: eso lo marco yo y es intocable, para que no te salga nunca.',
        ],
      },
      {
        id: 'cuando-cambia-menu',
        pregunta: 'He cambiado mis recetas, ¿cuándo se nota en el menú?',
        respuesta: [
          'Al guardar, si ya tienes un menú esta semana y alguna comida que te queda ya no encaja con lo que has marcado, te pregunta qué prefieres:',
          { lista: [
            'Desde mi próximo menú: esta semana se queda como está y los cambios entran en el siguiente.',
            'Cambiarlas ya: cambia esas comidas por platos equivalentes, con las mismas cantidades, en lo que te queda de semana. Lo que ya has comido no se toca.',
          ] },
          'Si para alguna comida no hay un plato equivalente, se queda la que había y te lo dice. Y si nada de lo que te queda esta semana choca con lo que has marcado, no te pregunta nada: guarda y listo.',
        ],
      },
      {
        id: 'candado',
        pregunta: '¿Por qué en alguna comida no puedo cambiar las recetas?',
        respuesta: [
          'Porque esa comida la he dejado elegida yo. Te sale con un candado y «Tu entrenador ha elegido las recetas de…». Suele ser porque esa comida tiene que cumplir algo concreto de tu plan.',
          'Si quieres cambiarla, dímelo en tu revisión o por WhatsApp y lo hablamos. Tus alergias, intolerancias y tu tipo de dieta también los pongo yo, para que nunca te salga algo que no puedes comer.',
        ],
      },
    ],
  },
  {
    id: 'seguimiento',
    titulo: 'Seguimiento y revisión',
    icono: 'monitoring',
    preguntas: [
      {
        id: 'pesarse',
        pregunta: '¿Cuándo y cómo me peso?',
        respuesta: [
          'Por la mañana, en ayunas, después de ir al baño y antes de beber o comer nada. Con la misma báscula y con poca ropa o sin ropa. Así es comparable de un día a otro.',
          'Pésate todos los días que puedas, no solo el día de la revisión. Un peso suelto engaña: el peso sube y baja medio kilo o un kilo de un día a otro por agua, sal, el entreno o cuándo fuiste al baño. Lo que miro es la media de la semana, y con más pesajes, mejor media.',
          'Se apunta en la tarjeta de peso de Inicio: un toque y listo. Si un día solo puedes pesarte en el gimnasio o después de entrenar, apúntalo igualmente pero dímelo, porque ese peso sale más alto.',
        ],
      },
      {
        id: 'medidas',
        pregunta: '¿Cómo me tomo las medidas?',
        respuesta: [
          'Con una cinta métrica de costura. Las reglas que más error quitan:',
          { lista: [
            'A la misma hora: mejor por la mañana y en ayunas, como el peso.',
            'De pie, relajado y sin meter tripa. Mide al soltar el aire.',
            'La cinta pegada a la piel pero sin apretar, y bien horizontal. Mírate en un espejo para que no se tuerza por detrás.',
            'Siempre en el mismo sitio. Cintura: a la altura del ombligo, no por donde te queda el pantalón. Cuello: justo por debajo de la nuez. Cadera: por la parte más ancha del glúteo, con los pies juntos.',
          ] },
          'Cuando te toquen, te salen en tu cuestionario con el vídeo de cómo hacerlo («Ver cómo»). Si no se te guardan, avísame y lo miro.',
          'Una diferencia de pocos milímetros es ruido de la cinta, no un cambio real. Por eso la app te dice «sin cambio medible» cuando la diferencia es tan pequeña.',
        ],
      },
      {
        id: 'fotos',
        pregunta: '¿Cómo me hago las fotos de progreso?',
        respuesta: [
          'Frente, perfil y espalda. La clave es que sean comparables: misma luz, mismo sitio, misma postura, misma hora (mejor por la mañana) y con la misma ropa o en ropa interior.',
          'Ponte relajado, sin meter tripa ni posar. Pon el móvil a la altura del pecho, a unos dos metros, o con temporizador. Siempre desde la misma distancia.',
          'Son privadas: solo las vemos tú y yo. Son de lo más útil para ver tu cambio, porque el espejo de todos los días engaña.',
        ],
      },
      {
        id: 'cuestionario',
        pregunta: '¿Cuándo tengo que rellenar el cuestionario de revisión?',
        respuesta: [
          'Cada semana te sale tu revisión: se abre el viernes y tienes hasta el martes. Te sale en Inicio como tarea, y la tienes en Perfil › Revisión y en el botón «+» › Check-ins. Son unos minutos.',
          'Algunas semanas lleva más partes (medidas, fotos, preguntas de final de bloque). Ábrelo entero y mira que no te quede ninguna pendiente: si lo dejas a medias, se guarda como incompleto hasta que lo termines.',
          'Es lo que más uso para ajustar tu plan. Sin tus datos no puedo saber si hay que tocar algo. Si no lo mandas antes del martes, esa semana se pierde.',
        ],
      },
      {
        id: 'escala-agujetas',
        pregunta: '¿Cómo puntúo las agujetas en el cuestionario?',
        respuesta: [
          'Te pregunto por las zonas que has entrenado, del 1 al 5, pensando en cómo te has sentido esta semana después de entrenarlas:',
          { lista: [
            '1: apenas he notado trabajo.',
            '2: he notado el músculo trabajado, pero sin molestias.',
            '3: agujetas que se notan al moverte o al estirar, pero no te limitan.',
            '4: agujetas que te molestan en el día a día (subir escaleras, sentarte, levantar los brazos).',
            '5: duele incluso en reposo.',
          ] },
          'No hay respuesta buena ni mala: un 1 no quiere decir que hayas entrenado mal. Lo uso para decidir si esa zona puede subir la semana que viene o si tiene que frenar.',
          'Si algo llega a 5, o es una molestia en una articulación, escríbemelo también por WhatsApp sin esperar al cuestionario.',
        ],
      },
      {
        id: 'video-revision',
        pregunta: '¿Cómo me llega tu revisión?',
        respuesta: [
          'Después de tu cuestionario te grabo un vídeo con tu revisión: cómo has ido, qué cambio y por qué, y las correcciones de técnica. Te lo mando por WhatsApp. Cuando te respondo algo por escrito en la app, lo ves arriba del todo en Inicio, en «Lo último de Dani».',
          'A veces son largos porque reviso todo con detalle. Lo puedes poner a velocidad ×1,5 o ×2. Míralo con calma y apúntate lo que no te quede claro para preguntármelo.',
        ],
      },
      {
        id: 'ritmo-resultados',
        pregunta: 'La báscula no se mueve o sube, ¿lo estoy haciendo mal?',
        respuesta: [
          'Un día suelto o una semana no dicen nada. Las dos primeras semanas el peso se mueve mucho por agua y glucógeno, y yo no ajusto nada ahí.',
          'Miro la media de 2-3 semanas junto con la cintura, las fotos y tus pesos en el gimnasio. Si la báscula va lenta pero la cintura baja y las cargas aguantan, vas perfecto: estás perdiendo grasa y ganando músculo a la vez.',
          'No cambies tú las kcal ni recortes por tu cuenta. Dame tus datos en el cuestionario y lo ajusto yo en tu revisión.',
        ],
      },
      {
        id: 'semana-mala',
        pregunta: 'He tenido una semana mala, he fallado o me he desaparecido',
        respuesta: [
          'No pasa nada y no tienes que pedirme perdón. Me pasa con todo el mundo y es parte del proceso.',
          'Lo único que te pido es que me lo cuentes, aunque sea en dos líneas: «esta semana he faltado dos días por el trabajo». Con eso adapto el plan. Lo que más daño hace no es una semana mala, es desaparecer sin decir nada.',
          'Y la semana siguiente vuelves a tu rutina normal, sin compensar ni hacer el doble.',
        ],
      },
      {
        id: 'dudas',
        pregunta: '¿Dónde te pregunto las dudas?',
        respuesta: [
          'Por WhatsApp, siempre. Si es algo de un ejercicio concreto (una molestia, que la máquina no está, que el peso se te quedó corto), escríbelo también en «Tu nota» de ese ejercicio: te contesto ahí y la próxima vez que lo hagas te sale mi respuesta.',
          'Ninguna duda es tonta. Prefiero diez preguntas a que hagas algo a medias por no preguntar.',
        ],
      },
    ],
  },
];
