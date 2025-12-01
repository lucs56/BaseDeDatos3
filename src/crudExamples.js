// src/crudExamples.js
// Ejemplos de operaciones CRUD para el sistema de reservas de alojamientos

const { ObjectId } = require("mongodb");
const { getDb, closeConnection } = require("./db");

async function runCrudExamples() {
  const db = await getDb();

  const usuariosCol = db.collection("usuarios");
  const alojamientosCol = db.collection("alojamientos");
  const reservasCol = db.collection("reservas");
  const pagosCol = db.collection("pagos");

  // ===========================
  // CREATE
  // ===========================

  console.log("\n=== CREATE ===");

  // Crear un nuevo usuario
  const nuevoUsuario = {
    _id: new ObjectId(),
    nombre: "Lucas",
    apellido: "Sosa",
    email: "lucas.sosa@ejemplo.com",
    telefono: "+54 9 261 1234567",
    pais: "Argentina",
    ciudad: "Mendoza",
    fecha_registro: new Date(),
    es_anfitrion: false
  };

  await usuariosCol.insertOne(nuevoUsuario);
  console.log("✅ Usuario creado:", nuevoUsuario.email);

  // Crear un nuevo alojamiento para un anfitrión existente
  const anfitrion = await usuariosCol.findOne({ es_anfitrion: true });

  const nuevoAlojamiento = {
    _id: new ObjectId(),
    anfitrion_id: anfitrion._id,
    titulo: "Departamento céntrico en Mendoza",
    descripcion: "Depto moderno cerca del centro.",
    tipo: "departamento",
    capacidad: 3,
    precio_noche: 45000,
    direccion: {
      calle: "San Martín 123",
      ciudad: "Mendoza",
      provincia: "Mendoza",
      pais: "Argentina"
    },
    servicios: ["wifi", "cocina", "calefacción"],
    puntuacion_promedio: null,
    activo: true
  };

  await alojamientosCol.insertOne(nuevoAlojamiento);
  console.log("✅ Alojamiento creado:", nuevoAlojamiento.titulo);

  // ===========================
  // READ
  // ===========================

  console.log("\n=== READ ===");

  // 1) Todos los alojamientos activos en Mendoza
  const alojamientosMendoza = await alojamientosCol
    .find({
      "direccion.ciudad": "Mendoza",
      activo: true
    })
    .project({
      titulo: 1,
      precio_noche: 1,
      "direccion.ciudad": 1,
      capacidad: 1
    })
    .toArray();

  console.log("🏡 Alojamientos activos en Mendoza:");
  console.log(alojamientosMendoza);

  // 2) Reservas confirmadas de un usuario usando su email
  const usuario6 = await usuariosCol.findOne({ email: "usuario6@correo.com" });

  if (usuario6) {
    const reservasUsuario6 = await reservasCol
      .find({
        usuario_id: usuario6._id,
        estado: "confirmada"
      })
      .project({
        codigo_reserva: 1,
        fecha_inicio: 1,
        fecha_fin: 1,
        monto_total: 1
      })
      .toArray();

    console.log(`📅 Reservas confirmadas de ${usuario6.email}:`);
    console.log(reservasUsuario6);
  }

  // 3) Pagos de una reserva específica (por código)
  const reservaEjemplo = await reservasCol.findOne({ codigo_reserva: "RES1005" });

  if (reservaEjemplo) {
    const pagosReserva = await pagosCol
      .find({
        reserva_id: reservaEjemplo._id
      })
      .toArray();

    console.log(`💳 Pagos de la reserva ${reservaEjemplo.codigo_reserva}:`);
    console.log(pagosReserva);
  }

  // ===========================
  // UPDATE
  // ===========================

  console.log("\n=== UPDATE ===");

  // Cambiar estado de una reserva
  const codigoReservaActualizar = "RES1002";
  await reservasCol.updateOne(
    { codigo_reserva: codigoReservaActualizar },
    { $set: { estado: "confirmada" } }
  );

  console.log(`✅ Reserva ${codigoReservaActualizar} actualizada a 'confirmada'`);

  // Actualizar precio por noche de un alojamiento
  const tituloAlojamientoActualizar = "Alojamiento 1 en Buenos Aires";
  await alojamientosCol.updateOne(
    { titulo: tituloAlojamientoActualizar },
    { $set: { precio_noche: 60000 } }
  );

  console.log(
    `✅ Precio del alojamiento '${tituloAlojamientoActualizar}' actualizado a 60000`
  );

  // Agregar un nuevo servicio a todos los alojamientos en Mendoza
  await alojamientosCol.updateMany(
    { "direccion.ciudad": "Mendoza" },
    { $addToSet: { servicios: "aire acondicionado" } }
  );

  console.log("✅ Agregado 'aire acondicionado' a alojamientos en Mendoza");

  // ===========================
  // DELETE
  // ===========================

  console.log("\n=== DELETE ===");

  // Eliminar una reserva cancelada por código
  const codigoReservaEliminar = "RES1003";

  const resultDeleteReserva = await reservasCol.deleteOne({
    codigo_reserva: codigoReservaEliminar,
    estado: "cancelada"
  });

  console.log(
    resultDeleteReserva.deletedCount === 1
      ? `🗑️ Reserva ${codigoReservaEliminar} eliminada`
      : `ℹ️ No se eliminó la reserva ${codigoReservaEliminar} (no estaba cancelada o no existe)`
  );

  // Eliminar todos los pagos rechazados (si existieran)
  const resultDeletePagos = await pagosCol.deleteMany({
    estado_pago: "rechazado"
  });

  console.log(
    `🗑️ Pagos rechazados eliminados: ${resultDeletePagos.deletedCount}`
  );

  await closeConnection();
}

runCrudExamples().catch((err) => {
  console.error("❌ Error en CRUD:", err);
});
