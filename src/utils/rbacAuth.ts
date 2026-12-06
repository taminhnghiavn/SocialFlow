// Unified Dual-Identity RBAC & Account Auth Engine (Google ID + Member Accounts)
// - Server mode: verifies passwords via server scrypt + in-memory Bearer session token (NEVER stored in localStorage)
// - 0-cost Static mode (Vercel Free): hashes passwords via Web Crypto PBKDF2-SHA-256 + per-user random salt
// - Enforces strict 5-role RBAC across navigation, financials, team governance, and mobile Roaster mode.

import type { Language, NavSection, TeamMember, UserRole } from "../types/app";

export interface AuthenticatedAccount {
  id: string;
  displayName: string;
  username: string;
  email: string;
  authType: "google" | "member";
  role: UserRole;
  status: "active" | "suspended";
}

interface StaticMemberRecord extends TeamMember {
  username: string;
  email: string;
  authType: "google" | "member";
  status: "active" | "suspended";
  passwordSaltHex?: string;
  passwordHashHex?: string;
  createdAt: string;
}

const STATIC_MEMBERS_KEY = "socialflow_rbac_members_v1";
export const INITIAL_OWNER_GOOGLE_EMAIL = "taminhnghia.vn@gmail.com";

// Strictly in-memory Bearer token (never persisted to localStorage/sessionStorage)
let inMemoryBearerToken: string | null = null;
let serverAuthAvailable: boolean | null = null;

export const ROLE_META: Record<
  UserRole,
  {
    labelVi: string;
    labelEn: string;
    shortVi: string;
    badgeClass: string;
    descVi: string;
    descEn: string;
  }
> = {
  admin: {
    labelVi: "Quản trị viên (Admin)",
    labelEn: "Administrator",
    shortVi: "Admin",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    descVi: "Toàn quyền hệ thống, quản trị thành viên, phân quyền, bảo mật 2FA, tài chính & sao lưu.",
    descEn: "Full control: member governance, RBAC permissions, financials, security & backups.",
  },
  manager: {
    labelVi: "Quản lý vận hành (Manager)",
    labelEn: "Operations Manager",
    shortVi: "Quản lý",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    descVi: "Duyệt nội dung, quản lý Fanpage, CRM, Sổ Đơn, Tự động hóa & Báo cáo ROI.",
    descEn: "Approve posts, manage fanpages, CRM, Orders, Automation & ROI analytics.",
  },
  editor: {
    labelVi: "Sáng tạo nội dung (Editor)",
    labelEn: "Content Editor",
    shortVi: "Nội dung",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    descVi: "Sử dụng Studio AI & Lịch đăng bài; ẩn tài chính, công nợ và quản trị tài khoản.",
    descEn: "Use AI Studio & Scheduler; hides financials, receivables, and admin governance.",
  },
  roaster: {
    labelVi: "Xưởng Rang & Đóng Gói (Staff)",
    labelEn: "Roastery & Packing Staff",
    shortVi: "Xưởng rang",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
    descVi: "Màn hình tối giản điện thoại: mẻ rang hôm nay, tích rang xong, in Tem QR & đẩy GHTK (ẩn doanh thu/lãi).",
    descEn: "Minimal mobile screen: today's roast kg, pack, print QR labels & ship (hides revenue/profit).",
  },
  viewer: {
    labelVi: "Xem báo cáo (Viewer)",
    labelEn: "Report Viewer",
    shortVi: "Chỉ xem",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    descVi: "Chỉ xem Tổng quan & Phân tích hiệu suất; không chỉnh sửa dữ liệu hay cài đặt.",
    descEn: "Read-only access to Overview and Analytics dashboards.",
  },
};

export function canAccessSection(role: UserRole, section: NavSection): boolean {
  if (role === "admin") return true;
  if (role === "manager") return section !== "security-cloud";
  if (role === "editor") return ["overview", "ai-studio", "scheduler", "connections"].includes(section);
  if (role === "roaster") return false; // Roasters stay in dedicated mobile Roastery screen
  return ["overview", "analytics"].includes(section);
}

export function canManageMembers(role: UserRole): boolean {
  return role === "admin";
}

export function canApproveContent(role: UserRole): boolean {
  return role === "admin" || role === "manager";
}

export function canViewFinancials(role: UserRole): boolean {
  return role === "admin" || role === "manager";
}

export function canOpenRoasterMode(role: UserRole): boolean {
  return role === "admin" || role === "manager" || role === "roaster";
}

export function getRoleLabel(role: UserRole, lang: Language): string {
  return lang === "vi" ? ROLE_META[role].labelVi : ROLE_META[role].labelEn;
}

// --- Web Crypto PBKDF2-SHA-256 helpers for 0-cost static hosting ---
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashPasswordWebCrypto(
  password: string,
  existingSaltHex?: string,
): Promise<{ saltHex: string; hashHex: string }> {
  const salt = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: 100_000,
      hash: "SHA-256",
    },
    baseKey,
    256,
  );
  return {
    saltHex: bytesToHex(salt),
    hashHex: bytesToHex(new Uint8Array(bits)),
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function loadStaticMembers(): StaticMemberRecord[] {
  const fallback: StaticMemberRecord[] = [
    {
      id: "tm-google-owner",
      displayName: "Minh Nghĩa (Chủ sở hữu · Google ID)",
      username: "owner",
      email: INITIAL_OWNER_GOOGLE_EMAIL,
      authType: "google",
      role: "admin",
      status: "active",
      twoFactorEnabled: true,
      assignedPages: 5,
      lastActive: "Đang hoạt động",
      createdAt: "2026-12-01",
    },
  ];
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STATIC_MEMBERS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as StaticMemberRecord[]) : fallback;
  } catch {
    return fallback;
  }
}

function saveStaticMembers(list: StaticMemberRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATIC_MEMBERS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

function toPublicTeamMember(rec: StaticMemberRecord): TeamMember {
  return {
    id: rec.id,
    displayName: rec.displayName,
    username: rec.username,
    email: rec.email,
    authType: rec.authType,
    role: rec.role,
    status: rec.status,
    twoFactorEnabled: rec.twoFactorEnabled,
    assignedPages: rec.assignedPages,
    lastActive: rec.lastActive,
    createdAt: rec.createdAt,
  };
}

async function tryServerJson(
  url: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> } | null> {
  if (serverAuthAvailable === false || typeof window === "undefined") return null;
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...((init?.headers as Record<string, string>) || {}),
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }
    const res = await window.fetch(url, { ...init, headers });
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json") || res.status === 404 || res.status === 405) {
      serverAuthAvailable = false;
      return null;
    }
    serverAuthAvailable = true;
    const data = (await res.json()) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    serverAuthAvailable = false;
    return null;
  }
}

export async function getAuthSystemStatus(): Promise<{
  needsAdminClaim: boolean;
  totalMembers: number;
}> {
  const srv = await tryServerJson("/api/auth/status", { method: "GET" });
  if (srv?.ok) {
    return {
      needsAdminClaim: Boolean(srv.data.needsAdminClaim),
      totalMembers: Number(srv.data.totalMembers || 1),
    };
  }
  const list = loadStaticMembers();
  const hasPwdAdmin = list.some(
    (m) => m.authType === "member" && m.role === "admin" && Boolean(m.passwordHashHex),
  );
  return { needsAdminClaim: !hasPwdAdmin, totalMembers: list.length };
}

export async function claimInitialAdminAccount(payload: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ ok: true; account: AuthenticatedAccount } | { ok: false; error: string }> {
  const srv = await tryServerJson("/api/auth/claim-admin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Không thể khởi tạo Admin.") };
    inMemoryBearerToken = String(srv.data.token || "");
    return { ok: true, account: srv.data.member as AuthenticatedAccount };
  }

  // Static Vercel Free PBKDF2 flow
  const list = loadStaticMembers();
  if (list.some((m) => m.authType === "member" && m.role === "admin" && Boolean(m.passwordHashHex))) {
    return { ok: false, error: "Tài khoản Quản trị viên đã được thiết lập trước đó." };
  }
  const username = payload.username.trim().toLowerCase();
  const email = (payload.email || `${username}@roarcoffee.local`).trim().toLowerCase();
  if (username.length < 3 || !/^[a-z0-9._@-]{3,60}$/.test(username)) {
    return { ok: false, error: "Tên đăng nhập từ 3–60 ký tự (chữ thường, số, ., _, -, @)." };
  }
  if (payload.password.length < 8) {
    return { ok: false, error: "Mật khẩu Quản trị viên tối thiểu 8 ký tự." };
  }
  const { saltHex, hashHex } = await hashPasswordWebCrypto(payload.password);
  const rec: StaticMemberRecord = {
    id: `mem-admin-${Date.now()}`,
    displayName: payload.displayName.trim().slice(0, 80) || "Quản trị viên (Admin)",
    username,
    email,
    authType: "member",
    role: "admin",
    status: "active",
    twoFactorEnabled: true,
    assignedPages: 5,
    passwordSaltHex: saltHex,
    passwordHashHex: hashHex,
    lastActive: "Vừa khởi tạo",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  saveStaticMembers([rec, ...list]);
  return { ok: true, account: rec };
}

export async function loginMemberAccount(payload: {
  identifier: string;
  password: string;
}): Promise<{ ok: true; account: AuthenticatedAccount } | { ok: false; error: string }> {
  const srv = await tryServerJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Đăng nhập thất bại.") };
    inMemoryBearerToken = String(srv.data.token || "");
    return { ok: true, account: srv.data.member as AuthenticatedAccount };
  }

  // Static Vercel Free PBKDF2 verification
  const idClean = payload.identifier.trim().toLowerCase();
  const list = loadStaticMembers();
  const found = list.find(
    (m) =>
      m.authType === "member" &&
      (m.username.toLowerCase() === idClean || m.email.toLowerCase() === idClean),
  );
  if (!found || !found.passwordSaltHex || !found.passwordHashHex) {
    return { ok: false, error: "Sai tên đăng nhập/email hoặc mật khẩu." };
  }
  if (found.status !== "active") {
    return { ok: false, error: "Tài khoản này đang bị tạm khóa bởi Quản trị viên." };
  }
  const { hashHex } = await hashPasswordWebCrypto(payload.password, found.passwordSaltHex);
  if (!timingSafeHexEqual(hashHex, found.passwordHashHex)) {
    return { ok: false, error: "Sai tên đăng nhập/email hoặc mật khẩu." };
  }
  found.lastActive = `Đăng nhập ${new Date().toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
  saveStaticMembers(list);
  return { ok: true, account: found };
}

export async function registerMemberAccount(payload: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ ok: true; account: AuthenticatedAccount } | { ok: false; error: string }> {
  const srv = await tryServerJson("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Đăng ký thất bại.") };
    inMemoryBearerToken = String(srv.data.token || "");
    return { ok: true, account: srv.data.member as AuthenticatedAccount };
  }

  const list = loadStaticMembers();
  const username = payload.username.trim().toLowerCase();
  const email = payload.email.trim().toLowerCase();
  if (payload.displayName.trim().length < 2) {
    return { ok: false, error: "Họ tên hiển thị tối thiểu 2 ký tự." };
  }
  if (username.length < 3 || !/^[a-z0-9._-]{3,40}$/.test(username)) {
    return { ok: false, error: "Tên đăng nhập từ 3–40 ký tự (chữ thường, số, ., _, -)." };
  }
  if (!email.includes("@")) {
    return { ok: false, error: "Email không hợp lệ." };
  }
  if (payload.password.length < 8) {
    return { ok: false, error: "Mật khẩu tối thiểu 8 ký tự." };
  }
  if (list.some((m) => m.username.toLowerCase() === username || m.email.toLowerCase() === email)) {
    return { ok: false, error: "Tên đăng nhập hoặc email đã tồn tại." };
  }
  const { saltHex, hashHex } = await hashPasswordWebCrypto(payload.password);
  const rec: StaticMemberRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    displayName: payload.displayName.trim().slice(0, 80),
    username,
    email,
    authType: "member",
    role: "viewer",
    status: "active",
    twoFactorEnabled: false,
    assignedPages: 0,
    passwordSaltHex: saltHex,
    passwordHashHex: hashHex,
    lastActive: "Vừa đăng ký",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  saveStaticMembers([...list, rec]);
  return { ok: true, account: rec };
}

export async function logoutMemberAccount(): Promise<void> {
  if (inMemoryBearerToken) {
    await tryServerJson("/api/auth/logout", { method: "POST" });
  }
  inMemoryBearerToken = null;
}

export async function resolveGoogleUserAccount(
  email: string,
  displayName?: string | null,
): Promise<AuthenticatedAccount> {
  const srv = await tryServerJson("/api/auth/google-role", {
    method: "POST",
    body: JSON.stringify({ email, displayName: displayName || "" }),
  });
  if (srv?.ok && srv.data.member) {
    return srv.data.member as AuthenticatedAccount;
  }

  const cleanEmail = email.trim().toLowerCase();
  const list = loadStaticMembers();
  const existing = list.find((m) => m.email.toLowerCase() === cleanEmail);
  if (existing) {
    existing.lastActive = `Google ID · ${new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    saveStaticMembers(list);
    return existing;
  }
  const role: UserRole = cleanEmail === INITIAL_OWNER_GOOGLE_EMAIL ? "admin" : "viewer";
  const rec: StaticMemberRecord = {
    id: `g-${Date.now()}`,
    displayName: (displayName || cleanEmail.split("@")[0] || "Google Member").slice(0, 80),
    username: cleanEmail.split("@")[0]?.slice(0, 32) || "google_user",
    email: cleanEmail,
    authType: "google",
    role,
    status: "active",
    twoFactorEnabled: true,
    assignedPages: role === "admin" ? 5 : 1,
    lastActive: "Vừa đăng nhập Google ID",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  saveStaticMembers([...list, rec]);
  return rec;
}

export async function fetchManagedMembers(): Promise<TeamMember[]> {
  const srv = await tryServerJson("/api/auth/members", { method: "GET" });
  if (srv?.ok && Array.isArray(srv.data.members)) {
    return srv.data.members as TeamMember[];
  }
  return loadStaticMembers().map(toPublicTeamMember);
}

export async function adminCreateManagedMember(payload: {
  displayName: string;
  username?: string;
  email: string;
  authType: "google" | "member";
  role: UserRole;
  password?: string;
  assignedPages?: number;
}): Promise<{ ok: true; members: TeamMember[] } | { ok: false; error: string }> {
  const srv = await tryServerJson("/api/auth/members", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Không thể tạo thành viên.") };
    return { ok: true, members: (srv.data.members as TeamMember[]) || [] };
  }

  const list = loadStaticMembers();
  const email = payload.email.trim().toLowerCase();
  const username = (payload.username || email.split("@")[0] || "").trim().toLowerCase();
  if (payload.displayName.trim().length < 2) {
    return { ok: false, error: "Họ tên tối thiểu 2 ký tự." };
  }
  if (!email.includes("@")) {
    return { ok: false, error: "Email không hợp lệ." };
  }
  if (list.some((m) => m.email.toLowerCase() === email || (username && m.username.toLowerCase() === username))) {
    return { ok: false, error: "Email hoặc tên đăng nhập đã tồn tại." };
  }

  let passwordSaltHex: string | undefined;
  let passwordHashHex: string | undefined;
  if (payload.authType === "member") {
    if (!payload.password || payload.password.length < 8) {
      return { ok: false, error: "Mật khẩu thành viên cần tối thiểu 8 ký tự." };
    }
    const h = await hashPasswordWebCrypto(payload.password);
    passwordSaltHex = h.saltHex;
    passwordHashHex = h.hashHex;
  }

  const rec: StaticMemberRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    displayName: payload.displayName.trim().slice(0, 80),
    username: username || `mem${Date.now().toString().slice(-4)}`,
    email,
    authType: payload.authType,
    role: payload.role,
    status: "active",
    twoFactorEnabled: payload.authType === "google",
    assignedPages: Math.max(0, Math.min(20, Number(payload.assignedPages) || 1)),
    passwordSaltHex,
    passwordHashHex,
    lastActive: payload.authType === "google" ? "Chờ đăng nhập Google ID" : "Tài khoản mới tạo",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  const next = [...list, rec];
  saveStaticMembers(next);
  return { ok: true, members: next.map(toPublicTeamMember) };
}

export async function adminUpdateManagedMember(
  id: string,
  patch: {
    role?: UserRole;
    status?: "active" | "suspended";
    assignedPages?: number;
    newPassword?: string;
  },
): Promise<{ ok: true; members: TeamMember[] } | { ok: false; error: string }> {
  const srv = await tryServerJson(`/api/auth/members/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Không thể cập nhật.") };
    return { ok: true, members: (srv.data.members as TeamMember[]) || [] };
  }

  const list = loadStaticMembers();
  const target = list.find((m) => m.id === id);
  if (!target) return { ok: false, error: "Không tìm thấy thành viên." };
  const activeAdmins = list.filter((m) => m.role === "admin" && m.status === "active");
  if (
    target.role === "admin" &&
    activeAdmins.length <= 1 &&
    ((patch.role && patch.role !== "admin") || patch.status === "suspended")
  ) {
    return { ok: false, error: "Không thể hạ quyền hoặc khóa Quản trị viên duy nhất." };
  }

  if (patch.role) target.role = patch.role;
  if (patch.status) target.status = patch.status;
  if (typeof patch.assignedPages === "number") target.assignedPages = patch.assignedPages;
  if (patch.newPassword) {
    if (patch.newPassword.length < 8) {
      return { ok: false, error: "Mật khẩu mới tối thiểu 8 ký tự." };
    }
    const h = await hashPasswordWebCrypto(patch.newPassword);
    target.passwordSaltHex = h.saltHex;
    target.passwordHashHex = h.hashHex;
  }
  saveStaticMembers(list);
  return { ok: true, members: list.map(toPublicTeamMember) };
}

export async function adminDeleteManagedMember(
  id: string,
): Promise<{ ok: true; members: TeamMember[] } | { ok: false; error: string }> {
  const srv = await tryServerJson(`/api/auth/members/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (srv) {
    if (!srv.ok) return { ok: false, error: String(srv.data.error || "Không thể xóa thành viên.") };
    return { ok: true, members: (srv.data.members as TeamMember[]) || [] };
  }

  const list = loadStaticMembers();
  const target = list.find((m) => m.id === id);
  if (!target) return { ok: false, error: "Không tìm thấy thành viên." };
  const activeAdmins = list.filter((m) => m.role === "admin" && m.status === "active");
  if (target.role === "admin" && activeAdmins.length <= 1) {
    return { ok: false, error: "Không thể xóa Quản trị viên duy nhất." };
  }
  const next = list.filter((m) => m.id !== id);
  saveStaticMembers(next);
  return { ok: true, members: next.map(toPublicTeamMember) };
}
