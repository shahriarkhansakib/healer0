import { Context } from 'hono';
import { z } from 'zod';
import { 
  getDoctorProfileByUserId, getOverviewStats, updateDoctorProfileService, 
  updateDoctorSettingsService, addQualificationService, getReviewsService,
  getDoctorDirectoryService, getPublicDoctorProfileById, listDoctorSpecializationsService
} from './doctors.service';
import {
  getDoctorVerificationStatusService,
  getExistingVerificationByUserId,
  submitDoctorVerificationService,
  getVerificationDocumentService,
  listAllDoctorVerificationsService,
  approveDoctorVerificationService,
  rejectDoctorVerificationService,
  type VerificationDocType,
} from './doctors-verification.service';
import { uploadVerificationDocument } from '../../infra/lib/storage';
import { logger } from '../../infra/lib/logger';

export async function getOverviewHandler(c: Context) {
  const user = c.get('user');
  const stats = await getOverviewStats(user.id);
  if (!stats && user.role === 'super_admin') {
    return c.json({
      data: {
        todayAppointmentsCount: 0,
        pendingPrescriptionsCount: 0,
        activePatientsCount: 0,
        avgRating: null,
        todayAppointments: [],
        criticalPatients: [],
      },
    });
  }
  return c.json({ data: stats });
}

export async function getProfileHandler(c: Context) {
  const user = c.get('user');
  const profile = await getDoctorProfileByUserId(user.id);
  if (!profile && user.role === 'super_admin') {
    return c.json({
      data: {
        id: 'demo-super-admin-doctor',
        userId: user.id,
        name: user.name || 'Super Admin (Demo)',
        email: user.email || '',
        image: user.image ?? null,
        specialization: 'Demo Preview (Super Admin)',
        licenseNumber: 'DEMO-PREVIEW',
        hospitalAffiliation: 'Healer Demo Sandbox',
        dutyStartTime: '08:00',
        dutyEndTime: '17:00',
        offDay: 'Sunday',
        bio: 'Read-only demo preview for Super Admin testing.',
        settings: {
          id: 'demo-settings',
          doctorId: 'demo-super-admin-doctor',
          autoAcceptBooking: true,
          notificationEnabled: true,
          language: 'en',
          dutyStartTime: '08:00',
          dutyEndTime: '17:00',
          offDay: 'Sunday',
          bio: 'Read-only demo preview for Super Admin testing.',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        qualifications: [],
      },
    });
  }
  return c.json({ data: profile });
}

const consultationModeOptionSchema = z.object({
  enabled: z.boolean(),
  fee: z.number().int().min(0).max(100000),
});

const consultationModesSchema = z.object({
  Video: consultationModeOptionSchema,
  Chat: consultationModeOptionSchema,
  Physical: consultationModeOptionSchema,
});

const personalOffDateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  reason: z.string().max(160).optional(),
});

const updateProfileSchema = z.object({
  specialization: z.string().max(160).optional(),
  hospitalAffiliation: z.string().max(160).optional(),
  bio: z.string().max(2000).optional(),
  dutyStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  dutyEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  offDay: z.string().max(120).optional(),
  availableDays: z.array(z.string()).optional(),
  personalOffDates: z.array(personalOffDateSchema).optional(),
  slotDurationMinutes: z.number().int().min(15).max(120).optional(),
  customSlots: z.array(z.string().regex(/^\d{2}:\d{2}$/)).nullable().optional(),
  consultationModes: consultationModesSchema.optional(),
  visitFee: z.number().int().min(0).max(100000).optional(),
});

const updateSettingsSchema = updateProfileSchema.extend({
  autoAcceptBooking: z.boolean().optional(),
  notificationEnabled: z.boolean().optional(),
  language: z.string().max(20).optional(),
});

export async function updateProfileHandler(c: Context) {
  const user = c.get('user');
  if (user.role === 'super_admin') {
    return c.json(
      {
        error: 'DemoModeRestricted',
        message: 'Super Admin demo mode cannot create or modify a psychologist profile.',
      },
      403
    );
  }
  const body = await c.req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message || 'Invalid profile configuration.',
      },
      400
    );
  }
  const updated = await updateDoctorProfileService(user.id, parsed.data);
  return c.json({ data: updated });
}

export async function updateSettingsHandler(c: Context) {
  const user = c.get('user');
  if (user.role === 'super_admin') {
    return c.json(
      {
        error: 'DemoModeRestricted',
        message: 'Super Admin demo mode cannot create or modify a psychologist profile.',
      },
      403
    );
  }
  const body = await c.req.json();
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message || 'Invalid settings configuration.',
      },
      400
    );
  }
  const updated = await updateDoctorSettingsService(user.id, parsed.data);
  return c.json({ data: updated });
}

export async function addQualificationHandler(c: Context) {
  const user = c.get('user');
  if (user.role === 'super_admin') {
    return c.json(
      {
        error: 'DemoModeRestricted',
        message: 'Super Admin demo mode cannot create or modify a psychologist profile.',
      },
      403
    );
  }
  const body = await c.req.json();
  const qual = await addQualificationService(user.id, body);
  return c.json({ data: qual }, 201);
}

export async function getReviewsHandler(c: Context) {
  const user = c.get('user');
  const reviews = await getReviewsService(user.id);
  return c.json({ data: reviews });
}

const directoryQuerySchema = z.object({
  search: z.string().optional(),
  specialization: z.string().optional(),
  availableToday: z.enum(['true', 'false']).optional(),
  sort: z.enum(['visited', 'rating', 'experience', 'fee', 'available', 'name']).optional(),
});

export async function getDoctorDirectoryHandler(c: Context) {
  const user = c.get('user');
  const parsed = directoryQuerySchema.safeParse({
    search: c.req.query('search'),
    specialization: c.req.query('specialization'),
    availableToday: c.req.query('availableToday'),
    sort: c.req.query('sort'),
  });

  if (!parsed.success) {
    return c.json(
      { error: 'Validation Error', message: 'Invalid directory query parameters.' },
      400
    );
  }

  const directory = await getDoctorDirectoryService({
    search: parsed.data.search,
    specialization: parsed.data.specialization,
    availableToday: parsed.data.availableToday === 'true',
    sort: parsed.data.sort,
    patientUserId: user?.id,
  });

  // Omit private email from public directory responses
  const publicDirectory = directory.map(({ email: _email, ...rest }) => ({
    ...rest,
    email: '',
  }));

  return c.json({ data: publicDirectory });
}

export async function getPublicDoctorProfileHandler(c: Context) {
  const id = c.req.param('id');
  if (!id) {
    return c.json({ error: 'Bad Request', message: 'Doctor ID is required.' }, 400);
  }

  const profile = await getPublicDoctorProfileById(id);
  if (!profile) {
    return c.json({ error: 'Not Found', message: 'Doctor not found.' }, 404);
  }

  const { email: _email, ...publicProfile } = profile;
  return c.json({ data: { ...publicProfile, email: '' } });
}

export async function listSpecializationsHandler(c: Context) {
  const specializations = await listDoctorSpecializationsService();
  return c.json({ data: specializations });
}

const verificationFieldsSchema = z.object({
  nid: z.string().trim().min(4, 'NID is required'),
  fullName: z.string().trim().min(2, 'Full name is required'),
  phoneNumber: z.string().trim().min(6, 'Phone number is required'),
  email: z.string().trim().email('Valid email is required'),
  organizationName: z.string().trim().min(2, 'Current organization name is required'),
  areasOfExpertise: z.string().trim().min(2, 'Areas of expertise is required'),
  yearsOfExperience: z.coerce.number().int().min(0, 'Years of experience must be 0 or more').max(80),
});

export async function getVerificationStatusHandler(c: Context) {
  const user = c.get('user');
  const status = await getDoctorVerificationStatusService(user.id);
  if (!status) {
    return c.json({ error: 'Not Found', message: 'Doctor profile not found.' }, 404);
  }
  return c.json({ data: status });
}

export async function submitVerificationHandler(c: Context) {
  const user = c.get('user');

  try {
    const body = await c.req.parseBody();
    const parsed = verificationFieldsSchema.safeParse({
      nid: body.nid,
      fullName: body.fullName,
      phoneNumber: body.phoneNumber,
      email: body.email,
      organizationName: body.organizationName,
      areasOfExpertise: body.areasOfExpertise,
      yearsOfExperience: body.yearsOfExperience,
    });

    if (!parsed.success) {
      return c.json(
        {
          error: 'Validation Error',
          message: parsed.error.issues[0]?.message || 'Invalid verification fields.',
        },
        400,
      );
    }

    const existing = await getExistingVerificationByUserId(user.id);

    const cvFile = body.cv instanceof File && body.cv.size > 0 ? body.cv : null;
    const bscMscFile =
      body.bscMscCertificate instanceof File && body.bscMscCertificate.size > 0
        ? body.bscMscCertificate
        : null;
    const trainingFile =
      body.trainingCertificate instanceof File && body.trainingCertificate.size > 0
        ? body.trainingCertificate
        : null;

    if (!existing && (!cvFile || !bscMscFile || !trainingFile)) {
      return c.json(
        {
          error: 'Validation Error',
          message: 'CV, BSc/MSc certificate, and training completion certificate are all required.',
        },
        400,
      );
    }

    const timestamp = Date.now();
    const cvMeta = cvFile
      ? await uploadVerificationDocument(`verifications/${user.id}/cv-${timestamp}-${cvFile.name}`, cvFile)
      : {
          fileName: existing!.cvFileName,
          fileType: existing!.cvFileType,
          fileUrl: existing!.cvFileUrl,
        };

    const bscMscMeta = bscMscFile
      ? await uploadVerificationDocument(
          `verifications/${user.id}/bsc-msc-${timestamp}-${bscMscFile.name}`,
          bscMscFile,
        )
      : {
          fileName: existing!.bscMscCertificateFileName,
          fileType: existing!.bscMscCertificateFileType,
          fileUrl: existing!.bscMscCertificateFileUrl,
        };

    const trainingMeta = trainingFile
      ? await uploadVerificationDocument(
          `verifications/${user.id}/training-${timestamp}-${trainingFile.name}`,
          trainingFile,
        )
      : {
          fileName: existing!.trainingCertificateFileName,
          fileType: existing!.trainingCertificateFileType,
          fileUrl: existing!.trainingCertificateFileUrl,
        };

    const saved = await submitDoctorVerificationService({
      userId: user.id,
      ...parsed.data,
      cv: cvMeta,
      bscMscCertificate: bscMscMeta,
      trainingCertificate: trainingMeta,
    });

    return c.json({ data: saved }, 201);
  } catch (err: unknown) {
    logger.error({ err, userId: user.id }, 'Failed to submit doctor verification');
    const message = err instanceof Error ? err.message : 'Failed to submit verification.';
    return c.json({ error: 'Bad Request', message }, 400);
  }
}

export async function getVerificationFileHandler(c: Context) {
  const user = c.get('user');
  const verificationId = c.req.param('verificationId');
  const docType = c.req.param('docType') as VerificationDocType | undefined;

  if (!verificationId || !docType || !['cv', 'bscMscCertificate', 'trainingCertificate'].includes(docType)) {
    return c.json({ error: 'Bad Request', message: 'Invalid document request.' }, 400);
  }

  try {
    const doc = await getVerificationDocumentService(verificationId, docType);
    if (!doc) {
      return c.json({ error: 'Not Found', message: 'Document not found.' }, 404);
    }

    if (doc.userId !== user.id && user.role !== 'super_admin') {
      return c.json({ error: 'Forbidden', message: 'Access denied.' }, 403);
    }

    if (doc.fileUrl.startsWith('http://') || doc.fileUrl.startsWith('https://')) {
      return c.redirect(doc.fileUrl);
    }

    const marker = ';base64,';
    const markerIdx = doc.fileUrl.indexOf(marker);
    if (!doc.fileUrl.startsWith('data:') || markerIdx === -1) {
      return c.json({ error: 'Not Found', message: 'Invalid stored file format.' }, 404);
    }

    const contentType = doc.fileUrl.slice(5, markerIdx) || doc.fileType || 'application/octet-stream';
    const base64Data = doc.fileUrl.slice(markerIdx + marker.length);
    const buffer = Buffer.from(base64Data, 'base64');

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
        'Content-Disposition': `inline; filename="${encodeURIComponent(doc.fileName)}"`,
      },
    });
  } catch (err: unknown) {
    logger.error({ err, verificationId, docType }, 'Failed to serve verification document');
    return c.json({ error: 'Internal Server Error', message: 'Failed to load document.' }, 500);
  }
}

export async function listAdminVerificationsHandler(c: Context) {
  const status = c.req.query('status');
  const data = await listAllDoctorVerificationsService(status);
  return c.json({ data });
}

export async function approveVerificationHandler(c: Context) {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!id) {
    return c.json({ error: 'Bad Request', message: 'Verification ID is required.' }, 400);
  }
  const updated = await approveDoctorVerificationService(id, user.id);
  if (!updated) {
    return c.json({ error: 'Not Found', message: 'Verification request not found.' }, 404);
  }
  return c.json({ data: updated });
}

export async function rejectVerificationHandler(c: Context) {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!id) {
    return c.json({ error: 'Bad Request', message: 'Verification ID is required.' }, 400);
  }
  const body = await c.req.json().catch(() => ({} as { reason?: string }));
  const updated = await rejectDoctorVerificationService(id, user.id, body.reason);
  if (!updated) {
    return c.json({ error: 'Not Found', message: 'Verification request not found.' }, 404);
  }
  return c.json({ data: updated });
}
