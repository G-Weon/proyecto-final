const formulario = document.querySelector("#alta-producto");
const nombre = document.querySelector("#nombre");
const precio = document.querySelector("#precio");
const guardar = document.querySelector("#guardar");
const mensaje = document.querySelector("#mensaje");
formulario.addEventListener("submit", async (evento) => {
// Evita la navegación del formulario y los envíos simultáneos desde esta vista.
evento.preventDefault();
if (guardar.disabled) return;
    const producto = {
        nombre: nombre.value.trim(),
        precio: precio.valueAsNumber,
};

if (!producto.nombre || !Number.isFinite(producto.precio) || producto.precio < 0) {
    mensaje.textContent = "Escribe un nombre y un precio válido.";
    return;
    }

guardar.disabled = true;
mensaje.textContent = "Guardando…";

try {
    const respuesta = await fetch("/api/productos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(producto),
    });
const datos = await respuesta.json();
if (!respuesta.ok) {
    mensaje.textContent = datos.error || "No se pudo agregar el producto.";
    return;
}

mensaje.textContent = `Producto agregado. ID ${datos.id} · ${datos.nombre} · $${datos.precio} MXN`;
formulario.reset();
nombre.focus();
} catch {
mensaje.textContent = "No se pudo confirmar el guardado. Revisa el catálogo antes de volver a enviar.";
} finally {
guardar.disabled = false;
}
});