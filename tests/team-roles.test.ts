import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { adminsOf, applyRoleChange, isAdminRole, isUserRole, roleChangeProblem, type TeamMember } from "@/domain/team/roles";
import { createDemoAuditLog } from "@/infrastructure/demo/demo-audit";
import { createDemoAuth } from "@/infrastructure/demo/demo-auth";
import { createDemoTeamRepository } from "@/infrastructure/demo/demo-team";
import { ADMIN_SESSION_KEY, TEAM_KEY } from "@/infrastructure/storage-keys";
import { MemoryStorage } from "./helpers/memory-storage";

const members: TeamMember[] = [
  { id: "1", email: "a@example.com", role: "super_admin", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "2", email: "b@example.com", role: "admin", createdAt: "2026-01-02T00:00:00.000Z" },
  { id: "3", email: "c@example.com", role: "customer", createdAt: "2026-01-03T00:00:00.000Z" },
];

describe("roles: dominio", () => {
  it("reconoce roles y admins", () => {
    assert.ok(isUserRole("super_admin") && isUserRole("customer") && !isUserRole("root"));
    assert.ok(isAdminRole("admin") && isAdminRole("super_admin") && !isAdminRole("customer"));
  });

  it("solo un super admin cambia roles", () => {
    assert.match(roleChangeProblem(members, "admin", "3", "admin") ?? "", /super admin/);
    assert.match(roleChangeProblem(members, null, "3", "admin") ?? "", /super admin/);
    assert.equal(roleChangeProblem(members, "super_admin", "3", "admin"), null);
  });

  it("no deja el proyecto sin super admin ni acepta roles o usuarios inventados", () => {
    assert.match(roleChangeProblem(members, "super_admin", "1", "admin") ?? "", /al menos un super admin/);
    const two = applyRoleChange(members, "2", "super_admin");
    assert.equal(roleChangeProblem(two, "super_admin", "1", "admin"), null);
    assert.match(roleChangeProblem(members, "super_admin", "9", "admin") ?? "", /no está/);
    assert.match(roleChangeProblem(members, "super_admin", "3", "root" as never) ?? "", /no existe/);
  });

  it("lista solo admins, super admins primero", () => {
    assert.deepEqual(adminsOf(members).map((m) => m.id), ["1", "2"]);
  });
});

describe("roles: demo", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    storage.setItem(ADMIN_SESSION_KEY, "yo@example.com");
  });

  function repo() {
    const log = createDemoAuditLog(storage);
    return { log, team: createDemoTeamRepository(storage, log, () => new Date("2026-12-20T10:00:00.000Z")) };
  }

  it("la sesión demo es super admin y el equipo simulado lo incluye", async () => {
    const auth = createDemoAuth(storage);
    assert.equal((await auth.currentSession())?.role, "super_admin");
    const list = await repo().team.list();
    assert.equal(list[0]?.email, "yo@example.com");
    assert.equal(list[0]?.role, "super_admin");
    assert.ok(list.every((member) => isAdminRole(member.role)));
  });

  it("cambia roles, lo apunta en la auditoría y persiste", async () => {
    const { team, log } = repo();
    await team.setRole("demo-ana", "super_admin");
    assert.equal((await team.list()).find((m) => m.id === "demo-ana")?.role, "super_admin");
    assert.deepEqual(log.read()[0]?.diff.role, ["admin", "super_admin"]);
    assert.equal(log.read()[0]?.entity, "profile");
    assert.ok(storage.getItem(TEAM_KEY));
    // Otra instancia lee lo mismo.
    assert.equal((await repo().team.list()).find((m) => m.id === "demo-ana")?.role, "super_admin");
  });

  it("quitar el acceso lo saca de la lista, pero el último super admin se queda", async () => {
    const { team } = repo();
    await team.setRole("demo-ana", "customer");
    assert.ok(!(await team.list()).some((m) => m.id === "demo-ana"));
    await assert.rejects(() => team.setRole("demo-owner", "admin"), /al menos un super admin/);
    await assert.rejects(() => team.setRole("nadie", "admin"), /no está/);
  });

  it("promueve por correo: existentes y nuevos; rechaza correos raros", async () => {
    const { team, log } = repo();
    const promoted = await team.setRoleByEmail(" Luis.Clientes@example.com ", "admin");
    assert.equal(promoted.id, "demo-luis");
    assert.equal(promoted.role, "admin");
    const created = await team.setRoleByEmail("nueva@example.com", "admin");
    assert.equal(created.role, "admin");
    assert.equal(log.read()[0]?.action, "create");
    assert.equal((await team.list()).length, 4);
    await assert.rejects(() => team.setRoleByEmail("sin-arroba", "admin"), /correo válido/);
    await assert.rejects(() => team.setRoleByEmail("x@example.com", "cliente" as never), /no existe/);
  });

  it("un admin normal no puede cambiar roles", async () => {
    storage.setItem(ADMIN_SESSION_KEY, "ana.gestion@example.com");
    const { team } = repo();
    // El equipo se siembra con la sesión de turno; se parte de uno ya creado.
    storage.setItem(TEAM_KEY, JSON.stringify(members.map((m) => (m.id === "2" ? { ...m, email: "ana.gestion@example.com" } : m))));
    await assert.rejects(() => team.setRole("3", "admin"), /super admin/);
    await assert.rejects(() => team.setRoleByEmail("c@example.com", "admin"), /super admin/);
  });
});
