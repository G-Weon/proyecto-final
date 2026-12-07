// Importa la función para crear el servidor HTTP.
const { createServer } = require("node:http");

// Permite leer archivos de forma asíncrona.
const { readFile, writeFile } = require("node:fs/promises");

// Permite construir rutas de archivos compatibles
// modificacion
const { join, extname, normalize, sep } = require("node:path");
//para pasarela
const { randomUUID } = require("node:crypto");
//Permite la accion de telegram
const { construirItem, prepararRecibo, enviarReciboAlDueno, enlaceRecibo, responderActualizacion } = require("./recibo");
const { env } = require("node:process");
// Envio automatico prueba
//const { construirItem, enviarReciboTelegram, enviarReciboAlDueno, enlaceRecibo, responderActualizacion } = require("./recibo"); 

// Dirección local y puerto donde escuchará el servidor.
const host = "0.0.0.0";
const puerto = process.env.PORT || 3000;
const origen = `http://${host}:${puerto}`;
//////////////////////////////////////////////
        //Pasarela
try {
    //para el .env
    process.loadEnvFile(join(__dirname, "../../../.env"));
} catch {
}
const OPENPAY_ID = process.env.OPENPAY_ID;
const OPENPAY_PUBLIC_KEY = process.env.OPENPAY_PUBLIC_KEY;
const OPENPAY_PRIVATE_KEY = process.env.OPENPAY_PRIVATE_KEY;
// Evita enviar dos veces el mismo token
const tokensUsados = new Set();

function pasarelaConfigurada() {
    return Boolean(OPENPAY_ID && OPENPAY_PUBLIC_KEY && OPENPAY_PRIVATE_KEY);
}
//////////////////////////////////////////////
const archivoProductos = join(__dirname, "../../../productos.json");

//Calculo de total de carrito
function calcularTotalCarrito(items) {
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
        return null;
    }
    let centavos = 0;
    for (const item of items) {
        const producto = productos.find(p => p.id === item?.id);
        const cantidadValida = Number.isInteger(item?.cantidad) && item.cantidad >= 1 && item.cantidad <= 99;
        if (!producto || !cantidadValida) {
            return null;
        }
        centavos += Math.round(producto.precio * 100) * item.cantidad;
    }
    return centavos;
}
// Arreglo temporal donde se almacenan los productos.
const productos = [
    { id: 1, nombre: "Ultrasonido", precio: 500 },
    { id: 2, nombre: "Rayos X", precio: 300 },
    { id: 3, nombre: "Electrocardiograma", precio: 900 },
    { id: 4, nombre: "Estudios de laboratorio", precio: 250 },
    { id: 5, nombre: "Papanicolao", precio: 400 },
    { id: 6, nombre: "Densitometría", precio: 870 },
    { id: 7, nombre: "Colonoscopia", precio: 799 },
    { id: 8, nombre: "Espirometría", precio: 490 },
    { id: 9, nombre: "Endoscopia/Colonoscopia", precio: 900 },
    { id: 10, nombre: "PCR/Influenza", precio: 900 },
];

// Relaciona las rutas
const archivos = {
    "/catalogo": ["catalogo.html", "text/html"],
    "/administracion": ["administracion.html", "text/html"],
    "/pasarela": ["pasarela.html", "text/html"],

    "/inicio.js": ["inicio.js", "text/javascript"],
    "/catalogo.js": ["catalogo.js", "text/javascript"],
    "/administracion.js": ["administracion.js", "text/javascript"],
    "/scriptP.js": ["scriptP.js", "text/javascript"],

    "/estilos.css": ["estilos.css", "text/css"],
};

/////////////////////////////////////////////////////////////////////////////////////////

            //leer y guardar los productos desde el JSON
    /////////////////////////////////////////////////////////////
    //await pausa la ejecucion hasta que la promesa se resuelva//
    /////////////////////////////////////////////////////////////
//carga productos 
async function cargarProductos() {
    let contenido;
    try{
        //se lee el archivo y se convierte a JSON
        contenido = await readFile(archivoProductos, "utf8");

    }catch (error){
        if(error.code === "ENOENT"){
            await guardarProductos;
            return;
        }
        throw error;
    }
        const guardado = JSON.parse(contenido);
        //splice actualiza modificando
        productos.splice(
            //inicia desde 0, lee los productos y actualiza en productos nuevos
            0, productos.length, ...guardado
        );
}

async function guardarProductos() {
    await writeFile(
        archivoProductos, JSON.stringify(productos, null, 4), "utf8"
    );
}
//////////////////////////////////////////////////////////////////////////////////////////

// Envía una respuesta HTTP en formato JSON.
function enviarJSON(respuesta, estado, datos) {
    respuesta.writeHead(estado, {
        "Content-Type": "application/json; charset=utf-8"
    });

    respuesta.end(JSON.stringify(datos));
}

// Lee un archivo de la carpeta public y lo entrega al navegador.
async function servirArchivo(respuesta, archivo, tipo) {

    // Obtiene el contenido del archivo solicitado.
    const contenido = await readFile(
        join(__dirname, "../public", archivo)
    );

    // Indica el tipo de contenido que recibirá el navegador.
    respuesta.writeHead(200, {
        "Content-Type": tipo + "; charset=utf-8"
    });

    // Envía el contenido del archivo.
    respuesta.end(contenido);
}

// Lee el cuerpo de una peticion y comprueba que contenga JSON valido
async function leerJSON(peticion) {

    // Comprueba que el cliente esté enviando JSON
        const tipo = (peticion.headers["content-type"] || "")
            .split(";")[0].trim().toLowerCase();

    if (tipo !== "application/json") {
        const error = new Error("Envía los datos como application/json.");
        error.estado = 415;
        throw error;
    }

    // Almacena los fragmentos recibidos.
    const fragmentos = [];
    let bytes = 0;

    // Lee los datos enviados por el cliente.
    for await (const fragmento of peticion) {
        bytes += fragmento.length;

        // Limita el tamaño de la petición a 16 KB.
        if (bytes > 16384) {
            const error = new Error("El cuerpo de la petición es demasiado grande.");
            error.estado = 413;
            throw error;
        }

        fragmentos.push(fragmento);
    }

    // Convierte el contenido recibido a un objeto JavaScript.
    try {
        return JSON.parse(Buffer.concat(fragmentos).toString("utf8"));
    } catch {
        const error = new Error("El cuerpo debe contener JSON válido.");
        error.estado = 400;
        throw error;
    }
}

// Valida los datos de un producto.
function validarProducto(datos, parcial = false) {

    // Comprueba que los datos sean un objeto.
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
        return "Envía un objeto JSON válido.";
    }

    const campos = Object.keys(datos);
    const permitidos = ["nombre", "precio"];

    // Rechaza propiedades diferentes de nombre y precio.
    if (campos.some(campo => !permitidos.includes(campo))) {
        return "Solo se permiten los campos nombre y precio.";
    }

    // PATCH necesita al menos un campo para modificar.
    if (parcial && campos.length === 0) {
        return "Envía al menos un campo para modificar.";
    }

    // PUT necesita recibir todos los campos editables.
    if (!parcial &&
        (!Object.hasOwn(datos, "nombre") ||
         !Object.hasOwn(datos, "precio"))) {
        return "Para reemplazar un producto debes enviar nombre y precio.";
    }

    // Comprueba que el nombre sea texto y tenga entre 1 y 100 caracteres.
    if (Object.hasOwn(datos, "nombre") &&
        (typeof datos.nombre !== "string" ||
         !datos.nombre.trim() ||
         datos.nombre.trim().length > 100)) {
        return "El nombre debe contener de 1 a 100 caracteres.";
    }

    // Comprueba que el precio sea un número mayor o igual a cero.
    if (Object.hasOwn(datos, "precio") &&
        (typeof datos.precio !== "number" ||
         !Number.isFinite(datos.precio) ||
         datos.precio < 0)) {
        return "El precio debe ser un número mayor o igual a cero.";
    }

    return null;
}

// Con esto apuntamos a la raiz del proyecto para el json y env
const raiz = join(__dirname, "../..");

// Tipos de archivo para el llamado
const tiposMIME = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".json": "application/json",
};

// Entrega cualquier archivo dentro de public
async function servirEstatico(respuesta, pathname) {
    let relativa;
    try {
        relativa = decodeURIComponent(pathname);
    } catch {
        return enviarJSON(respuesta, 400, { error: "Ruta mal formada" });
    }

    // Convierte "/" en "/index.html" y "/carpeta/" en "/carpeta/index.html"
    if (relativa.endsWith("/")) relativa += "index.html";

    // Une la ruta con la carpeta raíz y evita salir de ella con "../"
    const ruta = normalize(join(raiz, relativa));
    if (!ruta.startsWith(raiz + sep)) {
        return enviarJSON(respuesta, 403, { error: "Acceso no permitido" });
    }

    const tipo = tiposMIME[extname(ruta).toLowerCase()] || "application/octet-stream";
    const tipoCabecera = tipo.startsWith("text/") ? tipo + "; charset=utf-8" : tipo;

    try {
        const contenido = await readFile(ruta);
        respuesta.writeHead(200, { "Content-Type": tipoCabecera });
        respuesta.end(contenido);
    } catch {
        enviarJSON(respuesta, 404, { error: "Ruta no encontrada" });
    }
}

// Crea el servidor y define cómo responder a cada petición HTTP
const servidor = createServer(async (peticion, respuesta) => {

    // Obtiene la ruta solicitada, sin incluir los parámetros de consulta.
    const { pathname } = new URL(peticion.url, origen);

    // POST AGREGA UN PRODUCTO NUEVO

    if (peticion.method === "POST" && pathname === "/api/productos") {
        try {
            // Lee los datos enviados por el cliente.
            const datos = await leerJSON(peticion);

            // Comprueba que los datos sean correctos.
            const errorValidacion = validarProducto(datos);

            if (errorValidacion) {
                return enviarJSON(respuesta, 400, {
                    error: errorValidacion
                });
            }

            // Genera un ID mayor al ID más alto existente.
            const nuevoProducto = {
                id: productos.length
                    ? Math.max(...productos.map(p => p.id)) + 1
                    : 1,

                nombre: datos.nombre.trim(),
                precio: datos.precio
            };

            // Agrega el producto al arreglo.
            productos.push(nuevoProducto);
            await guardarProductos();

            // Devuelve el producto creado.
            return enviarJSON(respuesta, 201, nuevoProducto);

        } catch (error) {
            return enviarJSON(respuesta, error.estado || 400, {
                error: error.message
            });
        }
    }

    // IDdentifica productos por id

    // Detecta rutas como /api/productos/2
    const coincidencia = pathname.match(/^\/api\/productos\/([0-9]+)$/);

    if (coincidencia) {

        // Convierte el ID recibido a número
        const id = Number(coincidencia[1]);

        // Busca la posición del producto dentro del arreglo.
        const indice = productos.findIndex(p => p.id === id);

        // Comprueba si el producto existe
        if (indice === -1) {
            return enviarJSON(respuesta, 404, {
                error: "Producto no encontrado"
            });
        }

        // PUT remplaza todos los prodcutos

        if (peticion.method === "PUT") {
            try {
                // Recibe los nuevos datos
                const datos = await leerJSON(peticion);

                // Valida que se envíen nombre y precio.
                const errorValidacion = validarProducto(datos);

                if (errorValidacion) {
                    return enviarJSON(respuesta, 400, {
                        error: errorValidacion
                    });
                }

                // Reemplaza el producto conservando su ID
                productos[indice] = {
                    id,
                    nombre: datos.nombre.trim(),
                    precio: datos.precio
                };
                await guardarProductos();
                // Devuelve el producto actualizado
                return enviarJSON(respuesta, 200, productos[indice]);

            } catch (error) {
                return enviarJSON(respuesta, error.estado || 400, {
                    error: error.message
                });
            }
        }

        // PATCH: Modifica parcialmente

        if (peticion.method === "PATCH") {
            try {
                // Recibe únicamente los campos que se desean modificar
                const datos = await leerJSON(peticion);

                // Valida los campos recibidos
                const errorValidacion = validarProducto(datos, true);

                if (errorValidacion) {
                    return enviarJSON(respuesta, 400, {
                        error: errorValidacion
                    });
                }

                // Si se envio nombre, actualiza solamente el nombre
                if (Object.hasOwn(datos, "nombre")) {
                    productos[indice].nombre = datos.nombre.trim();
                }

                // Si se envio precio, actualiza solamente el precio
                if (Object.hasOwn(datos, "precio")) {
                    productos[indice].precio = datos.precio;
                }
                await guardarProductos();

                // Devuelve el producto actualizado.
                return enviarJSON(respuesta, 200, productos[indice]);

            } catch (error) {
                return enviarJSON(respuesta, error.estado || 400, {
                    error: error.message
                });
            }
        }

        // DELETE elimina un producto

        if (peticion.method === "DELETE") {

            // Elimina el producto utilizando su posición en el arreglo.
            const [productoEliminado] = productos.splice(indice, 1);
                await guardarProductos();
            // Devuelve una confirmación.
            return enviarJSON(respuesta, 200, {
                mensaje: "Producto eliminado correctamente.",
                producto: productoEliminado
            });
        }
        // GET Consulta por ID

        if (peticion.method === "GET") {
            return enviarJSON(respuesta, 200, productos[indice]);
        }

        // Indica los métodos permitidos para esta ruta.
        respuesta.setHeader("Allow", "GET, PUT, PATCH, DELETE");

        return enviarJSON(respuesta, 405, {
            error: "Método no permitido para esta ruta."
        });
    }

    // GET: Consulta todos los productos

    if (pathname === "/api/productos" && peticion.method === "GET") {
        return enviarJSON(respuesta, 200, productos);
    }

    // Si se utiliza un método no permitido en la ruta general.
    if (pathname === "/api/productos") {
        respuesta.setHeader("Allow", "GET, POST");

        return enviarJSON(respuesta, 405, {
            error: "Método no permitido para esta ruta."
        });
    }
    // Solo se entrega la llave pública; la privada nunca sale del servidor.
    if (peticion.method === "GET" && pathname === "/configuracion") {
        if (!pasarelaConfigurada()) {
            return enviarJSON(respuesta, 503, {
                error: "La pasarela no está configurada en el servidor."
            });
        }

        return enviarJSON(respuesta, 200, {
            id: OPENPAY_ID,
            llavePublica: OPENPAY_PUBLIC_KEY,
            sandbox: true
        });
    }
//Proceso de pago con token y envio de recibo
     if (peticion.method === "POST" && pathname === "/procesar-pago")/////////
      {
        if (!pasarelaConfigurada()) {
            return enviarJSON(respuesta, 503, {
                error: "La pasarela no está configurada en el servidor."
            });
        }

        let datos;
        try {
            datos = await leerJSON(peticion);
        } catch (error) {
            return enviarJSON(respuesta, error.estado || 400, {
                error: error.message
            });
        }

        const { token, device_session_id, customer, items, totalCentavos} = datos || {};
        if (typeof token !== "string" || !token || token.length > 100 ||
            typeof device_session_id !== "string" || !device_session_id ||
            !customer || typeof customer.name !== "string" || !customer.name.trim() ||
            typeof customer.email !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
            return enviarJSON(respuesta, 400, {
                error: "Ingresa los datos de tu tarjeta"
            });
        }
        //validacion de precio en carrito
            const centavos = calcularTotalCarrito(items);
            if (centavos === null) {
                return enviarJSON(respuesta, 400, {
                    error: "El carrito no es válido. Vuelve al catálogo."
                });
            }
            if (centavos !== totalCentavos) {
                return enviarJSON(respuesta, 409, {
                    error: "Los precios o el carrito cambiaron. Vuelve al catálogo para revisar el total."
                });
            }
            const monto = centavos / 100;
        if (tokensUsados.has(token)) {
            return enviarJSON(respuesta, 409, {
                error: "Token ya enviado. Revisa el dashboard antes de reintentar."
            });
        }
        tokensUsados.add(token);

        // Identifica este intento en el dashboard de Openpay.
        const referencia = randomUUID();

        try {
            const cargo = await fetch(
                `https://sandbox-api.openpay.mx/v1/${OPENPAY_ID}/charges`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": "Basic " +
                            Buffer.from(OPENPAY_PRIVATE_KEY + ":").toString("base64"),
                        "X-Forwarded-For": peticion.socket.remoteAddress
                    },
                    body: JSON.stringify({
                        source_id: token,
                        method: "card",
                        amount: monto,
                        currency: "MXN",
                        description: "Pago estudios",
                        order_id: referencia,
                        device_session_id,
                        customer: {
                            name: customer.name.trim(),
                            email: customer.email.trim()
                        }
                    }),
                    signal: AbortSignal.timeout(30000)
                }
            );

            const resultado = await cargo.json();
            if (!cargo.ok) {
                 const mensajes = {
                    3001: "La tarjeta fue declinada por el banco.",
                    3002: "La tarjeta ha expirado.",
                    3003: "La tarjeta no tiene fondos suficientes.",
                    3004: "La tarjeta fue reportada como robada.",
                    3005: "La tarjeta fue rechazada por el sistema antifraude.",
                };
                console.error("Openpay rechazó el cargo:", resultado.error_code, resultado.description);
                return enviarJSON(respuesta ,400,{    
                error: mensajes[resultado.error_code] || "El banco rechazó el cargo. Intenta con otra tarjeta.",
                    codigo: resultado.error_code,
                    referencia
                });
            }
    //Para recibo 
            // Enlace para que el cliente reciba su recibo en Telegram.
            /*            
                    envio automatico prueba
            if (resultado.status === "completed") {
                try {
                    enviarReciboTelegram({
                        referencia,
                        transaccion: resultado.id,
                        fecha: new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" }),
                        cliente: { name: customer.name.trim(), email: customer.email.trim() },
                        datosProducto: construirItem(items, productos),
                        totalCentavos: centavos,
                        estado: "Aprobado",
                    }).catch(error => console.error("No se pudo enviar el recibo:", error.message));
                } catch (error) {
                    console.error("No se pudo preparar el recibo:", error.message);
                }
            } */
            if (resultado.status === "completed") {
                try {
                    prepararRecibo({
                        referencia,
                        transaccion: resultado.id,
                        fecha: new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" }),
                        cliente: { name: customer.name.trim(), email: customer.email.trim() },
                        datosProducto: construirItem(items, productos),
                        totalCentavos: centavos,
                        estado: "Aprobado",
                    });
                } catch (error) {
                    console.error("No se pudo preparar el recibo:", error.message);
                }
            }

            // Enlace para que el cliente reciba su recibo en Telegram.
            let enlaceTelegram = null;
            if (resultado.status === "completed") {
                try {
                    enlaceTelegram = await enlaceRecibo(referencia);
                } catch (error) {
                    console.error("No se pudo crear el enlace de Telegram:", error.message);
                }
            }

            // Solo se devuelven los datos necesarios para mostrar el resultado e imprimir el comprobante
            return enviarJSON(respuesta, 200, {
                id: resultado.id,
                estado: resultado.status,
                monto: resultado.amount,
                enlaceTelegram,
                referencia
            });
        } catch (error) {
            // Si la conexión se corta, el cargo pudo crearse igual.
            console.error("Error al confirmar el cargo:", error.message);
            return enviarJSON(respuesta, 502, {
                error: "Resultado sin confirmar. Revisa el dashboard antes de reintentar.",
                referencia
            });
        }
    }
    if (peticion.method === "POST" && pathname === "/enviar-recibo-dueno") {
        let datos;
        try {
            datos = await leerJSON(peticion);
        } catch (error) {
            return enviarJSON(respuesta, error.estado || 400, { error: error.message });
        }
        const referencia = datos && datos.referencia;
        if (typeof referencia !== "string" || !/^[0-9a-f-]{36}$/i.test(referencia)) {
            return enviarJSON(respuesta, 400, { error: "Referencia inválida." });
        }
        try {
            await enviarReciboAlDueno(referencia);
            return enviarJSON(respuesta, 200, { ok: true });
        } catch (error) {
            console.error("No se pudo enviar el recibo:", error.message);
            if (error.message.startsWith("No hay recibo")) {
                return enviarJSON(respuesta, 404, { error: "El recibo ya no está disponible (venció o no existe)." });
            }
            return enviarJSON(respuesta, 502, { error: "No se pudo enviar el recibo a Telegram." });
        }
    }
    if (peticion.method === "POST" && pathname === "/telegram-webhook") {
        // Telegram envía el secreto configurado con setWebhook. Sin él no se atiende la petición.
        const secretoEsperado = process.env.TELEGRAM_WEBHOOK_SECRET || "";
        const secretoRecibido = peticion.headers["x-telegram-bot-api-secret-token"] || "";
        if (!secretoEsperado || secretoRecibido !== secretoEsperado) {
            return enviarJSON(respuesta, 401, { error: "No autorizado." });
        }

        let actualizacion;
        try {
            actualizacion = await leerJSON(peticion);
        } catch (error) {
            return enviarJSON(respuesta, error.estado || 400, { error: error.message });
        }

        // Responde de inmediato para que Telegram no reintente; el mensaje se procesa después.
        enviarJSON(respuesta, 200, { ok: true });
        Promise.resolve().then(() => responderActualizacion(actualizacion)).catch(error =>
            console.error("Error en el bot de Telegram:", error.message)
        );
        return;
    }
        // Comprueba si la ruta solicitada existe en el objeto archivos
    if (peticion.method === "GET" && Object.hasOwn(archivos, pathname)) {

        // Obtiene el nombre y tipo del archivo.
        const [archivo, tipo] = archivos[pathname];

        try {
            // Entrega el archivo solicitado al navegador.
            return await servirArchivo(respuesta, archivo, tipo);

        } catch (error) {
            console.error(error.message);

            return enviarJSON(respuesta, 500, {
                error: "No se pudo abrir el archivo"
            });
        }
    }

    if (peticion.method === "GET") {
        return servirEstatico(respuesta, pathname);
    }

    enviarJSON(respuesta, 404, {
        error: "Ruta no encontrada"
    });
});
//carga los productos de json
async function iniciar() {
    await cargarProductos();

    servidor.listen(puerto, host, () => {
        console.log();
    });
}

iniciar().catch((error) => {
    console.error("No se pudo iniciar el servidor:", error);
    process.exit(1);
});