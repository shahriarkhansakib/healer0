import {
  db,
  users,
  doctorProfiles,
  doctorVerifications,
  eq,
  desc,
} from '@healer/db';
import { invalidateUserProfilesCache } from '../../infra/lib/profile-cache';

export type VerificationDocType = 'cv' | 'bscMscCertificate' | 'trainingCertificate';

export interface SubmitVerificationInput {
  userId: string;
  nid: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  organizationName: string;
  areasOfExpertise: string;
  yearsOfExperience: number;
  cv: { fileName: string; fileType: string; fileUrl: string };
  bscMscCertificate: { fileName: string; fileType: string; fileUrl: string };
  trainingCertificate: { fileName: string; fileType: string; fileUrl: string };
}

function sanitizeVerificationRecord(
  record: Omit<
    typeof doctorVerifications.$inferSelect,
    'cvFileUrl' | 'bscMscCertificateFileUrl' | 'trainingCertificateFileUrl'
  >,
) {
  return {
    id: record.id,
    doctorId: record.doctorId,
    userId: record.userId,
    nid: record.nid,
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    email: record.email,
    organizationName: record.organizationName,
    areasOfExpertise: record.areasOfExpertise,
    yearsOfExperience: record.yearsOfExperience,
    cvFileName: record.cvFileName,
    cvFileType: record.cvFileType,
    cvUrl: `/api/doctors/verification/files/${record.id}/cv`,
    bscMscCertificateFileName: record.bscMscCertificateFileName,
    bscMscCertificateFileType: record.bscMscCertificateFileType,
    bscMscCertificateUrl: `/api/doctors/verification/files/${record.id}/bscMscCertificate`,
    trainingCertificateFileName: record.trainingCertificateFileName,
    trainingCertificateFileType: record.trainingCertificateFileType,
    trainingCertificateUrl: `/api/doctors/verification/files/${record.id}/trainingCertificate`,
    status: record.status,
    rejectionReason: record.rejectionReason,
    reviewedBy: record.reviewedBy,
    reviewedAt: record.reviewedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function getDoctorVerificationStatusService(userId: string) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
    columns: { id: true, verificationStatus: true },
  });

  if (!doctor) {
    return null;
  }

  const submission = await db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.doctorId, doctor.id),
  });

  return {
    verificationStatus: doctor.verificationStatus as 'unverified' | 'pending' | 'verified' | 'rejected',
    submission: submission ? sanitizeVerificationRecord(submission) : null,
  };
}

export async function getExistingVerificationByUserId(userId: string) {
  return db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.userId, userId),
  });
}

export async function submitDoctorVerificationService(input: SubmitVerificationInput) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, input.userId),
  });

  if (!doctor) {
    throw new Error('Doctor profile not found.');
  }

  const existing = await db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.doctorId, doctor.id),
  });

  let saved: typeof doctorVerifications.$inferSelect;

  if (existing) {
    [saved] = await db
      .update(doctorVerifications)
      .set({
        nid: input.nid,
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        email: input.email,
        organizationName: input.organizationName,
        areasOfExpertise: input.areasOfExpertise,
        yearsOfExperience: input.yearsOfExperience,
        cvFileName: input.cv.fileName,
        cvFileType: input.cv.fileType,
        cvFileUrl: input.cv.fileUrl,
        bscMscCertificateFileName: input.bscMscCertificate.fileName,
        bscMscCertificateFileType: input.bscMscCertificate.fileType,
        bscMscCertificateFileUrl: input.bscMscCertificate.fileUrl,
        trainingCertificateFileName: input.trainingCertificate.fileName,
        trainingCertificateFileType: input.trainingCertificate.fileType,
        trainingCertificateFileUrl: input.trainingCertificate.fileUrl,
        status: 'pending',
        rejectionReason: null,
        reviewedBy: null,
        reviewedAt: null,
      })
      .where(eq(doctorVerifications.id, existing.id))
      .returning();
  } else {
    [saved] = await db
      .insert(doctorVerifications)
      .values({
        doctorId: doctor.id,
        userId: input.userId,
        nid: input.nid,
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        email: input.email,
        organizationName: input.organizationName,
        areasOfExpertise: input.areasOfExpertise,
        yearsOfExperience: input.yearsOfExperience,
        cvFileName: input.cv.fileName,
        cvFileType: input.cv.fileType,
        cvFileUrl: input.cv.fileUrl,
        bscMscCertificateFileName: input.bscMscCertificate.fileName,
        bscMscCertificateFileType: input.bscMscCertificate.fileType,
        bscMscCertificateFileUrl: input.bscMscCertificate.fileUrl,
        trainingCertificateFileName: input.trainingCertificate.fileName,
        trainingCertificateFileType: input.trainingCertificate.fileType,
        trainingCertificateFileUrl: input.trainingCertificate.fileUrl,
        status: 'pending',
      })
      .returning();
  }

  await db
    .update(doctorProfiles)
    .set({
      verificationStatus: 'pending',
    })
    .where(eq(doctorProfiles.id, doctor.id));

  await invalidateUserProfilesCache(input.userId);

  return sanitizeVerificationRecord(saved);
}

export async function getVerificationDocumentService(
  verificationId: string,
  docType: VerificationDocType,
) {
  if (docType === 'cv') {
    const record = await db.query.doctorVerifications.findFirst({
      where: eq(doctorVerifications.id, verificationId),
      columns: {
        userId: true,
        cvFileName: true,
        cvFileType: true,
        cvFileUrl: true,
      },
    });
    if (!record) return null;
    return {
      userId: record.userId,
      fileName: record.cvFileName,
      fileType: record.cvFileType,
      fileUrl: record.cvFileUrl,
    };
  }

  if (docType === 'bscMscCertificate') {
    const record = await db.query.doctorVerifications.findFirst({
      where: eq(doctorVerifications.id, verificationId),
      columns: {
        userId: true,
        bscMscCertificateFileName: true,
        bscMscCertificateFileType: true,
        bscMscCertificateFileUrl: true,
      },
    });
    if (!record) return null;
    return {
      userId: record.userId,
      fileName: record.bscMscCertificateFileName,
      fileType: record.bscMscCertificateFileType,
      fileUrl: record.bscMscCertificateFileUrl,
    };
  }

  const record = await db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.id, verificationId),
    columns: {
      userId: true,
      trainingCertificateFileName: true,
      trainingCertificateFileType: true,
      trainingCertificateFileUrl: true,
    },
  });
  if (!record) return null;
  return {
    userId: record.userId,
    fileName: record.trainingCertificateFileName,
    fileType: record.trainingCertificateFileType,
    fileUrl: record.trainingCertificateFileUrl,
  };
}

export async function listAllDoctorVerificationsService(statusFilter?: string) {
  const records = await db.query.doctorVerifications.findMany({
    where:
      statusFilter && statusFilter !== 'all'
        ? eq(doctorVerifications.status, statusFilter)
        : undefined,
    columns: {
      cvFileUrl: false,
      bscMscCertificateFileUrl: false,
      trainingCertificateFileUrl: false,
    },
    orderBy: [desc(doctorVerifications.createdAt)],
  });

  const enriched = await Promise.all(
    records.map(async (rec) => {
      const user = await db.query.users.findFirst({
        where: eq(users.id, rec.userId),
        columns: { id: true, name: true, email: true, image: true, createdAt: true },
      });
      return {
        ...sanitizeVerificationRecord(rec),
        accountUser: user || null,
      };
    }),
  );

  return enriched;
}

export async function approveDoctorVerificationService(
  verificationId: string,
  reviewerUserId: string,
) {
  const record = await db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.id, verificationId),
  });

  if (!record) return null;

  const [updated] = await db
    .update(doctorVerifications)
    .set({
      status: 'verified',
      rejectionReason: null,
      reviewedBy: reviewerUserId,
      reviewedAt: new Date(),
    })
    .where(eq(doctorVerifications.id, verificationId))
    .returning();

  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.id, record.doctorId),
  });

  if (doctor) {
    const nextSpecialization =
      doctor.specialization === 'Pending Verification' || doctor.specialization === 'General'
        ? record.areasOfExpertise
        : doctor.specialization;
    const nextAffiliation = doctor.hospitalAffiliation || record.organizationName;

    await db
      .update(doctorProfiles)
      .set({
        verificationStatus: 'verified',
        specialization: nextSpecialization,
        hospitalAffiliation: nextAffiliation,
      })
      .where(eq(doctorProfiles.id, doctor.id));
  }

  await invalidateUserProfilesCache(record.userId);

  return sanitizeVerificationRecord(updated);
}

export async function rejectDoctorVerificationService(
  verificationId: string,
  reviewerUserId: string,
  reason?: string,
) {
  const record = await db.query.doctorVerifications.findFirst({
    where: eq(doctorVerifications.id, verificationId),
  });

  if (!record) return null;

  const [updated] = await db
    .update(doctorVerifications)
    .set({
      status: 'rejected',
      rejectionReason: reason?.trim() || 'Credentials could not be verified. Please review and resubmit.',
      reviewedBy: reviewerUserId,
      reviewedAt: new Date(),
    })
    .where(eq(doctorVerifications.id, verificationId))
    .returning();

  await db
    .update(doctorProfiles)
    .set({
      verificationStatus: 'rejected',
    })
    .where(eq(doctorProfiles.id, record.doctorId));

  await invalidateUserProfilesCache(record.userId);

  return sanitizeVerificationRecord(updated);
}
