"use strict";

require("dotenv").config();

const express = require("express");
const mysql = require("mysql2/promise");
const path = require("node:path");

const app = express();
const port = Number(process.env.PORT || 3000);

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || "parking_db",
  user: process.env.DB_USER || "parking_user",
  password: process.env.DB_PASSWORD || "local_parking_password",
  allowPublicKeyRetrieval: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function inTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

app.get("/api/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok" });
}));

app.get("/api/slots", asyncRoute(async (_req, res) => {
  const [slots] = await pool.query(
    "SELECT id, slot_type AS type, status FROM parking_slots ORDER BY id"
  );
  res.json(slots);
}));

app.get("/api/bookings", asyncRoute(async (_req, res) => {
  const [bookings] = await pool.query(`
    SELECT b.id, b.slot_id AS slotId, s.slot_type AS slotType,
      b.vehicle_number AS vehicleNumber, b.status,
      b.booked_at AS bookedAt, b.checked_in_at AS checkedInAt,
      b.checked_out_at AS checkedOutAt
    FROM bookings b
    JOIN parking_slots s ON s.id = b.slot_id
    ORDER BY b.booked_at DESC, b.id DESC
  `);
  res.json(bookings);
}));

app.post("/api/bookings", asyncRoute(async (req, res) => {
  const slotId = String(req.body.slotId || "").trim().toUpperCase();
  const vehicleNumber = String(req.body.vehicleNumber || "")
    .trim().toUpperCase().replace(/\s+/g, " ");

  if (!slotId) throw httpError(400, "Choose an available parking slot.");
  if (!/^[A-Z0-9 -]{2,15}$/.test(vehicleNumber)) {
    throw httpError(400, "Enter a vehicle number using 2 to 15 letters, numbers, spaces or hyphens.");
  }

  const bookingId = await inTransaction(async (connection) => {
    const [slots] = await connection.execute(
      "SELECT id, status FROM parking_slots WHERE id = ? FOR UPDATE", [slotId]
    );
    if (!slots.length) throw httpError(404, "That parking slot does not exist.");
    if (slots[0].status !== "AVAILABLE") throw httpError(409, "That slot was just taken. Choose another slot.");

    const [activeBookings] = await connection.execute(
      "SELECT id FROM bookings WHERE vehicle_number = ? AND status IN ('BOOKED', 'PARKED') LIMIT 1",
      [vehicleNumber]
    );
    if (activeBookings.length) throw httpError(409, "This vehicle already has an active booking.");

    const [insert] = await connection.execute(
      "INSERT INTO bookings (slot_id, vehicle_number, status) VALUES (?, ?, 'BOOKED')",
      [slotId, vehicleNumber]
    );
    await connection.execute(
      "UPDATE parking_slots SET status = 'RESERVED' WHERE id = ?", [slotId]
    );
    return insert.insertId;
  });

  res.status(201).json({ id: bookingId, message: `Slot ${slotId} is booked for ${vehicleNumber}.` });
}));

const transitions = {
  cancel: { from: "BOOKED", to: "CANCELLED", slotStatus: "AVAILABLE", timeColumn: null },
  entry: { from: "BOOKED", to: "PARKED", slotStatus: "OCCUPIED", timeColumn: "checked_in_at" },
  exit: { from: "PARKED", to: "COMPLETED", slotStatus: "AVAILABLE", timeColumn: "checked_out_at" }
};

app.patch("/api/bookings/:id/:action", asyncRoute(async (req, res) => {
  const transition = transitions[req.params.action];
  const bookingId = Number(req.params.id);
  if (!transition || !Number.isSafeInteger(bookingId) || bookingId < 1) {
    throw httpError(404, "Booking or action not found.");
  }

  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT id, slot_id AS slotId, status FROM bookings WHERE id = ? FOR UPDATE", [bookingId]
    );
    if (!rows.length) throw httpError(404, "Booking not found.");
    const booking = rows[0];
    if (booking.status !== transition.from) {
      throw httpError(409, `This action is only available when a booking is ${transition.from.toLowerCase()}.`);
    }

    if (transition.timeColumn) {
      await connection.execute(
        `UPDATE bookings SET status = ?, ${transition.timeColumn} = CURRENT_TIMESTAMP WHERE id = ?`,
        [transition.to, bookingId]
      );
    } else {
      await connection.execute(
        "UPDATE bookings SET status = ? WHERE id = ?", [transition.to, bookingId]
      );
    }
    await connection.execute(
      "UPDATE parking_slots SET status = ? WHERE id = ?", [transition.slotStatus, booking.slotId]
    );
  });

  res.json({ message: `Booking ${bookingId} updated.` });
}));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ error: "This vehicle already has an active booking." });
  }
  res.status(error.status || 500).json({
    error: error.status ? error.message : "Something went wrong. Check the app and database logs."
  });
});

app.listen(port, () => {
  console.log(`Smart Parking is listening on port ${port}`);
});
