// ────────────────────────────────────────────────
// Estado
// ────────────────────────────────────────────────
let expresion = "";
let resultadoMostrado = false;
let historial = [];

// ────────────────────────────────────────────────
// Elementos DOM
// ────────────────────────────────────────────────
const pantalla       = document.getElementById("pantalla");
const historialLista = document.getElementById("historialLista");
const themeBtn       = document.getElementById("themeBtn");

// ────────────────────────────────────────────────
// Tema claro/oscuro
// ────────────────────────────────────────────────
function toggleTheme() {
  document.body.classList.toggle("light-mode");
  const isDark = document.body.classList.contains("light-mode");
  themeBtn.textContent = isDark ? "☀️" : "🌙";
  localStorage.setItem("temaCalculadora", isDark ? "dark" : "light");
}

function loadTheme() {
  const saved = localStorage.getItem("temaCalculadora");
  if (saved === "dark") {
    document.body.classList.add("light-mode");
    themeBtn.textContent = "☀️";
  }
}

themeBtn.addEventListener("click", toggleTheme);

// ────────────────────────────────────────────────
// Funciones core
// ────────────────────────────────────────────────
function actualizarPantalla() {
  pantalla.textContent = expresion === "" ? "0" : expresion;
}

function agregarAlHistorial(operacion, resultado) {
  historial.unshift(`${operacion} = ${resultado}`);
  if (historial.length > 5) historial.pop();
  
  historialLista.innerHTML = historial
    .map(item => `<li>${item}</li>`)
    .join("");
}

function agregarValor(valor) {
  if (resultadoMostrado && !["+", "-", "*", "/"].includes(valor)) {
    expresion = "";
    resultadoMostrado = false;
  }

  const ultimo = expresion.slice(-1);
  const esOperador = ["+", "-", "*", "/"].includes(valor);

  if (esOperador) {
    if (["+", "*", "/"].includes(ultimo)) {
      expresion = expresion.slice(0, -1) + valor;
    } else if (ultimo === "-" && valor !== "-") {
      expresion = expresion.slice(0, -1) + valor;
    } else {
      expresion += valor;
    }
  } else {
    // Evitar múltiples puntos en el mismo número
    if (valor === "." && expresion.split(/[\+\-\*\/]/).pop().includes(".")) {
      return;
    }
    expresion += valor;
  }

  resultadoMostrado = false;
  actualizarPantalla();
}

function calcular() {
  if (!expresion.trim()) return;

  const operacionOriginal = expresion;

  try {
    let expr = expresion
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-");

    const resultado = eval(expr);
    const resStr = Number.isInteger(resultado)
      ? resultado.toString()
      : parseFloat(resultado.toFixed(9)).toString().replace(/\.?0+$/, "");

    expresion = resStr;
    agregarAlHistorial(operacionOriginal, resStr);
  } catch (e) {
    expresion = "Error";
  }

  resultadoMostrado = true;
  actualizarPantalla();
}

function limpiar() {
  expresion = "";
  resultadoMostrado = false;
  actualizarPantalla();
}

function borrarUltimo() {
  if (resultadoMostrado) {
    limpiar();
    return;
  }
  if (expresion) {
    expresion = expresion.slice(0, -1);
    actualizarPantalla();
  }
}

// ────────────────────────────────────────────────
// Click en botones
// ────────────────────────────────────────────────
document.querySelector(".botones").addEventListener("click", e => {
  const btn = e.target.closest(".btn");
  if (!btn) return;

  const valor  = btn.dataset.valor;
  const accion = btn.dataset.accion;

  if (valor) agregarValor(valor);
  else if (accion) {
    if (accion === "limpiar")  limpiar();
    if (accion === "borrar")   borrarUltimo();
    if (accion === "calcular") calcular();
  }
});

// ────────────────────────────────────────────────
// Teclado físico
// ────────────────────────────────────────────────
document.addEventListener("keydown", e => {
  e.preventDefault(); // Evitar scroll con teclas de flecha, etc.

  if (e.key >= "0" && e.key <= "9")      agregarValor(e.key);
  else if (e.key === ".")                 agregarValor(".");
  else if (e.key === "+" || e.key === "-") agregarValor(e.key);
  else if (e.key === "*")                 agregarValor("×");
  else if (e.key === "/")                 agregarValor("÷");
  else if (e.key === "Enter" || e.key === "=") calcular();
  else if (e.key === "Backspace")         borrarUltimo();
  else if (e.key === "Escape" || e.key === "c" || e.key === "C") limpiar();
});

// ────────────────────────────────────────────────
// Inicio
// ────────────────────────────────────────────────
loadTheme();
actualizarPantalla();