import type { CapituloPaseo } from '../tipos';

export const INICIO: CapituloPaseo = {
  id: 'inicio',
  titulo: 'Inicio',
  icono: 'home',
  resumen: 'Abres la app, miras «Hoy» y ya sabes lo que te toca.',
  minutos: 4,
  pasos: [
    {
      id: 'bienvenida', escena: 'inicio',
      titulo: 'Esta es tu pantalla de cada día',
      texto: [
        'Soy Dani. Te voy a enseñar la app entera con Marcos, un atleta de ejemplo: así ves cada pantalla llena, como la vas a tener tú dentro de unas semanas.',
        'Esta primera pantalla se llama «Hoy». Es lo único que tienes que mirar cada día: aquí sale lo que toca.',
      ],
    },
    {
      id: 'barra', escena: 'inicio', objetivo: 'nav',
      titulo: 'Cinco botones y te mueves por todo',
      texto: ['Con esta barra vas a cualquier sitio:'],
      puntos: [
        'Hoy: tu día, lo que tienes delante ahora.',
        'Rutinas: tus entrenos de la semana.',
        'El «+» del centro: Training Lab, Cardio y Check-ins.',
        'Nutrición: tu diario de comidas, tus recetas y tu menú.',
        'Perfil: tu revisión, tu progreso y los ajustes.',
      ],
    },
    {
      id: 'racha', escena: 'inicio', objetivo: 'texto:Hola, Marcos^header',
      titulo: 'Tu racha',
      texto: ['El número de la derecha son los días seguidos que llevas cumpliendo. Sube solo mientras sigas registrando; si un día fallas, vuelve a empezar, y no pasa nada.'],
    },
    {
      id: 'ultimo', escena: 'inicio', objetivo: 'bloque:Lo último de Dani',
      titulo: 'Lo último que te he dicho',
      texto: [
        'Cuando te contesto la revisión, te cambio algo del plan o te dejo una nota para hoy, sale aquí arriba, lo primero.',
        'Léelo antes de entrenar: si he cambiado algo, aquí te explico qué y por qué.',
      ],
    },
    {
      id: 'peso', escena: 'inicio', objetivo: 'texto:Tu peso^button',
      titulo: 'Tu peso, en un toque',
      texto: ['Tocas la tarjeta, giras la rueda hasta tu peso y guardas. Nada más.'],
      puntos: [
        'Pésate por la mañana, en ayunas y después de ir al baño.',
        'Hazlo todos los días que puedas: cuantos más pesos, mejor veo la tendencia.',
        'No te agobies con un día suelto. El peso sube y baja por agua, sal o lo que cenaste. Yo miro la media de la semana.',
      ],
    },
    {
      id: 'pasos', escena: 'inicio', objetivo: 'texto:Pasos^button',
      titulo: 'Tus pasos del día',
      texto: [
        'Aquí apuntas los pasos que llevas hoy y ves cuánto te falta para tu objetivo. Tocas, escribes el número que marca tu móvil o tu reloj y guardas.',
        'Apúntalos por la noche, antes de dormir, con el número del día completo.',
      ],
    },
    {
      id: 'nutricion', escena: 'inicio', objetivo: 'bloque:Nutrición de hoy',
      titulo: 'Cómo vas de comida hoy',
      texto: [
        'De un vistazo: las calorías que te quedan y qué comidas llevas apuntadas. Las que tienen número ya están registradas.',
        'Con «Buscar» o «Escanear» apuntas la siguiente comida sin salir de aquí. Es lo que más vas a abrir.',
      ],
    },
    {
      id: 'reto', escena: 'inicio', objetivo: 'bloque:Reto de la semana',
      titulo: 'Un reto cada semana',
      texto: [
        'Cada lunes tienes un reto nuevo, a tu medida: pasos, una marca en un ejercicio, no saltarte ningún entreno…',
        'No hay que marcar nada. La barra avanza sola con lo que ya registras.',
      ],
    },
    {
      id: 'entreno', escena: 'inicio', objetivo: 'bloque:Entreno de hoy',
      titulo: 'El entreno de hoy',
      texto: [
        'Si hoy toca entrenar, aquí tienes la sesión y el botón para empezar. Cuando la termines, la tarjeta se pone en verde.',
        'Si hoy es descanso, te dice cuál es la siguiente sesión y cuándo.',
      ],
    },
    {
      id: 'cardio', escena: 'inicio', objetivo: 'bloque:Cardio de hoy',
      titulo: 'El cardio, aparte',
      texto: [
        'Si te he pautado cardio, sale aquí con el tiempo y la intensidad. Los puntos son las sesiones que llevas esta semana.',
        'Los días de descanso sube arriba y pasa a ser lo principal.',
      ],
    },
    {
      id: 'tareas', escena: 'inicio', objetivo: 'bloque:Tareas pendientes',
      titulo: 'Lo que tienes pendiente conmigo',
      texto: [
        'La revisión de la semana, un cuestionario, las fotos… Si sale aquí, es que toca hacerlo. Tocas la fila y te lleva.',
        'Cuando no queda nada, lo dice: «Todo al día».',
      ],
      consejo: 'Si aquí hay un aviso en amarillo, es que tengo datos tuyos sin actualizar. Sin tu revisión no puedo ajustarte el plan.',
    },
    {
      id: 'semana', escena: 'inicio', objetivo: 'bloque:Esta semana',
      titulo: 'Tu semana de entrenos',
      texto: ['Abajo del todo, las sesiones de esta semana: en verde las hechas, en dorado la de hoy y en gris las que faltan. «Ver todo» te lleva a Rutinas.'],
    },
  ],
};
