export async function fetchAdminStats() {
  const res = await fetch('/api/admin/stats', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch admin statistics');
  return res.json();
}

export async function fetchAdminUsers(params?: {
  role?: string;
  status?: string;
  search?: string;
}) {
  const searchParams = new URLSearchParams();
  if (params?.role && params.role !== 'all') searchParams.set('role', params.role);
  if (params?.status && params.status !== 'all') searchParams.set('status', params.status);
  if (params?.search) searchParams.set('search', params.search);

  const res = await fetch(`/api/admin/users?${searchParams.toString()}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch user directory');
  return res.json();
}

export async function updateUserStatusApi(userId: string, status: 'active' | 'suspended' | 'banned') {
  const res = await fetch(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || 'Failed to update user status');
  }
  return res.json();
}

export async function verifyDoctorLicenseApi(doctorId: string, licenseNumber: string) {
  const res = await fetch(`/api/admin/doctors/${doctorId}/verify`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ licenseNumber }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || 'Failed to verify doctor license');
  }
  return res.json();
}

export async function fetchSuperAdminTelemetry() {
  const res = await fetch('/api/super-admin/telemetry', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch system telemetry');
  return res.json();
}

export async function fetchSuperAdminAdmins() {
  const res = await fetch('/api/super-admin/admins', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch system administrators');
  return res.json();
}

export async function createAdminApi(data: { name: string; email: string; password?: string }) {
  const res = await fetch('/api/super-admin/admins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to create administrator');
  }
  return res.json();
}

export async function revokeAdminApi(adminId: string) {
  const res = await fetch(`/api/super-admin/admins/${adminId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to revoke administrator');
  }
  return res.json();
}

export interface AdminTherapyProgram {
  id: string;
  title: string;
  resourceType: string;
  category: string;
  description: string;
  difficultyLevel: string;
  durationMinutes: number;
  sessionCount: number;
  durationWeeks: number;
  dailyMinutes: number;
  emoji: string;
  gradientStyle: string;
  audioUrl: string | null;
  videoUrl: string | null;
  createdAt: string;
}

export interface AdminAssessmentSummary {
  id: string;
  code: string | null;
  title: string;
  category: string;
  description: string;
  totalQuestions: number;
  timeframe: string | null;
  scoringConfig?: Record<string, unknown> | null;
  officialReferenceBands?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminAssessmentQuestion {
  id: string;
  assessmentId: string;
  questionCode: string | null;
  questionText: string;
  options: Array<{ id: string; label: string; score: number }> | null;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  optionE: string | null;
  scoreMapping: Record<string, number> | null;
  orderIndex: number;
}

export interface AdminAssessmentDetail extends AdminAssessmentSummary {
  questions: AdminAssessmentQuestion[];
}

function extractApiErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback;
  const record = data as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message.trim().length > 0) {
    return record.message;
  }
  if (record.message && typeof record.message === 'object') {
    const fieldErrors = record.message as Record<string, unknown>;
    const parts = Object.entries(fieldErrors)
      .map(([field, msgs]) => {
        if (Array.isArray(msgs) && msgs.length > 0) {
          return `${field}: ${msgs.join(', ')}`;
        }
        return null;
      })
      .filter((item): item is string => item !== null);
    if (parts.length > 0) return parts.join(' | ');
  }
  if (typeof record.error === 'string' && record.error.trim().length > 0) {
    return record.error;
  }
  return fallback;
}

export async function fetchAdminTherapyPrograms(): Promise<AdminTherapyProgram[]> {
  const res = await fetch('/api/admin/therapy-programs', { credentials: 'include' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to fetch therapy programs'));
  }
  return res.json();
}

export async function createTherapyProgramApi(payload: unknown): Promise<AdminTherapyProgram> {
  const res = await fetch('/api/therapy/programs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to create therapy program'));
  }
  return res.json();
}

export async function fetchAdminAssessments(): Promise<AdminAssessmentSummary[]> {
  const res = await fetch('/api/admin/assessments', { credentials: 'include' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to fetch assessments'));
  }
  return res.json();
}

export async function createAssessmentApi(payload: unknown): Promise<AdminAssessmentSummary> {
  const res = await fetch('/api/assessments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to create assessment'));
  }
  return res.json();
}

export async function fetchAdminAssessmentById(id: string): Promise<AdminAssessmentDetail> {
  const res = await fetch(`/api/admin/assessments/${id}`, { credentials: 'include' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to fetch assessment details'));
  }
  return res.json();
}

export async function updateTherapyProgramApi(
  id: string,
  payload: unknown,
): Promise<AdminTherapyProgram> {
  const res = await fetch(`/api/therapy/programs/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to update therapy program'));
  }
  return res.json();
}

export async function deleteTherapyProgramApi(
  id: string,
): Promise<{ success: boolean; id: string }> {
  const res = await fetch(`/api/therapy/programs/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to delete therapy program'));
  }
  return res.json();
}

export async function updateAssessmentApi(
  id: string,
  payload: unknown,
): Promise<AdminAssessmentDetail> {
  const res = await fetch(`/api/assessments/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to update assessment'));
  }
  return res.json();
}

export async function deleteAssessmentApi(
  id: string,
): Promise<{ success: boolean; id: string }> {
  const res = await fetch(`/api/assessments/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(data, 'Failed to delete assessment'));
  }
  return res.json();
}
