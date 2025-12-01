// src/server.js
// Servidor web + API para el sistema de reservas de alojamientos

const express = require("express");
const cors = require("cors");
const path = require("path");
const { ObjectId } = require("mongodb");
const { getDb, closeConnection } = require("./db");

const app = express();
const PORT = 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Servir archivos estáticos (la página web) desde /public
app.use(express.static(path.join(__dirname, "..", "public")));

// ======================
// RUTA: LISTAR ALOJAMIENTOS
// ======================
// Devuelve solo alojamientos activos y convierte _id a string
app.get("/api/alojamientos", async (req, res) => {
  try {
    const db = await getDb();
    let alojamientos = await db
      .collection("alojamientos")
      .find({ activo: true })
      .project({
        titulo: 1,
        "direccion.ciudad": 1,
        precio_noche: 1,
        capacidad: 1,
        servicios: 1,
        tipo: 1,
        fotos: 1 
      })
      .toArray();

    alojamientos = alojamientos.map((a) => ({
      ...a,
      _id: a._id.toString()
    }));

    res.json(alojamientos);
  } catch (err) {
    console.error("Error en GET /api/alojamientos:", err);
    res.status(500).json({ error: "Error al obtener alojamientos" });
  }
});

// ======================
// RUTA: DISPONIBILIDAD DE UN ALOJAMIENTO
// ======================
// Devuelve las reservas (rango de fechas) para un alojamiento concreto
app.get("/api/alojamientos/:id/disponibilidad", async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;

    let alojId;
    try {
      alojId = new ObjectId(id);
    } catch (e) {
      return res.status(400).json({ error: "ID de alojamiento inválido" });
    }

    const reservas = await db
      .collection("reservas")
      .find({
        alojamiento_id: alojId,
        estado: { $in: ["pendiente", "confirmada", "finalizada"] }
      })
      .project({ fecha_inicio: 1, fecha_fin: 1, _id: 0 })
      .toArray();

    res.json(reservas);
  } catch (err) {
    console.error("Error en GET /api/alojamientos/:id/disponibilidad:", err);
    res.status(500).json({ error: "Error al obtener disponibilidad" });
  }
});

// ======================
// RUTA: LISTAR RESERVAS
// ======================
// Trae reservas + datos básicos de usuario y alojamiento
app.get("/api/reservas", async (req, res) => {
  try {
    const db = await getDb();

    const reservas = await db
      .collection("reservas")
      .aggregate([
        {
          $lookup: {
            from: "usuarios",
            localField: "usuario_id",
            foreignField: "_id",
            as: "usuario"
          }
        },
        { $unwind: "$usuario" },
        {
          $lookup: {
            from: "alojamientos",
            localField: "alojamiento_id",
            foreignField: "_id",
            as: "alojamiento"
          }
        },
        { $unwind: "$alojamiento" },
        {
          $project: {
            codigo_reserva: 1,
            estado: 1,
            fecha_inicio: 1,
            fecha_fin: 1,
            noches: 1,
            monto_total: 1,
            "usuario.nombre": 1,
            "usuario.apellido": 1,
            "usuario.email": 1,
            "alojamiento.titulo": 1,
            "alojamiento.direccion.ciudad": 1
          }
        },
        { $sort: { fecha_inicio: -1 } },
        { $limit: 50 }
      ])
      .toArray();

    res.json(reservas);
  } catch (err) {
    console.error("Error en GET /api/reservas:", err);
    res.status(500).json({ error: "Error al obtener reservas" });
  }
});

// ======================
// RUTA: CREAR RESERVA (CREATE) con validaciones
// ======================
app.post("/api/reservas", async (req, res) => {
  try {
    const db = await getDb();

    const { usuarioEmail, alojamientoId, fechaInicio, fechaFin, huespedes } =
      req.body;

    if (!usuarioEmail || !alojamientoId || !fechaInicio || !fechaFin) {
      return res
        .status(400)
        .json({ error: "Faltan datos obligatorios en la reserva" });
    }

    const usuariosCol = db.collection("usuarios");
    const alojamientosCol = db.collection("alojamientos");
    const reservasCol = db.collection("reservas");

    // 1) Buscar usuario por email (case-insensitive)
    let usuario = await usuariosCol.findOne({
      email: { $regex: `^${usuarioEmail}$`, $options: "i" }
    });

    // 2) Si no existe, lo creamos automáticamente
    if (!usuario) {
      const nuevoUsuario = {
        nombre: "Invitado",
        apellido: "",
        email: usuarioEmail,
        telefono: "",
        pais: "Desconocido",
        ciudad: "",
        fecha_registro: new Date(),
        es_anfitrion: false
      };

      const resultUser = await usuariosCol.insertOne(nuevoUsuario);
      usuario = { _id: resultUser.insertedId, ...nuevoUsuario };
      console.log("👤 Usuario creado automáticamente:", usuarioEmail);
    }

    // 3) Buscar alojamiento
    const alojamiento = await alojamientosCol.findOne({
      _id: new ObjectId(alojamientoId),
      activo: true
    });

    if (!alojamiento) {
      return res.status(404).json({ error: "Alojamiento no encontrado" });
    }

    const fechaIni = new Date(fechaInicio);
    const fechaFinDate = new Date(fechaFin);

    // 4) Validación de fechas
    if (
      !(fechaIni instanceof Date) ||
      isNaN(fechaIni.getTime()) ||
      !(fechaFinDate instanceof Date) ||
      isNaN(fechaFinDate.getTime())
    ) {
      return res.status(400).json({ error: "Fechas inválidas" });
    }

    if (fechaFinDate <= fechaIni) {
      return res
        .status(400)
        .json({ error: "La fecha de fin debe ser posterior a la de inicio" });
    }

    // 5) Calcular noches
    const MS_DIA = 1000 * 60 * 60 * 24;
    const noches = Math.round(
      (fechaFinDate.getTime() - fechaIni.getTime()) / MS_DIA
    );

    if (noches <= 0) {
      return res
        .status(400)
        .json({ error: "La reserva debe ser al menos de 1 noche" });
    }

    // 6) Validar capacidad
    const cantHuespedes = Number(huespedes || 1);
    if (cantHuespedes > (alojamiento.capacidad || 0)) {
      return res.status(400).json({
        error: `Capacidad excedida: máximo ${alojamiento.capacidad} huésped(es) para este alojamiento`
      });
    }

    // 7) Validar disponibilidad (solapamiento de fechas)
    const solapada = await reservasCol.findOne({
      alojamiento_id: alojamiento._id,
      estado: { $in: ["pendiente", "confirmada", "finalizada"] },
      $expr: {
        $and: [
          { $lt: ["$fecha_inicio", fechaFinDate] },
          { $gt: ["$fecha_fin", fechaIni] }
        ]
      }
    });

    if (solapada) {
      return res.status(400).json({
        error:
          "El alojamiento no está disponible en ese rango de fechas (ya tiene otra reserva)"
      });
    }

    // 8) Calcular monto total
    const montoTotal = (alojamiento.precio_noche || 0) * noches;

    // 9) Generar código de reserva
    const codigoReserva = "RESWEB-" + Date.now();

    const nuevaReserva = {
      codigo_reserva: codigoReserva,
      usuario_id: usuario._id,
      alojamiento_id: alojamiento._id,
      fecha_inicio: fechaIni,
      fecha_fin: fechaFinDate,
      noches,
      estado: "pendiente",
      huespedes: cantHuespedes,
      monto_total: montoTotal,
      metodo_pago: "tarjeta",
      fecha_creacion: new Date()
    };

    const result = await reservasCol.insertOne(nuevaReserva);

    res.status(201).json({
      mensaje: "Reserva creada correctamente",
      reserva_id: result.insertedId,
      codigo_reserva: codigoReserva,
      noches,
      monto_total: montoTotal
    });
  } catch (err) {
    console.error("Error en POST /api/reservas:", err);
    res.status(500).json({ error: "Error al crear la reserva" });
  }
});

// ======================
// RUTA: ACTUALIZAR ESTADO DE RESERVA (UPDATE)
// ======================
app.put("/api/reservas/:codigo/estado", async (req, res) => {
  try {
    const db = await getDb();
    const codigo = req.params.codigo;
    const { nuevoEstado } = req.body;

    const estadosValidos = [
      "pendiente",
      "confirmada",
      "cancelada",
      "finalizada"
    ];

    if (!estadosValidos.includes(nuevoEstado)) {
      return res.status(400).json({ error: "Estado no válido" });
    }

    const result = await db.collection("reservas").updateOne(
      { codigo_reserva: codigo },
      { $set: { estado: nuevoEstado } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }

    res.json({ mensaje: "Estado de la reserva actualizado correctamente" });
  } catch (err) {
    console.error("Error en PUT /api/reservas/:codigo/estado:", err);
    res.status(500).json({ error: "Error al actualizar la reserva" });
  }
});

// ======================
// RUTA: ELIMINAR RESERVA (DELETE)
// ======================
app.delete("/api/reservas/:codigo", async (req, res) => {
  try {
    const db = await getDb();
    const codigo = req.params.codigo;

    const result = await db
      .collection("reservas")
      .deleteOne({ codigo_reserva: codigo });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }

    res.json({ mensaje: "Reserva eliminada correctamente" });
  } catch (err) {
    console.error("Error en DELETE /api/reservas/:codigo:", err);
    res.status(500).json({ error: "Error al eliminar la reserva" });
  }
});

// ======================
// INICIAR SERVIDOR
// ======================
app.listen(PORT, () => {
  console.log(`🚀 Servidor escuchando en http://localhost:${PORT}`);
});

// Cerrar conexión al cerrar el proceso
process.on("SIGINT", async () => {
  await closeConnection();
  process.exit(0);
});
