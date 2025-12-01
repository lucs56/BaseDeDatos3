const { MongoClient } = require("mongodb");
// URL de conexión (MongoDB local por defecto)
const uri = "mongodb://127.0.0.1:27017";
// Nombre de la base de datos
const dbName = "reservas_alojamientos";
let client;
/**
 * Devuelve una conexión a la base de datos.
 */
async function getDb() {
  if (!client) {
    client = new MongoClient(uri);
    await client.connect();
    console.log("✅ Conectado a MongoDB");
  }
  const db = client.db(dbName);
  return db;
}
/**
 * Cierra la conexión al finalizar.
 */
async function closeConnection() {
  if (client) {
    await client.close();
    console.log("🔌 Conexión a MongoDB cerrada");
  }
}
module.exports = {
  getDb,
  closeConnection
};
