//Almacenamiento de recibo por 24 hr (en milisegundos)
const TIEMPO_RECIBO_MS = 24 * 60 * 60 * 1000;
// identifica el recibo por el id al capatr /start
const recibos = new Map();
//Espera de user
let usuarioBot = null;

//convierte a $ ... mxn
function formatearPesos(centavos) {
    return "$" + (centavos / 100).toFixed(2) + " MXN";
}

// Convierte el carrito a datos nombre, cantidad y subtotal, usando los precios del servidor (validacion)
function construirItem(items, productos) {
    return items.map(item => {
        const producto = productos.find(p => p.id === item.id);
        return {
            nombre: producto.nombre,
            cantidad: item.cantidad,
            subtotalCentavos: Math.round(producto.precio * 100) * item.cantidad,
        };
    });
}
function construirRecibo({ referencia, transaccion, fecha, cliente, datosProducto, totalCentavos, estado }) {
                    //jala los datos de servidor
    const renglones = datosProducto.map(l => l.cantidad + " x " + l.nombre + "  " + formatearPesos(l.subtotalCentavos));
    return [
        "RECIBO DE PAGO",
        "--------------------",
        "Fecha: " + fecha,
        "Referencia: " + referencia,
        "Transacción Openpay: " + transaccion,
        "Cliente: " + cliente.name,
        "Correo: " + cliente.email,
        "",
        ...renglones,
        "--------------------",
        "TOTAL: " + formatearPesos(totalCentavos),
        "Estado: " + estado,
        //une con salto de linea
    ].join("\n");
}
//borra los recibos que ya pasaron de 24 hrs (se verifica en cada creacion y proceso)
function limpiarRecibosVencidos() {
    const horaActual = Date.now();
    for (const [referencia, recibo] of recibos) {
        //compara para eliminar 
        if (recibo.vence < horaActual) recibos.delete(referencia);
    }
}

function guardarRecibo(referencia, texto) {
    //antes de guardar verifica si se tiene que eliminar recibos previos
    limpiarRecibosVencidos();
    //se crea la condicion de vencimiento del recibo
                                //vence :Date.now es el tiempo actual
    recibos.set(referencia, { texto, vence: Date.now() + TIEMPO_RECIBO_MS });
}

function obtenerRecibo(referencia) {
    limpiarRecibosVencidos();
    const recibo = recibos.get(referencia);
    //regresa el recibo por la referencia
    if (recibo) {
    return recibo.texto;
} else {
    return null;
    }
}

// Llama a un método de la API de Telegram.
async function llamarTelegram(metodo, cuerpo) {
    //OBLIGATORIO LLAMAR AL TOKER
    //IMPORTANTE!!!
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new Error("Falta TELEGRAM_BOT_TOKEN.");

    const respuesta = await fetch("https://api.telegram.org/bot" + token + "/" + metodo, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
        //tiempo de espera para que responda Telegram
        signal: AbortSignal.timeout(15000),
    });
    if (!respuesta.ok) {
        const detalle = await respuesta.text();
        throw new Error("Telegram " + metodo + " respondió " + respuesta.status + ": " + detalle);
    }
    return respuesta.json();
}
//funcion para enviar el mensaje por el id 
async function enviarMensajeTelegram(chatId, texto) {
    return llamarTelegram("sendMessage", { chat_id: chatId, text: texto });
}

// Obtiene el nombre de usuario del bot una sola vez.
async function obtenerUsuarioBot() {
    if (!usuarioBot) {
        const datos = await llamarTelegram("getMe", {});
        usuarioBot = datos.result.username;
    }
    return usuarioBot;
}

// Enlace que abre el bot con la referencia. Al presionar Iniciar, Telegram envía "/start <referencia>".
async function enlaceRecibo(referencia) {
    return "https://t.me/" + (await obtenerUsuarioBot()) + "?start=" + referencia;
}

// Guarda el recibo para el cliente y lo envía a tu chat.
async function enviarReciboTelegram(datos) {
    const texto = construirRecibo(datos);
    guardarRecibo(datos.referencia, texto);

    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!chatId) {
        console.warn("Recibo no enviado a tu chat: falta TELEGRAM_CHAT_ID.");
        return false;
    }
    await enviarMensajeTelegram(chatId, texto);
    return true;
}

// Procesa un mensaje que llega al bot desde el webhook.
async function responderActualizacion(actualizacion) {
    const mensaje = actualizacion && actualizacion.message;
    if (!mensaje || typeof mensaje.text !== "string") return;

    const chatId = mensaje.chat.id;
    const texto = mensaje.text.trim();

    if (texto === "/start") {
        return enviarMensajeTelegram(chatId,
            "Para recibir tu recibo, usa el botón Recibir recibo en Telegram.");
    }

    const coincidencia = /^\/start\s+([0-9a-f-]{36})$/i.exec(texto);
    if (!coincidencia) return;
//validador de recibos por referencia
    const recibo = obtenerRecibo(coincidencia[1]);
    if (!recibo) {
        return enviarMensajeTelegram(chatId,
            "No encontramos un recibo con esa referencia. Puede haber vencido (24 h).");
    }
    return enviarMensajeTelegram(chatId, recibo);
}
// Guarda el recibo sin enviarlo
function prepararRecibo(datos) {
    guardarRecibo(datos.referencia, construirRecibo(datos));

// Envia a tu chat el recibo guardado con esa referencia (lo manda el boton de la página)
async function enviarReciboAlDueno(referencia) {
    const texto = obtenerRecibo(referencia);
    if (!texto) throw new Error("No hay recibo guardado para esa referencia.");
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!chatId) throw new Error("Falta TELEGRAM_CHAT_ID.");
    await enviarMensajeTelegram(chatId, texto);
    return true;
}
}
// Guarda el recibo sin enviarlo. El dueño decide después si lo manda a su chat.
function prepararRecibo(datos) {
    guardarRecibo(datos.referencia, construirRecibo(datos));
}

// Envía a tu chat el recibo guardado con esa referencia (lo dispara el botón de la página).
async function enviarReciboAlDueno(referencia) {
    const texto = obtenerRecibo(referencia);
    if (!texto) throw new Error("No hay recibo guardado para esa referencia.");
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!chatId) throw new Error("Falta TELEGRAM_CHAT_ID.");
    await enviarMensajeTelegram(chatId, texto);
    return true;
}
//exporta de servidor.js
module.exports = { construirItem, construirRecibo, enviarReciboTelegram, prepararRecibo, enviarReciboAlDueno, enlaceRecibo, responderActualizacion };