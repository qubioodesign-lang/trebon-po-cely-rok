export const jeNapodobenina = true;

const volani = [];
let plan = { navrat: undefined, chyba: null };

export function nastav(navrat, chyba) {
  plan = { navrat, chyba };
}

export function vycisti() {
  volani.length = 0;
}

export function precti() {
  return volani.map((zaznam) => ({ nazev: zaznam.nazev, args: zaznam.args }));
}

function zaznam(nazev, args) {
  if (globalThis.__BRANA_TEST_POVOLEN !== true) {
    globalThis.__BRANA_PRED_TESTEM = (globalThis.__BRANA_PRED_TESTEM ?? 0) + 1;
    throw new Error("VOLANI-PRED-TESTEM");
  }
  volani.push({ nazev, args });
  if (plan.chyba) throw plan.chyba;
  return plan.navrat;
}

export function put(...args) {
  return zaznam("put", args);
}

export function get(...args) {
  return zaznam("get", args);
}

export function head(...args) {
  return zaznam("head", args);
}

export function del(...args) {
  return zaznam("del", args);
}

export function list(...args) {
  return zaznam("list", args);
}

export async function fetch() {
  globalThis.__BRANA_SIT_POCET = (globalThis.__BRANA_SIT_POCET ?? 0) + 1;
  throw new Error("SIT-ZAKAZANA");
}

export class BlobNotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobNotFoundError";
  }
}

export class BlobPreconditionFailedError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobPreconditionFailedError";
  }
}

export class BlobAccessError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobAccessError";
  }
}

export class BlobStoreNotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobStoreNotFoundError";
  }
}

export class BlobStoreSuspendedError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobStoreSuspendedError";
  }
}

export class BlobUnknownError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlobUnknownError";
  }
}
