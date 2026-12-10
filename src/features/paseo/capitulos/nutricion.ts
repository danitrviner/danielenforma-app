import type { CapituloPaseo } from '../tipos';

export const NUTRICION: CapituloPaseo = {
  id: 'nutricion',
  titulo: 'Nutrición',
  icono: 'restaurant',
  resumen: 'Tu objetivo del día, cómo apuntar lo que comes, las recetas y tu menú.',
  minutos: 8,
  pasos: [
    // ── Diario ───────────────────────────────────────────────────────────────
    {
      id: 'nutricion', escena: 'diario', objetivo: 'nav-nutricion',
      titulo: 'Nutrición: apunta lo que comes',
      texto: [
        'Tienes un objetivo de calorías y de macros para cada día. Tú apuntas lo que vas comiendo y la app te dice cuánto te queda.',
        'No tienes que hacer cuentas ni saberte ninguna tabla.',
      ],
    },
    {
      id: 'secciones', escena: 'diario', objetivo: '[aria-label="Secciones de Nutrición"]',
      titulo: 'Tres pestañas',
      texto: ['Dentro de Nutrición hay tres sitios:'],
      puntos: [
        'Diario: lo que comes cada día. Es donde vas a estar casi siempre.',
        'Recetas: ideas de platos que encajan en tu plan.',
        'Mi Menú: el menú de la semana, si te lo preparo.',
      ],
    },
    {
      id: 'dia', escena: 'diario', objetivo: 'texto:=comido^3',
      titulo: 'Tu día, de un vistazo',
      texto: [
        'Lo que llevas comido, lo que te queda y tu objetivo, en calorías. Debajo, los tres macros: hidratos, grasa y proteína, con lo que llevas de cada uno.',
        'Con las flechas cambias de día: puedes mirar ayer o adelantar lo de mañana.',
      ],
    },
    {
      id: 'macros', escena: 'diario', objetivo: 'texto:=Hidratos^2',
      titulo: 'Qué mirar primero',
      texto: ['Por este orden: las calorías del día y la proteína. Si esas dos cuadran, los hidratos y la grasa pueden bailar un poco entre ellos.'],
      consejo: 'Lo que cuenta es el total del día, no cada comida. Si en la comida te pasas, lo compensas en la cena y ya está.',
    },
    {
      id: 'comida', escena: 'diario', objetivo: '[aria-label="Añadir a Desayuno"]^2',
      titulo: 'Una tarjeta por comida',
      texto: [
        'Cada comida del día tiene su tarjeta, con lo que suma y los alimentos que has apuntado dentro.',
        'Toca el nombre para cambiarlo, y los tres puntos para sus opciones.',
      ],
    },
    {
      id: 'alimento', escena: 'diario', objetivo: 'texto:=Pan integral^2',
      titulo: 'Cada alimento, con sus gramos',
      texto: ['De cada cosa que apuntas ves los gramos y lo que aporta.'],
      puntos: [
        'Toca el alimento para cambiar los gramos.',
        'Deslízalo a la izquierda para quitarlo si te has equivocado.',
        'El círculo marcado significa que cuenta como comido.',
      ],
      consejo: 'Pesa la comida en crudo siempre que puedas, y apunta en el momento. De memoria, por la noche, se te olvida la mitad.',
    },
    {
      id: 'vacia', escena: 'diario', objetivo: 'texto:Nada apuntado todavía^2',
      titulo: 'Una comida por apuntar',
      texto: [
        'Las comidas que aún no has hecho salen vacías. Con el «+» añades lo que vas a comer.',
        'A veces te sugiero una receta que encaja justo en lo que te queda: un toque y la añades.',
      ],
    },

    // ── Añadir un alimento ───────────────────────────────────────────────────
    {
      id: 'anadir', escena: 'diario-anadir', objetivo: 'hoja>texto:Añadir a Comida + hoja>[aria-label="Kcal del día"]',
      titulo: 'Añadir a una comida',
      texto: ['Al tocar el «+» se abre esto. Arriba ves siempre cuánto te queda del día, y se va actualizando con cada cosa que añades.'],
    },
    {
      id: 'buscar', escena: 'diario-anadir', objetivo: 'hoja>[aria-label="Buscar un alimento"]^4',
      titulo: 'Busca o escanea',
      texto: [
        'Escribe el alimento y te salen los tuyos, los generales y los productos de supermercado.',
        'Si es un producto envasado, toca el icono de la derecha y escanea el código de barras: te trae sus datos de la etiqueta.',
      ],
    },
    {
      id: 'pestanas-anadir', escena: 'diario-anadir', objetivo: 'hoja>texto:=Generales^1',
      titulo: 'Recientes, Generales y Mis comidas',
      texto: ['«Recientes» es lo que más usas; «Generales», el catálogo entero de alimentos; y «Mis comidas», los platos y recetas que tú has guardado.'],
    },
    {
      id: 'combinaciones', escena: 'diario-anadir', objetivo: 'hoja>texto:Tus combinaciones de siempre^2',
      titulo: 'Lo que comes siempre, en un toque',
      texto: ['Si sueles comer lo mismo junto, la app lo aprende y te lo ofrece entero: aquí, el arroz con pollo y aceite de Marcos, los tres de golpe.'],
    },
    {
      id: 'mas-apuntas', escena: 'diario-anadir', objetivo: 'hoja>texto:198 kcal · 80 g^3',
      titulo: 'Añadir un alimento',
      texto: [
        'El «+» de la derecha lo añade con la cantidad de la última vez. Si hoy es otra cantidad, toca el nombre y pon los gramos.',
        'Puedes añadir varios seguidos sin cerrar. Cuando acabes, «Listo».',
      ],
    },
    {
      id: 'etiqueta', escena: 'diario-anadir', objetivo: 'hoja>texto:Crear alimento desde su etiqueta',
      titulo: 'Si un alimento no está',
      texto: ['Lo creas tú con los datos de su etiqueta: nombre, y calorías y macros por 100 gramos. Se queda guardado para la próxima vez.'],
    },
    {
      id: 'guardado', escena: 'diario', objetivo: 'texto:Día guardado^1',
      titulo: 'Se guarda solo',
      texto: [
        'No hay botón de guardar: cada cosa que apuntas queda guardada y yo la veo.',
        'Si un día te ha cuadrado redondo, «Guardar como menú» lo deja guardado para repetirlo entero otro día.',
      ],
    },
    {
      id: 'opciones-dia', escena: 'diario', objetivo: '[aria-label="Más opciones del día"]',
      titulo: 'Atajos del día',
      texto: ['En estos tres puntos tienes tus menús guardados. Y con el día vacío, «Copiar de ayer»: si comes parecido todos los días, te ahorra casi todo el trabajo.'],
    },

    // ── Recetas ──────────────────────────────────────────────────────────────
    {
      id: 'recetas', escena: 'recetas', objetivo: '[aria-label="Buscar receta por plato o ingrediente"]',
      titulo: 'Recetas: miles de ideas',
      texto: ['Busca por el nombre del plato o por un ingrediente que tengas en casa.'],
    },
    {
      id: 'presupuesto', escena: 'recetas', objetivo: 'texto:Cabe en mi presupuesto^1',
      titulo: 'Solo las que te caben hoy',
      texto: ['Con este filtro ves únicamente las recetas que entran en lo que te queda del día. Útil a última hora, cuando ya has comido casi todo.'],
    },
    {
      id: 'encajan', escena: 'recetas', objetivo: 'texto:Encajan en tu^section',
      titulo: 'Lo que encaja ahora',
      texto: ['Según la hora y lo que llevas apuntado, te propongo recetas para la comida que te toca, con las calorías que deberían tener.'],
    },
    {
      id: 'recomendadas', escena: 'recetas', objetivo: 'texto:Recomendadas por tu entrenador^section',
      titulo: 'Las que te recomiendo yo',
      texto: [
        'Estas las he elegido yo para ti. Empieza por aquí si no sabes qué hacer.',
        'El corazón de cada receta la guarda en tus favoritas, para tenerla siempre a mano.',
      ],
    },
    {
      id: 'nevera', escena: 'recetas', objetivo: 'texto:¿Qué tienes en la nevera?^section',
      titulo: '¿Qué tienes en la nevera?',
      texto: ['Marca lo que tienes en casa y te digo qué puedes cocinar con ello. Más abajo puedes explorar también por calorías, por tipo de plato o por tiempo de cocina.'],
    },
    {
      id: 'receta', escena: 'receta', objetivo: 'texto:=Favorita^2',
      titulo: 'Dentro de una receta',
      texto: ['Arriba, «Favorita» para guardarla y el pulgar abajo para decirme que no te gusta: esa no te la vuelvo a poner en los menús.'],
    },
    {
      id: 'escala', escena: 'receta', objetivo: 'texto:=Escala + [aria-label="Escala de la receta"]',
      titulo: 'Hazla más grande o más pequeña',
      texto: [
        'Mueve la escala y la receta entera se recalcula: media ración, el doble, lo que necesites. Cambian los gramos de cada ingrediente y las calorías.',
        'Así una misma receta te vale para un día de 1.800 y para otro de 2.500.',
      ],
    },
    {
      id: 'cabe', escena: 'receta', objetivo: 'texto:Cabe en tu presupuesto de hoy^1',
      titulo: 'Sabes si te cabe antes de cocinar',
      texto: ['Con la escala que has puesto, te dice si entra en lo que te queda del día o si se sale.'],
    },
    {
      id: 'usar', escena: 'receta', objetivo: 'texto:Añadir a la^button',
      titulo: 'Al diario con un toque',
      texto: ['Cuando la vayas a comer, este botón la apunta en tu diario con todos sus ingredientes y sus gramos. No tienes que meterlos uno a uno.'],
    },
    {
      id: 'ingredientes', escena: 'receta', objetivo: 'texto:=Ingredientes^section',
      titulo: 'Ingredientes y preparación',
      texto: ['Los ingredientes con sus gramos, ya ajustados a la escala, y debajo los pasos para cocinarla.'],
    },

    // ── Mi Menú ──────────────────────────────────────────────────────────────
    {
      id: 'menu', escena: 'mi-menu', objetivo: 'texto:=L^1 + texto:=D^1',
      titulo: 'Mi Menú: la semana resuelta',
      texto: [
        'Si te preparo un menú, lo tienes aquí: qué comer cada día, ya cuadrado con tu objetivo. Toca un día para verlo.',
        'No es obligatorio seguirlo al pie de la letra. Es una guía para que no tengas que pensar.',
      ],
    },
    {
      id: 'compra', escena: 'mi-menu', objetivo: 'texto:Lista de la compra^1',
      titulo: 'La lista de la compra',
      texto: ['Con el menú de la semana sale su lista de la compra, con las cantidades. Hazla el fin de semana y llevas media batalla ganada.'],
    },
    {
      id: 'plato', escena: 'mi-menu', objetivo: 'texto:Arroz con pollo y verduras^4',
      titulo: 'Cada comida del menú',
      texto: [
        'Toca el plato para ver la receta y sus cantidades.',
        '«Intercambiar» te lo cambia por otro parecido si no te apetece o te falta algo, y el resto del día se reajusta. «Extra» te deja sumar fruta, pan, un lácteo o frutos secos si te queda margen.',
      ],
    },
    {
      id: 'hecha', escena: 'mi-menu', objetivo: 'texto:Sumada a tu plan del día',
      titulo: 'Márcala cuando la comas',
      texto: ['Al marcar una comida del menú como hecha, se apunta sola en tu Diario. No hay que registrarla dos veces.'],
    },
    {
      // Señala «Personalizar mi menú» y no la tarjeta «Enséñame qué te gusta»:
      // esa va a desaparecer (rama gustos-en-personalizar, 02-12) y los 40
      // platos pasan a vivir dentro de Personalizar. El texto vale para antes
      // y para después; el segundo objetivo es por si la fila cambiara de sitio.
      id: 'gustos', escena: 'mi-menu', objetivo: 'texto:=Personalizar mi menú^2 || texto:Enséñame qué te gusta^2',
      titulo: 'Personaliza tu menú',
      texto: [
        'Aquí le dices a tu menú qué quieres comer: qué recetas quieres siempre en cada comida y cuáles no quieres ni ver.',
        'Y la primera vez, cuarenta platos para decir sí o no. Son dos minutos, y a partir de ahí tus menús salen con lo que de verdad te apetece.',
      ],
      consejo: 'Hazlo la primera semana. Un menú que te gusta es un menú que cumples.',
    },
  ],
};
