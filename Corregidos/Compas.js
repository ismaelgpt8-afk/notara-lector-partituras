// Compas.swift → Compas.js
// pulsos: negras (o negras con puntillo en compuestos) por compás. Cada pulso es el tiempo que marca el BPM.
// subdivision: unidades de denominador por pulso. 1 en simples; 3 en compuestos (corcheas dentro de la negra con puntillo).
// factorPulso(): duración de un pulso expresada en negras, a partir del denominador y su agrupación.
// acentos: tipo de clic de cada pulso ('fuerte' | 'medio' | 'debil'). Su longitud es el número de pulsos.
export const Compas = Object.freeze({
  dosCuartos: Object.freeze({ rawValue: '2/4', pulsos: 2, subdivision: 1, acentos: Object.freeze(['fuerte', 'debil']) }),
  tresCuartos: Object.freeze({ rawValue: '3/4', pulsos: 3, subdivision: 1, acentos: Object.freeze(['fuerte', 'debil', 'debil']) }),
  cuatroCuartos: Object.freeze({ rawValue: '4/4', pulsos: 4, subdivision: 1, acentos: Object.freeze(['fuerte', 'debil', 'medio', 'debil']) }),
  dosMedios: Object.freeze({ rawValue: '2/2', pulsos: 2, subdivision: 1, acentos: Object.freeze(['fuerte', 'debil']) }),
  tresOchavos: Object.freeze({ rawValue: '3/8', pulsos: 1, subdivision: 3, acentos: Object.freeze(['fuerte']) }),
  seisOchavos: Object.freeze({ rawValue: '6/8', pulsos: 2, subdivision: 3, acentos: Object.freeze(['fuerte', 'debil']) }),
  nueveOchavos: Object.freeze({ rawValue: '9/8', pulsos: 3, subdivision: 3, acentos: Object.freeze(['fuerte', 'debil', 'debil']) }),
  doceOchavos: Object.freeze({ rawValue: '12/8', pulsos: 4, subdivision: 3, acentos: Object.freeze(['fuerte', 'debil', 'medio', 'debil']) }),
});

export const todosLosCompases = Object.freeze(Object.values(Compas));

// Conserva las agrupaciones conocidas y admite firmas no incluidas en el selector.
export function compasDeFirma(firma) {
  const conocido = todosLosCompases.find((c) => c.rawValue === firma);
  if (conocido) return conocido;
  const coincidencia = /^(\d+)\/(\d+)$/.exec(firma ?? '');
  if (!coincidencia) return null;
  const numerador = Number(coincidencia[1]);
  const denominador = Number(coincidencia[2]);
  if (!Number.isInteger(numerador) || numerador < 1 || !Number.isInteger(denominador) || denominador < 1) return null;
  const compuesto = denominador >= 8 && numerador >= 6 && numerador % 3 === 0;
  const subdivision = compuesto ? 3 : 1;
  const pulsos = compuesto ? numerador / 3 : numerador;
  const acentos = Array.from({ length: pulsos }, (_, i) =>
    i === 0 ? 'fuerte' : (compuesto && pulsos >= 4 && i % 2 === 0 ? 'medio' : 'debil'));
  return Object.freeze({ rawValue: `${numerador}/${denominador}`, pulsos, subdivision, acentos: Object.freeze(acentos) });
}

// Duración de un pulso en negras: 4/4 = 1, 2/2 = 2, 6/8 = 1,5.
export function factorPulso(compas) {
  const denominador = Number(compas.rawValue.split('/')[1]);
  return (4 / denominador) * compas.subdivision;
}
