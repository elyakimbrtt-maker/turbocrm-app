// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { recorte } from "@/lib/turbocrm/reduzir-imagem";

const upload = vi.fn(async (_c: string) => ({ error: null }));
const remove = vi.fn(async (_c: string[]) => ({ error: null }));
const updateUser = vi.fn(async (_d: unknown) => ({ error: null }));
const antiga = "https://s.exemplo/storage/v1/object/public/user-avatars";
let avatarAtual: string | null = null;

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: async () => null }));
vi.mock("@/lib/auth/server", () => ({
  loadAuthUser: async () => ({ id: "u1", avatar_url: avatarAtual }),
  resolveActiveOrg: async () => ({ orgId: "o1" }),
}));
vi.mock("@/lib/auth/cache-curto", () => ({ invalidarUsuario: () => {} }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/audit", () => ({ audit: async () => {} }));
vi.mock("@/lib/branding/logo", () => ({ baseDoStorage: () => "https://s.exemplo" }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ storage: { from: () => ({ upload, remove }) } }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { updateUser } }) }));

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

async function enviar(bytes: Uint8Array) {
  const { POST } = await import("@/app/api/v1/me/avatar/route");
  const corpo = new FormData();
  corpo.append("file", new File([bytes as BlobPart], "foto.png", { type: "image/png" }));
  return POST(new Request("http://x/api/v1/me/avatar", { method: "POST", body: corpo }) as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  avatarAtual = null;
});

describe("foto de perfil", () => {
  it("recusa arquivo que só diz ser imagem", async () => {
    expect((await enviar(new TextEncoder().encode("<svg onload=alert(1)>"))).status).toBe(415);
    expect(upload).not.toHaveBeenCalled();
  });

  it("recusa arquivo grande", async () => {
    const grande = new Uint8Array(512 * 1024 + 1);
    grande.set(PNG);
    expect((await enviar(grande)).status).toBe(413);
    expect(upload).not.toHaveBeenCalled();
  });

  it("grava na pasta da pessoa e apaga a foto anterior dela", async () => {
    avatarAtual = `${antiga}/u1/velha.jpg`;
    expect((await enviar(new Uint8Array(PNG))).status).toBe(200);
    expect(upload.mock.calls[0]![0]).toMatch(/^u1\/[a-z0-9-]+\.png$/);
    expect(remove).toHaveBeenCalledWith(["u1/velha.jpg"]);
  });

  it("não apaga arquivo da pasta de outra pessoa", async () => {
    avatarAtual = `${antiga}/u2/foto.jpg`;
    await enviar(new Uint8Array(PNG));
    expect(remove).not.toHaveBeenCalled();
  });

  it("recorta quadrado pelo centro e nunca amplia", () => {
    expect(recorte(4000, 2000, 256, true)).toEqual({ sx: 1000, sy: 0, sw: 2000, sh: 2000, dw: 256, dh: 256 });
    expect(recorte(3840, 2160, 1920, false)).toMatchObject({ dw: 1920, dh: 1080 });
    expect(recorte(100, 50, 1920, false)).toMatchObject({ dw: 100, dh: 50 });
  });
});
