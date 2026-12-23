/* Faro · plan.js
   Cálculo del plan de estudio. Aquí no se toca la pantalla: solo fechas y temas.
   Así esta parte se puede probar por separado. */

const Plan = (() => {
  // Días que se espera antes de volver a repasar, según el nivel del tema (0 a 3)
  const ESPERA = [1, 2, 4, 7];
  const PESO_DIFICULTAD = { 1: 0.8, 2: 1, 3: 1.3 };

  /* ---------- Fechas (siempre en hora local, formato AAAA-MM-DD) ---------- */
  function aTexto(d) {
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dia = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${dia}`;
  }
  function aFecha(texto) {
    const [a, m, d] = texto.split("-").map(Number);
    return new Date(a, m - 1, d, 12);
  }
  function hoy() { return aTexto(new Date()); }
  function sumar(texto, dias) {
    const d = aFecha(texto);
    d.setDate(d.getDate() + dias);
    return aTexto(d);
  }
  function diasEntre(desde, hasta) {
    return Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
  }
  // 0 = lunes ... 6 = domingo
  function diaSemana(texto) { return (aFecha(texto).getDay() + 6) % 7; }

  /* ---------- Nivel de un tema ---------- */
  // valoracion: "perdido", "medias" o "dominado"
  function nuevoNivel(nivel, valoracion) {
    if (valoracion === "perdido") return Math.max(0, nivel - 1);
    if (valoracion === "medias") return Math.min(2, nivel + 1);
    return Math.min(3, nivel + 2);
  }

  // Día en el que toca volver a ver un tema después de estudiarlo
  function siguienteRepaso(dia, nivel, dificultad, fechaExamen) {
    let espera = ESPERA[nivel];
    if (dificultad === 3) espera = Math.max(1, espera - 1);
    let fecha = sumar(dia, espera);
    // El último repaso debe caer, como muy tarde, el día antes del examen
    const vispera = sumar(fechaExamen, -1);
    if (fecha > vispera && dia < vispera) fecha = vispera;
    return fecha;
  }

  /* ---------- Generar el plan ----------
     Recorre los días desde hoy hasta el último examen. Cada día ordena los
     temas pendientes por prioridad y coge los que caben. Para los días
     futuros supone que cada sesión saldrá "a medias".
     estado.fijas guarda las sesiones que el usuario ha movido a mano:
     { examenId, temaId, desde: día original, dia: día elegido }. */
  function generar(estado, desde = hoy()) {
    const plan = {};
    const sinHueco = [];
    const examenes = estado.examenes.filter((e) => e.fecha > desde);
    if (!examenes.length) return { plan, sinHueco };

    const temas = [];
    for (const e of examenes) {
      for (const t of e.temas) {
        temas.push({
          examenId: e.id, temaId: t.id, fechaExamen: e.fecha,
          dificultad: t.dificultad, nivel: t.nivel,
          visto: Boolean(t.ultimo), ultimo: t.ultimo || null,
          toca: t.ultimo ? t.proximo : desde,
        });
      }
    }

    const deTema = (f, t) => f.temaId === t.temaId && f.examenId === t.examenId;
    const fijas = (estado.fijas || []).filter((f) => f.dia >= desde && temas.some((t) => deTema(f, t) && f.dia < t.fechaExamen));

    const ultimoDia = examenes.reduce((max, e) => (e.fecha > max ? e.fecha : max), desde);
    const hechasHoy = estado.historial.filter((h) => h.dia === desde);

    for (let dia = desde; dia < ultimoDia; dia = sumar(dia, 1)) {
      const deHoy = fijas.filter((f) => f.dia === dia);
      const estudia = estado.ajustes.dias[diaSemana(dia)];
      if (!estudia && !deHoy.length) continue;       // en un día de descanso solo entra lo movido a mano
      // Al mover una sesión, su hueco queda libre: no se rellena con otro tema
      let huecos = estudia ? estado.ajustes.sesiones - fijas.filter((f) => f.desde === dia && f.dia !== dia).length : 0;
      const porExamen = {};
      if (dia === desde) {
        huecos -= hechasHoy.length;
        for (const h of hechasHoy) porExamen[h.examenId] = (porExamen[h.examenId] || 0) + 1;
      }

      const usados = new Set();
      const poner = (t, fija) => {
        (plan[dia] ||= []).push({
          examenId: t.examenId, temaId: t.temaId, tipo: t.visto ? "repaso" : "nuevo", movida: Boolean(fija),
        });
        usados.add(t);
        porExamen[t.examenId] = (porExamen[t.examenId] || 0) + 1;
        t.nivel = nuevoNivel(t.nivel, "medias");
        t.visto = true;
        t.ultimo = dia;
        t.toca = siguienteRepaso(dia, t.nivel, t.dificultad, t.fechaExamen);
        huecos--;
      };
      for (const f of deHoy) {
        const t = temas.find((x) => deTema(f, x));
        if (!usados.has(t) && t.ultimo !== dia) poner(t, f);
      }
      while (huecos > 0) {
        let mejor = null;
        let mejorNota = 0;
        for (const t of temas) {
          if (usados.has(t) || t.fechaExamen <= dia || t.toca > dia || t.ultimo === dia) continue;
          if (fijas.some((f) => deTema(f, t) && f.desde <= dia && dia < f.dia)) continue;   // espera a su nuevo día
          const faltan = diasEntre(dia, t.fechaExamen);
          const retraso = Math.min(5, diasEntre(t.toca, dia));
          let nota = (PESO_DIFICULTAD[t.dificultad] / Math.sqrt(faltan)) * (1 + retraso * 0.1);
          if (!t.visto) nota *= 1.6;                              // primero, lo que nunca se ha visto
          nota *= Math.pow(0.6, porExamen[t.examenId] || 0);      // alternar asignaturas
          if (nota > mejorNota) { mejorNota = nota; mejor = t; }
        }
        if (!mejor) break;
        poner(mejor);
      }
    }

    for (const t of temas) if (!t.visto) sinHueco.push({ examenId: t.examenId, temaId: t.temaId });
    return { plan, sinHueco };
  }

  // Porcentaje de preparación de un examen (media de los niveles de sus temas)
  function preparacion(examen) {
    if (!examen.temas.length) return 0;
    const suma = examen.temas.reduce((s, t) => s + t.nivel, 0);
    return Math.round((suma / (examen.temas.length * 3)) * 100);
  }

  // Días seguidos estudiando. Los días de descanso no rompen la racha.
  function racha(estado, desde = hoy()) {
    const dias = new Set(estado.historial.map((h) => h.dia));
    let total = 0;
    let dia = desde;
    if (!dias.has(dia)) dia = sumar(dia, -1);   // hoy todavía se está a tiempo
    for (let i = 0; i < 400; i++) {
      if (dias.has(dia)) total++;
      else if (estado.ajustes.dias[diaSemana(dia)]) break;
      dia = sumar(dia, -1);
    }
    return total;
  }

  return { aTexto, aFecha, hoy, sumar, diasEntre, diaSemana, nuevoNivel, siguienteRepaso, generar, preparacion, racha };
})();

if (typeof module !== "undefined") module.exports = Plan;
