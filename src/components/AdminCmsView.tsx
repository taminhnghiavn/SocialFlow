import React, { useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import type {
  CmsAuditLog,
  Language,
  ScheduledPost,
  TeamMember,
  UserRole,
} from "../types/app";
import {
  adminCreateManagedMember,
  adminDeleteManagedMember,
  adminUpdateManagedMember,
  fetchManagedMembers,
  ROLE_META,
  type AuthenticatedAccount,
} from "../utils/rbacAuth";

interface AdminCmsViewProps {
  lang: Language;
  currentRole: UserRole;
  activeAccount?: AuthenticatedAccount | null;
  team: TeamMember[];
  posts: ScheduledPost[];
  auditLogs: CmsAuditLog[];
  onSyncTeam?: (members: TeamMember[]) => void;
  onChangeMemberRole: (memberId: string, role: UserRole) => void;
  onApprovePost: (postId: string) => void;
  onSubmitFeedback: (details: string) => void;
  onOpenAccountModal?: () => void;
  onNotify?: (msg: string) => void;
}

const ALL_ROLES: UserRole[] = ["admin", "manager", "editor", "roaster", "viewer"];

export function AdminCmsView({
  lang,
  currentRole,
  activeAccount,
  team,
  posts,
  auditLogs,
  onSyncTeam,
  onChangeMemberRole,
  onApprovePost,
  onSubmitFeedback,
  onOpenAccountModal,
  onNotify,
}: AdminCmsViewProps) {
  const t = TRANSLATIONS[lang].cms;
  const [activeTab, setActiveTab] = useState<"team" | "approval" | "audit" | "feedback">("team");
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Admin Governance State
  const [managedMembers, setManagedMembers] = useState<TeamMember[]>(team);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [govError, setGovError] = useState<string | null>(null);
  const [govSuccess, setGovSuccess] = useState<string | null>(null);

  // Create Member Form State
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newAuthType, setNewAuthType] = useState<"member" | "google">("member");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("roaster");
  const [newPassword, setNewPassword] = useState("");
  const [newAssignedPages, setNewAssignedPages] = useState(2);
  const [creating, setCreating] = useState(false);

  // Reset Password Inline State
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  const isAdmin = currentRole === "admin";
  const pendingPosts = posts.filter((p) => p.status === "pending_approval" || p.status === "draft");

  const refreshMembers = async () => {
    setLoadingMembers(true);
    try {
      const list = await fetchManagedMembers();
      if (list.length > 0) {
        setManagedMembers(list);
        onSyncTeam?.(list);
      }
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    void refreshMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flashSuccess = (msg: string) => {
    setGovError(null);
    setGovSuccess(msg);
    onNotify?.(msg);
    window.setTimeout(() => setGovSuccess(null), 3500);
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setGovError(null);
    setCreating(true);
    try {
      const res = await adminCreateManagedMember({
        displayName: newDisplayName,
        username: newAuthType === "member" ? newUsername : undefined,
        email: newEmail,
        authType: newAuthType,
        role: newRole,
        password: newAuthType === "member" ? newPassword : undefined,
        assignedPages: newAssignedPages,
      });
      if (!res.ok) {
        setGovError(res.error);
        return;
      }
      setManagedMembers(res.members);
      onSyncTeam?.(res.members);
      setNewDisplayName("");
      setNewUsername("");
      setNewEmail("");
      setNewPassword("");
      setShowCreateForm(false);
      flashSuccess(
        lang === "vi"
          ? `Đã tạo tài khoản ${newAuthType === "google" ? "Google ID" : "Thành viên"} thành công.`
          : "Member account created successfully.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: UserRole) => {
    if (!isAdmin) return;
    setGovError(null);
    const res = await adminUpdateManagedMember(memberId, { role });
    if (!res.ok) {
      setGovError(res.error);
      return;
    }
    setManagedMembers(res.members);
    onSyncTeam?.(res.members);
    onChangeMemberRole(memberId, role);
    flashSuccess(
      lang === "vi"
        ? `Đã cập nhật vai trò thành ${ROLE_META[role].shortVi}.`
        : `Updated role to ${role}.`,
    );
  };

  const handleToggleSuspend = async (member: TeamMember) => {
    if (!isAdmin) return;
    setGovError(null);
    const nextStatus = member.status === "suspended" ? "active" : "suspended";
    const res = await adminUpdateManagedMember(member.id, { status: nextStatus });
    if (!res.ok) {
      setGovError(res.error);
      return;
    }
    setManagedMembers(res.members);
    onSyncTeam?.(res.members);
    flashSuccess(
      nextStatus === "suspended"
        ? lang === "vi"
          ? `Đã tạm khóa tài khoản ${member.displayName}.`
          : `Suspended ${member.displayName}.`
        : lang === "vi"
          ? `Đã mở khóa tài khoản ${member.displayName}.`
          : `Reactivated ${member.displayName}.`,
    );
  };

  const handleSaveResetPassword = async (memberId: string) => {
    if (!isAdmin) return;
    setGovError(null);
    const res = await adminUpdateManagedMember(memberId, { newPassword: resetPasswordVal });
    if (!res.ok) {
      setGovError(res.error);
      return;
    }
    setManagedMembers(res.members);
    onSyncTeam?.(res.members);
    setResetTargetId(null);
    setResetPasswordVal("");
    flashSuccess(lang === "vi" ? "Đã đặt lại mật khẩu thành viên." : "Member password reset.");
  };

  const handleDeleteMember = async (member: TeamMember) => {
    if (!isAdmin) return;
    setGovError(null);
    const res = await adminDeleteManagedMember(member.id);
    if (!res.ok) {
      setGovError(res.error);
      return;
    }
    setManagedMembers(res.members);
    onSyncTeam?.(res.members);
    flashSuccess(
      lang === "vi"
        ? `Đã xóa tài khoản ${member.displayName}.`
        : `Removed member ${member.displayName}.`,
    );
  };

  const handleFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    onSubmitFeedback(feedbackText.trim());
    setFeedbackText("");
    setFeedbackSent(true);
    setTimeout(() => setFeedbackSent(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.heading}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full">
          {[
            { id: "team", label: `${t.teamTab} (${managedMembers.length})` },
            { id: "approval", label: `${t.approvalTab} (${pendingPosts.length})` },
            { id: "audit", label: t.auditTab },
            { id: "feedback", label: t.feedbackTab },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5-Role RBAC Matrix Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {ALL_ROLES.map((role) => (
          <div
            key={role}
            className={`bg-white border rounded-xl p-3.5 space-y-1.5 ${
              currentRole === role ? "border-blue-400 ring-1 ring-blue-100" : "border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${ROLE_META[role].badgeClass}`}
              >
                {ROLE_META[role].shortVi}
              </span>
              {currentRole === role && (
                <span className="text-[10px] font-bold text-blue-700">
                  {lang === "vi" ? "Quyền bạn" : "Active"}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {lang === "vi" ? ROLE_META[role].descVi : ROLE_META[role].descEn}
            </p>
          </div>
        ))}
      </div>

      {/* TAB: Team Governance (Google ID + Member Accounts) */}
      {activeTab === "team" && (
        <div className="space-y-4">
          {!isAdmin && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {lang === "vi"
                    ? "Chỉ Quản trị viên (Admin) mới có quyền thêm, khóa, đặt lại mật khẩu hoặc phân quyền tài khoản."
                    : "Only Administrators can create, suspend, reset passwords, or change member roles."}
                </span>
              </div>
              {onOpenAccountModal && (
                <button
                  type="button"
                  onClick={onOpenAccountModal}
                  className="min-h-[36px] px-3 py-1.5 font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg shrink-0"
                >
                  {lang === "vi" ? "Đổi sang tài khoản Admin" : "Switch to Admin"}
                </button>
              )}
            </div>
          )}

          {govError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {govError}
            </div>
          )}
          {govSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 inline-flex items-center gap-2 w-full">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{govSuccess}</span>
            </div>
          )}

          {/* Admin Create Member Form */}
          {isAdmin && showCreateForm && (
            <form
              onSubmit={handleCreateMember}
              className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-blue-600" />
                  <span>
                    {lang === "vi"
                      ? "Cấp Tài Khoản Mới (Thành viên hoặc Google ID)"
                      : "Provision New Account (Member or Google ID)"}
                  </span>
                </h3>
                <div className="inline-flex p-1 bg-slate-100 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setNewAuthType("member")}
                    className={`px-3 py-1 rounded-md font-semibold ${
                      newAuthType === "member" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    {lang === "vi" ? "Tài khoản Thành viên" : "Member Login"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewAuthType("google")}
                    className={`px-3 py-1 rounded-md font-semibold ${
                      newAuthType === "google" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    {lang === "vi" ? "Cấp quyền Google ID" : "Pre-authorize Google ID"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Họ & Tên nhân sự" : "Display Name"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="VD: Anh Tuấn (Thợ Rang)"
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {newAuthType === "google"
                      ? lang === "vi"
                        ? "Email Google ID cần cấp quyền"
                        : "Google ID Email"
                      : "Email"}
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={
                      newAuthType === "google"
                        ? "nhanvien@gmail.com"
                        : "tuan.rang@roarcoffee.vn"
                    }
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Vai trò phân quyền (RBAC)" : "Assigned RBAC Role"}
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {lang === "vi" ? ROLE_META[r].labelVi : ROLE_META[r].labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                {newAuthType === "member" && (
                  <>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {lang === "vi" ? "Tên đăng nhập" : "Username"}
                      </label>
                      <input
                        type="text"
                        required
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="tuan.roaster"
                        className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {lang === "vi" ? "Mật khẩu ban đầu (≥ 8 ký tự)" : "Initial Password (≥ 8 chars)"}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Số Fanpage phụ trách" : "Assigned Pages"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={newAssignedPages}
                    onChange={(e) => setNewAssignedPages(Number(e.target.value) || 0)}
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {lang === "vi" ? "Hủy" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {creating
                      ? lang === "vi"
                        ? "Đang lưu..."
                        : "Saving..."
                      : lang === "vi"
                        ? "Tạo tài khoản & Cấp quyền"
                        : "Create & Assign Role"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Members Directory Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {lang === "vi"
                    ? "Danh sách Tài khoản Google ID & Thành viên"
                    : "Google ID & Member Accounts Directory"}
                </h2>
                {activeAccount && (
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    · {lang === "vi" ? "Đang đăng nhập:" : "Signed in:"} {activeAccount.email}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshMembers()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMembers ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">{lang === "vi" ? "Làm mới" : "Refresh"}</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowCreateForm((v) => !v)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{lang === "vi" ? "Thêm tài khoản" : "Add Account"}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-5 font-medium">{lang === "vi" ? "Tài khoản" : "Account"}</th>
                    <th className="py-3 px-3 font-medium">{lang === "vi" ? "Loại" : "Type"}</th>
                    <th className="py-3 px-3 font-medium">{lang === "vi" ? "Trạng thái" : "Status"}</th>
                    <th className="py-3 px-3 font-medium">{lang === "vi" ? "Phân quyền RBAC" : "RBAC Role"}</th>
                    {isAdmin && (
                      <th className="py-3 px-5 font-medium text-right">
                        {lang === "vi" ? "Quản trị" : "Governance"}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {managedMembers.map((member) => {
                    const isSuspended = member.status === "suspended";
                    return (
                      <React.Fragment key={member.id}>
                        <tr className={`hover:bg-slate-50 ${isSuspended ? "opacity-65 bg-slate-50/50" : ""}`}>
                          <td className="py-3.5 px-5">
                            <div className="font-semibold text-slate-900 text-xs sm:text-sm">
                              {member.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                              {member.email && <span>{member.email}</span>}
                              {member.username && <span className="font-mono">@{member.username}</span>}
                              <span>· {member.lastActive}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium border ${
                                member.authType === "google"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                            >
                              {member.authType === "google" ? "Google ID" : lang === "vi" ? "Thành viên" : "Member"}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-xs">
                            {isSuspended ? (
                              <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                <Ban className="w-3.5 h-3.5" />
                                <span>{lang === "vi" ? "Đang khóa" : "Suspended"}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{lang === "vi" ? "Hoạt động" : "Active"}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <select
                              value={member.role}
                              disabled={!isAdmin}
                              onChange={(e) => void handleRoleChange(member.id, e.target.value as UserRole)}
                              className="min-h-[34px] px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 disabled:opacity-50"
                            >
                              {ALL_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_META[r].shortVi} ({r})
                                </option>
                              ))}
                            </select>
                          </td>
                          {isAdmin && (
                            <td className="py-3.5 px-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {member.authType !== "google" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTargetId(resetTargetId === member.id ? null : member.id);
                                      setResetPasswordVal("");
                                    }}
                                    title={lang === "vi" ? "Đặt lại mật khẩu" : "Reset password"}
                                    className="min-h-[32px] px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    <span className="hidden md:inline">
                                      {lang === "vi" ? "Đổi MK" : "Pwd"}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleToggleSuspend(member)}
                                  title={
                                    isSuspended
                                      ? lang === "vi"
                                        ? "Mở khóa tài khoản"
                                        : "Reactivate"
                                      : lang === "vi"
                                        ? "Tạm khóa tài khoản"
                                        : "Suspend"
                                  }
                                  className={`min-h-[32px] px-2 py-1 text-[11px] font-medium rounded-md inline-flex items-center gap-1 ${
                                    isSuspended
                                      ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                      : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  }`}
                                >
                                  {isSuspended ? (
                                    <UserCheck className="w-3 h-3" />
                                  ) : (
                                    <Ban className="w-3 h-3" />
                                  )}
                                  <span className="hidden md:inline">
                                    {isSuspended
                                      ? lang === "vi"
                                        ? "Mở"
                                        : "Enable"
                                      : lang === "vi"
                                        ? "Khóa"
                                        : "Lock"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMember(member)}
                                  title={lang === "vi" ? "Xóa thành viên" : "Delete member"}
                                  className="min-h-[32px] p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                        {isAdmin && resetTargetId === member.id && (
                          <tr className="bg-blue-50/50">
                            <td colSpan={5} className="px-5 py-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-slate-700">
                                  {lang === "vi"
                                    ? `Mật khẩu mới cho ${member.displayName}:`
                                    : `New password for ${member.displayName}:`}
                                </span>
                                <input
                                  type="password"
                                  minLength={8}
                                  value={resetPasswordVal}
                                  onChange={(e) => setResetPasswordVal(e.target.value)}
                                  placeholder={lang === "vi" ? "Tối thiểu 8 ký tự..." : "Min 8 chars..."}
                                  className="min-h-[34px] px-3 py-1 border border-slate-300 rounded-lg bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleSaveResetPassword(member.id)}
                                  className="min-h-[34px] px-3 py-1 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                                >
                                  {lang === "vi" ? "Lưu mật khẩu" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTargetId(null)}
                                  className="min-h-[34px] px-2.5 py-1 text-slate-600 hover:bg-slate-200 rounded-lg"
                                >
                                  {lang === "vi" ? "Hủy" : "Cancel"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Content Approval */}
      {activeTab === "approval" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">{t.approvalTab}</h2>
          </div>
          {pendingPosts.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {pendingPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">{post.title}</div>
                    <div className="text-xs text-slate-500">
                      {post.targetPage} · {post.scheduledAt}
                    </div>
                    <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                      {post.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={currentRole !== "admin" && currentRole !== "manager"}
                    onClick={() => onApprovePost(post.id)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === "vi" ? "Phê duyệt & Lên lịch" : "Approve & Schedule"}</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              {lang === "vi"
                ? "Tất cả nội dung đã được kiểm duyệt và sẵn sàng đăng tự động."
                : "All content items have been reviewed and approved."}
            </div>
          )}
        </div>
      )}

      {/* TAB: Audit Log */}
      {activeTab === "audit" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">{t.auditTab}</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {log.action} · <span className="font-normal text-slate-500">{log.actorName}</span>
                  </div>
                  <div className="text-slate-600 mt-0.5">{log.details}</div>
                </div>
                <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: Feedback */}
      {activeTab === "feedback" && (
        <form
          onSubmit={handleFeedback}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 max-w-2xl"
        >
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === "vi"
                ? "Gửi phản hồi cải tiến thuật toán & trải nghiệm người dùng"
                : "Submit Product & Algorithm Improvement Feedback"}
            </h2>
          </div>
          <textarea
            rows={4}
            required
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder={
              lang === "vi"
                ? "Mô tả điểm cần tối ưu trong lịch đăng, chất lượng nội dung AI hoặc quy tắc chống khóa tài khoản..."
                : "Share feedback to refine scheduling rules, AI tone, or anti-ban thresholds..."
            }
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-between gap-3">
            {feedbackSent ? (
              <span className="text-xs font-medium text-emerald-700">
                {lang === "vi"
                  ? "Đã ghi nhận phản hồi vào nhật ký cải tiến hệ thống."
                  : "Feedback logged into the system improvement audit trail."}
              </span>
            ) : (
              <span className="text-xs text-slate-500">
                {lang === "vi"
                  ? "Phản hồi được lưu trực tiếp vào Admin CMS & đồng bộ đám mây."
                  : "Stored in Admin CMS & synced to cloud audit logs."}
              </span>
            )}
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
            >
              {lang === "vi" ? "Gửi phản hồi" : "Submit Feedback"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
