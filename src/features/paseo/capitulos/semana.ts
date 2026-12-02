import type { CapituloPaseo } from '../tipos';

export const SEMANA: CapituloPaseo = {
  id: 'semana',
  titulo: 'Tu semana',
  icono: 'event_repeat',
  resumen: 'Qué hacer cada día y qué va pasando sin que tengas que estar pendiente.',
  minutos: 3,
  pasos: [
    {
      id: 'idea', escena: 'inicio',
      titulo: 'Para terminar: cómo es una semana',
      texto: [
        'Ya has visto todas las pantallas. Ahora te las junto: qué haces tú cada día, y qué va pasando solo.',
        'La regla es fácil. Abres la app, miras Hoy, y haces lo que te diga.',
      ],
    },
    {
      id: 'manana', escena: 'inicio', objetivo: 'texto:Tu peso^button',
      titulo: 'Por la mañana: el peso',
      texto: ['Al levantarte, después de ir al baño y antes de desayunar. Diez segundos. Cuantos más días, mejor.'],
    },
    {
      id: 'comidas', escena: 'inicio', objetivo: 'bloque:Nutrición de hoy',
      titulo: 'Durante el día: lo que comes',
      texto: ['Apunta cada comida cuando la hagas. Si un día no puedes pesarlo todo, apunta a ojo: un día aproximado vale mucho más que un día en blanco.'],
    },
    {
      id: 'entreno', escena: 'inicio', objetivo: 'bloque:Entreno de hoy',
      titulo: 'Si toca entrenar: la sesión',
      texto: ['Abre la sesión al empezar, apunta serie a serie y dale a «Terminar sesión» al acabar. Y por la noche, tus pasos del día.'],
    },
    {
      id: 'revision', escena: 'inicio', objetivo: 'bloque:Tareas pendientes',
      titulo: 'Una vez por semana: la revisión',
      texto: ['Cuando se abre, sale aquí y en el «+» de la barra. Peso, cuestionario y, si toca, fotos. Mándala cuanto antes.'],
    },
    {
      id: 'respuesta', escena: 'inicio', objetivo: 'bloque:Lo último de Dani',
      titulo: 'Yo te contesto',
      texto: ['Después de tu revisión te digo qué cambia. Y si te cambio algo del entreno, al abrir la sesión te sale el aviso con lo que hay de nuevo.'],
    },
    {
      id: 'reto', escena: 'inicio', objetivo: 'bloque:Reto de la semana',
      titulo: 'Cada lunes, un reto nuevo',
      texto: ['Se calcula solo con lo que ya registras. No tienes que hacer nada especial: solo cumplir y verlo avanzar.'],
    },
    {
      id: 'campana', escena: 'inicio', objetivo: 'campana',
      titulo: 'La campana',
      texto: ['Aquí te llegan los avisos: que te he contestado, que tienes una revisión abierta, que hay un reto nuevo. Si tiene un punto, hay algo sin leer.'],
    },
    {
      id: 'mas', escena: 'inicio', objetivo: 'nav-mas',
      titulo: 'El «+»: Training Lab, Cardio y Check-ins',
      texto: ['En el botón del centro tienes tres cosas más:'],
      puntos: [
        'Training Lab: lecciones cortas para entender por qué haces lo que haces. Se van abriendo poco a poco.',
        'Cardio: para registrar el cardio, el que te pauto o uno por libre.',
        'Check-ins: el acceso rápido a tu revisión.',
      ],
    },
    {
      id: 'vuelta', escena: 'inicio',
      titulo: 'Si un día desapareces',
      texto: [
        'Pasa. Una semana mala, un viaje, un resfriado. No intentes recuperar lo perdido ni te castigues: abre la app y haz solo lo de hoy.',
        'Lo que no me sirve es que desaparezcas sin decir nada. Escríbeme por WhatsApp y lo adaptamos.',
      ],
    },
    {
      id: 'fin', escena: 'inicio',
      titulo: 'Ya sabes moverte',
      texto: [
        'Eso es todo. No hace falta que te lo aprendas: con el uso sale solo, y este paseo se queda en Perfil › Ajustes para repetir el capítulo que quieras.',
        'Si te queda alguna duda, mira las preguntas frecuentes o escríbeme.',
      ],
    },
  ],
};
