import type { CapituloPaseo } from '../tipos';

export const REVISION: CapituloPaseo = {
  id: 'revision',
  titulo: 'La revisión semanal',
  icono: 'fact_check',
  resumen: 'Qué es, cuándo se abre, cómo se rellena y dónde te contesto.',
  minutos: 5,
  pasos: [
    {
      id: 'que-es', escena: 'perfil-revision', objetivo: 'nav-perfil',
      titulo: 'La revisión: lo más importante de tu semana',
      texto: [
        'Una vez por semana me cuentas cómo te ha ido. Con eso, y con lo que has ido registrando, decido si tu plan sigue igual o si toca cambiar algo.',
        'Sin revisión voy a ciegas. Es lo único de la app que no te puedes saltar.',
      ],
    },
    {
      id: 'cuando', escena: 'perfil-revision', objetivo: 'texto:Caduca el',
      titulo: 'Cuándo se abre y cuándo caduca',
      texto: [
        'Tienes un día de revisión fijo: el día que yo miro lo tuyo. Lo normal es el lunes, pero lo ponemos el día que mejor te venga.',
        'La revisión se te abre tres días antes y caduca al día siguiente. Con revisión el lunes: se abre el viernes, la puedes mandar hasta el lunes y el martes ya se ha cerrado.',
      ],
      consejo: 'No la dejes para el último día. Si la mandas el primero, tengo tiempo de mirarla con calma.',
    },
    {
      id: 'donde', escena: 'perfil-revision', objetivo: '[aria-label="Secciones de Perfil"]',
      titulo: 'Dónde está',
      texto: ['En Perfil › Revisión. También llegas desde «Tareas pendientes», en Hoy, y desde el «+» de la barra, en Check-ins. Cuando esté abierta, la app te lo recuerda.'],
    },
    {
      id: 'tarjeta', escena: 'perfil-revision', objetivo: 'texto:Te quedan^1',
      titulo: 'Te dice lo que te falta',
      texto: ['Arriba, los pasos que te quedan. Son unos minutos, y puedes parar y seguir luego: lo que llevas se guarda solo.'],
    },
    {
      id: 'pasos', escena: 'perfil-revision', objetivo: 'texto:Peso de hoy^ol',
      titulo: 'Los tres pasos',
      texto: ['La revisión siempre es lo mismo, en este orden:'],
      puntos: [
        'Tu peso de hoy. Si ya te has pesado esta mañana, sale hecho.',
        'El cuestionario de la semana.',
        'Las fotos de progreso, las semanas que toquen.',
      ],
    },
    {
      id: 'pregunta', escena: 'revision-cuestionario', objetivo: 'texto:¿Cuánto has cumplido con los entrenos?^3',
      titulo: 'El cuestionario, pregunta a pregunta',
      texto: [
        'Una pregunta por pantalla. La mayoría se contestan con un toque, del 1 al 5.',
        'Algunas ya vienen contestadas: la app las saca de lo que has registrado en la semana. Mira que cuadre y cámbialo si no.',
      ],
    },
    {
      id: 'fases', escena: 'revision-cuestionario', objetivo: 'texto:=Agujetas^2',
      titulo: 'Tres partes',
      texto: ['Arriba ves por dónde vas. Primero, tu semana: entrenos, comida, sueño, energía, hambre. Después, las agujetas por zonas. Y al final, el cierre: lo que me quieras contar.'],
      consejo: 'Sé sincero. Si has cumplido un 2 de 5, pon un 2. No te voy a reñir: necesito el dato real para ajustarte el plan a tu vida, no a la que te gustaría tener.',
    },
    {
      id: 'siguiente', escena: 'revision-cuestionario', objetivo: 'texto:=Siguiente^1',
      titulo: 'Avanza, vuelve atrás o déjalo a medias',
      texto: ['Con «Siguiente» pasas de pregunta y con la flecha vuelves a la anterior. Si lo cierras a medias, se queda guardado y sigues donde lo dejaste.'],
    },
    {
      id: 'enviar', escena: 'perfil-revision', objetivo: 'texto:=Enviar lo hecho^1',
      titulo: 'Enviar',
      texto: [
        '«Continuar» te lleva al paso que te falta. Cuando lo tengas todo, la envías y me llega.',
        '«Enviar lo hecho» manda lo que lleves aunque falte algo. Mejor una revisión incompleta que ninguna.',
      ],
    },
    {
      id: 'respuesta', escena: 'perfil-revision', objetivo: '[aria-label="Respuesta de Dani"]',
      titulo: 'Mi respuesta',
      texto: ['Cuando la reviso te contesto aquí, siempre en tres partes: cómo ha ido, qué cambia esta semana y qué espero ver en la siguiente.'],
      consejo: 'Léela entera antes de empezar la semana. Te sale también en Hoy, lo primero, los dos días siguientes.',
    },
    {
      id: 'peso', escena: 'perfil-revision', objetivo: 'texto:=Peso corporal^1 + [aria-label="Rango de la gráfica"]',
      titulo: 'Tu peso, en gráfica',
      texto: [
        'Debajo tienes todos tus pesos: cuánto has cambiado, tu media y la gráfica. Puedes verla por semanas o por meses.',
        'La línea es la media de 7 días. Es la que hay que mirar: un día suelto no dice nada.',
      ],
    },
    {
      id: 'objetivo', escena: 'perfil-revision', objetivo: 'texto:Tu objetivo: Déficit^2',
      titulo: 'Tu objetivo y cómo vas',
      texto: ['De dónde saliste, dónde estás y a dónde vamos. Y si vas dentro del ritmo previsto, más rápido o más lento. Si te sales del plan, yo lo veo y lo ajusto en la revisión.'],
    },
    {
      id: 'por-que', escena: 'perfil-revision', objetivo: 'texto:¿Por qué mi peso sube^button',
      titulo: 'Si el peso te vuelve loco',
      texto: ['Ábrelo y léelo. El peso de un día lleva agua, sal y lo que tengas en el estómago: puede moverse 1 o 2 kilos sin que haya cambiado nada. Por eso aquí se mira la tendencia.'],
    },
    {
      id: 'indice', escena: 'perfil-revision', objetivo: '[aria-label="Secciones de la revisión"]',
      titulo: 'Todo lo que me cuentas, en un sitio',
      texto: ['Más abajo tienes tus cuestionarios, tus fotos y tus medidas. Con estos botones saltas directo a cada parte.'],
      puntos: [
        'Fotos: misma luz, mismo sitio y misma postura. De frente, de lado y de espalda. Son privadas: solo las veo yo.',
        'Medidas: con cinta métrica, cuando te toque. Te sale como tarea.',
      ],
    },
    {
      id: 'pendiente', escena: 'perfil-revision', objetivo: 'texto:Una sola vez^3',
      titulo: 'Cuestionarios pendientes',
      texto: ['Si hay algún cuestionario sin contestar, sale aquí marcado como pendiente. Debajo tienes todas tus respuestas anteriores, por si quieres repasarlas.'],
    },
    {
      id: 'historial', escena: 'perfil-revision', objetivo: 'texto:Historial de revisiones^section',
      titulo: 'Tu historial de revisiones',
      texto: ['Semana a semana, cuáles has enviado. Una racha de revisiones seguidas es de lo que más se nota en los resultados.'],
    },
  ],
};
