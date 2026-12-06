// Referencias al formulario y al mensaje de resultado.
const formulario = document.querySelector("#formulario-pago");
const boton = document.querySelector("#pagar");
const mensaje = document.querySelector("#resultado");
const anio = document.querySelector("#anio");
let idSesion;
let ocupado = false;
let enviado = false;

//Guardao del carrito
let carritoPago = null;
  try {
    carritoPago = JSON.parse(sessionStorage.getItem("carritoPasarela") || "null");
  } catch {
    carritoPago = null;
  }
  if (!carritoPago || !Array.isArray(carritoPago.items) || carritoPago.items.length === 0 ||
      !Number.isInteger(carritoPago.totalCentavos)) {
    carritoPago = null;
}

// Admite el año actual y años futuros, sin opciones antiguas fijas.
anio.min = new Date().getFullYear();
anio.max = new Date().getFullYear() + 15;

async function configurar() {
  try {

  if (!carritoPago) {
    document.querySelector("#importe").textContent = "No hay artículos en el carrito.";
    mensaje.textContent = "Regresa al catálogo para elegir productos.";
    return;
  }

    const respuesta = await fetch("/configuracion");
    if (!respuesta.ok) throw new Error("No se pudo cargar la configuración.");
    const datos = await respuesta.json();
    OpenPay.setId(datos.id);
    OpenPay.setApiKey(datos.llavePublica);
    OpenPay.setSandboxMode(true);
    idSesion = OpenPay.deviceData.setup("formulario-pago", "campo-sesion");
    document.querySelector("#importe").textContent = "Total a pagar: $" + (carritoPago.totalCentavos / 100).toFixed(2)+ " MXN";
    boton.disabled = false;
  } catch {
    mensaje.textContent = "Revisa las credenciales y la carga de las bibliotecas.";
  }
}

formulario.addEventListener("submit", evento => {
  evento.preventDefault();
  if (ocupado || enviado || !formulario.reportValidity()) return;
  const mes = Number(document.querySelector("#mes").value);
  const fecha = new Date();
  if (Number(anio.value) === fecha.getFullYear() && mes < fecha.getMonth() + 1) {
    mensaje.textContent = "La tarjeta de prueba tiene una fecha vencida.";
    return;
  }
  ocupado = true;
  //descativa el boton de carga para evitar multiples cobros
  boton.disabled = true;
  mensaje.textContent = "Generando token…";
  // Validaciones de tarjeta (incluye cvv para amex)

    OpenPay.token.create({
    card_number: document.querySelector("#tarjeta").value.replace(/\s/g, ""),
    holder_name: document.querySelector("#titular").value.trim(),
    expiration_month: String(mes).padStart(2, "0"),
    expiration_year: anio.value.slice(-2),
    cvv2: document.querySelector("#cvv").value,
  }, tokenExitoso, tokenError);
});
function tokenError(respuesta) {
  let descripcion = "No se pudo generar el token.";
  if (respuesta.data && respuesta.data.description) {
    descripcion = respuesta.data.description;
  }

  if (/cvv|security code/i.test(descripcion)) {
    descripcion = "CVV inválido, intentalo de nuevo";
  }
  mensaje.textContent = descripcion;
  mensaje.className = "error";
  ocupado = false;
  boton.disabled = false;
}

//mensaje de exito en pago
async function tokenExitoso(respuesta) {
  enviado = true;
  mensaje.className = "";
  mensaje.textContent = "Token creado. Solicitando el cargo…";
  try {
    const respuestaServidor = await fetch("/procesar-pago", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: respuesta.data.id, device_session_id: idSesion,
        items: carritoPago.items, totalCentavos: carritoPago.totalCentavos,
        customer: { name: document.querySelector("#titular").value.trim(),
          email: document.querySelector("#email").value.trim() },
      }),
    });
    const datos = await respuestaServidor.json();
    if (!respuestaServidor.ok) {
      mensaje.className = "error";
      mensaje.textContent = datos.error + " Referencia: " + (datos.referencia || "sin referencia");
      return;
    }
    if (datos.estado === "completed") {
      mensaje.className = "exito";
      mensaje.textContent = "Pago de prueba completado. ID: " + datos.id;
    } else if (datos.estado === "failed") {
      mensaje.className = "error";
      mensaje.textContent = "Pago rechazado. ID: " + datos.id;
    } else {
      mensaje.textContent = "Cargo recibido con estado " + datos.estado + ". Revisa el dashboard. ID: " + datos.id;
    }
  } catch {
    mensaje.className = "error";
    mensaje.textContent = "Resultado sin confirmar. Revisa el dashboard antes de repetir.";
  } finally {
    ocupado = false;
    // Una vez enviado el cargo, revisa el resultado antes de otra prueba.
    boton.disabled = true;
    document.querySelector("#cvv").value = "";
    document.querySelector("#tarjeta").value = "";
  }
}

configurar();

