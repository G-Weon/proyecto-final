const formulario = document.querySelector("#alta-producto");
const nombre = document.querySelector("#nombre");
const precio = document.querySelector("#precio");
const guardar = document.querySelector("#guardar");
const mensaje = document.querySelector("#mensaje");

const archivos = {
    "/catalogo": ["catalogo.html", "text/html"],
    "/catalogo": ["catalogo.js", "text/javascript"],
};

// Admin
const listaProductos = document.querySelector("#gestion-productos .lista-productos");
const cancelarEdicion = document.querySelector("#cancelar-edicion");

// null para asignar un producto nuevo
let productoEditando = null;

// El GET
async function cargarProductos() {
    listaProductos.textContent = "Cargando productos...";
    try {
        const respuesta = await fetch("/api/productos");
        if (!respuesta.ok) {
            throw new Error("Error al consultar el catálogo");
        }

        const productos = await respuesta.json();
        listaProductos.innerHTML = "";

        if (productos.length === 0) {
            listaProductos.textContent = "No hay registros";
            return;
        }

        // Tabla de productos
        const tabla = document.createElement("table");
        const encabezado = document.createElement("tr");

        ["ID", "Nombre", "Precio", "Edicion", "Eliminacion"].forEach((texto) => {
            const th = document.createElement("th");
            th.textContent = texto;
            encabezado.appendChild(th);
        });

        tabla.appendChild(encabezado);

        productos.forEach((producto) => {
            const fila = document.createElement("tr");

            const celdaID = document.createElement("td");
            celdaID.textContent = producto.id;

            const celdaNombre = document.createElement("td");
            celdaNombre.textContent = producto.nombre;

            const celdaPrecio = document.createElement("td");
            celdaPrecio.textContent = `$${producto.precio} MXN`;

            const celdaEliminacion = document.createElement("td");
            const botonEliminar = document.createElement("button");
            botonEliminar.type = "button";
            botonEliminar.textContent = "Eliminar";

            botonEliminar.addEventListener("click", () => {
                eliminarProducto(producto);
             });
            const celdaAcciones = document.createElement("td");
            const botonModificar = document.createElement("button");
            botonModificar.type = "button";
            botonModificar.textContent = "Modificar";

            botonModificar.addEventListener("click", () => {
                editarProducto(producto);
            });

            celdaAcciones.appendChild(botonModificar);

            fila.append(
                celdaID,
                celdaNombre,
                celdaPrecio,
                celdaAcciones,
                celdaEliminacion,
            );

            tabla.appendChild(fila);
            celdaEliminacion.appendChild(botonEliminar);
        });

        listaProductos.appendChild(tabla);
    } catch (error) {
        listaProductos.textContent = error.message;
    }
}
///////////////////////////////////////////

// MODIFICACION DE PRODUCTROS
function editarProducto(producto) {
    // Guardamos el ID para saber qué producto modificar.
    productoEditando = producto.id;

    // Colocamos los datos actuales en el formulario.
    nombre.value = producto.nombre;
    precio.value = producto.precio;

    // Cambiamos el texto del botón.
    guardar.textContent = "Guardar modificación";

    mensaje.textContent = `Modificando el producto ${producto.id}. Si deseas cancelar oprime el boton "Cancelar edicion"`;

    // Mostramos el botón para cancelar.
    cancelarEdicion.hidden = false;

    nombre.focus();
}

// CANCELAR MODIFICACIÓN
cancelarEdicion.addEventListener("click", () => {
    productoEditando = null;

    formulario.reset();

    guardar.textContent = "Agregar producto";

    cancelarEdicion.hidden = true;

    mensaje.textContent = "Modificación cancelada.";
});

// AGREGAR O MODIFICAR PRODUCTOS
formulario.addEventListener("submit", async (evento) => {
    // Evita la navegación del formulario.
    evento.preventDefault();

    // Evita envíos simultáneos.
    if (guardar.disabled) return;

    const producto = {
        nombre: nombre.value.trim(),
        precio: precio.valueAsNumber,
    };

    // Validación de los datos.
    if (
        !producto.nombre ||
        !Number.isFinite(producto.precio) ||
        producto.precio < 0
    ) {
        mensaje.textContent = "Escribe un nombre y un precio válido.";
        return;
    }

    guardar.disabled = true;
    mensaje.textContent = "Guardando...";

    try {
        // Si hay un ID, modificamos. Si no, agregamos.
        const modificando = productoEditando !== null;

        const respuesta = await fetch(
            modificando
                ? `/api/productos/${productoEditando}`
                : "/api/productos",
            {
                method: modificando ? "PUT" : "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(producto)
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            mensaje.textContent = datos.error || "No se pudo guardar el producto.";
            return;
        }

        if (modificando) {
            mensaje.textContent = `Producto ${datos.id} modificado correctamente.`;
        } else {
            mensaje.textContent =
                `Producto agregado. ID ${datos.id} · ${datos.nombre} · $${datos.precio} MXN`;
        }

        // Restablecemos el formulario.
        formulario.reset();

        productoEditando = null;

        guardar.textContent = "Agregar producto";

        cancelarEdicion.hidden = true;

        nombre.focus();

        // Actualizamos la tabla después de guardar.
        await cargarProductos();
    } catch {
        mensaje.textContent =
            "No se pudo confirmar el guardado. Revisa el catálogo antes de volver a enviar.";
    } finally {
        guardar.disabled = false;
    }
});
//ELIMINAR KK
////////////////////////////////////////////////////////////
//Se crea la estructura para no mover el html para el modal
    // Crea el modal
function crearModalEliminar() {
    //dialog por que tiene que recibir etiqueta html para ejecutarse
    const modal = document.createElement("dialog");
    modal.className = "modal-eliminar";

    const titulo = document.createElement("h2");
    titulo.textContent = "Eliminar producto";

    const texto = document.createElement("p");

    const acciones = document.createElement("div");

    const cancelar = document.createElement("button");
    cancelar.type = "button";
    cancelar.textContent = "Cancelar";
    cancelar.className = "modal-button"

    const confirmar = document.createElement("button");
    confirmar.type = "button";
    confirmar.textContent = "Eliminar";

    acciones.append(cancelar, confirmar);
    modal.append(titulo, texto, acciones);
    document.body.appendChild(modal);

    return { modal, texto, cancelar, confirmar };
}
////////////////////////////////////////////////////////////
const {
    modal: modalEliminar,
    texto: textoEliminar,
    cancelar: cancelarEliminarBot,
    confirmar: confirmarEliminar,
} = crearModalEliminar();

// Confirmacion
let productoAEliminar = null;

// Abre el modal con los datos del producto.
function eliminarProducto(producto) {
    productoAEliminar = producto;
    textoEliminar.textContent =
        `¿Eliminar "${producto.nombre}" (ID ${producto.id})? Esta acción no se puede deshacer.`;
    modalEliminar.showModal();
}
//reasigna a null para dejar vacio
cancelarEliminarBot.addEventListener("click", () => {
    productoAEliminar = null;
    modalEliminar.close();
});

confirmarEliminar.addEventListener("click", async () => {
    if (!productoAEliminar) return;

    const producto = productoAEliminar;
    confirmarEliminar.disabled = true;

    try {
        const respuesta = await fetch(`/api/productos/${producto.id}`, {
            method: "DELETE"
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            mensaje.textContent = datos.error || "No se pudo eliminar el producto.";
            return;
        }

        mensaje.textContent = `Producto ${producto.id} eliminado.`;

        // Limpia el formulario
        if (productoEditando === producto.id) {
            formulario.reset();
            productoEditando = null;
            guardar.textContent = "Agregar producto";
            cancelarEdicion.hidden = true;
        }

        await cargarProductos();
    } catch {
        mensaje.textContent = "No se pudo eliminar el producto. Revisa el catálogo.";
    } finally {
        confirmarEliminar.disabled = false;
        productoAEliminar = null;
        modalEliminar.close();
    }
});

// Consultamos los productos al abrir la página.
cargarProductos();