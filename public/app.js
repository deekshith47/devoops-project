"use strict";

const state = { slots: [], bookings: [], selectedSlot: null, role: "user" };
const slotGrid = document.querySelector("#slot-grid");
const toast = document.querySelector("#toast");
let toastTimer;

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed. Please try again.");
  return body;
}

function notify(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function slotTypeLabel(type) {
  return ({ STANDARD: "Standard", ACCESSIBLE: "Accessible", EV: "EV charging" })[type] || type;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function renderStats() {
  const counts = state.slots.reduce((summary, slot) => {
    summary[slot.status] = (summary[slot.status] || 0) + 1;
    return summary;
  }, {});
  document.querySelector("#available-count").textContent = counts.AVAILABLE || 0;
  document.querySelector("#reserved-count").textContent = counts.RESERVED || 0;
  document.querySelector("#occupied-count").textContent = counts.OCCUPIED || 0;
  document.querySelector("#total-count").textContent = state.slots.length;
}

function renderSlots() {
  slotGrid.replaceChildren();
  state.slots.forEach((slot) => {
    const button = document.createElement("button");
    const statusName = slot.status === "OCCUPIED" ? "PARKED" : slot.status;
    button.type = "button";
    button.className = `slot-card ${slot.status.toLowerCase()}${state.selectedSlot === slot.id ? " selected" : ""}`;
    button.disabled = state.role === "admin" || slot.status !== "AVAILABLE";
    button.setAttribute("aria-label", `${slot.id}, ${statusName.toLowerCase()}, ${slotTypeLabel(slot.type)}`);
    button.innerHTML = `<span class="slot-number">${slot.id}</span><span class="slot-symbol">${slot.type === "EV" ? "ϟ" : slot.type === "ACCESSIBLE" ? "♿" : "P"}</span><span class="slot-status">${statusName}</span>`;
    if (slot.status === "AVAILABLE" && state.role === "user") {
      button.addEventListener("click", () => {
        state.selectedSlot = slot.id;
        document.querySelector("#selected-slot").textContent = `${slot.id} · ${slotTypeLabel(slot.type)}`;
        document.querySelector("#book-button").disabled = false;
        renderSlots();
      });
    }
    slotGrid.append(button);
  });
}

function makeBookingCard(booking, showCancel) {
  const card = document.createElement("div");
  card.className = "booking-card";
  const status = booking.status.toLowerCase();
  card.innerHTML = `<div class="booking-main"><div class="booking-car">▰</div><div><strong>${escapeHtml(booking.vehicleNumber)}</strong><span>${escapeHtml(booking.slotId)} · ${formatDate(booking.bookedAt)}</span></div></div><span class="status-pill ${status}">${booking.status}</span>`;
  if (showCancel && booking.status === "BOOKED") {
    const cancel = document.createElement("button");
    cancel.className = "text-button";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => updateBooking(booking.id, "cancel"));
    card.append(cancel);
  }
  return card;
}

function renderBookings() {
  const active = state.bookings.filter((booking) => booking.status === "BOOKED" || booking.status === "PARKED");
  const mine = active;
  const myBookings = document.querySelector("#my-bookings");
  myBookings.replaceChildren();
  document.querySelector("#my-booking-count").textContent = mine.length;
  if (!mine.length) {
    myBookings.innerHTML = '<div class="small-empty">Your active bookings will show here.</div>';
  } else {
    mine.slice(0, 4).forEach((booking) => myBookings.append(makeBookingCard(booking, true)));
  }

  const tableBody = document.querySelector("#admin-bookings");
  tableBody.replaceChildren();
  document.querySelector("#empty-admin").hidden = state.bookings.length > 0;
  state.bookings.forEach((booking) => {
    const row = document.createElement("tr");
    const action = booking.status === "BOOKED"
      ? `<button class="table-action check-in" data-action="entry" data-id="${booking.id}">Check in</button>`
      : booking.status === "PARKED"
        ? `<button class="table-action check-out" data-action="exit" data-id="${booking.id}">Check out</button>`
        : "<span class=\"no-action\">—</span>";
    row.innerHTML = `<td><strong>${escapeHtml(booking.vehicleNumber)}</strong></td><td>${escapeHtml(booking.slotId)}</td><td>${formatDate(booking.bookedAt)}</td><td><span class="status-pill ${booking.status.toLowerCase()}">${booking.status}</span></td><td>${action}</td>`;
    tableBody.append(row);
  });
  tableBody.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => updateBooking(button.dataset.id, button.dataset.action));
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function loadData() {
  try {
    const [slots, bookings] = await Promise.all([api("/api/slots"), api("/api/bookings")]);
    state.slots = slots;
    state.bookings = bookings;
    if (!state.slots.some((slot) => slot.id === state.selectedSlot && slot.status === "AVAILABLE")) {
      state.selectedSlot = null;
      document.querySelector("#selected-slot").textContent = "Choose an available slot";
      document.querySelector("#book-button").disabled = true;
    }
    renderStats();
    renderSlots();
    renderBookings();
  } catch (error) {
    notify(error.message, true);
  }
}

async function updateBooking(id, action) {
  try {
    const result = await api(`/api/bookings/${id}/${action}`, { method: "PATCH" });
    notify(result.message);
    await loadData();
  } catch (error) {
    notify(error.message, true);
  }
}

document.querySelector("#booking-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.selectedSlot) return notify("Choose an available slot first.", true);
  const vehicleNumber = document.querySelector("#vehicle-number").value;
  const button = document.querySelector("#book-button");
  button.disabled = true;
  try {
    const result = await api("/api/bookings", {
      method: "POST",
      body: JSON.stringify({ slotId: state.selectedSlot, vehicleNumber })
    });
    document.querySelector("#booking-form").reset();
    state.selectedSlot = null;
    notify(result.message);
    await loadData();
  } catch (error) {
    notify(error.message, true);
    button.disabled = false;
  }
});

document.querySelectorAll(".role-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.role = button.dataset.role;
    document.querySelectorAll(".role-button").forEach((item) => item.classList.toggle("active", item === button));
    document.querySelector("#user-panel").hidden = state.role !== "user";
    document.querySelector("#admin-panel").hidden = state.role !== "admin";
    document.querySelector("#greeting").textContent = state.role === "admin" ? "Facility management" : "Good day 👋";
    document.querySelector(".slots-panel .panel-heading p").textContent = state.role === "admin" ? "Live status for every parking slot." : "Select an available slot to make a booking.";
    renderSlots();
  });
});

document.querySelector("#refresh-button").addEventListener("click", loadData);
loadData();
