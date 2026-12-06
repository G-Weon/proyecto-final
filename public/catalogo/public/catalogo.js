const filas = document.querySelector("#filas");
const estado = document.querySelector("#estado");

                        //Carrito
// Referencias a la tabla del catálogo y a los elementos del modal.
const modalCarrito = document.querySelector("#modal-carrito");
const filasCarrito = document.querySelector("#filas-carrito");
const abrirCarrito = document.querySelector("#abrir-carrito");
const totalCarrito = document.querySelector("#total-carrito");
const estadoCarrito = document.querySelector("#estado-carrito");
const pagar = document.querySelector("#pagar");
const vaciarCarrito = document.querySelector("#vaciar-carrito");

// Relaciona las rutas
const archivos = {
    "/pasarela": ["pasarela.html", "text/html"],

    "/estilos.css": ["estilos.css", "text/css"],
};

                        // Carrito
// Cada artículo guarda el producto y su cantidad durante esta visita a la página.
const carrito = [];

// Consulta el catálogo con GET y crea una fila por producto.
async function cargarCatalogo() {
  try {
    // GET a /api/productos.
    const respuesta = await fetch("/api/productos");

    // Si el servidor responde con error, lanza una excepción.
    if (!respuesta.ok) {
      throw new Error("Error HTTP");
    }

    // Convierte el JSON en un arreglo de objetos.
    const productos = await respuesta.json();

    // Borra filas anteriores.
    filas.replaceChildren();

    for (const producto of productos) {
      // Crea una fila nueva al final de la tabla.
      const fila = filas.insertRow();

      // Se usa textContent (no innerHTML) para que el nombre se lea como texto.
      fila.insertCell().textContent = producto.id;
      fila.insertCell().textContent = producto.nombre;
      fila.insertCell().textContent = producto.precio.toFixed(2);

      // Botón "Agregar al carrito" para este producto.
      const boton = document.createElement("button");
      boton.type = "button";
      boton.textContent = "Agregar al carrito";
      boton.setAttribute("aria-label", "Agregar " + producto.nombre + " al carrito");

      // Al hacer clic agrega ESTE producto.
      boton.addEventListener("click", () => {
        agregarAlCarrito(producto);
      });

      // Coloca el botón en la columna Acción (cuarta celda).
      fila.insertCell().append(boton);
    }

    estado.textContent = productos.length === 0 ? "El catálogo está vacío." : "";
  } catch {
    estado.textContent = "No se pudo cargar el catálogo.";
  }
}

function agregarAlCarrito(producto) {
  // find() permite sumar unidades si el producto ya está en el carrito.
  const articulo = carrito.find(elemento => elemento.id === producto.id);
  if (articulo) {
    if (articulo.cantidad >= 99) {
      estado.textContent = "El máximo es de 99 unidades por producto.";
      return;
    }
    articulo.cantidad += 1;
  } else {
    carrito.push({
      id: producto.id,
      nombre: producto.nombre,
      precio: producto.precio,
      cantidad: 1,
    });
  }
  actualizarCarrito();
  estado.textContent = producto.nombre + " agregado al carrito.";
}
// Calcula en centavos para evitar errores de redondeo al sumar precios.
function calcularTotalCentavos() {
  let total = 0;
  for (const articulo of carrito) {
    total += Math.round(articulo.precio * 100) * articulo.cantidad;
  }
  return total;
}
function actualizarCarrito() {
  filasCarrito.replaceChildren();
  let unidades = 0;

  for (const articulo of carrito) {
    unidades += articulo.cantidad;
    const fila = filasCarrito.insertRow();
    fila.insertCell().textContent = articulo.nombre;
    fila.insertCell().textContent = articulo.precio.toFixed(2);

    const cantidad = document.createElement("input");
    cantidad.type = "number";
    cantidad.min = "1";
    cantidad.max = "99";
    cantidad.step = "1";
    cantidad.value = articulo.cantidad;
    cantidad.setAttribute("aria-label", "Cantidad de " + articulo.nombre);
    cantidad.addEventListener("change", () => {
      const valor = cantidad.valueAsNumber;
      if (!Number.isInteger(valor) || valor < 1 || valor > 99) {
        cantidad.setCustomValidity("Escribe un número entero de 1 a 99.");
        cantidad.reportValidity();
        cantidad.value = articulo.cantidad;
        cantidad.setCustomValidity("");
        return;
      }
      articulo.cantidad = valor;
      actualizarCarrito();
    });
    fila.insertCell().append(cantidad);
    const subtotal = Math.round(articulo.precio * 100) * articulo.cantidad;
    fila.insertCell().textContent = (subtotal / 100).toFixed(2);

    //boton de elimincion en carrito

                //boton quitar
    //crea el boton de eliminar 
    const quitar = document.createElement("button");
    //define el comportamiento del boton creado
    quitar.type = "button";
    //se asigna el texto
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", "Quitar " + articulo.nombre);
                // boton quitar

                //funcion de boton
    quitar.addEventListener("click", () => {
                    //busca dentro de carrito el id que coincida con el id del articulo (no entendi)
      const indice = carrito.findIndex(elemento => elemento.id === articulo.id);
      if (indice !== -1) {
        //si no lo encuentra entonces:
            //elimina un elemento
        carrito.splice(indice, 1);
      }
      actualizarCarrito();
    });
    //aplica la elimicacion de elementos
    fila.insertCell().append(quitar);
}
                //fin de funcion de boton

//modifica el texto del boton agregando o quitando productos (suma y resta)
  abrirCarrito.textContent = "Ver carrito (" + unidades + ")";
                                                            //.toFixed(2) muestra dos decimales
  totalCarrito.textContent = (calcularTotalCentavos() / 100).toFixed(2);
  pagar.disabled = carrito.length === 0;
  vaciarCarrito.disabled = carrito.length === 0;

    //analiza el carrito
  estadoCarrito.textContent = carrito.length === 0
  //si no hay productos  
  ? "El carrito está vacío."
  //si hay productos 
    : "Puedes cambiar las cantidades o quitar productos.";
}

// ==================================================
//                   BOTONES FIJOS
// ==================================================

// Abre el modal y lo redibuja con el estado actual.
abrirCarrito.addEventListener("click", () => {
  actualizarCarrito();
  modalCarrito.showModal();
});

// Cierra el modal para seguir comprando. El carrito se conserva.
document.querySelector("#cerrar-carrito").addEventListener("click", () => {
  modalCarrito.close();
});

// Vacía el arreglo.
vaciarCarrito.addEventListener("click", () => {
  carrito.length = 0;
  actualizarCarrito();
});

// Guarda el precio en el carrito
pagar.addEventListener("click", () => {
  if (carrito.length === 0) {
    return;
  }
  const datosPago = {
    items: carrito.map(articulo => ({ id: articulo.id, cantidad: articulo.cantidad })),
    totalCentavos: calcularTotalCentavos(),
  };
  sessionStorage.setItem("carritoPasarela", JSON.stringify(datosPago));
  window.location.href = "/pasarela";
});
cargarCatalogo();