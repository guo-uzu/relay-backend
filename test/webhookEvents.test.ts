import { describe, it, expect } from "vitest";
import { toHistoryRows, toSheetOps } from "../src/lib/webhookEvents.ts";
import { SheetChangesPayload } from "../src/lib/validations.ts";

const connection = { id: "conn_1", organizationId: "org_1" };
const meta = {
  at: "2026-11-03T12:20:00-06:00",
  user: "luis@ejemplo.com",
  trigger: "EDIT",
};

const added = {
  type: "added" as const,
  id: "row-a",
  row: 15,
  data: { Nombre: "Ana", "Tipo de apoyo": "DESPENSA", Notas: "" },
};
const modified = {
  type: "modified" as const,
  id: "row-b",
  row: 14,
  data: { Nombre: "Luis", "Tipo de apoyo": "SILLA DE RUEDAS", Notas: "urgente" },
  changed: {
    "Tipo de apoyo": { from: "DESPENSA", to: "SILLA DE RUEDAS" },
    Notas: { from: null, to: "urgente" },
  },
};
const deleted = {
  type: "deleted" as const,
  id: "row-c",
  row: null,
  data: { Nombre: "Beto", "Tipo de apoyo": "DESPENSA" },
};

const payload = {
  organizationId: "org_1",
  spreadsheetId: "sheet_1",
  tabId: 7,
  meta,
  changes: [added, modified, deleted],
};

describe("toHistoryRows", () => {
  it("maps one row per added/deleted change and one per changed column", () => {
    const rows = toHistoryRows(payload, connection);

    expect(rows.map((r) => [r.eventType, r.columnName])).toEqual([
      ["agregado", null],
      ["editado", "Tipo de apoyo"],
      ["editado", "Notas"],
      ["eliminado", null],
    ]);
  });

  it("maps a column edit onto history fields", () => {
    const [, edit] = toHistoryRows(payload, connection);

    expect(edit).toMatchObject({
      organizationId: "org_1",
      sheetId: "conn_1",
      eventType: "editado",
      actorEmail: "luis@ejemplo.com",
      rowNumber: 14,
      columnName: "Tipo de apoyo",
      oldValue: "DESPENSA",
      newValue: "SILLA DE RUEDAS",
      source: "google_sheets",
      externalId: null,
    });
    expect(edit.occurredAt).toEqual(new Date(meta.at));
    expect(edit.rawPayload).toBe(modified);
  });

  it("summarizes whole-row values, skipping empty cells", () => {
    const rows = toHistoryRows(payload, connection);
    const add = rows[0];
    const del = rows[3];

    expect(add).toMatchObject({ newValue: "Ana, DESPENSA", oldValue: null, rowNumber: 15 });
    expect(del).toMatchObject({ oldValue: "Beto, DESPENSA", newValue: null, rowNumber: null });
  });

  it("stores no email when the script could not resolve the user", () => {
    const rows = toHistoryRows({ ...payload, meta: { ...meta, user: "unknown" } }, connection);

    expect(rows.every((r) => r.actorEmail === null)).toBe(true);
  });

  it("returns no rows for a modified change without changed columns", () => {
    const rows = toHistoryRows(
      { ...payload, changes: [{ ...modified, changed: undefined }] },
      connection,
    );

    expect(rows).toEqual([]);
  });
});

describe("toSheetOps", () => {
  it("maps data rows to add, edit and delete ops", () => {
    expect(toSheetOps(payload)).toEqual([
      { kind: "add", id: "row-a", row: 15, data: added.data },
      { kind: "edit", id: "row-b", data: modified.data },
      { kind: "delete", id: "row-c" },
    ]);
  });

  it("maps a header-row rename to a header op", () => {
    const header = {
      type: "modified" as const,
      id: "row-h",
      row: 1,
      data: { Nombre: "Nombre", Observaciones: "" },
      changed: { Notas: { from: "Notas", to: "Observaciones" } },
    };

    expect(toSheetOps({ ...payload, changes: [header] })).toEqual([
      { kind: "header", from: "Notas", to: "Observaciones" },
    ]);
  });

  it("ignores header-row changes that clear a header", () => {
    const cleared = {
      type: "modified" as const,
      id: "row-h",
      row: 1,
      data: { Nombre: "Nombre", "": "" },
      changed: { Notas: { from: "Notas", to: null } },
    };

    expect(toSheetOps({ ...payload, changes: [cleared] })).toEqual([]);
  });

  it("ignores added and deleted changes on the header row", () => {
    const headerAdded = { ...added, row: 1 };
    const headerDeleted = { ...deleted, row: 1 };

    expect(toSheetOps({ ...payload, changes: [headerAdded, headerDeleted] })).toEqual([]);
  });
});

describe("SheetChangesPayload", () => {
  it("accepts the script's payload", () => {
    expect(SheetChangesPayload.safeParse(payload).success).toBe(true);
  });

  it.each([
    ["unknown change type", { ...payload, changes: [{ ...added, type: "borrado" }] }],
    ["non-ISO timestamp", { ...payload, meta: { ...meta, at: "03/11/2026" } }],
    ["non-string cell value", { ...payload, changes: [{ ...added, data: { Cantidad: 12 } }] }],
    ["empty changes", { ...payload, changes: [] }],
    ["missing tabId", { organizationId: "org_1", spreadsheetId: "sheet_1", meta, changes: [added] }],
    ["old field name sheetId", { organizationId: "org_1", sheetId: "sheet_1", tabId: 7, meta, changes: [added] }],
    ["missing organizationId", { spreadsheetId: "sheet_1", tabId: 7, meta, changes: [added] }],
  ])("rejects %s", (_, body) => {
    expect(SheetChangesPayload.safeParse(body).success).toBe(false);
  });
});
