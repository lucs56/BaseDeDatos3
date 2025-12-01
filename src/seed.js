
// Script para crear y poblar la base de datos de sistema de reservas de alojamientos

const { ObjectId } = require("mongodb");
const { getDb, closeConnection } = require("./db");

async function seed() {
  const db = await getDb();

  // Elimino colecciones si ya existen
  await db.collection("usuarios").drop().catch(() => {});
  await db.collection("alojamientos").drop().catch(() => {});
  await db.collection("reservas").drop().catch(() => {});
  await db.collection("pagos").drop().catch(() => {});

  const usuariosCol = db.collection("usuarios");
  const alojamientosCol = db.collection("alojamientos");
  const reservasCol = db.collection("reservas");
  const pagosCol = db.collection("pagos");

  // ===========================
  // 1) USUARIOS
  // ===========================
  const usuarios = [];

  for (let i = 1; i <= 15; i++) {
    usuarios.push({
      _id: new ObjectId(),
      nombre: `Usuario${i}`,
      apellido: `Apellido${i}`,
      email: `usuario${i}@correo.com`,
      telefono: `+54 9 261 000000${i}`,
      pais: "Argentina",
      ciudad: i % 2 === 0 ? "Mendoza" : "Buenos Aires",
      fecha_registro: new Date(2024, 0, 1 + i),
      es_anfitrion: i <= 5
    });
  }

  await usuariosCol.insertMany(usuarios);
  console.log(`✅ Insertados ${usuarios.length} usuarios`);

  // ===========================
  // 2) ALOJAMIENTOS
  // ===========================
  const tipos = ["casa", "departamento", "habitación privada"];
  const serviciosBase = ["wifi", "cocina", "calefacción", "estacionamiento"];

  const alojamientos = [];

  for (let i = 1; i <= 15; i++) {
    const anfitrion = usuarios[(i - 1) % 5]; // SOLO ahora usuarios EXISTE

    alojamientos.push({
      _id: new ObjectId(),
      anfitrion_id: anfitrion._id,
      titulo: `Alojamiento ${i} en ${i % 2 === 0 ? "Mendoza" : "Buenos Aires"}`,
      descripcion: `Descripción del alojamiento ${i}. Ideal para turistas.`,
      tipo: tipos[i % tipos.length],
      capacidad: 2 + (i % 4),
      precio_noche: 30000 + i * 2000,
      direccion: {
        calle: `Calle Falsa ${100 + i}`,
        ciudad: i % 2 === 0 ? "Mendoza" : "Buenos Aires",
        provincia: i % 2 === 0 ? "Mendoza" : "Buenos Aires",
        pais: "Argentina"
      },
      servicios: serviciosBase.slice(0, (i % serviciosBase.length) + 1),
      puntuacion_promedio: i % 3 === 0 ? 4.5 : null,
      activo: i !== 14,

      // FOTOS DEL ALOJAMIENTO
      fotos: [
        `/fotos/depto${i}-1.jpg`,
        `/fotos/depto${i}-2.jpg`
      ]
    });
  }

  await alojamientosCol.insertMany(alojamientos);
  console.log(`✅ Insertados ${alojamientos.length} alojamientos`);

  // ===========================
  // 3) RESERVAS
  // ===========================
  const estadosReserva = ["pendiente", "confirmada", "cancelada", "finalizada"];
  const reservas = [];

  for (let i = 0; i < 20; i++) {
    const usuario = usuarios[(i + 5) % usuarios.length];
    const alojamiento = alojamientos[i % alojamientos.length];

    const fechaInicio = new Date(2024, 10, 1 + i);
    const fechaFin = new Date(2024, 10, 2 + i);

    reservas.push({
      _id: new ObjectId(),
      codigo_reserva: "RES" + (1000 + i),
      usuario_id: usuario._id,
      alojamiento_id: alojamiento._id,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      estado: estadosReserva[i % estadosReserva.length],
      huespedes: 1 + (i % 4),
      monto_total: alojamiento.precio_noche * (1 + (i % 5)),
      metodo_pago: i % 2 === 0 ? "tarjeta" : "efectivo",
      fecha_creacion: new Date(2024, 9, 20 + (i % 10))
    });
  }

  await reservasCol.insertMany(reservas);
  console.log(`✅ Insertadas ${reservas.length} reservas`);

  // ===========================
  // 4) PAGOS
  // ===========================
  const pagos = [];

  for (let i = 0; i < reservas.length; i++) {
    const reserva = reservas[i];

    if (reserva.estado === "confirmada" || reserva.estado === "finalizada") {
      pagos.push({
        _id: new ObjectId(),
        reserva_id: reserva._id,
        fecha_pago: new Date(2024, 9, 25 + (i % 5)),
        monto: reserva.monto_total,
        metodo_pago: reserva.metodo_pago,
        estado_pago: "aprobado",
        transaccion_externa_id: "PAY-" + (5000 + i)
      });
    }
  }

  if (pagos.length > 0) {
    await pagosCol.insertMany(pagos);
  }

  console.log(`✅ Insertados ${pagos.length} pagos`);
  console.log("🎉 Seed terminado: base de datos creada y poblada.");

  await closeConnection();
}

// Ejecutar el seed
seed().catch((err) => {
  console.error("❌ Error en seed:", err);
});
