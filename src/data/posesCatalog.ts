export type PoseCategory = 'CONEXION' | 'CLASICAS' | 'PROFUNDAS' | 'AVENTURA';

export interface PoseCatalogItem {
  id: string;
  name: string;
  subtitle: string;
  category: PoseCategory;
  intimacyLevel: 'Suave' | 'Media' | 'Intensa';
  description: string;
  tip: string;
  artType:
    | 'embrace'
    | 'spoon'
    | 'lotus'
    | 'cowgirl'
    | 'missionary'
    | 'doggy'
    | 'side'
    | 'edge'
    | 'standing'
    | 'bridge'
    | 'chair'
    | 'reverse';
}

export const POSES_CATALOG: PoseCatalogItem[] = [
  {
    id: 'pose_loto',
    name: 'El Loto',
    subtitle: 'Miradas y respiración sincronizada',
    category: 'CONEXION',
    intimacyLevel: 'Suave',
    description: 'Sentados frente a frente con las piernas entrelazadas alrededor de la cintura. Favorece el contacto visual y los abrazos prolongados.',
    tip: 'Coloquen un cojín firme debajo para mayor comodidad lumbar.',
    artType: 'lotus',
  },
  {
    id: 'pose_cucharita',
    name: 'Cucharita Íntima',
    subtitle: 'Ritmo pausado y contacto total',
    category: 'CONEXION',
    intimacyLevel: 'Suave',
    description: 'Recostados de lado en la misma dirección, ideal para mañanas tranquilas o sesiones largas sin prisa.',
    tip: 'Combínalo con caricias suaves en cuello, espalda y cadera.',
    artType: 'spoon',
  },
  {
    id: 'pose_clasico_elevado',
    name: 'Abrazo Elevado',
    subtitle: 'Clásico con ángulo profundo',
    category: 'CLASICAS',
    intimacyLevel: 'Media',
    description: 'Frente a frente recostados con una almohada bajo la cadera para alinear mejor el ritmo y el contacto.',
    tip: 'Permite alternar entre ritmo lento y caricias cercanas en el rostro.',
    artType: 'missionary',
  },
  {
    id: 'pose_amazona',
    name: 'Amazona Libre',
    subtitle: 'Control del ritmo y ángulo',
    category: 'CLASICAS',
    intimacyLevel: 'Media',
    description: 'Quien está arriba decide el ritmo, la inclinación y la profundidad, manteniendo las manos disponibles para tocar.',
    tip: 'Apoyarse ligeramente hacia adelante intensifica el contacto cercano.',
    artType: 'cowgirl',
  },
  {
    id: 'pose_borde_cama',
    name: 'Borde de la Cama',
    subtitle: 'Comodidad sin peso corporal',
    category: 'PROFUNDAS',
    intimacyLevel: 'Intensa',
    description: 'Una persona recostada al borde del colchón mientras la otra permanece de pie ajustando la altura y el ritmo.',
    tip: 'Aseguren una altura de colchón cómoda o usen un apoyo bajo los pies.',
    artType: 'edge',
  },
  {
    id: 'pose_tijera_lateral',
    name: 'Cruce Lateral',
    subtitle: 'Ángulo abierto y relajado',
    category: 'CONEXION',
    intimacyLevel: 'Suave',
    description: 'De lado frente a frente con una pierna entrelazada, equilibrando cercanía visual y libertad de movimiento.',
    tip: 'Ideal para mantener el ritmo sin fatigarse durante sesiones largas.',
    artType: 'side',
  },
  {
    id: 'pose_arco_suave',
    name: 'Arco Apoyado',
    subtitle: 'Profundidad y control visual',
    category: 'PROFUNDAS',
    intimacyLevel: 'Intensa',
    description: 'Inclinación frontal apoyando las manos o antebrazos sobre cojines para mayor estabilidad y comodidad.',
    tip: 'Dos almohadas bajo el abdomen reducen la tensión en espalda y muñecas.',
    artType: 'doggy',
  },
  {
    id: 'pose_amazona_inversa',
    name: 'Amazona Inversa',
    subtitle: 'Nueva perspectiva sensorial',
    category: 'AVENTURA',
    intimacyLevel: 'Intensa',
    description: 'De espaldas arriba, cambiando el ángulo de contacto y dejando la espalda libre para caricias.',
    tip: 'Apoyar las manos en los muslos o rodillas ayuda a equilibrar el movimiento.',
    artType: 'reverse',
  },
  {
    id: 'pose_sillon',
    name: 'Sillón Compartido',
    subtitle: 'Fuera de la cama habitual',
    category: 'AVENTURA',
    intimacyLevel: 'Media',
    description: 'Sentados sobre un sillón amplio o silla firme, aprovechando el respaldo para variar la inclinación.',
    tip: 'Elijan una silla estable sin ruedas y con buena sujeción en el suelo.',
    artType: 'chair',
  },
  {
    id: 'pose_puente',
    name: 'Puente Suave',
    subtitle: 'Tensión controlada y lenta',
    category: 'PROFUNDAS',
    intimacyLevel: 'Intensa',
    description: 'Elevación ligera de cadera sostenida por el torso o almohadas firmes, enfocada en intensidad gradual.',
    tip: 'Un rodillo o almohada firme debajo evita fatiga muscular.',
    artType: 'bridge',
  },
  {
    id: 'pose_de_pie',
    name: 'Encuentro de Pie',
    subtitle: 'Espontáneo contra la pared',
    category: 'AVENTURA',
    intimacyLevel: 'Intensa',
    description: 'Con apoyo firme contra la pared o mueble estable para encuentros rápidos y espontáneos.',
    tip: 'La estabilidad de la espalda contra la pared marca toda la diferencia.',
    artType: 'standing',
  },
  {
    id: 'pose_abrazo_trenza',
    name: 'Trenza Tántrica',
    subtitle: 'Presencia sin prisa',
    category: 'CONEXION',
    intimacyLevel: 'Suave',
    description: 'Cuerpos pegados en quietud activa, priorizando el pulso, el calor y el susurro sobre la velocidad.',
    tip: 'Prueben 3 minutos de respiración compartida antes de cambiar el ritmo.',
    artType: 'embrace',
  },
];
