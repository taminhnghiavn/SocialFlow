import crypto from "crypto";

export type MemberRole = "admin" | "manager" | "editor" | "roaster" | "viewer";

export interface StoredMemberRecord {
  id: string;
  displayName: string;
  username: string;
  email: string;
  authType: "google" | "member";
  role: MemberRole;
  status: "active" | "suspended";
  twoFactorEnabled: boolean;
  assignedPages: number;
  passwordSalt?: string;
  passwordHash?: string;
  lastActive: string;
  createdAt: string;
}

export interface PublicMemberProfile {
  id: string;
  displayName: string;
  username: string;
  email: string;
  authType: "google" | "member";
  role: MemberRole;
  status: "active" | "suspended";
  twoFactorEnabled: boolean;
  assignedPages: number;
  lastActive: string;
  createdAt: string;
}

interface ActiveSession {
  token: string;
  memberId: string;
  expiresAt: number;
}

const VALID_ROLES = new Set<MemberRole>(["admin", "manager", "editor", "roaster", "viewer"]);
const INITIAL_OWNER_GOOGLE_EMAIL = "taminhnghia.vn@gmail.com";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const members: StoredMemberRecord[] = [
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

const sessions = new Map<string, ActiveSession>();

function normalizeId(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .slice(0, 120);
}

function sanitizeRole(raw: unknown, fallback: MemberRole = "viewer"): MemberRole {
  const val = String(raw || "").trim().toLowerCase() as MemberRole;
  return VALID_ROLES.has(val) ? val : fallback;
}

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHash: string): boolean {
  if (!password || !salt || !expectedHash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(expectedHash, "hex");
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function toPublicMember(rec: StoredMemberRecord): PublicMemberProfile {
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

function issueSession(memberId: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, {
    token,
    memberId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function isBootstrapPasscodeConfigured(): boolean {
  return Boolean((process.env.ADMIN_BOOTSTRAP_PASSCODE || "").trim());
}

export function hasClaimedPasswordAdmin(): boolean {
  return members.some(
    (m) => m.authType === "member" && m.role === "admin" && Boolean(m.passwordHash),
  );
}

export function getAuthSystemStatus(): {
  needsAdminClaim: boolean;
  bootstrapPasscodeConfigured: boolean;
  totalMembers: number;
} {
  return {
    needsAdminClaim: !isBootstrapPasscodeConfigured() && !hasClaimedPasswordAdmin(),
    bootstrapPasscodeConfigured: isBootstrapPasscodeConfigured(),
    totalMembers: members.length,
  };
}

export function resolveSessionMember(authHeader: string | undefined): PublicMemberProfile | null {
  const raw = String(authHeader || "").trim();
  if (!raw.toLowerCase().startsWith("bearer ")) return null;
  const token = raw.slice(7).trim();
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess) return null;
  if (sess.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  const member = members.find((m) => m.id === sess.memberId && m.status === "active");
  if (!member) return null;
  return toPublicMember(member);
}

export function revokeSession(authHeader: string | undefined): void {
  const raw = String(authHeader || "").trim();
  if (!raw.toLowerCase().startsWith("bearer ")) return;
  const token = raw.slice(7).trim();
  if (token) sessions.delete(token);
}

export function claimInitialAdmin(payload: {
  displayName: string;
  username: string;
  email?: string;
  password: string;
}): { ok: true; token: string; member: PublicMemberProfile } | { ok: false; error: string } {
  if (isBootstrapPasscodeConfigured() || hasClaimedPasswordAdmin()) {
    return {
      ok: false,
      error: "Tài khoản Quản trị viên đầu tiên đã được thiết lập. Vui lòng đăng nhập.",
    };
  }
  const username = normalizeId(payload.username);
  const email = normalizeId(payload.email || `${username}@roarcoffee.local`);
  const displayName = String(payload.displayName || "").trim().slice(0, 80);
  const password = String(payload.password || "");

  if (username.length < 3 || !/^[a-z0-9._@-]{3,60}$/.test(username)) {
    return { ok: false, error: "Tên đăng nhập phải từ 3–60 ký tự (chữ thường, số, ., _, -, @)." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Mật khẩu Quản trị viên cần tối thiểu 8 ký tự." };
  }

  const { salt, hash } = hashPasswordScrypt(password);
  const record: StoredMemberRecord = {
    id: `mem-admin-${Date.now()}`,
    displayName: displayName || "Quản trị viên (Admin)",
    username,
    email,
    authType: "member",
    role: "admin",
    status: "active",
    twoFactorEnabled: true,
    assignedPages: 5,
    passwordSalt: salt,
    passwordHash: hash,
    lastActive: "Vừa khởi tạo",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  members.unshift(record);
  const token = issueSession(record.id);
  return { ok: true, token, member: toPublicMember(record) };
}

export function loginMember(payload: {
  identifier: string;
  password: string;
}): { ok: true; token: string; member: PublicMemberProfile } | { ok: false; error: string } {
  const idClean = normalizeId(payload.identifier);
  const password = String(payload.password || "");
  if (!idClean || !password) {
    return { ok: false, error: "Vui lòng nhập đầy đủ tên đăng nhập/email và mật khẩu." };
  }

  // If ADMIN_BOOTSTRAP_PASSCODE is configured in env, allow admin sign-in via env secret (overrides claimed hash)
  const envPasscode = (process.env.ADMIN_BOOTSTRAP_PASSCODE || "").trim();
  if (envPasscode && (idClean === "admin" || idClean === INITIAL_OWNER_GOOGLE_EMAIL)) {
    const a = Buffer.from(envPasscode, "utf8");
    const b = Buffer.from(password, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const owner = members[0];
      const token = issueSession(owner.id);
      return { ok: true, token, member: toPublicMember(owner) };
    }
  }

  const found = members.find(
    (m) =>
      m.authType === "member" &&
      (normalizeId(m.username) === idClean || normalizeId(m.email) === idClean),
  );
  if (!found || !found.passwordSalt || !found.passwordHash) {
    return { ok: false, error: "Sai tên đăng nhập/email hoặc mật khẩu." };
  }
  if (found.status !== "active") {
    return { ok: false, error: "Tài khoản này đang bị tạm khóa bởi Quản trị viên." };
  }
  if (!verifyPasswordScrypt(password, found.passwordSalt, found.passwordHash)) {
    return { ok: false, error: "Sai tên đăng nhập/email hoặc mật khẩu." };
  }

  found.lastActive = `Đăng nhập lúc ${new Date().toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
  const token = issueSession(found.id);
  return { ok: true, token, member: toPublicMember(found) };
}

export function registerPublicMember(payload: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): { ok: true; token: string; member: PublicMemberProfile } | { ok: false; error: string } {
  const username = normalizeId(payload.username);
  const email = normalizeId(payload.email);
  const displayName = String(payload.displayName || "").trim().slice(0, 80);
  const password = String(payload.password || "");

  if (displayName.length < 2) {
    return { ok: false, error: "Vui lòng nhập họ tên hiển thị (tối thiểu 2 ký tự)." };
  }
  if (username.length < 3 || !/^[a-z0-9._-]{3,40}$/.test(username)) {
    return { ok: false, error: "Tên đăng nhập từ 3–40 ký tự (chữ thường, số, ., _, -)." };
  }
  if (!email.includes("@") || email.length < 5) {
    return { ok: false, error: "Email không hợp lệ." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Mật khẩu cần tối thiểu 8 ký tự." };
  }
  if (members.some((m) => normalizeId(m.username) === username || normalizeId(m.email) === email)) {
    return { ok: false, error: "Tên đăng nhập hoặc email đã tồn tại." };
  }

  const { salt, hash } = hashPasswordScrypt(password);
  const record: StoredMemberRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    displayName,
    username,
    email,
    authType: "member",
    // Self-registered members always start with least-privilege viewer role until Admin promotes them
    role: "viewer",
    status: "active",
    twoFactorEnabled: false,
    assignedPages: 0,
    passwordSalt: salt,
    passwordHash: hash,
    lastActive: "Vừa đăng ký",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  members.push(record);
  const token = issueSession(record.id);
  return { ok: true, token, member: toPublicMember(record) };
}

export function resolveGoogleEmailProfile(email: string, displayName?: string): PublicMemberProfile {
  const cleanEmail = normalizeId(email);
  const existing = members.find((m) => normalizeId(m.email) === cleanEmail);
  if (existing) {
    existing.lastActive = `Google ID · ${new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    return toPublicMember(existing);
  }
  const role: MemberRole = cleanEmail === INITIAL_OWNER_GOOGLE_EMAIL ? "admin" : "viewer";
  const record: StoredMemberRecord = {
    id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    displayName: String(displayName || cleanEmail.split("@")[0] || "Google Member").slice(0, 80),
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
  members.push(record);
  return toPublicMember(record);
}

export function listAllMembers(): PublicMemberProfile[] {
  return members.map(toPublicMember);
}

export function adminCreateMember(payload: {
  displayName: string;
  username?: string;
  email: string;
  authType: "google" | "member";
  role: MemberRole;
  password?: string;
  assignedPages?: number;
}): { ok: true; member: PublicMemberProfile } | { ok: false; error: string } {
  const displayName = String(payload.displayName || "").trim().slice(0, 80);
  const email = normalizeId(payload.email);
  const authType = payload.authType === "google" ? "google" : "member";
  const username = normalizeId(payload.username || email.split("@")[0] || "");
  const role = sanitizeRole(payload.role, "editor");

  if (displayName.length < 2) {
    return { ok: false, error: "Tên hiển thị tối thiểu 2 ký tự." };
  }
  if (!email.includes("@")) {
    return { ok: false, error: "Email không hợp lệ." };
  }
  if (members.some((m) => normalizeId(m.email) === email || (username && normalizeId(m.username) === username))) {
    return { ok: false, error: "Email hoặc tên đăng nhập đã tồn tại." };
  }

  let passwordSalt: string | undefined;
  let passwordHash: string | undefined;
  if (authType === "member") {
    const pwd = String(payload.password || "");
    if (pwd.length < 8) {
      return { ok: false, error: "Mật khẩu thành viên phải tối thiểu 8 ký tự." };
    }
    const hashed = hashPasswordScrypt(pwd);
    passwordSalt = hashed.salt;
    passwordHash = hashed.hash;
  }

  const record: StoredMemberRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    displayName,
    username: username || `user${Date.now().toString().slice(-4)}`,
    email,
    authType,
    role,
    status: "active",
    twoFactorEnabled: authType === "google",
    assignedPages: Math.max(0, Math.min(20, Number(payload.assignedPages) || 1)),
    passwordSalt,
    passwordHash,
    lastActive: authType === "google" ? "Chờ đăng nhập Google ID" : "Tài khoản mới tạo",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  members.push(record);
  return { ok: true, member: toPublicMember(record) };
}

export function adminUpdateMember(
  id: string,
  patch: {
    role?: MemberRole;
    status?: "active" | "suspended";
    assignedPages?: number;
    newPassword?: string;
  },
): { ok: true; member: PublicMemberProfile } | { ok: false; error: string } {
  const target = members.find((m) => m.id === id);
  if (!target) return { ok: false, error: "Không tìm thấy thành viên." };

  // Prevent locking out the last active admin
  const activeAdmins = members.filter((m) => m.role === "admin" && m.status === "active");
  if (
    target.role === "admin" &&
    activeAdmins.length <= 1 &&
    ((patch.role && patch.role !== "admin") || patch.status === "suspended")
  ) {
    return { ok: false, error: "Không thể hạ quyền hoặc khóa Quản trị viên duy nhất." };
  }

  if (patch.role) target.role = sanitizeRole(patch.role, target.role);
  if (patch.status === "active" || patch.status === "suspended") {
    target.status = patch.status;
    if (patch.status === "suspended") {
      for (const [tok, sess] of sessions.entries()) {
        if (sess.memberId === id) sessions.delete(tok);
      }
    }
  }
  if (typeof patch.assignedPages === "number" && Number.isFinite(patch.assignedPages)) {
    target.assignedPages = Math.max(0, Math.min(20, Math.round(patch.assignedPages)));
  }
  if (typeof patch.newPassword === "string" && patch.newPassword.length > 0) {
    if (patch.newPassword.length < 8) {
      return { ok: false, error: "Mật khẩu mới tối thiểu 8 ký tự." };
    }
    const hashed = hashPasswordScrypt(patch.newPassword);
    target.passwordSalt = hashed.salt;
    target.passwordHash = hashed.hash;
  }

  return { ok: true, member: toPublicMember(target) };
}

export function adminDeleteMember(id: string): { ok: true } | { ok: false; error: string } {
  const idx = members.findIndex((m) => m.id === id);
  if (idx < 0) return { ok: false, error: "Không tìm thấy thành viên." };
  const target = members[idx];
  const activeAdmins = members.filter((m) => m.role === "admin" && m.status === "active");
  if (target.role === "admin" && activeAdmins.length <= 1) {
    return { ok: false, error: "Không thể xóa Quản trị viên duy nhất của hệ thống." };
  }
  members.splice(idx, 1);
  for (const [tok, sess] of sessions.entries()) {
    if (sess.memberId === id) sessions.delete(tok);
  }
  return { ok: true };
}
