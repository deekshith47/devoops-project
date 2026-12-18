CREATE DATABASE IF NOT EXISTS parking_db;
USE parking_db;

CREATE TABLE IF NOT EXISTS parking_slots (
  id VARCHAR(8) PRIMARY KEY,
  slot_type ENUM('STANDARD', 'ACCESSIBLE', 'EV') NOT NULL DEFAULT 'STANDARD',
  status ENUM('AVAILABLE', 'RESERVED', 'OCCUPIED') NOT NULL DEFAULT 'AVAILABLE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slot_id VARCHAR(8) NOT NULL,
  vehicle_number VARCHAR(15) NOT NULL,
  status ENUM('BOOKED', 'PARKED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'BOOKED',
  active_vehicle_number VARCHAR(15) GENERATED ALWAYS AS (
    CASE WHEN status IN ('BOOKED', 'PARKED') THEN vehicle_number ELSE NULL END
  ) STORED,
  booked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checked_in_at TIMESTAMP NULL DEFAULT NULL,
  checked_out_at TIMESTAMP NULL DEFAULT NULL,
  CONSTRAINT fk_bookings_slot FOREIGN KEY (slot_id) REFERENCES parking_slots(id),
  UNIQUE KEY uq_active_vehicle_number (active_vehicle_number),
  INDEX idx_bookings_status (status),
  INDEX idx_bookings_vehicle_status (vehicle_number, status),
  INDEX idx_bookings_booked_at (booked_at)
) ENGINE=InnoDB;

INSERT IGNORE INTO parking_slots (id, slot_type) VALUES
  ('P01', 'STANDARD'), ('P02', 'STANDARD'), ('P03', 'STANDARD'), ('P04', 'STANDARD'),
  ('P05', 'STANDARD'), ('P06', 'STANDARD'), ('P07', 'STANDARD'), ('P08', 'STANDARD'),
  ('P09', 'STANDARD'), ('P10', 'STANDARD'), ('P11', 'STANDARD'), ('P12', 'STANDARD'),
  ('P13', 'STANDARD'), ('P14', 'STANDARD'), ('P15', 'STANDARD'), ('P16', 'STANDARD'),
  ('P17', 'ACCESSIBLE'), ('P18', 'ACCESSIBLE'), ('P19', 'EV'), ('P20', 'EV');
