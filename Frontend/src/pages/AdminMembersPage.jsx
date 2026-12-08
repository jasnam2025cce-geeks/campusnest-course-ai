import { useState, useEffect, useCallback } from 'react';
import { UserPlus } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useWorkspaceSocket } from '../context/SocketContext';
import AppShell from '../components/layout/AppShell';

export default function AdminMembersPage() {
  const { socket } = useWorkspaceSocket();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviting, setInviting] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/admin/members');
      setMembers(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workspace members');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleMemberAdded = ({ member }) => {
      if (!member?._id) return;
      setMembers((prev) =>
        prev.some((m) => m._id === member._id) ? prev : [member, ...prev]
      );
    };

    socket.on('member:added', handleMemberAdded);
    return () => socket.off('member:added', handleMemberAdded);
  }, [socket]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (inviting) return;
    setError('');
    setSuccessMsg('');
    setInviting(true);
    try {
      const res = await axiosClient.post('/admin/members', {
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        password: invitePassword,
        role: inviteRole,
      });
      const created = res.data?.data;
      if (created?._id) {
        setMembers((prev) =>
          prev.some((m) => m._id === created._id) ? prev : [created, ...prev]
        );
      }
      setInviteName('');
      setInviteEmail('');
      setInvitePassword('');
      setInviteRole('member');
      setSuccessMsg(`Added ${created?.name || 'member'} to your workspace.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add member');
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId, nextRole) => {
    setError('');
    setSuccessMsg('');
    try {
      await axiosClient.patch(`/admin/members/${memberId}`, { role: nextRole });
      setMembers((prev) =>
        prev.map((m) => (m._id === memberId ? { ...m, role: nextRole } : m))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update role');
    }
  };

  const handleToggleActive = async (member) => {
    setError('');
    setSuccessMsg('');
    try {
      const nextActive = !member.isActive;
      await axiosClient.patch(`/admin/members/${member._id}`, { isActive: nextActive });
      setMembers((prev) =>
        prev.map((m) => (m._id === member._id ? { ...m, isActive: nextActive } : m))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update member status');
    }
  };

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Workspace Members</h1>
        <p className="text-sm text-slate-400">
          Add students or instructors to this workspace and manage roles (admin / member) and active status.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs text-emerald-200">
          {successMsg}
        </div>
      )}

      <form
        onSubmit={handleAddMember}
        className="mb-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="h-4 w-4 text-amber-300" />
          <span>Add Member to Workspace</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Jordan Lee"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
            <input
              type="email"
              required
              maxLength={160}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="jordan@campusnest.edu"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Temporary Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={invitePassword}
              onChange={(e) => setInvitePassword(e.target.value)}
              placeholder="At least 8 chars"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
            <div className="flex gap-2">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="member">member</option>
                <option value="admin">admin</option>
              </select>
              <button
                type="submit"
                disabled={inviting}
                className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition shrink-0"
              >
                {inviting ? 'Adding...' : 'Add Member'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-sm text-slate-400">
          Loading members...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {members.map((m) => (
                <tr key={m._id} className="text-slate-200">
                  <td className="py-3 px-4 font-medium text-white">{m.name}</td>
                  <td className="py-3 px-4 text-slate-400">{m.email}</td>
                  <td className="py-3 px-4">
                    <select
                      value={m.role}
                      onChange={(e) => handleRoleChange(m._id, e.target.value)}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                    >
                      <option value="member">member</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs ${
                        m.isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {m.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(m)}
                      className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                    >
                      {m.isActive ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}