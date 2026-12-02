import type { CapituloPaseo } from '../tipos';

export const PERFIL_CAP: CapituloPaseo = {
  id: 'perfil',
  titulo: 'Perfil',
  icono: 'person',
  resumen: 'Tu progreso, el camino de tu plan, tus gustos, tu gimnasio y los ajustes.',
  minutos: 3,
  pasos: [
    {
      id: 'resumen', escena: 'perfil-resumen', objetivo: 'texto:Récords personales^1',
      titulo: 'Resumen: lo que llevas conseguido',
      texto: ['Lo primero de Perfil es lo bueno: los kilos que has movido de la báscula y tus mejores marcas en cada ejercicio. Se actualiza solo con lo que registras.'],
    },
    {
      id: 'ficha', escena: 'perfil-resumen', objetivo: 'texto:Mi ficha de iniciación^2',
      titulo: 'Tu ficha',
      texto: ['Lo que me contaste al empezar: objetivo, horarios, lesiones, material. Si algo cambia —un trabajo nuevo, una lesión, otro gimnasio— edítala y avísame.'],
    },
    {
      id: 'roadmap', escena: 'perfil-roadmap', objetivo: 'texto:Dónde estás, qué viene^header',
      titulo: 'Road map: el camino de tu plan',
      texto: ['Tu plan no es una semana suelta: va por fases. Aquí ves en cuál estás, cuánto dura y qué viene después.'],
    },
    {
      id: 'estas-aqui', escena: 'perfil-roadmap', objetivo: 'texto:Vas en el plan^1',
      titulo: 'Dónde estás esta semana',
      texto: ['Tu peso de ahora, la franja en la que deberías moverte esta semana y cuánto queda para la meta de la fase. Si vas bien, te lo dice; si no, también.'],
    },
    {
      id: 'semana-a-semana', escena: 'perfil-roadmap', objetivo: 'texto:Semana a semana^1',
      titulo: 'Semana a semana',
      texto: ['Cada semana de la fase con su peso. En verde, las que has cumplido; en gris, lo que se espera de las que vienen. Sirve para ver que el plan va a algún sitio.'],
    },
    {
      id: 'conseguido', escena: 'perfil-roadmap', objetivo: 'texto:=Conseguido^1',
      titulo: 'Lo que vas consiguiendo',
      texto: ['Tus hitos: la primera sesión, la primera semana completa, las revisiones seguidas… Se van sumando solos.'],
    },
    {
      id: 'preferencias', escena: 'perfil-preferencias', objetivo: 'texto:=Carnes^2',
      titulo: 'Preferencias: dime qué te gusta',
      texto: [
        'Entra en cada grupo y marca lo que te gusta y lo que no quieres ni ver. Lo uso para tus menús y tus recetas.',
        'Si no lo rellenas, te voy a poner cosas que no te gustan. Son cinco minutos una sola vez.',
      ],
    },
    {
      id: 'caprichos', escena: 'perfil-preferencias', objetivo: 'texto:=Mis caprichos^1',
      titulo: 'Tus caprichos',
      texto: ['Un helado, unas patatas, el dulce del viernes. Apúntalo aquí y te lo encajo en el menú. Un plan en el que cabe lo que te gusta es un plan que se aguanta.'],
    },
    {
      id: 'cuando-comes', escena: 'perfil-preferencias', objetivo: 'texto:=Cuándo comes^1',
      titulo: 'Cuándo comes',
      texto: ['Cuándo tienes más hambre y qué comida haces cerca del entreno. Con eso reparto mejor las calorías a lo largo del día.'],
    },
    {
      id: 'gimnasio', escena: 'perfil-gimnasio', objetivo: 'texto:0 máquinas^2',
      titulo: 'Mi gimnasio',
      texto: ['Las máquinas que tienes de verdad en tu gimnasio. Te monto el plan con eso, para que no te encuentres un ejercicio que no puedes hacer.'],
      consejo: 'Si te falta una máquina que no sale en la lista, añádela tú con «Añadir máquina que falta».',
    },
    {
      id: 'fuera', escena: 'perfil-gimnasio', objetivo: 'texto:A veces entreno fuera^2',
      titulo: 'Si a veces entrenas fuera',
      texto: ['Con esto activado, en Rutinas puedes marcar qué sesiones de la semana haces en otro sitio. Te lo enseñé en el capítulo de Entrenamiento.'],
    },
    {
      id: 'apariencia', escena: 'perfil-ajustes', objetivo: 'texto:=Apariencia + texto:Con «Sistema» la app sigue',
      titulo: 'Ajustes: claro u oscuro',
      texto: ['En la última pestaña, Ajustes. Aquí eliges el tema: claro, oscuro, o que siga al de tu móvil.'],
    },
    {
      id: 'cuenta', escena: 'perfil-ajustes', objetivo: 'texto:Nombre deportivo^2',
      titulo: 'Tu cuenta',
      texto: ['Tu nombre, tu meta de peso y tu foto. Más abajo tienes «Qué hay de nuevo», con las mejoras de la app, y el botón de cerrar sesión.'],
    },
  ],
};
