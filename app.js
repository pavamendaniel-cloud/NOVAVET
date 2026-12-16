const LEGACY_STORAGE_KEY = "novavet_san_francisco_prod_v2";
const TOKEN_STORAGE_KEY = "novavet_auth_token";
const IDB_NAME = "novavet_browser_db";
const IDB_VERSION = 2;
const IDB_STORES = ["users", "owners", "pets", "appointments", "records", "prescriptions", "inventory"];

const ROLE_MENUS = {
  ADMIN: [
    { id: "dashboard", label: "Panel de Control", group: "Administración" },
    { id: "users", label: "Gestión de Personal y Claves", group: "Administración" },
    { id: "inventory", label: "Inventario General", group: "Administración" },
    { id: "reports", label: "Reportes y Respaldos", group: "Administración" },
    { id: "agenda", label: "Agenda Médica y Consultas", group: "Módulo Veterinario" },
    { id: "pet_sheet", label: "Ficha Técnica Animal", group: "Módulo Veterinario" },
    { id: "records", label: "Historias Clínicas", group: "Módulo Veterinario" },
    { id: "prescriptions", label: "Fórmula Médica", group: "Módulo Veterinario" },
    { id: "patients", label: "Pacientes e Historial", group: "Módulo Veterinario" },
    { id: "stock_view", label: "Consulta de Stock", group: "Módulo Veterinario" },
    { id: "reception_flow", label: "Propietarios, Pacientes y Citas", group: "Módulo Recepción" },
    { id: "appointments_manage", label: "Control de Turnos", group: "Módulo Recepción" },
    { id: "search", label: "Directorio General", group: "Módulo Recepción" }
  ],
  VET: [
    { id: "agenda", label: "Agenda Médica y Consultas" },
    { id: "pet_sheet", label: "Ficha Técnica Animal" },
    { id: "records", label: "Historias Clínicas" },
    { id: "prescriptions", label: "Fórmula Médica" },
    { id: "patients", label: "Pacientes e Historial" },
    { id: "stock_view", label: "Consulta de Stock" }
  ],
  RECEP: [
    { id: "reception_flow", label: "Propietarios, Pacientes y Citas" },
    { id: "appointments_manage", label: "Control de Turnos" },
    { id: "search", label: "Directorio General" }
  ]
};

const ROLE_LABELS = {
  ADMIN: "Dirección / Administrador",
  VET: "Médico Veterinario",
  RECEP: "Recepción y Admisiones"
};

function getInitialData() {
  return {
    users: [
      {
        id: 1,
        name: "Dirección General",
        email: "admin@sanfrancisco.vet",
        password: "admin123",
        role: "ADMIN",
        active: true
      },
      {
        id: 2,
        name: "Dra. Valentina Ríos",
        email: "vet@sanfrancisco.vet",
        password: "vet123",
        role: "VET",
        active: true
      },
      {
        id: 3,
        name: "Recepción Principal",
        email: "recepcion@sanfrancisco.vet",
        password: "recep123",
        role: "RECEP",
        active: true
      }
    ],
    owners: [
      { id: 1, name: "Andrés Castro", phone: "3004567890", address: "Cra. 50 # 72-14" }
    ],
    pets: [
      {
        id: 1,
        ownerId: 1,
        name: "Max",
        species: "Canino",
        breed: "Golden Retriever",
        age: "3 años",
        sex: "Macho",
        reproductiveStatus: "Esterilizado / Castrado",
        weight: "28 kg",
        color: "Dorado",
        birthDate: "",
        microchip: "",
        allergies: "Ninguna conocida",
        chronicConditions: "",
        diet: "Concentrado adulto",
        vaccinationStatus: "Al día",
        notes: ""
      }
    ],
    appointments: [
      {
        id: 1,
        petId: 1,
        vetName: "Dra. Valentina Ríos",
        date: getLocalDateString(),
        time: "09:00",
        reason: "Control general y vacunación",
        status: "Confirmada",
        cancelReason: ""
      }
    ],
    records: [],
    prescriptions: [],
    inventory: [
      { id: 1, item: "Vacuna Antirrábica", category: "Biológicos", stock: 20, minStock: 10 },
      { id: 2, item: "Amoxicilina Suspensión 250mg", category: "Medicamentos", stock: 12, minStock: 8 },
      { id: 3, item: "Gasas Estériles (Paquete)", category: "Insumos", stock: 15, minStock: 10 }
    ]
  };
}

let db = {
  users: [],
  owners: [],
  pets: [],
  appointments: [],
  records: [],
  prescriptions: [],
  inventory: []
};
let storageMode = "sqlite"; // "sqlite" | "indexeddb" | "localstorage"
let authToken = sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
let currentRole = null;
let currentUser = null;
let activeSection = null;
let preselectedPetForRecord = null;
let preselectedPetForPrescription = null;
let preselectedPetForSheet = null;

function getLocalDateString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setAuthToken(token) {
  authToken = token || "";
  if (authToken) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, authToken);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

function sanitizeUsersForUi(state) {
  return {
    ...state,
    users: (state.users || []).map(({ password, passwordHash, ...safe }) => ({
      ...safe,
      active: Boolean(safe.active)
    })),
    records: [...(state.records || [])].sort((a, b) => Number(b.id) - Number(a.id)),
    prescriptions: [...(state.prescriptions || [])].sort((a, b) => Number(b.id) - Number(a.id))
  };
}

function nextId(list) {
  return list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

async function verifyLocalPassword(password, user) {
  if (typeof user.password === "string" && user.password.length > 0) {
    return user.password === password;
  }
  if (typeof user.passwordHash === "string" && user.passwordHash.startsWith("pbkdf2_sha256$") && window.crypto?.subtle) {
    const [, salt, expectedHex] = user.passwordHash.split("$");
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const derived = await window.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: enc.encode(salt),
        iterations: 120_000,
        hash: "SHA-256"
      },
      keyMaterial,
      256
    );
    const hex = Array.from(new Uint8Array(derived))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return hex === expectedHex;
  }
  return false;
}

function openBrowserDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB no disponible."));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      for (const store of IDB_STORES) {
        if (!idb.objectStoreNames.contains(store)) {
          idb.createObjectStore(store, { keyPath: "id" });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Error abriendo IndexedDB."));
  });
}

function getAllFromStore(store) {
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function readLocalDatabase() {
  if (storageMode === "localstorage") {
    const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.users?.length) return parsed;
      } catch (_) {
        // continuar con datos iniciales
      }
    }
    const initial = getInitialData();
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  try {
    const idb = await openBrowserDb();
    const tx = idb.transaction(IDB_STORES, "readonly");
    const entries = await Promise.all(
      IDB_STORES.map(async (name) => [name, await getAllFromStore(tx.objectStore(name))])
    );
    idb.close();
    const state = Object.fromEntries(entries);
    if (state.users.length > 0) {
      return state;
    }

    let seed = getInitialData();
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      try {
        const parsed = JSON.parse(legacy);
        if (parsed?.users?.length && parsed?.pets && parsed?.appointments) {
          seed = parsed;
        }
      } catch (_) {
        // usar datos iniciales
      }
    }
    await writeLocalDatabase(seed);
    return seed;
  } catch (_) {
    storageMode = "localstorage";
    return readLocalDatabase();
  }
}

async function writeLocalDatabase(state) {
  if (storageMode === "localstorage") {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(state));
    return;
  }

  try {
    const idb = await openBrowserDb();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORES, "readwrite");
      for (const name of IDB_STORES) {
        const store = tx.objectStore(name);
        store.clear();
        for (const item of state[name] || []) {
          store.put(item);
        }
      }
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error || new Error("Error guardando en IndexedDB."));
      };
    });
  } catch (_) {
    storageMode = "localstorage";
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(state));
  }
}

function getLocalSessionUser(state) {
  if (!authToken.startsWith("local:")) return null;
  const userId = Number(authToken.slice(6));
  const found = (state.users || []).find((u) => Number(u.id) === userId && u.active !== false);
  if (!found) return null;
  const { password, passwordHash, ...safe } = found;
  return { ...safe, active: Boolean(safe.active) };
}

function requireLocalUser(state, allowedRoles = null) {
  const user = getLocalSessionUser(state);
  if (!user) {
    throw new Error("Sesión inválida o expirada. Inicia sesión nuevamente.");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new Error("No tienes permisos para esta acción.");
  }
  return user;
}

async function handleLocalApi(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body || {};
  const state = await readLocalDatabase();

  if (path === "/api/auth/defaults" && method === "GET") {
    const defaults = {};
    for (const role of ["ADMIN", "VET", "RECEP"]) {
      const match = state.users.find((u) => u.role === role && u.active !== false);
      defaults[role] = match ? match.email : "";
    }
    return { defaults };
  }

  if (path === "/api/auth/login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "").trim();
    const user = state.users.find((u) => u.email.toLowerCase() === email);
    if (!user) throw new Error("Correo no registrado en la clínica.");
    if (user.active === false) throw new Error("Esta cuenta está suspendida.");
    if (role && user.role !== role) {
      throw new Error(`Este correo pertenece a ${ROLE_LABELS[user.role]}. Cámbiala a su sección correspondiente.`);
    }
    const valid = await verifyLocalPassword(password, user);
    if (!valid) throw new Error("Contraseña incorrecta.");

    const { password: _pw, passwordHash: _pwh, ...safeUser } = user;
    return {
      token: `local:${user.id}`,
      user: { ...safeUser, active: Boolean(safeUser.active) },
      state: sanitizeUsersForUi(state)
    };
  }

  if (path === "/api/auth/logout" && method === "POST") {
    return { ok: true };
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = requireLocalUser(state);
    return { user };
  }

  if (path === "/api/state" && method === "GET") {
    requireLocalUser(state);
    return sanitizeUsersForUi(state);
  }

  if (path === "/api/users" && method === "POST") {
    requireLocalUser(state, ["ADMIN"]);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "").trim();
    if (!name || !email || password.length < 4 || !["ADMIN", "VET", "RECEP"].includes(role)) {
      throw new Error("Datos de usuario inválidos (contraseña mínima de 4 caracteres).");
    }
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error("Este correo ya se encuentra registrado.");
    }
    state.users.push({
      id: nextId(state.users),
      name,
      email,
      password,
      role,
      active: true
    });
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  const mUserToggle = path.match(/^\/api\/users\/(\d+)\/toggle$/);
  if (mUserToggle && method === "PATCH") {
    const current = requireLocalUser(state, ["ADMIN"]);
    const targetId = Number(mUserToggle[1]);
    if (targetId === current.id) {
      throw new Error("No puedes suspender tu propia sesión activa.");
    }
    const user = state.users.find((u) => Number(u.id) === targetId);
    if (!user) throw new Error("Usuario no encontrado.");
    user.active = !user.active;
    await writeLocalDatabase(state);
    return { userName: user.name, state: sanitizeUsersForUi(state) };
  }

  if (path === "/api/inventory" && method === "POST") {
    requireLocalUser(state, ["ADMIN"]);
    const item = String(body.item || "").trim();
    const category = String(body.category || "").trim();
    const stock = Number(body.stock);
    const minStock = Number(body.minStock);
    if (!item || !category || stock < 0 || minStock < 1) {
      throw new Error("Datos de inventario inválidos.");
    }
    state.inventory.push({
      id: nextId(state.inventory),
      item,
      category,
      stock,
      minStock
    });
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  const mInvAdjust = path.match(/^\/api\/inventory\/(\d+)\/adjust$/);
  if (mInvAdjust && method === "PATCH") {
    requireLocalUser(state, ["ADMIN"]);
    const itemId = Number(mInvAdjust[1]);
    const delta = Number(body.delta || 0);
    const item = state.inventory.find((i) => Number(i.id) === itemId);
    if (!item) throw new Error("Producto no encontrado.");
    if (item.stock + delta < 0) {
      throw new Error("Existencia insuficiente para descontar.");
    }
    item.stock += delta;
    await writeLocalDatabase(state);
    return {
      item: item.item,
      lowStock: item.stock <= item.minStock,
      state: sanitizeUsersForUi(state)
    };
  }

function extractPetProfileFields(body) {
  return {
    sex: String(body.sex || "").trim(),
    reproductiveStatus: String(body.reproductiveStatus || "").trim(),
    weight: String(body.weight || "").trim(),
    color: String(body.color || "").trim(),
    birthDate: String(body.birthDate || "").trim(),
    microchip: String(body.microchip || "").trim(),
    allergies: String(body.allergies || "").trim(),
    chronicConditions: String(body.chronicConditions || "").trim(),
    diet: String(body.diet || "").trim(),
    vaccinationStatus: String(body.vaccinationStatus || "").trim(),
    notes: String(body.notes || "").trim()
  };
}

  if (path === "/api/admissions" && method === "POST") {
    requireLocalUser(state, ["RECEP", "ADMIN"]);
    const ownerName = String(body.ownerName || "").trim();
    const phone = String(body.phone || "").trim();
    const address = String(body.address || "").trim() || "No registrada";
    const petName = String(body.petName || "").trim();
    const species = String(body.species || "").trim();
    const breed = String(body.breed || "").trim();
    const age = String(body.age || "").trim();
    if (!ownerName || !phone || !petName || !species || !breed || !age) {
      throw new Error("Todos los campos obligatorios de admisión son requeridos.");
    }

    let owner = state.owners.find((o) => o.name.toLowerCase() === ownerName.toLowerCase());
    if (!owner) {
      owner = { id: nextId(state.owners), name: ownerName, phone, address };
      state.owners.push(owner);
    }
    state.pets.push({
      id: nextId(state.pets),
      ownerId: owner.id,
      name: petName,
      species,
      breed,
      age,
      ...extractPetProfileFields(body)
    });
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  const mPetUpdate = path.match(/^\/api\/pets\/(\d+)$/);
  if (mPetUpdate && method === "PATCH") {
    requireLocalUser(state, ["VET", "ADMIN"]);
    const petId = Number(mPetUpdate[1]);
    const pet = state.pets.find((p) => Number(p.id) === petId);
    if (!pet) throw new Error("Paciente no encontrado.");
    const name = String(body.name || "").trim();
    const species = String(body.species || "").trim();
    const breed = String(body.breed || "").trim();
    const age = String(body.age || "").trim();
    if (!name || !species || !breed || !age) {
      throw new Error("Nombre, especie, raza y edad son obligatorios.");
    }
    Object.assign(pet, { name, species, breed, age }, extractPetProfileFields(body));
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  if (path === "/api/appointments" && method === "POST") {
    requireLocalUser(state, ["RECEP", "ADMIN"]);
    const petId = Number(body.petId);
    const vetName = String(body.vetName || "").trim();
    const date = String(body.date || "").trim();
    const time = String(body.time || "").trim();
    const reason = String(body.reason || "").trim();
    if (!petId || !vetName || !date || !time || !reason) {
      throw new Error("Faltan datos para agendar la cita.");
    }
    if (!state.pets.some((p) => Number(p.id) === petId)) {
      throw new Error("Paciente no encontrado.");
    }
    const conflict = state.appointments.some(
      (a) => a.vetName === vetName && a.date === date && a.time === time && a.status !== "Cancelada"
    );
    if (conflict) {
      throw new Error(`Horario ocupado: ${vetName} ya tiene cita el ${date} a las ${time}.`);
    }
    state.appointments.push({
      id: nextId(state.appointments),
      petId,
      vetName,
      date,
      time,
      reason,
      status: "Confirmada",
      cancelReason: ""
    });
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  const mShift = path.match(/^\/api\/appointments\/(\d+)\/shift$/);
  if (mShift && method === "PATCH") {
    requireLocalUser(state, ["RECEP", "ADMIN"]);
    const apptId = Number(mShift[1]);
    const appt = state.appointments.find((a) => Number(a.id) === apptId);
    if (!appt) throw new Error("Cita no encontrada.");
    const [hh, mm] = appt.time.split(":").map(Number);
    const nextTime = `${String((hh + 1) % 24).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    const conflict = state.appointments.some(
      (a) =>
        Number(a.id) !== apptId &&
        a.vetName === appt.vetName &&
        a.date === appt.date &&
        a.time === nextTime &&
        a.status !== "Cancelada"
    );
    if (conflict) {
      throw new Error("No se puede reprogramar: ese bloque ya está ocupado.");
    }
    appt.time = nextTime;
    await writeLocalDatabase(state);
    return { nextTime, state: sanitizeUsersForUi(state) };
  }

  const mCancel = path.match(/^\/api\/appointments\/(\d+)\/cancel$/);
  if (mCancel && method === "PATCH") {
    requireLocalUser(state, ["RECEP", "ADMIN"]);
    const cancelReason = String(body.cancelReason || "").trim();
    if (!cancelReason) {
      throw new Error("Debes indicar el motivo de cancelación.");
    }
    const appt = state.appointments.find((a) => Number(a.id) === Number(mCancel[1]));
    if (!appt) throw new Error("Cita no encontrada.");
    appt.status = "Cancelada";
    appt.cancelReason = cancelReason;
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  const mAttend = path.match(/^\/api\/appointments\/(\d+)\/attend$/);
  if (mAttend && method === "PATCH") {
    requireLocalUser(state, ["VET", "ADMIN"]);
    const appt = state.appointments.find((a) => Number(a.id) === Number(mAttend[1]));
    if (!appt) throw new Error("Cita no encontrada.");
    appt.status = "Atendida";
    await writeLocalDatabase(state);
    return { petId: appt.petId, state: sanitizeUsersForUi(state) };
  }

  if (path === "/api/records" && method === "POST") {
    const user = requireLocalUser(state, ["VET", "ADMIN"]);
    const petId = Number(body.petId);
    const date = String(body.date || "").trim();
    const reason = String(body.reason || "").trim();
    const weight = String(body.weight || "").trim();
    const temperature = String(body.temperature || "").trim();
    const heartRate = String(body.heartRate || "").trim();
    const respRate = String(body.respRate || "").trim();
    const physicalExam = String(body.physicalExam || "").trim();
    const diagnosis = String(body.diagnosis || "").trim();
    const prescription = String(body.prescription || "").trim();
    const observations = String(body.observations || "").trim();
    if (!petId || !date || !diagnosis || !prescription) {
      throw new Error("Completa diagnóstico y prescripción.");
    }
    const pet = state.pets.find((p) => Number(p.id) === petId);
    if (!pet) {
      throw new Error("Paciente no encontrado.");
    }
    state.records.unshift({
      id: nextId(state.records),
      petId,
      vetName: user.name,
      date,
      reason,
      weight,
      temperature,
      heartRate,
      respRate,
      physicalExam,
      diagnosis,
      prescription,
      observations
    });
    if (weight) {
      pet.weight = weight;
    }
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  if (path === "/api/prescriptions" && method === "POST") {
    const user = requireLocalUser(state, ["VET", "ADMIN"]);
    const petId = Number(body.petId);
    const date = String(body.date || "").trim();
    const medication = String(body.medication || "").trim();
    const dosage = String(body.dosage || "").trim();
    const frequency = String(body.frequency || "").trim();
    const duration = String(body.duration || "").trim();
    const route = String(body.route || "Oral").trim() || "Oral";
    const instructions = String(body.instructions || "").trim();
    if (!petId || !date || !medication || !dosage || !frequency || !duration) {
      throw new Error("Completa medicamento, dosis, frecuencia y duración de la fórmula médica.");
    }
    if (!state.pets.some((p) => Number(p.id) === petId)) {
      throw new Error("Paciente no encontrado.");
    }
    state.prescriptions = state.prescriptions || [];
    state.prescriptions.unshift({
      id: nextId(state.prescriptions),
      petId,
      vetName: user.name,
      date,
      medication,
      dosage,
      frequency,
      duration,
      route,
      instructions
    });
    await writeLocalDatabase(state);
    return { state: sanitizeUsersForUi(state) };
  }

  if (path === "/api/backup/export" && method === "GET") {
    requireLocalUser(state, ["ADMIN"]);
    return {
      ...state,
      meta: {
        app: "novaVet",
        engine: storageMode,
        exportedAt: new Date().toISOString()
      }
    };
  }

  if (path === "/api/backup/import" && method === "POST") {
    const current = requireLocalUser(state, ["ADMIN"]);
    const required = ["users", "owners", "pets", "appointments", "records", "inventory"];
    if (!required.every((k) => Array.isArray(body[k])) || body.users.length === 0) {
      throw new Error("El archivo seleccionado no es un respaldo válido de novaVet.");
    }
    const nextState = {
      users: body.users,
      owners: body.owners,
      pets: body.pets,
      appointments: body.appointments,
      records: body.records,
      prescriptions: Array.isArray(body.prescriptions) ? body.prescriptions : [],
      inventory: body.inventory
    };
    await writeLocalDatabase(nextState);
    const restoredAdmin =
      nextState.users.find((u) => u.email.toLowerCase() === current.email.toLowerCase() && u.active !== false) ||
      nextState.users.find((u) => u.role === "ADMIN" && u.active !== false);
    if (!restoredAdmin) {
      throw new Error("El respaldo no contiene ningún administrador activo.");
    }
    const { password, passwordHash, ...safeUser } = restoredAdmin;
    return {
      token: `local:${restoredAdmin.id}`,
      user: { ...safeUser, active: Boolean(safeUser.active) },
      state: sanitizeUsersForUi(nextState)
    };
  }

  throw new Error("Operación no soportada.");
}

async function detectStorageMode() {
  if (window.location.protocol === "file:") {
    storageMode = "indexeddb";
    return;
  }
  try {
    const resp = await fetch("api/health", { cache: "no-store" });
    const contentType = resp.headers.get("content-type") || "";
    if (resp.ok && contentType.includes("application/json")) {
      const data = await resp.json();
      if (data?.ok && data.engine === "sqlite") {
        storageMode = "sqlite";
        return;
      }
    }
  } catch (_) {
    // Sin servidor Python activo -> usar base de datos del navegador
  }
  storageMode = "indexeddb";
}

function getStorageLabel() {
  if (storageMode === "sqlite") return "SQLite (novavet.db)";
  if (storageMode === "indexeddb") return "IndexedDB (navegador / GitHub Pages)";
  return "Almacenamiento local del navegador (localStorage)";
}

async function apiRequest(path, options = {}) {
  if (storageMode !== "sqlite") {
    return handleLocalApi(path, options);
  }

  const relativePath = path.startsWith("/") ? path.slice(1) : path;
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(relativePath, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && currentUser) {
      logoutLocal();
    }
    throw new Error(data.error || `Error del servidor (${response.status}).`);
  }
  return data;
}

function notify(message, type = "ok") {
  const loginVisible = !document.getElementById("login-view").classList.contains("hidden");
  const banner = document.getElementById(loginVisible ? "login-alert" : "alert-banner");
  if (!banner) return;
  banner.textContent = message;
  banner.className = `alert-banner ${type}`;
  clearTimeout(notify._timer);
  notify._timer = setTimeout(() => {
    banner.className = "alert-banner hidden";
  }, 5000);
}

function getPet(petId) {
  return db.pets.find((p) => Number(p.id) === Number(petId));
}

function getPetName(petId) {
  return getPet(petId)?.name || "Paciente";
}

function getOwnerByPet(petId) {
  const pet = getPet(petId);
  if (!pet) return null;
  return db.owners.find((o) => Number(o.id) === Number(pet.ownerId)) || null;
}

function getOwnerNameByPet(petId) {
  return getOwnerByPet(petId)?.name || "—";
}

function getStatusPillClass(status) {
  if (status === "Confirmada" || status === "Atendida") return "pill-ok";
  if (status === "Cancelada") return "pill-err";
  return "pill-warn";
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim().toLowerCase();
  const password = document.getElementById("login-password").value;

  try {
    const result = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { email, password }
    });
    setAuthToken(result.token);
    db = result.state;
    enterSystem(result.user);
  } catch (err) {
    notify(err.message, "err");
  }
});

function enterSystem(user) {
  currentRole = user.role;
  currentUser = user;
  activeSection = ROLE_MENUS[currentRole][0].id;

  for (const id of ["alert-banner", "login-alert"]) {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = "";
      el.className = "alert-banner hidden";
    }
  }
  clearTimeout(notify._timer);

  document.getElementById("login-view").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
  document.getElementById("active-role-tag").textContent = `● ${ROLE_LABELS[currentRole]}`;
  document.getElementById("session-user").innerHTML =
    `<strong>${escapeHtml(user.name)}</strong><br><span class="muted">${escapeHtml(ROLE_LABELS[currentRole])}</span>`;

  renderMenu();
  renderSection();
}

function logoutLocal() {
  setAuthToken("");
  currentRole = null;
  currentUser = null;
  activeSection = null;
  document.getElementById("app-shell").classList.add("hidden");
  document.getElementById("login-view").classList.remove("hidden");
  document.getElementById("login-form")?.reset();
}

const logoutButton = document.getElementById("logout-btn");
if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      if (authToken) {
        await apiRequest("/api/auth/logout", { method: "POST" });
      }
    } catch (_) {
      // Ignorar errores de red al cerrar sesión localmente
    } finally {
      logoutLocal();
    }
  });
}

function renderMenu() {
  const menu = document.getElementById("nav-menu");
  menu.innerHTML = "";
  const allowedMenu = ROLE_MENUS[currentRole] || [];
  let lastGroup = null;
  allowedMenu.forEach((item) => {
    if (item.group && item.group !== lastGroup) {
      const groupEl = document.createElement("p");
      groupEl.className = "nav-group-label";
      groupEl.textContent = item.group;
      menu.appendChild(groupEl);
      lastGroup = item.group;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `nav-item ${item.id === activeSection ? "active" : ""}`;
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      activeSection = item.id;
      renderMenu();
      renderSection();
    });
    menu.appendChild(btn);
  });
}

function renderSection() {
  if (!currentRole || !currentUser) return;
  const allowedIds = (ROLE_MENUS[currentRole] || []).map((m) => m.id);
  if (!allowedIds.includes(activeSection)) {
    activeSection = allowedIds[0];
  }

  const area = document.getElementById("content-area");
  const titleEl = document.getElementById("view-title");
  const currentMenuItem = ROLE_MENUS[currentRole].find((m) => m.id === activeSection);
  titleEl.textContent = currentMenuItem ? currentMenuItem.label : "Panel";

  const renderers = {
    dashboard: () => renderDashboard(area),
    users: () => renderUsers(area),
    inventory: () => renderInventory(area, true),
    reports: () => renderReports(area),
    agenda: () => renderAgenda(area),
    pet_sheet: () => renderPetSheet(area),
    records: () => renderRecords(area),
    prescriptions: () => renderPrescriptions(area),
    patients: () => renderPatientsWithHistory(area),
    stock_view: () => renderInventory(area, false),
    reception_flow: () => renderReceptionFlow(area),
    appointments_manage: () => renderAppointmentsManage(area),
    search: () => renderSearch(area)
  };

  if (renderers[activeSection]) {
    renderers[activeSection]();
  }
}

// ADMINISTRADOR
function renderDashboard(area) {
  const lowStock = db.inventory.filter((i) => i.stock <= i.minStock).length;
  const activeCitas = db.appointments.filter((a) => a.status !== "Cancelada").length;

  area.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><span>Propietarios activos</span><strong>${db.owners.length}</strong></div>
      <div class="kpi-card"><span>Pacientes registrados</span><strong>${db.pets.length}</strong></div>
      <div class="kpi-card"><span>Citas vigentes</span><strong>${activeCitas}</strong></div>
      <div class="kpi-card"><span>Alertas de inventario</span><strong>${lowStock}</strong></div>
    </div>
    <div class="card">
      <h3>Programación clínica reciente</h3>
      <table>
        <thead><tr><th>Fecha</th><th>Hora</th><th>Paciente</th><th>Propietario</th><th>Veterinario</th><th>Estado</th></tr></thead>
        <tbody>
          ${db.appointments.map((a) => `
            <tr>
              <td>${escapeHtml(a.date)}</td>
              <td>${escapeHtml(a.time)}</td>
              <td><strong>${escapeHtml(getPetName(a.petId))}</strong></td>
              <td>${escapeHtml(getOwnerNameByPet(a.petId))}</td>
              <td>${escapeHtml(a.vetName)}</td>
              <td>
                <span class="pill ${getStatusPillClass(a.status)}">${escapeHtml(a.status)}</span>
                ${a.status === "Cancelada" && a.cancelReason ? `<div class="muted small-note">Motivo: ${escapeHtml(a.cancelReason)}</div>` : ""}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderUsers(area) {
  area.innerHTML = `
    <div class="two-col">
      <div class="card">
        <h3>Registrar colaborador y asignar contraseña</h3>
        <form id="user-form" class="form-stack">
          <label>Nombre completo <input type="text" id="u-name" required /></label>
          <label>Correo institucional <input type="email" id="u-email" placeholder="colaborador@sanfrancisco.vet" required /></label>
          <label>Contraseña asignada <input type="password" id="u-pass" minlength="4" required /></label>
          <label>Sección / Rol asignado
            <select id="u-role">
              <option value="ADMIN">Dirección / Administrador</option>
              <option value="VET">Médico Veterinario</option>
              <option value="RECEP">Recepción y Admisiones</option>
            </select>
          </label>
          <button type="submit" class="btn-primary">Guardar usuario y clave</button>
        </form>
      </div>
      <div class="card">
        <h3>Equipo autorizado</h3>
        <table>
          <thead><tr><th>Colaborador</th><th>Sección</th><th>Estado</th><th>Control</th></tr></thead>
          <tbody>
            ${db.users.map((u) => `
              <tr>
                <td><strong>${escapeHtml(u.name)}</strong><br><span class="muted">${escapeHtml(u.email)}</span></td>
                <td>${escapeHtml(ROLE_LABELS[u.role])}</td>
                <td><span class="pill ${u.active ? "pill-ok" : "pill-err"}">${u.active ? "Activo" : "Suspendido"}</span></td>
                <td><button type="button" class="btn-outline" onclick="toggleUser(${u.id})">${u.active ? "Suspender" : "Habilitar"}</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("user-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await apiRequest("/api/users", {
        method: "POST",
        body: {
          name: document.getElementById("u-name").value.trim(),
          email: document.getElementById("u-email").value.trim().toLowerCase(),
          password: document.getElementById("u-pass").value,
          role: document.getElementById("u-role").value
        }
      });
      db = result.state;
      renderUsers(area);
      notify("Usuario y contraseña guardados en la base de datos.");
    } catch (err) {
      notify(err.message, "err");
    }
  });
}

window.toggleUser = async function (id) {
  if (currentRole !== "ADMIN") return;
  try {
    const result = await apiRequest(`/api/users/${id}/toggle`, {
      method: "PATCH",
      body: {}
    });
    db = result.state;
    renderUsers(document.getElementById("content-area"));
    notify(`Estado de ${result.userName} actualizado.`);
  } catch (err) {
    notify(err.message, "err");
  }
};

function renderInventory(area, canEdit) {
  area.innerHTML = `
    <div class="${canEdit ? "two-col" : ""}">
      ${canEdit ? `
        <div class="card">
          <h3>Alta de insumo o medicamento</h3>
          <form id="inv-add-form" class="form-stack">
            <label>Descripción del producto <input type="text" id="inv-name" required /></label>
            <label>Categoría
              <select id="inv-cat">
                <option value="Medicamentos">Medicamentos</option>
                <option value="Biológicos">Biológicos</option>
                <option value="Insumos">Insumos Quirúrgicos / Curación</option>
              </select>
            </label>
            <label>Existencia inicial <input type="number" id="inv-stock" min="0" value="10" required /></label>
            <label>Stock mínimo de alerta <input type="number" id="inv-min" min="1" value="5" required /></label>
            <button type="submit" class="btn-primary">Registrar en inventario</button>
          </form>
        </div>
      ` : ""}

      <div class="card">
        <h3>${canEdit ? "Control de Existencias" : "Disponibilidad en Bodega (Solo lectura)"}</h3>
        <table>
          <thead><tr><th>Producto</th><th>Categoría</th><th>Existencia</th><th>Mínimo</th><th>Estado</th>${canEdit ? "<th>Movimiento</th>" : ""}</tr></thead>
          <tbody>
            ${db.inventory.map((item) => {
              const isLow = item.stock <= item.minStock;
              return `
                <tr>
                  <td><strong>${escapeHtml(item.item)}</strong></td>
                  <td>${escapeHtml(item.category)}</td>
                  <td>${item.stock}</td>
                  <td>${item.minStock}</td>
                  <td><span class="pill ${isLow ? "pill-err" : "pill-ok"}">${isLow ? "Reabastecer" : "Óptimo"}</span></td>
                  ${canEdit ? `
                    <td class="row-actions">
                      <button type="button" class="btn-secondary" onclick="adjustStock(${item.id}, 1)">+1</button>
                      <button type="button" class="btn-outline" onclick="adjustStock(${item.id}, -1)">-1</button>
                    </td>
                  ` : ""}
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (canEdit) {
    document.getElementById("inv-add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const result = await apiRequest("/api/inventory", {
          method: "POST",
          body: {
            item: document.getElementById("inv-name").value.trim(),
            category: document.getElementById("inv-cat").value,
            stock: Number(document.getElementById("inv-stock").value),
            minStock: Number(document.getElementById("inv-min").value)
          }
        });
        db = result.state;
        renderInventory(area, true);
        notify("Producto incorporado al inventario.");
      } catch (err) {
        notify(err.message, "err");
      }
    });
  }
}

window.adjustStock = async function (id, delta) {
  if (currentRole !== "ADMIN") return;
  try {
    const result = await apiRequest(`/api/inventory/${id}/adjust`, {
      method: "PATCH",
      body: { delta }
    });
    db = result.state;
    renderInventory(document.getElementById("content-area"), true);
    notify(result.lowStock ? `Alerta: ${result.item} requiere reabastecimiento.` : "Existencia actualizada.");
  } catch (err) {
    notify(err.message, "err");
  }
};

function renderReports(area) {
  const confirmed = db.appointments.filter((a) => a.status === "Confirmada").length;
  const attended = db.appointments.filter((a) => a.status === "Atendida").length;
  const cancelled = db.appointments.filter((a) => a.status === "Cancelada").length;
  const lowItems = db.inventory.filter((i) => i.stock <= i.minStock);
  const legacySaved = storageMode === "sqlite" ? localStorage.getItem(LEGACY_STORAGE_KEY) : null;

  area.innerHTML = `
    <div class="two-col">
      <div class="card">
        <h3>Consolidado Operativo y Copias de Seguridad</h3>
        <p class="muted">Motor activo: <strong>${escapeHtml(getStorageLabel())}</strong></p>
        <p class="muted">Confirmadas: <strong>${confirmed}</strong> · Atendidas: <strong>${attended}</strong> · Canceladas: <strong>${cancelled}</strong></p>
        <p class="muted">Historias clínicas archivadas: <strong>${db.records.length}</strong></p>
        <p class="muted">Fórmulas médicas emitidas: <strong>${(db.prescriptions || []).length}</strong></p>
        <div class="row-actions">
          <button type="button" id="export-json-btn" class="btn-primary">Exportar copia de seguridad (.json)</button>
          <label class="btn-outline" style="cursor:pointer; display:inline-block;">
            Cargar respaldo (.json)
            <input type="file" id="import-json-input" accept=".json" class="hidden" />
          </label>
          ${legacySaved ? `<button type="button" id="migrate-legacy-btn" class="btn-secondary">Migrar datos previos del navegador</button>` : ""}
        </div>
      </div>
      <div class="card">
        <h3>Alertas de Reabastecimiento</h3>
        ${lowItems.length === 0
          ? `<p class="pill pill-ok">Niveles de inventario óptimos</p>`
          : `<ul>${lowItems.map((i) => `<li><strong>${escapeHtml(i.item)}</strong>: ${i.stock} unid. (mínimo ${i.minStock})</li>`).join("")}</ul>`
        }
      </div>
    </div>
  `;

  document.getElementById("export-json-btn").addEventListener("click", async () => {
    try {
      const backup = await apiRequest("/api/backup/export");
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SanFrancisco_Respaldo_${getLocalDateString()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("Copia de seguridad descargada.");
    } catch (err) {
      notify(err.message, "err");
    }
  });

  document.getElementById("import-json-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const result = await apiRequest("/api/backup/import", {
          method: "POST",
          body: parsed
        });
        setAuthToken(result.token);
        currentUser = result.user;
        currentRole = result.user.role;
        db = result.state;
        renderReports(area);
        notify("Base de datos restaurada desde el respaldo.");
      } catch (err) {
        notify(err.message || "El archivo seleccionado no es un respaldo válido de novaVet.", "err");
      }
    };
    reader.readAsText(file);
  });

  const migrateBtn = document.getElementById("migrate-legacy-btn");
  if (migrateBtn) {
    migrateBtn.addEventListener("click", async () => {
      try {
        const parsed = JSON.parse(legacySaved);
        const result = await apiRequest("/api/backup/import", {
          method: "POST",
          body: parsed
        });
        setAuthToken(result.token);
        currentUser = result.user;
        currentRole = result.user.role;
        db = result.state;
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        renderReports(area);
        notify("Datos previos del navegador migrados a SQLite.");
      } catch (err) {
        notify(err.message || "No se pudieron migrar los datos previos.", "err");
      }
    });
  }
}

// VETERINARIO
function renderAgenda(area) {
  area.innerHTML = `
    <div class="card">
      <h3>Agenda de Consultas Médicas</h3>
      <table>
        <thead><tr><th>Fecha</th><th>Hora</th><th>Paciente</th><th>Propietario</th><th>Motivo</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          ${db.appointments.map((a) => `
            <tr>
              <td>${escapeHtml(a.date)}</td>
              <td>${escapeHtml(a.time)}</td>
              <td><strong>${escapeHtml(getPetName(a.petId))}</strong></td>
              <td>${escapeHtml(getOwnerNameByPet(a.petId))}</td>
              <td>${escapeHtml(a.reason)}</td>
              <td>
                <span class="pill ${getStatusPillClass(a.status)}">${escapeHtml(a.status)}</span>
                ${a.status === "Cancelada" && a.cancelReason ? `<div class="muted small-note">Motivo: ${escapeHtml(a.cancelReason)}</div>` : ""}
              </td>
              <td class="row-actions">
                ${a.status !== "Atendida" && a.status !== "Cancelada"
                  ? `<button type="button" class="btn-secondary" onclick="markAttended(${a.id})">Finalizar consulta</button>`
                  : ""}
                <button type="button" class="btn-outline" onclick="openPetSheet(${a.petId})">Ficha técnica</button>
                <button type="button" class="btn-outline" onclick="openRecordForPet(${a.petId})">Historia clínica</button>
                <button type="button" class="btn-outline" onclick="openPrescriptionForPet(${a.petId})">Fórmula médica</button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

window.markAttended = async function (id) {
  if (!["VET", "ADMIN"].includes(currentRole)) return;
  try {
    const result = await apiRequest(`/api/appointments/${id}/attend`, {
      method: "PATCH",
      body: {}
    });
    db = result.state;
    renderAgenda(document.getElementById("content-area"));
    notify(`Consulta de ${getPetName(result.petId)} finalizada.`);
  } catch (err) {
    notify(err.message, "err");
  }
};

window.openPetSheet = function (petId) {
  if (!["VET", "ADMIN"].includes(currentRole)) return;
  preselectedPetForSheet = Number(petId);
  activeSection = "pet_sheet";
  renderMenu();
  renderSection();
};

window.openRecordForPet = function (petId) {
  if (!["VET", "ADMIN"].includes(currentRole)) return;
  preselectedPetForRecord = Number(petId);
  activeSection = "records";
  renderMenu();
  renderSection();
};

window.openPrescriptionForPet = function (petId) {
  if (!["VET", "ADMIN"].includes(currentRole)) return;
  preselectedPetForPrescription = Number(petId);
  activeSection = "prescriptions";
  renderMenu();
  renderSection();
};

function buildRecordVitalsPills(r) {
  const parts = [];
  if (r.weight) parts.push(`Peso: ${r.weight}`);
  if (r.temperature) parts.push(`Temp: ${r.temperature}`);
  if (r.heartRate) parts.push(`FC: ${r.heartRate}`);
  if (r.respRate) parts.push(`FR: ${r.respRate}`);
  if (parts.length === 0) return "";
  return `<div class="rx-vitals-row">${parts.map((p) => `<span class="pill">${escapeHtml(p)}</span>`).join("")}</div>`;
}

function buildRecordDetailsHtml(r) {
  return `
    ${r.reason ? `<p class="nv-preline"><strong>Motivo de consulta:</strong> ${escapeHtml(r.reason)}</p>` : ""}
    ${buildRecordVitalsPills(r)}
    ${r.physicalExam ? `<p class="nv-preline"><strong>Examen físico y hallazgos:</strong> ${escapeHtml(r.physicalExam)}</p>` : ""}
    <p class="nv-preline"><strong>Anamnesis y diagnóstico:</strong> ${escapeHtml(r.diagnosis)}</p>
    <p class="nv-preline"><strong>Prescripción y tratamiento:</strong> ${escapeHtml(r.prescription)}</p>
    ${r.observations ? `<p class="nv-preline"><strong>Seguimiento / Recomendaciones:</strong> ${escapeHtml(r.observations)}</p>` : ""}
  `;
}

function renderRecords(area) {
  const selectedId = preselectedPetForRecord || db.pets[0]?.id;
  preselectedPetForRecord = null;
  const hasPets = db.pets.length > 0;
  let filterPetId = "ALL";

  const drawRecordsList = () => {
    const listEl = document.getElementById("records-list-container");
    if (!listEl) return;
    const filtered = filterPetId === "ALL"
      ? db.records
      : db.records.filter((r) => Number(r.petId) === Number(filterPetId));
    listEl.innerHTML = filtered.length === 0
      ? `<p class="muted">Sin evoluciones clínicas registradas para este criterio.</p>`
      : filtered.map((r) => `
        <div class="rx-item">
          <div class="rx-item-head">
            <div>
              <strong>${escapeHtml(getPetName(r.petId))}</strong> · <span class="muted">${escapeHtml(r.date)} · ${escapeHtml(r.vetName)}</span>
            </div>
            <button type="button" class="btn-outline no-print" onclick="printClinicalRecord(${r.id})">Ver / Imprimir</button>
          </div>
          ${buildRecordDetailsHtml(r)}
        </div>
      `).join("");
  };

  area.innerHTML = `
    <div class="two-col">
      <div class="card no-print">
        <h3>Evolución Clínica y Atención del Paciente</h3>
        <form id="record-form" class="form-stack">
          <label>Paciente
            <select id="rec-pet">
              ${db.pets.map((p) => `<option value="${p.id}" ${Number(p.id) === Number(selectedId) ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.species)} · ${escapeHtml(getOwnerNameByPet(p.id))})</option>`).join("")}
            </select>
          </label>
          <label>Motivo de consulta
            <input type="text" id="rec-reason" placeholder="Ej. Decaimiento, control postoperatorio, vacunación..." />
          </label>
          <div class="rx-grid-2">
            <label>Peso actual
              <input type="text" id="rec-weight" placeholder="Ej. 14.5 kg" />
            </label>
            <label>Temperatura
              <input type="text" id="rec-temp" placeholder="Ej. 38.5 °C" />
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Frecuencia cardíaca
              <input type="text" id="rec-hr" placeholder="Ej. 95 lpm" />
            </label>
            <label>Frecuencia respiratoria
              <input type="text" id="rec-rr" placeholder="Ej. 24 rpm" />
            </label>
          </div>
          <label>Examen físico y hallazgos clínicos
            <textarea id="rec-exam" rows="2" placeholder="Mucosas, auscultación, palpación, estado general..."></textarea>
          </label>
          <label>Anamnesis y diagnóstico <textarea id="rec-diag" rows="2" required></textarea></label>
          <label>Prescripción y tratamiento <textarea id="rec-presc" rows="2" required></textarea></label>
          <label>Plan de seguimiento / Recomendaciones
            <textarea id="rec-obs" rows="2" placeholder="Próximo control, signos de alarma, cuidados en casa..."></textarea>
          </label>
          <div class="row-actions">
            <button type="submit" class="btn-primary">Archivar en historia clínica</button>
            ${hasPets ? `<button type="button" id="open-pet-sheet-from-rec" class="btn-outline">Ver ficha técnica</button>` : ""}
          </div>
        </form>
      </div>
      <div class="card">
        <div class="rx-item-head record-card-head">
          <h3>Historial Médico Registrado</h3>
          ${hasPets ? `<button type="button" id="print-selected-history-btn" class="btn-outline no-print">Imprimir historial</button>` : ""}
        </div>
        ${hasPets ? `
          <label class="nv-inline-filter no-print">
            <span>Filtrar historial por paciente</span>
            <select id="rec-filter-pet">
              <option value="ALL">Todos los pacientes (${db.records.length})</option>
              ${db.pets.map((p) => {
                const count = db.records.filter((r) => Number(r.petId) === Number(p.id)).length;
                return `<option value="${p.id}">${escapeHtml(p.name)} (${count})</option>`;
              }).join("")}
            </select>
          </label>
        ` : ""}
        <div id="records-list-container"></div>
      </div>
    </div>
  `;

  drawRecordsList();

  const filterSelect = document.getElementById("rec-filter-pet");
  if (filterSelect) {
    filterSelect.addEventListener("change", () => {
      filterPetId = filterSelect.value;
      drawRecordsList();
    });
  }

  const openSheetBtn = document.getElementById("open-pet-sheet-from-rec");
  if (openSheetBtn) {
    openSheetBtn.addEventListener("click", () => {
      const petId = Number(document.getElementById("rec-pet").value);
      window.openPetSheet(petId);
    });
  }

  const printHistoryBtn = document.getElementById("print-selected-history-btn");
  if (printHistoryBtn) {
    printHistoryBtn.addEventListener("click", () => {
      const petId = filterPetId !== "ALL"
        ? Number(filterPetId)
        : Number(document.getElementById("rec-pet").value);
      window.printPatientHistory(petId);
    });
  }

  document.getElementById("record-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const petId = Number(document.getElementById("rec-pet").value);
      const result = await apiRequest("/api/records", {
        method: "POST",
        body: {
          petId,
          date: getLocalDateString(),
          reason: document.getElementById("rec-reason").value.trim(),
          weight: document.getElementById("rec-weight").value.trim(),
          temperature: document.getElementById("rec-temp").value.trim(),
          heartRate: document.getElementById("rec-hr").value.trim(),
          respRate: document.getElementById("rec-rr").value.trim(),
          physicalExam: document.getElementById("rec-exam").value.trim(),
          diagnosis: document.getElementById("rec-diag").value.trim(),
          prescription: document.getElementById("rec-presc").value.trim(),
          observations: document.getElementById("rec-obs").value.trim()
        }
      });
      db = result.state;
      preselectedPetForRecord = petId;
      renderRecords(area);
      notify("Historia clínica archivada en la base de datos.");
    } catch (err) {
      notify(err.message, "err");
    }
  });
}

function renderPrescriptions(area) {
  const selectedId = preselectedPetForPrescription || db.pets[0]?.id;
  preselectedPetForPrescription = null;
  const prescriptions = db.prescriptions || [];

  area.innerHTML = `
    <div class="two-col">
      <div class="card">
        <h3>Emitir Fórmula Médica</h3>
        <form id="prescription-form" class="form-stack">
          <label>Paciente
            <select id="rx-pet">
              ${db.pets.map((p) => `<option value="${p.id}" ${Number(p.id) === Number(selectedId) ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.species)} · ${escapeHtml(getOwnerNameByPet(p.id))})</option>`).join("")}
            </select>
          </label>
          <label>Medicamento / Principio activo
            <input type="text" id="rx-med" placeholder="Ej. Amoxicilina + Ácido Clavulánico 250mg" required />
          </label>
          <div class="rx-grid-2">
            <label>Dosis
              <input type="text" id="rx-dosage" placeholder="Ej. 1 tableta / 5 ml" required />
            </label>
            <label>Vía de administración
              <select id="rx-route">
                <option value="Oral">Oral</option>
                <option value="Tópica">Tópica</option>
                <option value="Inyectable">Inyectable</option>
                <option value="Oftálmica">Oftálmica</option>
                <option value="Ótica">Ótica</option>
                <option value="Otra">Otra</option>
              </select>
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Frecuencia
              <input type="text" id="rx-freq" placeholder="Ej. Cada 12 horas" required />
            </label>
            <label>Duración del tratamiento
              <input type="text" id="rx-duration" placeholder="Ej. 7 días" required />
            </label>
          </div>
          <label>Indicaciones y recomendaciones
            <textarea id="rx-instr" rows="2" placeholder="Ej. Administrar después de los alimentos. Mantener hidratación."></textarea>
          </label>
          <button type="submit" class="btn-primary">Emitir fórmula médica</button>
        </form>
      </div>

      <div class="card">
        <h3>Fórmulas Médicas Emitidas</h3>
        ${prescriptions.length === 0
          ? `<p class="muted">No hay fórmulas médicas emitidas aún.</p>`
          : prescriptions.map((pr) => `
            <div class="session-badge rx-item">
              <div class="rx-item-head">
                <div>
                  <strong>${escapeHtml(getPetName(pr.petId))}</strong> · <span class="muted">${escapeHtml(pr.date)} · ${escapeHtml(pr.vetName)}</span>
                </div>
                <button type="button" class="btn-outline" onclick="printPrescription(${pr.id})">Ver / Imprimir</button>
              </div>
              <p><strong>Medicamento:</strong> ${escapeHtml(pr.medication)}</p>
              <p><strong>Posología:</strong> ${escapeHtml(pr.dosage)} · ${escapeHtml(pr.route)} · ${escapeHtml(pr.frequency)} durante ${escapeHtml(pr.duration)}</p>
              ${pr.instructions ? `<p><strong>Indicaciones:</strong> ${escapeHtml(pr.instructions)}</p>` : ""}
            </div>
          `).join("")
        }
      </div>
    </div>
  `;

  document.getElementById("prescription-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await apiRequest("/api/prescriptions", {
        method: "POST",
        body: {
          petId: Number(document.getElementById("rx-pet").value),
          date: getLocalDateString(),
          medication: document.getElementById("rx-med").value.trim(),
          dosage: document.getElementById("rx-dosage").value.trim(),
          route: document.getElementById("rx-route").value,
          frequency: document.getElementById("rx-freq").value.trim(),
          duration: document.getElementById("rx-duration").value.trim(),
          instructions: document.getElementById("rx-instr").value.trim()
        }
      });
      db = result.state;
      renderPrescriptions(area);
      notify("Fórmula médica emitida y guardada correctamente.");
    } catch (err) {
      notify(err.message, "err");
    }
  });
}

function openPrintSheetModal({
  eyebrow = "VETERINARIA SAN FRANCISCO DE ASÍS · NOVAVET",
  title,
  dateLabel,
  dateValue,
  pet,
  owner,
  bodyHtml,
  footerHtml
}) {
  const petName = pet?.name || "Paciente";
  openModal(`
    <div class="rx-print-sheet" id="rx-print-sheet">
      <div class="rx-print-header">
        <div>
          <p class="rx-clinic-eyebrow">${escapeHtml(eyebrow)}</p>
          <h3>${escapeHtml(title)}</h3>
        </div>
        <div class="rx-print-date">
          <span>${escapeHtml(dateLabel)}</span>
          <strong>${escapeHtml(dateValue)}</strong>
        </div>
      </div>

      <div class="rx-meta-grid">
        <div><strong>Paciente:</strong> ${escapeHtml(petName)}</div>
        <div><strong>Especie / Raza:</strong> ${escapeHtml(pet?.species || "—")} · ${escapeHtml(pet?.breed || "—")} (${escapeHtml(pet?.age || "—")})</div>
        <div><strong>Propietario:</strong> ${escapeHtml(owner?.name || "—")}</div>
        <div><strong>Teléfono:</strong> ${escapeHtml(owner?.phone || "—")}</div>
      </div>

      ${bodyHtml}

      <div class="rx-print-footer">
        ${footerHtml}
      </div>
    </div>
    <div class="row-actions nv-modal-actions no-print">
      <button type="button" class="btn-primary" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="btn-outline" onclick="closeModal()">Cerrar</button>
    </div>
  `, { isPrintModal: true });
}

window.printClinicalRecord = function (recordId) {
  const record = (db.records || []).find((item) => Number(item.id) === Number(recordId));
  if (!record) return;
  const pet = getPet(record.petId);
  const owner = getOwnerByPet(record.petId);

  openPrintSheetModal({
    title: `Historia Clínica Veterinaria #${record.id}`,
    dateLabel: "Fecha de atención",
    dateValue: record.date,
    pet,
    owner,
    bodyHtml: `
      <div class="rx-body-box">
        ${buildRecordDetailsHtml(record)}
      </div>
    `,
    footerHtml: `<p>Médico Veterinario tratante: <strong>${escapeHtml(record.vetName)}</strong></p>`
  });
};

window.printPatientHistory = function (petId) {
  const pet = getPet(petId);
  if (!pet) return;
  const owner = getOwnerByPet(petId);
  const records = (db.records || []).filter((r) => Number(r.petId) === Number(petId));
  const prescriptions = (db.prescriptions || []).filter((pr) => Number(pr.petId) === Number(petId));

  if (records.length === 0 && prescriptions.length === 0) {
    notify("Este paciente aún no tiene registros en su historia clínica.", "warn");
    return;
  }

  const profileSummaryParts = [
    pet.sex ? `Sexo: ${pet.sex}` : "",
    pet.reproductiveStatus ? `Estado: ${pet.reproductiveStatus}` : "",
    pet.weight ? `Peso: ${pet.weight}` : "",
    pet.allergies ? `Alergias: ${pet.allergies}` : "",
    pet.chronicConditions ? `Antecedentes: ${pet.chronicConditions}` : ""
  ].filter(Boolean);

  const profileHtml = profileSummaryParts.length > 0
    ? `<div class="rx-body-box rx-history-entry">${profileSummaryParts.map((item) => `<p>${escapeHtml(item)}</p>`).join("")}</div>`
    : "";

  const recordsHtml = records.length > 0
    ? records.map((r) => `
        <div class="rx-body-box rx-history-entry">
          <div class="rx-history-entry-head">
            <strong>Evolución Clínica #${escapeHtml(r.id)}</strong>
            <span class="muted">${escapeHtml(r.date)} · ${escapeHtml(r.vetName)}</span>
          </div>
          ${buildRecordDetailsHtml(r)}
        </div>
      `).join("")
    : `<div class="rx-body-box"><p class="muted">Sin evoluciones clínicas registradas.</p></div>`;

  const prescriptionsHtml = prescriptions.length > 0
    ? `
      <h4 class="rx-section-subtitle">Fórmulas Médicas Emitidas</h4>
      ${prescriptions.map((pr) => `
        <div class="rx-body-box rx-history-entry">
          <div class="rx-history-entry-head">
            <strong>Fórmula #${escapeHtml(pr.id)} · ${escapeHtml(pr.medication)}</strong>
            <span class="muted">${escapeHtml(pr.date)} · ${escapeHtml(pr.vetName)}</span>
          </div>
          <p><strong>Posología:</strong> ${escapeHtml(pr.dosage)} · ${escapeHtml(pr.route)} · ${escapeHtml(pr.frequency)} durante ${escapeHtml(pr.duration)}</p>
          ${pr.instructions ? `<p class="nv-preline"><strong>Indicaciones:</strong> ${escapeHtml(pr.instructions)}</p>` : ""}
        </div>
      `).join("")}
    `
    : "";

  openPrintSheetModal({
    title: `Historia Clínica Completa — ${pet.name}`,
    dateLabel: "Fecha de impresión",
    dateValue: getLocalDateString(),
    pet,
    owner,
    bodyHtml: `
      ${profileHtml ? `<h4 class="rx-section-subtitle">Datos Clínicos de Base</h4>${profileHtml}` : ""}
      <h4 class="rx-section-subtitle">Evoluciones Clínicas</h4>
      ${recordsHtml}
      ${prescriptionsHtml}
    `,
    footerHtml: `<p>Evoluciones registradas: <strong>${records.length}</strong>${prescriptions.length ? ` · Fórmulas emitidas: <strong>${prescriptions.length}</strong>` : ""} · Generado por: <strong>${escapeHtml(currentUser?.name || "Equipo Veterinario")}</strong></p>`
  });
};

window.printPetSheet = function (petId) {
  const pet = getPet(petId);
  if (!pet) return;
  const owner = getOwnerByPet(petId);
  const records = (db.records || []).filter((r) => Number(r.petId) === Number(petId));
  const prescriptions = (db.prescriptions || []).filter((pr) => Number(pr.petId) === Number(petId));

  openPrintSheetModal({
    title: `Ficha Técnica del Animal — ${pet.name}`,
    dateLabel: "Fecha de emisión",
    dateValue: getLocalDateString(),
    pet,
    owner,
    bodyHtml: `
      <h4 class="rx-section-subtitle">Identificación y Características Físicas</h4>
      <div class="rx-body-box rx-history-entry">
        <div class="rx-meta-grid" style="margin-bottom:0;">
          <div><strong>Sexo:</strong> ${escapeHtml(pet.sex || "No especificado")}</div>
          <div><strong>Estado reproductivo:</strong> ${escapeHtml(pet.reproductiveStatus || "No especificado")}</div>
          <div><strong>Peso actual:</strong> ${escapeHtml(pet.weight || "No registrado")}</div>
          <div><strong>Color / Señas:</strong> ${escapeHtml(pet.color || "No registrado")}</div>
          <div><strong>Fecha de nacimiento:</strong> ${escapeHtml(pet.birthDate || "No registrada")}</div>
          <div><strong>Microchip / ID:</strong> ${escapeHtml(pet.microchip || "No registrado")}</div>
          <div><strong>Dirección propietario:</strong> ${escapeHtml(owner?.address || "No registrada")}</div>
        </div>
      </div>

      <h4 class="rx-section-subtitle">Perfil Clínico y Cuidados</h4>
      <div class="rx-body-box rx-history-entry">
        <p class="nv-preline"><strong>Alergias conocidas:</strong> ${escapeHtml(pet.allergies || "Ninguna registrada")}</p>
        <p class="nv-preline"><strong>Antecedentes / Condiciones crónicas:</strong> ${escapeHtml(pet.chronicConditions || "Ninguna registrada")}</p>
        <p class="nv-preline"><strong>Vacunación y desparasitación:</strong> ${escapeHtml(pet.vaccinationStatus || "Sin datos registrados")}</p>
        <p class="nv-preline"><strong>Dieta y alimentación:</strong> ${escapeHtml(pet.diet || "No especificada")}</p>
        ${pet.notes ? `<p class="nv-preline"><strong>Observaciones y comportamiento:</strong> ${escapeHtml(pet.notes)}</p>` : ""}
      </div>
    `,
    footerHtml: `<p>Evoluciones registradas: <strong>${records.length}</strong> · Fórmulas emitidas: <strong>${prescriptions.length}</strong> · Emitida por: <strong>${escapeHtml(currentUser?.name || "Equipo Veterinario")}</strong></p>`
  });
};

function renderPetSheet(area) {
  if (db.pets.length === 0) {
    area.innerHTML = `<div class="card"><h3>Ficha Técnica del Animal</h3><p class="muted">No hay pacientes registrados todavía. Registra un paciente desde Admisión.</p></div>`;
    return;
  }

  const selectedId = preselectedPetForSheet || db.pets[0].id;
  preselectedPetForSheet = null;
  const pet = getPet(selectedId) || db.pets[0];
  const owner = getOwnerByPet(pet.id);
  const petRecords = (db.records || []).filter((r) => Number(r.petId) === Number(pet.id));
  const petPrescriptions = (db.prescriptions || []).filter((pr) => Number(pr.petId) === Number(pet.id));
  const petAppts = (db.appointments || []).filter((a) => Number(a.petId) === Number(pet.id));

  area.innerHTML = `
    <div class="card no-print" style="margin-bottom:18px;">
      <div class="rx-item-head record-card-head">
        <div>
          <h3 style="margin-bottom:4px;">Seleccionar Paciente</h3>
          <p class="muted">Propietario: <strong>${escapeHtml(owner?.name || "—")}</strong> · Tel: ${escapeHtml(owner?.phone || "—")} · Dir: ${escapeHtml(owner?.address || "No registrada")}</p>
        </div>
        <div class="row-actions">
          <select id="sheet-pet-select" aria-label="Seleccionar paciente">
            ${db.pets.map((p) => `<option value="${p.id}" ${Number(p.id) === Number(pet.id) ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.species)} · ${escapeHtml(getOwnerNameByPet(p.id))})</option>`).join("")}
          </select>
          <button type="button" class="btn-outline" onclick="printPetSheet(${pet.id})">Imprimir ficha técnica</button>
          <button type="button" class="btn-outline" onclick="printPatientHistory(${pet.id})">Imprimir historial médico</button>
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <h3>Ficha Técnica de ${escapeHtml(pet.name)}</h3>
        <form id="pet-sheet-form" class="form-stack">
          <div class="rx-grid-2">
            <label>Nombre del paciente
              <input type="text" id="ps-name" value="${escapeHtml(pet.name)}" required />
            </label>
            <label>Especie
              <select id="ps-species">
                ${["Canino", "Felino", "Ave", "Exótico", "Otro"].map((sp) => `<option value="${sp}" ${pet.species === sp ? "selected" : ""}>${sp}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Raza
              <input type="text" id="ps-breed" value="${escapeHtml(pet.breed)}" required />
            </label>
            <label>Edad
              <input type="text" id="ps-age" value="${escapeHtml(pet.age)}" required />
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Sexo
              <select id="ps-sex">
                ${["", "Macho", "Hembra"].map((sx) => `<option value="${sx}" ${(pet.sex || "") === sx ? "selected" : ""}>${sx || "No especificado"}</option>`).join("")}
              </select>
            </label>
            <label>Estado reproductivo
              <select id="ps-repro">
                ${["", "Entero", "Esterilizado / Castrado"].map((rs) => `<option value="${rs}" ${(pet.reproductiveStatus || "") === rs ? "selected" : ""}>${rs || "No especificado"}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Peso actual
              <input type="text" id="ps-weight" value="${escapeHtml(pet.weight || "")}" placeholder="Ej. 14.5 kg" />
            </label>
            <label>Fecha de nacimiento
              <input type="date" id="ps-birthdate" value="${escapeHtml(pet.birthDate || "")}" />
            </label>
          </div>
          <div class="rx-grid-2">
            <label>Color / Señas particulares
              <input type="text" id="ps-color" value="${escapeHtml(pet.color || "")}" placeholder="Ej. Dorado con mancha blanca" />
            </label>
            <label>Microchip / Identificación
              <input type="text" id="ps-microchip" value="${escapeHtml(pet.microchip || "")}" placeholder="Código o collar ID" />
            </label>
          </div>
          <label>Alergias conocidas
            <textarea id="ps-allergies" rows="2" placeholder="Medicamentos, alimentos o factores ambientales...">${escapeHtml(pet.allergies || "")}</textarea>
          </label>
          <label>Antecedentes y condiciones crónicas
            <textarea id="ps-chronic" rows="2" placeholder="Cirugías previas, enfermedades crónicas, hospitalizaciones...">${escapeHtml(pet.chronicConditions || "")}</textarea>
          </label>
          <label>Esquema de vacunación y desparasitación
            <textarea id="ps-vaccines" rows="2" placeholder="Últimas vacunas aplicadas, refuerzos pendientes...">${escapeHtml(pet.vaccinationStatus || "")}</textarea>
          </label>
          <label>Dieta y alimentación
            <input type="text" id="ps-diet" value="${escapeHtml(pet.diet || "")}" placeholder="Ej. Concentrado hipoalergénico, 2 veces al día" />
          </label>
          <label>Observaciones generales y comportamiento
            <textarea id="ps-notes" rows="2" placeholder="Temperamento en consulta, cuidados especiales...">${escapeHtml(pet.notes || "")}</textarea>
          </label>
          <button type="submit" class="btn-primary no-print">Guardar ficha técnica</button>
        </form>
      </div>

      <div class="card">
        <div class="rx-item-head record-card-head">
          <h3>Resumen Clínico del Paciente</h3>
          <div class="row-actions no-print">
            <button type="button" class="btn-secondary" onclick="openRecordForPet(${pet.id})">+ Nueva evolución</button>
            <button type="button" class="btn-outline" onclick="openPrescriptionForPet(${pet.id})">+ Fórmula</button>
          </div>
        </div>
        <div class="kpi-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom:16px;">
          <div class="kpi-card"><span>Evoluciones clínicas</span><strong>${petRecords.length}</strong></div>
          <div class="kpi-card"><span>Fórmulas emitidas</span><strong>${petPrescriptions.length}</strong></div>
          <div class="kpi-card"><span>Citas registradas</span><strong>${petAppts.length}</strong></div>
          <div class="kpi-card"><span>Peso registrado</span><strong>${escapeHtml(pet.weight || "—")}</strong></div>
        </div>

        <h4 class="rx-section-subtitle">Últimas Evoluciones Clínicas</h4>
        ${petRecords.length === 0
          ? `<p class="muted">Sin evoluciones clínicas registradas para ${escapeHtml(pet.name)}.</p>`
          : petRecords.map((r) => `
            <div class="rx-item">
              <div class="rx-item-head">
                <div><strong>Evolución #${escapeHtml(r.id)}</strong> · <span class="muted">${escapeHtml(r.date)} · ${escapeHtml(r.vetName)}</span></div>
                <button type="button" class="btn-outline no-print" onclick="printClinicalRecord(${r.id})">Ver / Imprimir</button>
              </div>
              ${buildRecordDetailsHtml(r)}
            </div>
          `).join("")
        }

        ${petPrescriptions.length > 0 ? `
          <h4 class="rx-section-subtitle">Fórmulas Médicas Recientes</h4>
          ${petPrescriptions.map((pr) => `
            <div class="rx-item">
              <div class="rx-item-head">
                <div><strong>${escapeHtml(pr.medication)}</strong> · <span class="muted">${escapeHtml(pr.date)}</span></div>
                <button type="button" class="btn-outline no-print" onclick="printPrescription(${pr.id})">Ver / Imprimir</button>
              </div>
              <p><strong>Posología:</strong> ${escapeHtml(pr.dosage)} · ${escapeHtml(pr.route)} · ${escapeHtml(pr.frequency)} (${escapeHtml(pr.duration)})</p>
            </div>
          `).join("")}
        ` : ""}
      </div>
    </div>
  `;

  document.getElementById("sheet-pet-select").addEventListener("change", (e) => {
    preselectedPetForSheet = Number(e.target.value);
    renderPetSheet(area);
  });

  document.getElementById("pet-sheet-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await apiRequest(`/api/pets/${pet.id}`, {
        method: "PATCH",
        body: {
          name: document.getElementById("ps-name").value.trim(),
          species: document.getElementById("ps-species").value,
          breed: document.getElementById("ps-breed").value.trim(),
          age: document.getElementById("ps-age").value.trim(),
          sex: document.getElementById("ps-sex").value,
          reproductiveStatus: document.getElementById("ps-repro").value,
          weight: document.getElementById("ps-weight").value.trim(),
          birthDate: document.getElementById("ps-birthdate").value,
          color: document.getElementById("ps-color").value.trim(),
          microchip: document.getElementById("ps-microchip").value.trim(),
          allergies: document.getElementById("ps-allergies").value.trim(),
          chronicConditions: document.getElementById("ps-chronic").value.trim(),
          vaccinationStatus: document.getElementById("ps-vaccines").value.trim(),
          diet: document.getElementById("ps-diet").value.trim(),
          notes: document.getElementById("ps-notes").value.trim()
        }
      });
      db = result.state;
      preselectedPetForSheet = pet.id;
      renderPetSheet(area);
      notify(`Ficha técnica de ${pet.name} actualizada correctamente.`);
    } catch (err) {
      notify(err.message, "err");
    }
  });
}

window.printPrescription = function (rxId) {
  const pr = (db.prescriptions || []).find((item) => Number(item.id) === Number(rxId));
  if (!pr) return;
  const pet = getPet(pr.petId);
  const owner = getOwnerByPet(pr.petId);

  openPrintSheetModal({
    title: `Fórmula Médica Veterinaria #${pr.id}`,
    dateLabel: "Fecha de emisión",
    dateValue: pr.date,
    pet,
    owner,
    bodyHtml: `
      <div class="rx-body-box">
        <p><strong>Rx / Medicamento:</strong> ${escapeHtml(pr.medication)}</p>
        <p><strong>Dosis:</strong> ${escapeHtml(pr.dosage)}</p>
        <p><strong>Vía de administración:</strong> ${escapeHtml(pr.route)}</p>
        <p><strong>Frecuencia:</strong> ${escapeHtml(pr.frequency)}</p>
        <p><strong>Duración:</strong> ${escapeHtml(pr.duration)}</p>
        ${pr.instructions ? `<p class="nv-preline"><strong>Indicaciones especiales:</strong> ${escapeHtml(pr.instructions)}</p>` : ""}
      </div>
    `,
    footerHtml: `<p>Médico Veterinario tratante: <strong>${escapeHtml(pr.vetName)}</strong></p>`
  });
};

function renderPatientsWithHistory(area) {
  area.innerHTML = `
    <div class="card">
      <h3>Pacientes y Resumen Clínico</h3>
      <table>
        <thead><tr><th>Paciente</th><th>Especie / Raza</th><th>Propietario</th><th>Evoluciones</th><th class="no-print">Acciones</th></tr></thead>
        <tbody>
          ${db.pets.map((p) => {
            const count = db.records.filter((r) => Number(r.petId) === Number(p.id)).length;
            return `
              <tr>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td>${escapeHtml(p.species)} · ${escapeHtml(p.breed)} (${escapeHtml(p.age)})</td>
                <td>${escapeHtml(getOwnerNameByPet(p.id))}</td>
                <td>${count} registro(s)</td>
                <td class="row-actions no-print">
                  <button type="button" class="btn-outline" onclick="openPetSheet(${p.id})">Ficha técnica</button>
                  <button type="button" class="btn-outline" onclick="printPatientHistory(${p.id})">Ver / Imprimir historial</button>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// RECEPCIÓN
function renderReceptionFlow(area) {
  const vets = db.users.filter((u) => u.role === "VET" && u.active);
  const vetOptions = vets.length ? vets.map((v) => v.name) : ["Dra. Valentina Ríos"];

  area.innerHTML = `
    <div class="two-col">
      <div class="card">
        <h3>1. Admisión de Propietario y Paciente</h3>
        <form id="owner-pet-form" class="form-stack">
          <label>Nombre completo del propietario <input type="text" id="ow-name" required /></label>
          <label>Teléfono de contacto <input type="text" id="ow-phone" required /></label>
          <label>Dirección de residencia <input type="text" id="ow-address" placeholder="Opcional" /></label>
          <label>Nombre del paciente (mascota) <input type="text" id="pet-name" required /></label>
          <label>Especie
            <select id="pet-species">
              <option value="Canino">Canino</option>
              <option value="Felino">Felino</option>
              <option value="Ave">Ave</option>
              <option value="Exótico">Exótico</option>
              <option value="Otro">Otro</option>
            </select>
          </label>
          <label>Raza <input type="text" id="pet-breed" placeholder="Ej. Criollo, French Poodle" required /></label>
          <label>Edad <input type="text" id="pet-age" placeholder="Ej. 2 años" required /></label>
          <details class="nv-details-box">
            <summary>Ficha técnica inicial del animal (opcional)</summary>
            <div class="form-stack" style="margin-top:10px;">
              <div class="rx-grid-2">
                <label>Sexo
                  <select id="pet-sex">
                    <option value="">No especificado</option>
                    <option value="Macho">Macho</option>
                    <option value="Hembra">Hembra</option>
                  </select>
                </label>
                <label>Estado reproductivo
                  <select id="pet-repro">
                    <option value="">No especificado</option>
                    <option value="Entero">Entero</option>
                    <option value="Esterilizado / Castrado">Esterilizado / Castrado</option>
                  </select>
                </label>
              </div>
              <div class="rx-grid-2">
                <label>Peso actual <input type="text" id="pet-weight" placeholder="Ej. 12.5 kg" /></label>
                <label>Fecha de nacimiento <input type="date" id="pet-birthdate" /></label>
              </div>
              <div class="rx-grid-2">
                <label>Color / Señas <input type="text" id="pet-color" placeholder="Ej. Negro con pecho blanco" /></label>
                <label>Microchip / ID <input type="text" id="pet-microchip" placeholder="Opcional" /></label>
              </div>
              <label>Alergias conocidas <input type="text" id="pet-allergies" placeholder="Ej. Penicilina, ninguna conocida" /></label>
              <label>Observaciones iniciales <textarea id="pet-notes" rows="2" placeholder="Dieta, vacunas previas, temperamento..."></textarea></label>
            </div>
          </details>
          <button type="submit" class="btn-primary">Guardar ficha de admisión</button>
        </form>
      </div>

      <div class="card">
        <h3>2. Agendamiento de Cita (Control anti-traslape)</h3>
        <form id="appt-form" class="form-stack">
          <label>Paciente y propietario
            <select id="ap-pet">
              ${db.pets.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} — Prop: ${escapeHtml(getOwnerNameByPet(p.id))}</option>`).join("")}
            </select>
          </label>
          <label>Médico veterinario
            <select id="ap-vet">
              ${vetOptions.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}
            </select>
          </label>
          <label>Fecha <input type="date" id="ap-date" min="${getLocalDateString()}" value="${getLocalDateString()}" required /></label>
          <label>Hora <input type="time" id="ap-time" value="11:30" required /></label>
          <label>Motivo de atención <input type="text" id="ap-reason" placeholder="Vacunación, consulta general, control..." required /></label>
          <button type="submit" class="btn-primary">Confirmar cita</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById("owner-pet-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await apiRequest("/api/admissions", {
        method: "POST",
        body: {
          ownerName: document.getElementById("ow-name").value.trim(),
          phone: document.getElementById("ow-phone").value.trim(),
          address: document.getElementById("ow-address").value.trim() || "No registrada",
          petName: document.getElementById("pet-name").value.trim(),
          species: document.getElementById("pet-species").value,
          breed: document.getElementById("pet-breed").value.trim(),
          age: document.getElementById("pet-age").value.trim(),
          sex: document.getElementById("pet-sex").value,
          reproductiveStatus: document.getElementById("pet-repro").value,
          weight: document.getElementById("pet-weight").value.trim(),
          birthDate: document.getElementById("pet-birthdate").value,
          color: document.getElementById("pet-color").value.trim(),
          microchip: document.getElementById("pet-microchip").value.trim(),
          allergies: document.getElementById("pet-allergies").value.trim(),
          notes: document.getElementById("pet-notes").value.trim()
        }
      });
      db = result.state;
      renderReceptionFlow(area);
      notify("Ficha de admisión guardada en la base de datos.");
    } catch (err) {
      notify(err.message, "err");
    }
  });

  document.getElementById("appt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await apiRequest("/api/appointments", {
        method: "POST",
        body: {
          petId: Number(document.getElementById("ap-pet").value),
          vetName: document.getElementById("ap-vet").value,
          date: document.getElementById("ap-date").value,
          time: document.getElementById("ap-time").value,
          reason: document.getElementById("ap-reason").value.trim()
        }
      });
      db = result.state;
      renderReceptionFlow(area);
      notify("Cita confirmada en agenda.");
    } catch (err) {
      notify(err.message, "err");
    }
  });
}

function renderAppointmentsManage(area) {
  area.innerHTML = `
    <div class="card">
      <h3>Control de Turnos Programados</h3>
      <table>
        <thead><tr><th>Fecha</th><th>Hora</th><th>Paciente</th><th>Veterinario</th><th>Estado</th><th>Motivo de cancelación</th><th>Acciones</th></tr></thead>
        <tbody>
          ${db.appointments.map((a) => `
            <tr>
              <td>${escapeHtml(a.date)}</td>
              <td>${escapeHtml(a.time)}</td>
              <td><strong>${escapeHtml(getPetName(a.petId))}</strong></td>
              <td>${escapeHtml(a.vetName)}</td>
              <td><span class="pill ${getStatusPillClass(a.status)}">${escapeHtml(a.status)}</span></td>
              <td>${a.status === "Cancelada" ? escapeHtml(a.cancelReason || "Sin motivo registrado") : "—"}</td>
              <td class="row-actions">
                ${a.status !== "Cancelada" && a.status !== "Atendida" ? `
                  <button type="button" class="btn-outline" onclick="shiftHour(${a.id})">+1h</button>
                  <button type="button" class="btn-outline" onclick="cancelAppt(${a.id})">Cancelar</button>
                ` : "—"}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

window.shiftHour = async function (id) {
  if (!["RECEP", "ADMIN"].includes(currentRole)) return;
  try {
    const result = await apiRequest(`/api/appointments/${id}/shift`, {
      method: "PATCH",
      body: {}
    });
    db = result.state;
    renderAppointmentsManage(document.getElementById("content-area"));
    notify(`Turno reprogramado para las ${result.nextTime}.`);
  } catch (err) {
    notify(err.message, "err");
  }
};

window.cancelAppt = function (id) {
  if (!["RECEP", "ADMIN"].includes(currentRole)) return;
  const appt = db.appointments.find((a) => Number(a.id) === Number(id));
  if (!appt) return;

  const quickReasons = [
    "Solicitud del propietario",
    "Inasistencia del paciente",
    "Reprogramación de agenda",
    "Emergencia veterinaria"
  ];

  openModal(`
    <h3>Cancelar cita</h3>
    <p class="muted">
      Paciente: <strong>${escapeHtml(getPetName(appt.petId))}</strong> ·
      ${escapeHtml(appt.date)} a las ${escapeHtml(appt.time)} (${escapeHtml(appt.vetName)})
    </p>
    <div class="nv-chip-row">
      ${quickReasons.map((reason) => `
        <button type="button" class="btn-outline nv-chip-btn" data-reason="${escapeHtml(reason)}">${escapeHtml(reason)}</button>
      `).join("")}
    </div>
    <form id="cancel-appt-form" class="form-stack">
      <label>Motivo de cancelación
        <textarea id="cancel-reason-input" rows="3" placeholder="Describe el motivo de cancelación de la cita..." required></textarea>
      </label>
      <div class="row-actions nv-modal-actions">
        <button type="submit" class="btn-primary">Confirmar cancelación</button>
        <button type="button" class="btn-outline" onclick="closeModal()">Volver</button>
      </div>
    </form>
  `);

  const reasonInput = document.getElementById("cancel-reason-input");
  document.querySelectorAll(".nv-chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      reasonInput.value = btn.dataset.reason || "";
      reasonInput.focus();
    });
  });

  document.getElementById("cancel-appt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cancelReason = reasonInput.value.trim();
    if (!cancelReason) {
      notify("Debes indicar el motivo de cancelación.", "err");
      return;
    }
    try {
      const result = await apiRequest(`/api/appointments/${id}/cancel`, {
        method: "PATCH",
        body: { cancelReason }
      });
      db = result.state;
      closeModal();
      renderAppointmentsManage(document.getElementById("content-area"));
      notify("Turno cancelado con motivo registrado.", "warn");
    } catch (err) {
      notify(err.message, "err");
    }
  });
};

function openModal(innerHtml, { isPrintModal = false } = {}) {
  closeModal();
  const backdrop = document.createElement("div");
  backdrop.id = "nv-modal-backdrop";
  backdrop.className = "nv-modal-backdrop";
  backdrop.innerHTML = `<div class="nv-modal-card" role="dialog" aria-modal="true">${innerHtml}</div>`;
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.body.classList.toggle("nv-has-print-modal", isPrintModal);
  document.body.appendChild(backdrop);
}

window.closeModal = function () {
  const existing = document.getElementById("nv-modal-backdrop");
  if (existing) existing.remove();
  document.body.classList.remove("nv-has-print-modal");
};

function renderSearch(area) {
  area.innerHTML = `
    <div class="card">
      <h3>Directorio de Pacientes y Propietarios</h3>
      <input type="search" id="quick-search-input" placeholder="Filtrar por paciente, especie, propietario o teléfono..." />
      <div id="search-results"></div>
    </div>
  `;

  const input = document.getElementById("quick-search-input");
  const drawResults = () => {
    const q = input.value.trim().toLowerCase();
    const matches = db.pets.filter((p) => {
      const owner = getOwnerByPet(p.id);
      const ownerName = (owner?.name || "").toLowerCase();
      const ownerPhone = (owner?.phone || "").toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.species.toLowerCase().includes(q) ||
        ownerName.includes(q) ||
        ownerPhone.includes(q)
      );
    });

    document.getElementById("search-results").innerHTML = matches.length
      ? `<table>
          <thead><tr><th>Paciente</th><th>Especie / Raza</th><th>Propietario</th><th>Teléfono</th></tr></thead>
          <tbody>
            ${matches.map((p) => {
              const owner = getOwnerByPet(p.id);
              return `
                <tr>
                  <td><strong>${escapeHtml(p.name)}</strong></td>
                  <td>${escapeHtml(p.species)} · ${escapeHtml(p.breed)}</td>
                  <td>${escapeHtml(owner?.name || "—")}</td>
                  <td>${escapeHtml(owner?.phone || "—")}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>`
      : `<p class="muted">No hay registros que coincidan con la búsqueda.</p>`;
  };

  input.addEventListener("input", drawResults);
  drawResults();
}

async function bootstrap() {
  await detectStorageMode();

  const noteEl = document.getElementById("tech-storage-note");
  if (noteEl) {
    noteEl.textContent = `Nota técnica: Base de datos activa: ${getStorageLabel()}.`;
  }

  if (authToken) {
    try {
      const [me, state] = await Promise.all([
        apiRequest("/api/auth/me"),
        apiRequest("/api/state")
      ]);
      db = state;
      enterSystem(me.user);
    } catch (_) {
      setAuthToken("");
    }
  }
}

bootstrap();
