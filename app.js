/* Faro · app.js
   Pantallas, botones, temporizador y guardado de datos. */

(() => {
  "use strict";
  const CLAVE = "faro-datos-v1";
  const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
  const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
  const DIFICULTAD = { 1: "Fácil", 2: "Normal", 3: "Difícil" };
  const NIVEL = ["Apagado", "Débil", "A media luz", "Encendido"];
  const VALORACION = { perdido: "Me he perdido", medias: "A medias", dominado: "Lo domino" };
  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const contenido = $("#contenido");
  const dialogo = $("#dialogo");

  /* ================= Datos ================= */
  function estadoInicial() {
    return {
      examenes: [], historial: [], fijas: [], enfoque: null,
      ajustes: { sesiones: 3, minutos: 25, dias: [true, true, true, true, true, true, false], tema: null, sonido: true },
    };
  }

  // Comprueba lo que se lee (también las copias importadas) y descarta lo que no sea válido
  function revisar(datos) {
    const base = estadoInicial();
    if (!datos || typeof datos !== "object" || !Array.isArray(datos.examenes)) return null;
    const fechaOk = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && Plan.aTexto(Plan.aFecha(f)) === f;
    const num = (v, min, max, def) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def);
    const id = (v) => (typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : nuevoId());
    base.examenes = datos.examenes
      .filter((e) => e && typeof e.nombre === "string" && fechaOk(e.fecha) && Array.isArray(e.temas))
      .map((e) => ({
        id: id(e.id), nombre: e.nombre.slice(0, 40), fecha: e.fecha, bandera: num(e.bandera, 0, 7, 0),
        nota: Number.isFinite(e.nota) && e.nota >= 0 && e.nota <= 10 ? e.nota : null,
        temas: e.temas.filter((t) => t && typeof t.nombre === "string").map((t) => {
          const visto = fechaOk(t.ultimo) && fechaOk(t.proximo);
          return {
            id: id(t.id), nombre: t.nombre.slice(0, 80), dificultad: num(t.dificultad, 1, 3, 2),
            nivel: visto ? num(t.nivel, 0, 3, 0) : 0, ultimo: visto ? t.ultimo : null, proximo: visto ? t.proximo : null,
          };
        }),
      }));
    if (Array.isArray(datos.historial)) {
      base.historial = datos.historial.filter((h) => h && fechaOk(h.dia) && VALORACION[h.valoracion]).map((h) => ({
        dia: h.dia, minutos: num(h.minutos, 0, 600, 0), valoracion: h.valoracion,
        examenId: id(h.examenId), temaId: id(h.temaId),
        nombre: String(h.nombre || "").slice(0, 80), examen: String(h.examen || "").slice(0, 40),
      }));
    }
    if (Array.isArray(datos.fijas)) {
      base.fijas = datos.fijas.filter((f) => f && fechaOk(f.desde) && fechaOk(f.dia) && f.dia >= Plan.hoy())
        .map((f) => ({ examenId: id(f.examenId), temaId: id(f.temaId), desde: f.desde, dia: f.dia }));
    }
    const a = datos.ajustes || {};
    base.ajustes.sesiones = num(a.sesiones, 1, 8, 3);
    base.ajustes.minutos = num(a.minutos, 1, 90, 25);
    if (Array.isArray(a.dias) && a.dias.length === 7 && a.dias.some(Boolean)) base.ajustes.dias = a.dias.map(Boolean);
    if (a.tema === "dia" || a.tema === "noche") base.ajustes.tema = a.tema;
    base.ajustes.sonido = a.sonido !== false;
    const f = datos.enfoque;
    if (f && Number.isFinite(f.total) && Number.isFinite(f.resta)) {
      base.enfoque = { examenId: id(f.examenId), temaId: id(f.temaId), total: f.total, resta: f.resta, fin: Number.isFinite(f.fin) ? f.fin : null };
    }
    return base;
  }

  function cargar() {
    try { return revisar(JSON.parse(localStorage.getItem(CLAVE))) || estadoInicial(); }
    catch { return estadoInicial(); }
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(estado)); }
    catch { avisar("El navegador no deja guardar datos. Lo que hagas se perderá al cerrar."); }
  }
  function nuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  let estado = cargar();

  /* ================= Utilidades ================= */
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const numero = (n) => n.toLocaleString("es-ES", { maximumFractionDigits: 2 });
  const fechaLarga = (f) => Plan.aFecha(f).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  const fechaCorta = (f) => Plan.aFecha(f).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  function cuando(f) {
    const d = Plan.diasEntre(Plan.hoy(), f);
    return d === 0 ? "hoy" : d === 1 ? "mañana" : d > 1 ? `en ${d} días` : d === -1 ? "ayer" : `hace ${-d} días`;
  }
  const buscarExamen = (id) => estado.examenes.find((e) => e.id === id);
  function buscarTema(examenId, temaId) {
    const examen = buscarExamen(examenId);
    const tema = examen && examen.temas.find((t) => t.id === temaId);
    return tema ? { examen, tema } : null;
  }
  const proximos = () => estado.examenes.filter((e) => e.fecha >= Plan.hoy()).sort((a, b) => a.fecha.localeCompare(b.fecha));

  let relojAviso;
  function avisar(texto) {
    const caja = $("#aviso");
    caja.textContent = texto;
    caja.classList.add("visible");
    clearTimeout(relojAviso);
    relojAviso = setTimeout(() => caja.classList.remove("visible"), 3500);
  }

  // Cada examen lleva una bandera, como las señales marítimas: se distinguen sin depender solo del color
  const BANDERAS = [
    '<rect width="24" height="18" fill="#fff"/><rect width="12" height="18" fill="#D63A2F"/>',
    '<rect width="24" height="18" fill="#1F6FB2"/><rect x="7" y="5" width="10" height="8" fill="#fff"/>',
    '<rect width="24" height="18" fill="#FFC53D"/><path d="M0 18L24 0V18z" fill="#12222B"/>',
    '<rect width="24" height="18" fill="#fff"/><path d="M0 7h24v4H0zM10 0h4v18h-4z" fill="#1F6FB2"/>',
    '<rect width="24" height="18" fill="#2E8B6D"/><path d="M0 6h24v6H0z" fill="#fff"/>',
    '<rect width="24" height="18" fill="#FFC53D"/><circle cx="12" cy="9" r="5" fill="#D63A2F"/>',
    '<rect width="24" height="18" fill="#fff"/><path d="M0 0h12v9H0zM12 9h12v9H12z" fill="#12222B"/>',
    '<rect width="24" height="18" fill="#D63A2F"/><path d="M0 0l24 18M24 0L0 18" stroke="#fff" stroke-width="4"/>',
  ];
  const bandera = (n) => `<svg class="bandera" viewBox="0 0 24 18" aria-hidden="true">${BANDERAS[n] || BANDERAS[0]}</svg>`;
  const luces = (nivel) => `<span class="luces" role="img" aria-label="Nivel: ${NIVEL[nivel]}">${[1, 2, 3].map((i) => `<i class="${i <= nivel ? "on" : ""}"></i>`).join("")}</span>`;

  /* ================= Escena de la travesía ================= */
  // El barco eres tú. Cada faro es un examen, colocado según los días que faltan.
  function escena() {
    const ancho = Math.max(300, Math.min(1080, contenido.clientWidth || 360));
    const alto = ancho < 600 ? 230 : 290;
    const agua = alto - 62;
    const hueco = ancho < 600 ? 92 : 130;
    const inicio = ancho < 600 ? 112 : 190;
    const fin = ancho - hueco / 2;
    const maximo = Math.max(1, Math.floor((fin - inicio) / hueco) + 1);
    const lista = proximos().filter((e) => e.fecha > Plan.hoy()).slice(0, maximo);
    const lejos = Math.max(7, ...lista.map((e) => Plan.diasEntre(Plan.hoy(), e.fecha)));
    let xs = lista.map((e) => inicio + ((fin - inicio) * Plan.diasEntre(Plan.hoy(), e.fecha)) / lejos);
    for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + hueco);
    for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], fin - (xs.length - 1 - i) * hueco);

    const faros = lista.map((e, i) => {
      const x = Math.round(xs[i]);
      const luz = Plan.preparacion(e);
      const h = ancho < 600 ? 84 : 112;
      const y = agua - 6;
      const nombre = e.nombre.length > 13 ? e.nombre.slice(0, 12) + "…" : e.nombre;
      const largo = 40 + luz * (ancho < 600 ? 0.5 : 0.9);
      const haz = luz ? `<path class="haz" d="M${x} ${y - h - 9}l${-largo} ${-largo * 0.28}v${largo * 0.56}z" style="opacity:${0.35 + luz / 170}"/>` : "";
      return `<g class="faro-examen">
        ${haz}
        <path class="roca" d="M${x - 34} ${agua + 5}q8-15 22-13 14-7 26 0 14 0 20 13z"/>
        <path class="torre" d="M${x - 8} ${y - h}h16l6 ${h}h-28z"/>
        <path class="franja" d="M${x - 9.6} ${y - h * 0.74}h19.2l1.3 ${h * 0.21}h-21.8zM${x - 12.3} ${y - h * 0.3}h24.6l1.1 ${h * 0.18}h-26.8z"/>
        <rect class="cristal ${luz ? "on" : ""}" x="${x - 6}" y="${y - h - 16}" width="12" height="13" style="--luz:${luz / 100}"/>
        <path class="franja" d="M${x - 9} ${y - h - 16}l9-9 9 9zM${x - 11} ${y - h - 3}h22v4h-22z"/>
        <text x="${x}" y="${agua + 28}" class="rotulo">${esc(nombre)}</text>
        <text x="${x}" y="${agua + 46}" class="detalle">${cuando(e.fecha)}${ancho < 600 ? "" : `, luz ${luz} %`}</text>
      </g>`;
    }).join("");

    const bx = ancho < 600 ? 40 : 84;
    const resumen = lista.length
      ? "Travesía: " + lista.map((e) => `${e.nombre} ${cuando(e.fecha)}, preparación ${Plan.preparacion(e)} %`).join("; ")
      : "Mar en calma, sin exámenes próximos";
    const olas = (y, clase) => `<path class="${clase}" d="M0 ${y}${"q15-7 30 0t30 0".repeat(Math.ceil(ancho / 60) + 1)}V${alto}H0z"/>`;
    return `<svg class="escena" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(resumen)}">
      <rect class="cielo" width="${ancho}" height="${alto}"/>
      <circle class="astro" cx="${ancho < 600 ? 34 : bx + 30}" cy="${ancho < 600 ? 34 : 46}" r="${ancho < 600 ? 15 : 19}"/>
      <path class="lejos" d="M0 ${agua}L${ancho * 0.12} ${agua - 22} ${ancho * 0.3} ${agua - 6} ${ancho * 0.48} ${agua - 30} ${ancho * 0.7} ${agua - 8} ${ancho * 0.88} ${agua - 26} ${ancho} ${agua}z"/>
      ${olas(agua - 3, "mar-fondo")}
      ${faros}
      <g class="barco" transform="translate(${bx} ${agua + 2})">
        <path class="vela" d="M2-52V-10H30z"/><path class="vela chica" d="M-3-42V-10H-20z"/><path class="mastil" d="M0-56V-6"/>
        <path class="casco" d="M-30-8H34L24 8H-20z"/>
      </g>
      <text x="${bx}" y="${agua + 28}" class="rotulo">Tú</text><text x="${bx}" y="${agua + 46}" class="detalle">hoy</text>
    </svg>`;
  }

  /* ================= Pantallas ================= */
  const pantallas = {
    hoy() {
      const hoy = Plan.hoy();
      if (!estado.examenes.length) {
        return `${escena()}
        <section class="bienvenida">
          <h1>Dile a Faro cuándo es tu próximo examen</h1>
          <p>Escribe la fecha y los temas. Faro los reparte entre los días que te quedan, te avisa de los repasos y cambia el plan según cómo te vaya.</p>
          <div class="fila"><button class="boton" data-accion="nuevo-examen">Añadir un examen</button>
          <button class="boton suave" data-accion="ejemplo">Probar con un ejemplo</button></div>
        </section>`;
      }
      const { plan, sinHueco } = Plan.generar(estado);
      const tareas = plan[hoy] || [];
      const hechas = estado.historial.filter((h) => h.dia === hoy);
      const examenHoy = estado.examenes.filter((e) => e.fecha === hoy);
      const total = tareas.length + hechas.length;
      let titulo = "Hoy no tienes nada pendiente";
      if (tareas.length) titulo = hechas.length ? `Te ${tareas.length === 1 ? "queda" : "quedan"} ${plural(tareas.length, "sesión", "sesiones")}` : `Hoy tienes ${plural(tareas.length, "sesión", "sesiones")}`;
      else if (hechas.length) titulo = "Has terminado por hoy";
      let vacio = "";
      if (!tareas.length && !hechas.length) {
        const siguiente = Object.keys(plan).sort()[0];
        vacio = `<p class="nota">${!estado.ajustes.dias[Plan.diaSemana(hoy)] && siguiente ? "Es tu día de descanso. " : ""}${siguiente ? `La próxima sesión es el ${fechaLarga(siguiente)}.` : "Añade un examen para que Faro prepare un plan."}</p>`;
      }
      return `${escena()}
        ${examenHoy.map((e) => `<p class="tira">${bandera(e.bandera)} Hoy es el examen de <strong>${esc(e.nombre)}</strong>. ¡Mucha suerte!</p>`).join("")}
        ${sinHueco.length ? `<p class="tira alerta"><span>No caben todos los temas: ${plural(sinHueco.length, "se queda", "se quedan")} sin estudiar antes del examen. Sube las sesiones al día o quita un día de descanso.</span> <button class="enlace" data-accion="ajustes">Cambiar ajustes</button></p>` : ""}
        <div class="titular"><h1>${titulo}</h1>${total ? `<p>${hechas.length} de ${total} hechas</p>` : ""}</div>
        ${vacio}
        <ul class="tareas">
          ${tareas.map((s) => {
            const b = buscarTema(s.examenId, s.temaId);
            return `<li class="tarea">${bandera(b.examen.bandera)}
              <div class="tarea-texto"><strong>${esc(b.tema.nombre)}</strong><span>${esc(b.examen.nombre)}, ${s.tipo === "nuevo" ? "primera vez" : "repaso"}${s.movida ? ", movida por ti" : ""}</span></div>
              ${luces(b.tema.nivel)}
              <div class="tarea-botones"><button class="boton" data-accion="empezar" data-examen="${s.examenId}" data-tema="${s.temaId}" aria-label="Empezar ${esc(b.tema.nombre)}">Empezar</button>
              <button class="boton suave" data-accion="hecha" data-examen="${s.examenId}" data-tema="${s.temaId}" aria-label="Marcar como hecha ${esc(b.tema.nombre)}">Ya la he hecho</button>
              <button class="boton suave" data-accion="mover" data-examen="${s.examenId}" data-tema="${s.temaId}" data-dia="${hoy}" aria-label="Mover ${esc(b.tema.nombre)} a otro día">Mover</button></div></li>`;
          }).join("")}
          ${hechas.map((h) => `<li class="tarea hecha"><span class="tic" aria-hidden="true">✓</span><div class="tarea-texto"><strong>${esc(h.nombre)}</strong><span>${esc(h.examen)}, ${VALORACION[h.valoracion].toLowerCase()}</span></div></li>`).join("")}
        </ul>`;
    },

    examenes() {
      const lista = proximos();
      const pasados = estado.examenes.filter((e) => e.fecha < Plan.hoy()).sort((a, b) => b.fecha.localeCompare(a.fecha));
      const ficha = (e, pasado) => {
        const luz = Plan.preparacion(e);
        return `<article class="examen ${pasado ? "pasado" : ""}">
          <header>${bandera(e.bandera)}<div><h2>${esc(e.nombre)}</h2><p>${fechaLarga(e.fecha)}, ${cuando(e.fecha)}</p></div>
          <strong class="luz-total">${luz} %</strong></header>
          <div class="barra" role="img" aria-label="Preparación: ${luz} %"><i style="width:${luz}%"></i></div>
          <ul class="temas">${e.temas.map((t) => `<li><span>${esc(t.nombre)}</span><small>${DIFICULTAD[t.dificultad]}</small>${luces(t.nivel)}</li>`).join("")}</ul>
          ${e.fecha <= Plan.hoy() ? `<p class="nota-examen">${e.nota === null ? "Todavía no has apuntado la nota." : `Nota: <strong>${numero(e.nota)}</strong> sobre 10`} <button class="enlace" data-accion="nota" data-examen="${e.id}">${e.nota === null ? "Apuntar nota" : "Cambiar nota"}</button></p>` : ""}
          <footer><button class="boton suave" data-accion="editar-examen" data-examen="${e.id}">Editar</button>
          <button class="boton peligro" data-accion="borrar-examen" data-examen="${e.id}">Eliminar</button></footer></article>`;
      };
      return `<div class="titular"><h1>Exámenes</h1><button class="boton" data-accion="nuevo-examen">Añadir un examen</button></div>
        ${lista.length ? `<div class="rejilla">${lista.map((e) => ficha(e, false)).join("")}</div>` : `<p class="nota">No hay exámenes próximos. Añade uno con su fecha y sus temas y Faro hará el plan.</p>`}
        ${pasados.length ? `<h2 class="subtitulo">Ya hechos</h2><div class="rejilla">${pasados.map((e) => ficha(e, true)).join("")}</div>` : ""}`;
    },

    calendario() {
      const hoy = Plan.hoy();
      const { plan } = Plan.generar(estado);
      const primero = Plan.sumar(Plan.sumar(hoy, -Plan.diaSemana(hoy)), semana * 7);
      const dias = Array.from({ length: 7 }, (_, i) => Plan.sumar(primero, i));
      return `<div class="titular"><h1>${semana === 0 ? "Esta semana" : semana === 1 ? "La semana que viene" : `Semana del ${fechaCorta(primero)}`}</h1>
        <div class="fila"><button class="boton suave" data-accion="semana" data-valor="-1" ${semana === 0 ? "disabled" : ""}>Anterior</button><button class="boton suave" data-accion="semana" data-valor="1">Siguiente</button></div></div>
        <ol class="semana">${dias.map((d) => {
          const hechas = estado.historial.filter((h) => h.dia === d);
          const tareas = plan[d] || [];
          const examenes = estado.examenes.filter((e) => e.fecha === d);
          const descanso = !estado.ajustes.dias[Plan.diaSemana(d)];
          return `<li class="${d === hoy ? "es-hoy" : ""} ${d < hoy ? "paso" : ""}">
            <h2>${DIAS_LARGOS[Plan.diaSemana(d)]} <span>${fechaCorta(d)}</span></h2>
            ${examenes.map((e) => `<p class="dia-examen">${bandera(e.bandera)}<span>Examen de ${esc(e.nombre)}</span></p>`).join("")}
            ${hechas.map((h) => `<p class="dia-hecha"><span aria-hidden="true">✓</span><span>${esc(h.nombre)}</span></p>`).join("")}
            ${tareas.map((s) => { const b = buscarTema(s.examenId, s.temaId); return `<button class="dia-sesion" data-accion="mover" data-examen="${s.examenId}" data-tema="${s.temaId}" data-dia="${d}" aria-label="${esc(b.tema.nombre)}, mover a otro día">${bandera(b.examen.bandera)}<span>${esc(b.tema.nombre)}${s.movida ? " <small>movida</small>" : ""}</span></button>`; }).join("")}
            ${!examenes.length && !hechas.length && !tareas.length ? `<p class="libre">${descanso ? "Descanso" : "Libre"}</p>` : ""}</li>`;
        }).join("")}</ol>
        <p class="nota">Pulsa una sesión para moverla a otro día. Los próximos días son una previsión. Se recalculan cada vez que terminas una sesión.</p>`;
    },

    enfoque() {
      const f = estado.enfoque;
      const actual = f && buscarTema(f.examenId, f.temaId);
      if (actual) {
        return `<section class="enfoque">
          <p class="enfoque-tema">${bandera(actual.examen.bandera)} ${esc(actual.examen.nombre)}</p>
          <h1>${esc(actual.tema.nombre)}</h1>
          <div class="reloj"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="pista" cx="100" cy="100" r="90"/><circle class="avance" cx="100" cy="100" r="90" pathLength="100"/></svg>
          <div class="tiempo" role="timer" id="tiempo">${reloj(restante())}</div></div>
          <div class="fila centro"><button class="boton" data-accion="pausa">${f.fin ? "Pausar" : "Continuar"}</button>
          <button class="boton suave" data-accion="terminar">Terminar ya</button>
          <button class="boton peligro" data-accion="abandonar">Descartar</button></div></section>`;
      }
      const lista = proximos().filter((e) => e.temas.length);
      if (!lista.length) return `<div class="titular"><h1>Enfoque</h1></div><p class="nota">Para usar el temporizador necesitas al menos un examen con temas.</p><button class="boton" data-accion="nuevo-examen">Añadir un examen</button>`;
      const primera = (Plan.generar(estado).plan[Plan.hoy()] || [])[0];
      return `<form class="enfoque" id="form-enfoque"><h1>¿Qué vas a estudiar?</h1>
        <label for="elige-tema">Tema</label>
        <select id="elige-tema">${lista.map((e) => `<optgroup label="${esc(e.nombre)}">${e.temas.map((t) => `<option value="${e.id}|${t.id}" ${primera && primera.temaId === t.id ? "selected" : ""}>${esc(t.nombre)}</option>`).join("")}</optgroup>`).join("")}</select>
        <fieldset><legend>Duración</legend><div class="opciones">${[...new Set([15, 25, 40, 50, estado.ajustes.minutos])].sort((a, b) => a - b).map((m) => `<label><input type="radio" name="minutos" value="${m}" ${m === estado.ajustes.minutos ? "checked" : ""}><span>${m} min</span></label>`).join("")}</div></fieldset>
        <button class="boton grande">Empezar</button></form>`;
    },

    progreso() {
      const hoy = Plan.hoy();
      const dias = Array.from({ length: 7 }, (_, i) => Plan.sumar(hoy, i - 6));
      const minutos = dias.map((d) => estado.historial.filter((h) => h.dia === d).reduce((s, h) => s + h.minutos, 0));
      const max = Math.max(...minutos, 1);
      const suma = minutos.reduce((a, b) => a + b, 0);
      const racha = Plan.racha(estado);
      const temas = proximos().flatMap((e) => e.temas.map((t) => ({ e, t })));
      const flojos = temas.filter(({ t }) => t.ultimo && t.nivel <= 1).slice(0, 5);
      if (!estado.historial.length && !estado.examenes.some((e) => e.nota !== null)) return `<div class="titular"><h1>Progreso</h1></div><p class="nota">Cuando termines tu primera sesión verás aquí los minutos de estudio, tu racha y los temas que necesitan más repaso.</p><a class="boton" href="#hoy">Ver las sesiones de hoy</a>`;
      return `<div class="titular"><h1>Progreso</h1></div>
        <p class="frase">Has estudiado <strong>${suma >= 60 ? `${Math.floor(suma / 60)} h ${suma % 60} min` : `${suma} min`}</strong> en los últimos siete días y llevas una racha de <strong>${plural(racha, "día", "días")}</strong>.</p>
        <h2 class="subtitulo">Minutos por día</h2>
        <ol class="grafico">${dias.map((d, i) => `<li><span>${minutos[i] || ""}</span><i style="--alto:${(minutos[i] / max).toFixed(3)}"></i><b>${d === hoy ? "Hoy" : DIAS[Plan.diaSemana(d)]}</b></li>`).join("")}</ol>
        <h2 class="subtitulo">Temas que piden más luz</h2>
        ${flojos.length ? `<ul class="temas grandes">${flojos.map(({ e, t }) => `<li>${bandera(e.bandera)}<span>${esc(t.nombre)}</span>${luces(t.nivel)}</li>`).join("")}</ul>` : `<p class="nota">Ninguno de los temas que ya has estudiado está flojo.</p>`}
        ${comparativa()}
        <h2 class="subtitulo">Últimas sesiones</h2>
        <ul class="temas grandes">${estado.historial.slice(-8).reverse().map((h) => `<li><span>${esc(h.nombre)}</span><small>${VALORACION[h.valoracion]}, ${h.minutos} min</small><small>${cuando(h.dia)}</small></li>`).join("")}</ul>`;
    },
  };

  // Compara la preparación que marcaba Faro con la nota real de cada examen
  function comparativa() {
    const con = estado.examenes.filter((e) => e.nota !== null).sort((a, b) => b.fecha.localeCompare(a.fecha));
    if (!con.length) return "";
    return `<h2 class="subtitulo">Tu preparación y tus notas</h2><ul class="comparativa">${con.map((e) => {
      const luz = Plan.preparacion(e);
      const dif = e.nota * 10 - luz;
      const frase = Math.abs(dif) <= 10 ? "Tu nota encaja con tu preparación." : dif > 0 ? "Sacaste más de lo que marcaba tu preparación." : "Sacaste menos de lo que marcaba. La próxima vez, sé más exigente al valorar cada sesión.";
      return `<li><h3>${bandera(e.bandera)} ${esc(e.nombre)}</h3>
        <div class="par"><span>Preparación</span><div class="barra"><i style="width:${luz}%"></i></div><b>${luz} %</b></div>
        <div class="par"><span>Nota</span><div class="barra azul"><i style="width:${e.nota * 10}%"></i></div><b>${numero(e.nota)}</b></div><p>${frase}</p></li>`;
    }).join("")}</ul>`;
  }

  let semana = 0;
  let pantalla = "hoy";
  function pintar() {
    contenido.innerHTML = pantallas[pantalla]();
    contenido.dataset.pantalla = pantalla;
    $$("[data-ir]").forEach((a) => (a.dataset.ir === pantalla ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    if (pantalla === "enfoque") actualizarReloj();
  }
  function navegar() {
    const destino = location.hash.slice(1);
    if (destino === "contenido") return;
    pantalla = pantallas[destino] ? destino : "hoy";
    pintar();
    window.scrollTo(0, 0);
  }
  function irA(nombre) { if (location.hash === "#" + nombre) navegar(); else location.hash = nombre; }

  /* ================= Diálogos ================= */
  function abrir(html) {
    dialogo.innerHTML = html;
    if (!dialogo.open) dialogo.showModal();
  }
  function cerrar() { if (dialogo.open) dialogo.close(); }

  function confirmar(titulo, texto, boton, alAceptar) {
    abrir(`<h2 id="dialogo-titulo">${esc(titulo)}</h2><p>${esc(texto)}</p>
      <div class="fila final"><button class="boton suave" data-cerrar>Cancelar</button><button class="boton peligro lleno" id="aceptar">${esc(boton)}</button></div>`);
    $("#aceptar").onclick = () => { cerrar(); alAceptar(); };
  }

  function filaTema(t = { id: "", nombre: "", dificultad: 2 }) {
    return `<li data-id="${esc(t.id)}"><input type="text" maxlength="80" value="${esc(t.nombre)}" placeholder="Nombre del tema" aria-label="Nombre del tema">
      <select aria-label="Dificultad">${[1, 2, 3].map((d) => `<option value="${d}" ${d === t.dificultad ? "selected" : ""}>${DIFICULTAD[d]}</option>`).join("")}</select>
      <button type="button" class="quitar" data-quitar aria-label="Quitar tema">×</button></li>`;
  }

  function dialogoExamen(examen) {
    const libre = BANDERAS.findIndex((_, i) => !estado.examenes.some((e) => e.bandera === i));
    const marcada = examen ? examen.bandera : Math.max(0, libre);
    abrir(`<form id="form-examen" novalidate><h2 id="dialogo-titulo">${examen ? "Editar examen" : "Nuevo examen"}</h2>
      <label for="ex-nombre">Asignatura</label><input id="ex-nombre" type="text" maxlength="40" value="${examen ? esc(examen.nombre) : ""}" placeholder="Por ejemplo, Biología">
      <label for="ex-fecha">Fecha del examen</label><input id="ex-fecha" type="date" value="${examen ? examen.fecha : ""}" ${examen ? "" : `min="${Plan.sumar(Plan.hoy(), 1)}"`}>
      <fieldset><legend>Bandera</legend><div class="banderas">${BANDERAS.map((_, i) => `<label><input type="radio" name="bandera" value="${i}" aria-label="Bandera ${i + 1}" ${i === marcada ? "checked" : ""}>${bandera(i)}</label>`).join("")}</div></fieldset>
      <fieldset><legend>Temas y dificultad</legend><ul class="editor">${(examen && examen.temas.length ? examen.temas : [undefined, undefined]).map((t) => filaTema(t)).join("")}</ul>
      <button type="button" class="enlace" id="otro-tema">Añadir otro tema</button></fieldset>
      <p class="error" role="alert"></p>
      <div class="fila final"><button type="button" class="boton suave" data-cerrar>Cancelar</button><button class="boton">Guardar examen</button></div></form>`);
    $("#otro-tema").onclick = () => {
      $(".editor").insertAdjacentHTML("beforeend", filaTema());
      $(".editor li:last-child input").focus();
    };
    $(".editor").onkeydown = (ev) => {
      if (ev.key === "Enter" && ev.target.matches("input")) { ev.preventDefault(); $("#otro-tema").click(); }
    };
    $("#form-examen").onsubmit = (ev) => {
      ev.preventDefault();
      const fallo = (texto, campo) => { $(".error").textContent = texto; if (campo) campo.focus(); };
      const nombre = $("#ex-nombre").value.trim();
      const fecha = $("#ex-fecha").value;
      if (!nombre) return fallo("Escribe el nombre de la asignatura.", $("#ex-nombre"));
      if (!fecha) return fallo("Elige la fecha del examen.", $("#ex-fecha"));
      if (fecha <= Plan.hoy() && !(examen && examen.fecha === fecha)) return fallo("La fecha tiene que ser posterior a hoy.", $("#ex-fecha"));
      const temas = $$(".editor li").map((li) => {
        const antes = examen && examen.temas.find((t) => t.id === li.dataset.id);
        return { ...(antes || { id: nuevoId(), nivel: 0, ultimo: null, proximo: null }), nombre: $("input", li).value.trim(), dificultad: Number($("select", li).value) };
      }).filter((t) => t.nombre);
      if (!temas.length) return fallo("Añade al menos un tema.", $(".editor input"));
      const datos = { nombre, fecha, temas, bandera: Number($("[name=bandera]:checked").value) };
      if (examen) {
        Object.assign(examen, datos);
        // Si se adelanta el examen, los repasos pendientes no pueden quedar después de él
        const vispera = Plan.sumar(fecha, -1);
        for (const t of examen.temas) if (t.proximo && t.proximo > vispera && t.ultimo < vispera) t.proximo = vispera;
      } else estado.examenes.push({ id: nuevoId(), nota: null, ...datos });
      guardar(); cerrar(); pintar();
      avisar(examen ? "Examen guardado. El plan está actualizado." : "Examen añadido. Ya tienes plan.");
    };
  }

  function dialogoValorar(examenId, temaId, minutos) {
    const b = buscarTema(examenId, temaId);
    if (!b) return;
    abrir(`<h2 id="dialogo-titulo">¿Cómo te ha ido con ${esc(b.tema.nombre)}?</h2><p>Faro usa tu respuesta para decidir cuándo repasarlo.</p>
      <div class="valorar">
        <button data-valor="perdido"><strong>Me he perdido</strong><span>Vuelve enseguida</span></button>
        <button data-valor="medias"><strong>A medias</strong><span>Repaso en unos días</span></button>
        <button data-valor="dominado"><strong>Lo domino</strong><span>Repaso más espaciado</span></button></div>
      <div class="fila final"><button class="boton suave" data-cerrar>Todavía no</button></div>`);
    $$(".valorar button").forEach((boton) => {
      boton.onclick = () => {
        const v = boton.dataset.valor;
        const hoy = Plan.hoy();
        b.tema.nivel = Plan.nuevoNivel(b.tema.nivel, v);
        b.tema.ultimo = hoy;
        b.tema.proximo = Plan.siguienteRepaso(hoy, b.tema.nivel, b.tema.dificultad, b.examen.fecha);
        estado.historial.push({ dia: hoy, minutos, valoracion: v, examenId, temaId, nombre: b.tema.nombre, examen: b.examen.nombre });
        estado.fijas = estado.fijas.filter((x) => x.temaId !== temaId || (x.desde > hoy && x.dia > hoy));
        const f = estado.enfoque;
        if (f && f.temaId === temaId) estado.enfoque = null;
        guardar(); cerrar(); irA("hoy");
        avisar(b.tema.proximo < b.examen.fecha ? `Sesión guardada. Próximo repaso, ${cuando(b.tema.proximo)}.` : "Sesión guardada. Era el último repaso antes del examen.");
      };
    });
  }

  function dialogoNota(examen) {
    abrir(`<form id="form-nota" novalidate><h2 id="dialogo-titulo">Nota de ${esc(examen.nombre)}</h2>
      <label for="nota">Nota sobre 10</label><input id="nota" type="text" inputmode="decimal" maxlength="5" value="${examen.nota === null ? "" : numero(examen.nota)}" placeholder="Por ejemplo, 7,5">
      <p class="error" role="alert"></p>
      <div class="fila final">${examen.nota === null ? "" : '<button type="button" class="boton peligro" id="quitar-nota">Quitar nota</button>'}<button type="button" class="boton suave" data-cerrar>Cancelar</button><button class="boton">Guardar nota</button></div></form>`);
    const poner = (nota, texto) => { examen.nota = nota; guardar(); cerrar(); pintar(); avisar(texto); };
    if ($("#quitar-nota")) $("#quitar-nota").onclick = () => poner(null, "Nota quitada.");
    $("#form-nota").onsubmit = (ev) => {
      ev.preventDefault();
      const texto = $("#nota").value.trim().replace(",", ".");
      const nota = Number(texto);
      if (!/^\d+(\.\d+)?$/.test(texto) || nota > 10) { $(".error").textContent = "Escribe un número entre 0 y 10."; $("#nota").focus(); return; }
      poner(Math.round(nota * 100) / 100, "Nota guardada. Puedes compararla en Progreso.");
    };
  }

  function dialogoMover(examenId, temaId, dia) {
    const b = buscarTema(examenId, temaId);
    const { plan } = Plan.generar(estado);
    const es = (x) => x.examenId === examenId && x.temaId === temaId;
    const actual = estado.fijas.find((f) => es(f) && f.dia === dia);
    const dias = [];
    for (let d = Plan.hoy(); d < b.examen.fecha; d = Plan.sumar(d, 1)) {
      const repetida = (plan[d] || []).some(es) || estado.historial.some((h) => h.dia === d && es(h));
      if (d !== dia && !repetida) dias.push(d);
    }
    const detalle = (d) => {
      const n = (plan[d] || []).length;
      return n ? plural(n, "sesión", "sesiones") : estado.ajustes.dias[Plan.diaSemana(d)] ? "libre" : "descanso";
    };
    abrir(`<form id="form-mover"><h2 id="dialogo-titulo">Mover ${esc(b.tema.nombre)}</h2>
      <p>Ahora está el ${fechaLarga(dia)}. El examen de ${esc(b.examen.nombre)} es el ${fechaLarga(b.examen.fecha)}.</p>
      ${dias.length ? `<label for="nuevo-dia">Nuevo día</label><select id="nuevo-dia">${dias.map((d) => `<option value="${d}">${fechaLarga(d)} (${detalle(d)})</option>`).join("")}</select>` : `<p class="nota">No queda ningún otro día libre para este tema antes del examen.</p>`}
      <div class="fila final">${actual ? '<button type="button" class="boton suave" id="automatico">Volver al plan automático</button>' : ""}<button type="button" class="boton suave" data-cerrar>Cancelar</button>${dias.length ? '<button class="boton">Mover sesión</button>' : ""}</div></form>`);
    const terminar = (texto) => { guardar(); cerrar(); pintar(); avisar(texto); };
    if (actual) $("#automatico").onclick = () => { estado.fijas = estado.fijas.filter((f) => f !== actual); terminar("La sesión vuelve al plan automático."); };
    $("#form-mover").onsubmit = (ev) => {
      ev.preventDefault();
      const nuevo = $("#nuevo-dia").value;
      if (actual) {
        actual.dia = nuevo;
        if (actual.desde === nuevo) estado.fijas = estado.fijas.filter((f) => f !== actual);
      } else estado.fijas.push({ examenId, temaId, desde: dia, dia: nuevo });
      terminar(`Sesión movida al ${fechaLarga(nuevo)}.`);
    };
  }

  function dialogoAjustes() {
    const a = estado.ajustes;
    const noche = document.documentElement.dataset.tema === "noche";
    abrir(`<form id="form-ajustes"><h2 id="dialogo-titulo">Ajustes</h2>
      <label for="aj-sesiones">Sesiones al día</label><select id="aj-sesiones">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option ${n === a.sesiones ? "selected" : ""}>${n}</option>`).join("")}</select>
      <label for="aj-minutos">Minutos por sesión</label><select id="aj-minutos">${[...new Set([15, 20, 25, 30, 40, 50, a.minutos])].sort((x, y) => x - y).map((n) => `<option ${n === a.minutos ? "selected" : ""}>${n}</option>`).join("")}</select>
      <fieldset><legend>Días en los que estudias</legend><div class="opciones dias">${DIAS.map((d, i) => `<label><input type="checkbox" name="dia" value="${i}" aria-label="${DIAS_LARGOS[i]}" ${a.dias[i] ? "checked" : ""}><span>${d}</span></label>`).join("")}</div></fieldset>
      <label class="casilla"><input type="checkbox" id="aj-noche" ${noche ? "checked" : ""}> Modo noche</label>
      <label class="casilla"><input type="checkbox" id="aj-sonido" ${a.sonido ? "checked" : ""}> Sonido al acabar el tiempo</label>
      <p class="error" role="alert"></p>
      <div class="fila final"><button type="button" class="boton suave" data-cerrar>Cancelar</button><button class="boton">Guardar ajustes</button></div>
      <hr><h3>Tus datos</h3><p>Se guardan solo en este navegador. Descarga una copia si vas a cambiar de dispositivo.</p>
      <div class="fila"><button type="button" class="boton suave" id="exportar">Descargar copia</button><button type="button" class="boton suave" id="importar">Recuperar copia</button><button type="button" class="boton peligro" id="borrar-todo">Borrar todo</button></div>
      <input type="file" id="archivo" accept="application/json,.json" hidden></form>`);
    $("#form-ajustes").onsubmit = (ev) => {
      ev.preventDefault();
      const dias = $$("[name=dia]").map((c) => c.checked);
      if (!dias.some(Boolean)) { $(".error").textContent = "Marca al menos un día de estudio."; return; }
      Object.assign(a, { sesiones: Number($("#aj-sesiones").value), minutos: Number($("#aj-minutos").value), dias, sonido: $("#aj-sonido").checked, tema: $("#aj-noche").checked ? "noche" : "dia" });
      guardar(); aplicarTema(); cerrar(); pintar(); avisar("Ajustes guardados.");
    };
    $("#exportar").onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" }));
      const enlace = Object.assign(document.createElement("a"), { href: url, download: `faro-copia-${Plan.hoy()}.json` });
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    $("#importar").onclick = () => $("#archivo").click();
    $("#archivo").onchange = async (ev) => {
      let datos = null;
      try { datos = revisar(JSON.parse(await ev.target.files[0].text())); } catch { /* se avisa abajo */ }
      ev.target.value = "";
      if (!datos) { $(".error").textContent = "Ese archivo no es una copia de Faro."; return; }
      const poner = () => { estado = datos; guardar(); aplicarTema(); cerrar(); irA("hoy"); avisar("Copia recuperada."); };
      if (estado.examenes.length) confirmar("¿Sustituir tus datos?", "La copia reemplazará los exámenes y el progreso que tienes ahora.", "Sustituir", poner); else poner();
    };
    $("#borrar-todo").onclick = () => confirmar("¿Borrar todo?", "Se eliminarán tus exámenes, sesiones y ajustes de este navegador. No se puede deshacer.", "Borrar todo", () => {
      estado = estadoInicial(); guardar(); aplicarTema(); irA("hoy"); avisar("Datos borrados.");
    });
  }

  /* ================= Temporizador ================= */
  // Se guarda la hora de fin, no los segundos: así no se retrasa si cambias de pestaña o recargas
  let audio = null;
  function reloj(ms) {
    const s = Math.ceil(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  function restante() {
    const f = estado.enfoque;
    return !f ? 0 : Math.max(0, f.fin ? f.fin - Date.now() : f.resta);
  }
  function prepararAudio() {
    try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { audio = null; }
  }
  function sonar() {
    if (!estado.ajustes.sonido || !audio) return;
    [0, 0.5, 1].forEach((t) => {
      const o = audio.createOscillator(); const g = audio.createGain();
      o.frequency.value = 220; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.0001, audio.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.4);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.45);
    });
  }
  function empezar(examenId, temaId, minutos) {
    prepararAudio();
    const poner = () => {
      const ms = minutos * 60000;
      estado.enfoque = { examenId, temaId, total: ms, resta: ms, fin: Date.now() + ms };
      guardar(); irA("enfoque");
    };
    const f = estado.enfoque;
    if (f && buscarTema(f.examenId, f.temaId)) {
      if (f.temaId === temaId) return irA("enfoque");
      return confirmar("Ya tienes una sesión en marcha", `Si empiezas otra, se descarta el tiempo de ${buscarTema(f.examenId, f.temaId).tema.nombre}.`, "Empezar la nueva", poner);
    }
    poner();
  }
  function actualizarReloj() {
    const f = estado.enfoque;
    if (!f) { document.title = "Faro: planifica tus exámenes"; return; }
    const ms = restante();
    const tiempo = $("#tiempo");
    if (tiempo) {
      tiempo.textContent = reloj(ms);
      $(".avance").style.strokeDashoffset = String(100 * (1 - ms / f.total));
    }
    document.title = f.fin ? `${reloj(ms)} Faro` : "En pausa, Faro";
    if (f.fin && ms <= 0) {
      f.fin = null; f.resta = 0; guardar(); sonar();
      if (pantalla === "enfoque") pintar();
      if (buscarTema(f.examenId, f.temaId)) dialogoValorar(f.examenId, f.temaId, Math.round(f.total / 60000));
    }
  }
  setInterval(actualizarReloj, 500);

  /* ================= Acciones ================= */
  const acciones = {
    "nuevo-examen": () => dialogoExamen(null),
    "editar-examen": (d) => dialogoExamen(buscarExamen(d.examen)),
    "borrar-examen": (d) => {
      const e = buscarExamen(d.examen);
      confirmar(`¿Eliminar ${e.nombre}?`, "Se borrará el examen con sus temas. Los minutos que has estudiado se conservan en Progreso.", "Eliminar", () => {
        estado.examenes = estado.examenes.filter((x) => x !== e);
        estado.fijas = estado.fijas.filter((f) => f.examenId !== e.id);
        if (estado.enfoque && estado.enfoque.examenId === e.id) estado.enfoque = null;
        guardar(); pintar(); avisar("Examen eliminado.");
      });
    },
    ajustes: dialogoAjustes,
    nota: (d) => dialogoNota(buscarExamen(d.examen)),
    mover: (d) => dialogoMover(d.examen, d.tema, d.dia),
    ejemplo: cargarEjemplo,
    empezar: (d) => empezar(d.examen, d.tema, estado.ajustes.minutos),
    hecha: (d) => dialogoValorar(d.examen, d.tema, estado.ajustes.minutos),
    semana: (d) => { semana = Math.max(0, semana + Number(d.valor)); pintar(); },
    pausa: () => {
      const f = estado.enfoque;
      if (f.fin) { f.resta = restante(); f.fin = null; }
      else if (f.resta > 0) { prepararAudio(); f.fin = Date.now() + f.resta; }
      else return dialogoValorar(f.examenId, f.temaId, Math.round(f.total / 60000));
      guardar(); pintar();
    },
    terminar: () => {
      const f = estado.enfoque;
      if (f.fin) { f.resta = restante(); f.fin = null; guardar(); pintar(); }
      dialogoValorar(f.examenId, f.temaId, Math.max(1, Math.round((f.total - f.resta) / 60000)));
    },
    abandonar: () => confirmar("¿Descartar esta sesión?", "El tiempo de esta sesión no se guardará.", "Descartar", () => { estado.enfoque = null; guardar(); pintar(); }),
  };

  document.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-cerrar]")) return cerrar();
    const quitar = ev.target.closest("[data-quitar]");
    if (quitar) return quitar.closest("li").remove();
    const boton = ev.target.closest("[data-accion]");
    if (boton && acciones[boton.dataset.accion]) acciones[boton.dataset.accion](boton.dataset);
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "form-enfoque") return;
    ev.preventDefault();
    const [examenId, temaId] = $("#elige-tema").value.split("|");
    empezar(examenId, temaId, Number($("[name=minutos]:checked").value));
  });
  $("#abrir-ajustes").onclick = dialogoAjustes;

  /* ================= Datos de ejemplo ================= */
  function cargarEjemplo() {
    const hoy = Plan.hoy();
    const tema = (nombre, dificultad, nivel = 0, hace = 0) => {
      const ultimo = nivel || hace ? Plan.sumar(hoy, -hace) : null;
      return { id: nuevoId(), nombre, dificultad, nivel, ultimo, proximo: ultimo ? hoy : null };
    };
    estado.examenes = [
      { id: nuevoId(), nombre: "Biología", nota: null, fecha: Plan.sumar(hoy, 4), bandera: 4, temas: [tema("La célula", 2, 3, 2), tema("Mitosis y meiosis", 3, 2, 2), tema("Genética mendeliana", 3, 1, 1), tema("Los tejidos", 1, 3, 3)] },
      { id: nuevoId(), nombre: "Historia", nota: null, fecha: Plan.sumar(hoy, 9), bandera: 0, temas: [tema("El Antiguo Régimen", 1, 2, 3), tema("La Revolución francesa", 2, 1, 1), tema("La Revolución industrial", 2), tema("La Primera Guerra Mundial", 3)] },
      { id: nuevoId(), nombre: "Matemáticas", nota: null, fecha: Plan.sumar(hoy, 16), bandera: 1, temas: [tema("Trigonometría", 3, 1, 4), tema("Números complejos", 3), tema("Límites", 2), tema("Derivadas", 3)] },
      { id: nuevoId(), nombre: "Filosofía", nota: 7.5, fecha: Plan.sumar(hoy, -5), bandera: 5, temas: [tema("Los presocráticos", 1, 3, 7), tema("Platón", 3, 2, 6), tema("Aristóteles", 3, 1, 6)] },
    ];
    const [bio, his, mat] = estado.examenes;
    const sesion = (hace, e, i, valoracion, minutos) => ({ dia: Plan.sumar(hoy, -hace), minutos, valoracion, examenId: e.id, temaId: e.temas[i].id, nombre: e.temas[i].nombre, examen: e.nombre });
    estado.historial = [
      sesion(4, mat, 0, "medias", 40), sesion(3, bio, 3, "dominado", 25), sesion(3, his, 0, "dominado", 25),
      sesion(2, bio, 0, "dominado", 25), sesion(2, bio, 1, "medias", 50), sesion(1, bio, 2, "medias", 25), sesion(1, his, 1, "medias", 40),
    ];
    guardar(); pintar(); avisar("Ejemplo cargado. Puedes borrarlo desde Ajustes.");
  }

  /* ================= Arranque ================= */
  function aplicarTema() {
    const oscuro = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.tema = estado.ajustes.tema || (oscuro ? "noche" : "dia");
  }
  aplicarTema();
  window.addEventListener("hashchange", navegar);
  let ancho = innerWidth;
  window.addEventListener("resize", () => { if (innerWidth !== ancho) { ancho = innerWidth; if (pantalla === "hoy") pintar(); } });
  // Si la app se queda abierta y cambia el día, el plan se actualiza al volver
  let diaPintado = Plan.hoy();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Plan.hoy() !== diaPintado) { diaPintado = Plan.hoy(); if (!dialogo.open) pintar(); }
  });
  navegar();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
