import { 
  db, users, doctorProfiles, doctorSettings, doctorQualifications, 
  doctorReviews, doctorVerifications, appointments, patientRecords, prescriptions, counselingSessions, patientProfiles, and, eq, desc, count, inArray, or,
  type ConsultationModesConfig,
  type PersonalOffDate,
} from '@healer/db';
import { getDoctorPatientRecordsService } from '../patients/patients.service';
import {
  deriveBaseVisitFee,
  deriveOffDayLabel,
  findPersonalOffDate,
  formatLocalDateStr,
  normalizePersonalOffDates,
  resolveAvailableDays,
  resolveConsultationModes,
} from './doctors-schedule.utils';

export async function getDoctorProfileByUserId(userId: string) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) return null;

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  const settings = await db.query.doctorSettings.findFirst({
    where: eq(doctorSettings.doctorId, doctor.id),
  });

  const qualifications = await db.query.doctorQualifications.findMany({
    where: eq(doctorQualifications.doctorId, doctor.id),
    orderBy: [desc(doctorQualifications.year)],
  });

  const baseFee = settings?.visitFee ?? 1500;
  const availableDays = resolveAvailableDays(settings?.availableDays, settings?.offDay);
  const offDay = settings?.availableDays?.length
    ? deriveOffDayLabel(availableDays)
    : settings?.offDay || 'Sunday';
  const personalOffDates = normalizePersonalOffDates(settings?.personalOffDates);
  const slotDurationMinutes = settings?.slotDurationMinutes ?? 45;
  const customSlots = Array.isArray(settings?.customSlots) ? settings.customSlots : null;
  const consultationModes = resolveConsultationModes(settings?.consultationModes, baseFee);
  const visitFee = deriveBaseVisitFee(consultationModes, baseFee);

  const resolvedSettings = {
    id: settings?.id || '',
    doctorId: doctor.id,
    autoAcceptBooking: settings?.autoAcceptBooking ?? true,
    notificationEnabled: settings?.notificationEnabled ?? true,
    language: settings?.language || 'en',
    dutyStartTime: settings?.dutyStartTime || '08:00',
    dutyEndTime: settings?.dutyEndTime || '17:00',
    offDay,
    availableDays,
    personalOffDates,
    slotDurationMinutes,
    customSlots,
    consultationModes,
    visitFee,
    bio: settings?.bio || '',
    createdAt: settings?.createdAt || new Date(),
    updatedAt: settings?.updatedAt || new Date(),
  };

  return {
    id: doctor.id,
    userId: doctor.userId,
    name: user?.name || 'Dr. Medical Professional',
    email: user?.email || '',
    image: user?.image,
    user: {
      name: user?.name || 'Dr. Medical Professional',
      email: user?.email || '',
      image: user?.image ?? null,
    },
    isVerified: doctor.verificationStatus === 'verified',
    specialization: doctor.specialization,
    licenseNumber: doctor.licenseNumber,
    hospitalAffiliation: doctor.hospitalAffiliation,
    dutyStartTime: resolvedSettings.dutyStartTime,
    dutyEndTime: resolvedSettings.dutyEndTime,
    offDay: resolvedSettings.offDay,
    availableDays: resolvedSettings.availableDays,
    personalOffDates: resolvedSettings.personalOffDates,
    slotDurationMinutes: resolvedSettings.slotDurationMinutes,
    customSlots: resolvedSettings.customSlots,
    consultationModes: resolvedSettings.consultationModes,
    visitFee: resolvedSettings.visitFee,
    bio: resolvedSettings.bio,
    settings: resolvedSettings,
    qualifications,
  };
}

export async function getOverviewStats(userId: string) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) return null;

  const doctorIds = [doctor.id];
  if (doctor.userId && !doctorIds.includes(doctor.userId)) {
    doctorIds.push(doctor.userId);
  }

  const allAppointments = await db.query.appointments.findMany({
    where: inArray(appointments.doctorId, doctorIds),
  });

  // Reconcile patient records across explicit records, booked appointments, and counseling sessions
  const allPatients = await getDoctorPatientRecordsService(userId);

  const allPrescriptions = await db.query.prescriptions.findMany({
    where: inArray(prescriptions.doctorId, doctorIds),
  });

  const reviews = await db.query.doctorReviews.findMany({
    where: inArray(doctorReviews.doctorId, doctorIds),
  });

  const avgRating = reviews.length > 0 
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const todayStr = new Date().toDateString();
  const rawTodayAppts = allAppointments.filter(a => new Date(a.appointmentDate).toDateString() === todayStr);

  const todayAppointments = await Promise.all(
    rawTodayAppts.map(async (appt) => {
      if (appt.patientName) return appt;
      if (!appt.patientId) return appt;
      const pProf = await db.query.patientProfiles.findFirst({
        where: or(eq(patientProfiles.id, appt.patientId), eq(patientProfiles.userId, appt.patientId)),
      });
      if (pProf) {
        const u = await db.query.users.findFirst({
          where: eq(users.id, pProf.userId),
          columns: { name: true },
        });
        if (u?.name) return { ...appt, patientName: u.name };
      }
      return appt;
    })
  );

  const criticalPatients = allPatients.filter(p => p.riskLevel === 'Critical' || p.riskLevel === 'High');

  return {
    todayAppointmentsCount: todayAppointments.length,
    pendingPrescriptionsCount: allPrescriptions.length,
    activePatientsCount: allPatients.length,
    avgRating,
    todayAppointments,
    criticalPatients,
  };
}

export async function updateDoctorProfileService(userId: string, data: { 
  specialization?: string; 
  hospitalAffiliation?: string; 
  bio?: string;
  dutyStartTime?: string;
  dutyEndTime?: string;
  offDay?: string;
  availableDays?: string[];
  personalOffDates?: PersonalOffDate[];
  slotDurationMinutes?: number;
  customSlots?: string[] | null;
  consultationModes?: ConsultationModesConfig;
  visitFee?: number;
}) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) throw new Error('Doctor profile not found');

  if (data.specialization || data.hospitalAffiliation) {
    await db.update(doctorProfiles)
      .set({
        ...(data.specialization && { specialization: data.specialization }),
        ...(data.hospitalAffiliation && { hospitalAffiliation: data.hospitalAffiliation }),
      })
      .where(eq(doctorProfiles.id, doctor.id));
  }

  const settingsUpdates: Partial<typeof doctorSettings.$inferInsert> = {};
  if (data.bio !== undefined) settingsUpdates.bio = data.bio;
  if (data.dutyStartTime !== undefined) settingsUpdates.dutyStartTime = data.dutyStartTime;
  if (data.dutyEndTime !== undefined) settingsUpdates.dutyEndTime = data.dutyEndTime;

  if (data.availableDays !== undefined) {
    const resolvedDays = resolveAvailableDays(data.availableDays, data.offDay);
    settingsUpdates.availableDays = resolvedDays;
    settingsUpdates.offDay = deriveOffDayLabel(resolvedDays);
  } else if (data.offDay !== undefined) {
    settingsUpdates.offDay = data.offDay;
  }

  if (data.personalOffDates !== undefined) {
    settingsUpdates.personalOffDates = normalizePersonalOffDates(data.personalOffDates);
  }
  if (data.slotDurationMinutes !== undefined) {
    settingsUpdates.slotDurationMinutes = data.slotDurationMinutes;
  }
  if (data.customSlots !== undefined) {
    settingsUpdates.customSlots =
      data.customSlots && data.customSlots.length > 0
        ? Array.from(new Set(data.customSlots)).sort()
        : null;
  }
  if (data.consultationModes !== undefined) {
    const normalizedModes = resolveConsultationModes(data.consultationModes, data.visitFee ?? 1500);
    settingsUpdates.consultationModes = normalizedModes;
    settingsUpdates.visitFee = deriveBaseVisitFee(normalizedModes, data.visitFee ?? 1500);
  } else if (data.visitFee !== undefined) {
    settingsUpdates.visitFee = Math.round(data.visitFee);
  }

  if (Object.keys(settingsUpdates).length > 0) {
    const existingSettings = await db.query.doctorSettings.findFirst({
      where: eq(doctorSettings.doctorId, doctor.id),
    });

    if (existingSettings) {
      await db.update(doctorSettings)
        .set(settingsUpdates)
        .where(eq(doctorSettings.id, existingSettings.id));
    } else {
      await db.insert(doctorSettings).values({
        doctorId: doctor.id,
        ...settingsUpdates,
      });
    }
  }

  return getDoctorProfileByUserId(userId);
}

export async function updateDoctorSettingsService(userId: string, data: {
  autoAcceptBooking?: boolean;
  notificationEnabled?: boolean;
  language?: string;
  dutyStartTime?: string;
  dutyEndTime?: string;
  offDay?: string;
  availableDays?: string[];
  personalOffDates?: PersonalOffDate[];
  slotDurationMinutes?: number;
  customSlots?: string[] | null;
  consultationModes?: ConsultationModesConfig;
  visitFee?: number;
}) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) throw new Error('Doctor profile not found');

  const settingsUpdates: Partial<typeof doctorSettings.$inferInsert> = { ...data };
  if (data.availableDays !== undefined) {
    const resolvedDays = resolveAvailableDays(data.availableDays, data.offDay);
    settingsUpdates.availableDays = resolvedDays;
    settingsUpdates.offDay = deriveOffDayLabel(resolvedDays);
  }
  if (data.personalOffDates !== undefined) {
    settingsUpdates.personalOffDates = normalizePersonalOffDates(data.personalOffDates);
  }
  if (data.consultationModes !== undefined) {
    const normalizedModes = resolveConsultationModes(data.consultationModes, data.visitFee ?? 1500);
    settingsUpdates.consultationModes = normalizedModes;
    settingsUpdates.visitFee = deriveBaseVisitFee(normalizedModes, data.visitFee ?? 1500);
  }

  const existingSettings = await db.query.doctorSettings.findFirst({
    where: eq(doctorSettings.doctorId, doctor.id),
  });

  if (existingSettings) {
    await db.update(doctorSettings)
      .set(settingsUpdates)
      .where(eq(doctorSettings.id, existingSettings.id));
  } else {
    await db.insert(doctorSettings).values({
      doctorId: doctor.id,
      ...settingsUpdates,
    });
  }

  return getDoctorProfileByUserId(userId);
}

export async function addQualificationService(userId: string, data: { degree: string; institution: string; year: number }) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) throw new Error('Doctor profile not found');

  const [qual] = await db.insert(doctorQualifications).values({
    doctorId: doctor.id,
    degree: data.degree,
    institution: data.institution,
    year: data.year,
  }).returning();

  return qual;
}

export async function getReviewsService(userId: string) {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: eq(doctorProfiles.userId, userId),
  });
  if (!doctor) return [];

  return db.query.doctorReviews.findMany({
    where: eq(doctorReviews.doctorId, doctor.id),
    orderBy: [desc(doctorReviews.createdAt)],
  });
}

export type DoctorDirectorySort = 'visited' | 'rating' | 'experience' | 'fee' | 'available' | 'name';

export interface DoctorDirectoryItem {
  doctorId: string;
  profileId: string;
  name: string;
  email: string;
  image: string | null;
  specialization: string;
  licenseNumber: string;
  hospitalAffiliation: string | null;
  dutyStartTime: string;
  dutyEndTime: string;
  offDay: string;
  visitFee: number;
  bio: string;
  isAvailableToday: boolean;
  yearsOfExperience: number | null;
  previouslyVisited: boolean;
  visitCount: number;
  lastVisitedAt: Date | null;
  qualifications: {
    id: string;
    degree: string;
    institution: string;
    year: number;
  }[];
  averageRating: number;
  reviewCount: number;
  recentReviews: {
    id: string;
    patientName: string;
    rating: number;
    comment: string;
    createdAt: Date;
  }[];
}

export async function getDoctorDirectoryService(filters?: {
  search?: string;
  specialization?: string;
  availableToday?: boolean;
  sort?: DoctorDirectorySort;
  patientUserId?: string;
}): Promise<DoctorDirectoryItem[]> {
  const doctors = await db.query.doctorProfiles.findMany({
    where: and(
      eq(doctorProfiles.verificationStatus, 'verified'),
      eq(doctorProfiles.isDemo, false)
    ),
    columns: { id: true, userId: true, specialization: true, licenseNumber: true, hospitalAffiliation: true },
  });

  if (doctors.length === 0) return [];

  const userIds = doctors.map((d) => d.userId);
  const profileIds = doctors.map((d) => d.id);

  const [doctorUsers, settingsList, qualificationsList, reviewsList, verificationsList, patientProfile] = await Promise.all([
    db.query.users.findMany({
      where: inArray(users.id, userIds),
      columns: { id: true, name: true, email: true, image: true, role: true },
    }),
    db.query.doctorSettings.findMany({
      where: inArray(doctorSettings.doctorId, profileIds),
    }),
    db.query.doctorQualifications.findMany({
      where: inArray(doctorQualifications.doctorId, profileIds),
      orderBy: [desc(doctorQualifications.year)],
    }),
    db.query.doctorReviews.findMany({
      where: inArray(doctorReviews.doctorId, profileIds),
      orderBy: [desc(doctorReviews.createdAt)],
    }),
    db.query.doctorVerifications.findMany({
      where: inArray(doctorVerifications.doctorId, profileIds),
      columns: { doctorId: true, yearsOfExperience: true },
    }),
    filters?.patientUserId
      ? db.query.patientProfiles.findFirst({
          where: eq(patientProfiles.userId, filters.patientUserId),
          columns: { id: true },
        })
      : Promise.resolve(null),
  ]);

  const experienceMap = new Map<string, number>();
  for (const v of verificationsList) {
    experienceMap.set(v.doctorId, v.yearsOfExperience);
  }

  const visitMap = new Map<string, { visitCount: number; lastVisitedAt: Date | null }>();
  if (filters?.patientUserId) {
    const patientLookupIds = [filters.patientUserId];
    if (patientProfile?.id) patientLookupIds.push(patientProfile.id);

    const completedVisits = await db.query.appointments.findMany({
      where: and(
        inArray(appointments.patientId, patientLookupIds),
        or(
          eq(appointments.status, 'completed'),
          eq(appointments.appointmentStatus, 'Completed')
        )
      ),
      columns: { doctorId: true, appointmentDate: true },
      orderBy: [desc(appointments.appointmentDate)],
    });

    for (const v of completedVisits) {
      const existing = visitMap.get(v.doctorId);
      const visitDate = v.appointmentDate ? new Date(v.appointmentDate) : null;
      if (!existing) {
        visitMap.set(v.doctorId, { visitCount: 1, lastVisitedAt: visitDate });
      } else {
        existing.visitCount += 1;
        if (visitDate && (!existing.lastVisitedAt || visitDate > existing.lastVisitedAt)) {
          existing.lastVisitedAt = visitDate;
        }
      }
    }
  }

  const nonAdminDoctorUsers = doctorUsers.filter(
    (u) => u.role !== 'super_admin' && u.role !== 'admin'
  );
  const userMap = new Map(nonAdminDoctorUsers.map((u) => [u.id, u]));
  const eligibleDoctors = doctors.filter((d) => userMap.has(d.userId));
  const settingsMap = new Map(settingsList.map((s) => [s.doctorId, s]));

  const qualsMap = new Map<string, typeof qualificationsList>();
  for (const q of qualificationsList) {
    const arr = qualsMap.get(q.doctorId) || [];
    arr.push(q);
    qualsMap.set(q.doctorId, arr);
  }

  const reviewsMap = new Map<string, typeof reviewsList>();
  for (const r of reviewsList) {
    const arr = reviewsMap.get(r.doctorId) || [];
    arr.push(r);
    reviewsMap.set(r.doctorId, arr);
  }

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = new Date();
  const todayDayName = dayNames[today.getDay()];
  const todayDateStr = formatLocalDateStr(today);

  let directory: DoctorDirectoryItem[] = eligibleDoctors.map((d) => {
    const user = userMap.get(d.userId);
    const settings = settingsMap.get(d.id);
    const quals = qualsMap.get(d.id) || [];
    const reviews = reviewsMap.get(d.id) || [];

    const availableDays = resolveAvailableDays(settings?.availableDays, settings?.offDay);
    const offDay = settings?.availableDays?.length
      ? deriveOffDayLabel(availableDays)
      : settings?.offDay || 'Sunday';
    const personalOffToday = findPersonalOffDate(settings?.personalOffDates, todayDateStr);
    const isWorkingWeekday = availableDays.some(
      (day) => day.toLowerCase() === todayDayName.toLowerCase()
    );
    const isAvailableToday = isWorkingWeekday && !personalOffToday;
    const consultationModes = resolveConsultationModes(
      settings?.consultationModes,
      settings?.visitFee ?? 1500
    );
    const visitFee = deriveBaseVisitFee(consultationModes, settings?.visitFee ?? 1500);

    const totalScore = reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = reviews.length > 0 ? Number((totalScore / reviews.length).toFixed(1)) : 5.0;

    const rawName = user?.name || 'Dr. Specialist';
    const formattedName = rawName.startsWith('Dr.') ? rawName : `Dr. ${rawName}`;
    const visitByProfile = visitMap.get(d.id);
    const visitByUser = visitMap.get(d.userId);
    const visitCount = (visitByProfile?.visitCount ?? 0) + (visitByUser?.visitCount ?? 0);
    const d1 = visitByProfile?.lastVisitedAt;
    const d2 = visitByUser?.lastVisitedAt;
    const lastVisitedAt = d1 && d2 ? (d1 > d2 ? d1 : d2) : d1 || d2 || null;

    return {
      doctorId: d.userId,
      profileId: d.id,
      name: formattedName,
      email: user?.email || '',
      image: user?.image || null,
      specialization: d.specialization || 'Clinical Specialist',
      licenseNumber: d.licenseNumber || 'Verified',
      hospitalAffiliation: d.hospitalAffiliation || null,
      dutyStartTime: settings?.dutyStartTime || '08:00',
      dutyEndTime: settings?.dutyEndTime || '17:00',
      offDay,
      visitFee,
      bio: settings?.bio || 'Certified specialist dedicated to evidence-based healthcare.',
      isAvailableToday,
      yearsOfExperience: experienceMap.get(d.id) ?? null,
      previouslyVisited: visitCount > 0,
      visitCount,
      lastVisitedAt,
      qualifications: quals.map((q) => ({
        id: q.id,
        degree: q.degree,
        institution: q.institution,
        year: q.year,
      })),
      averageRating,
      reviewCount: reviews.length,
      recentReviews: reviews.slice(0, 3).map((r) => ({
        id: r.id,
        patientName: r.patientName,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
    };
  });

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    directory = directory.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.specialization.toLowerCase().includes(q) ||
        (d.hospitalAffiliation && d.hospitalAffiliation.toLowerCase().includes(q)) ||
        d.bio.toLowerCase().includes(q)
    );
  }

  if (filters?.specialization && filters.specialization !== 'all') {
    directory = directory.filter(
      (d) => d.specialization.toLowerCase() === filters.specialization?.toLowerCase()
    );
  }

  if (filters?.availableToday) {
    directory = directory.filter((d) => d.isAvailableToday);
  }

  const sortBy = filters?.sort || 'visited';
  directory.sort((a, b) => {
    if (sortBy === 'visited') {
      if (a.previouslyVisited !== b.previouslyVisited) return a.previouslyVisited ? -1 : 1;
      if (a.lastVisitedAt && b.lastVisitedAt) {
        return b.lastVisitedAt.getTime() - a.lastVisitedAt.getTime();
      }
      return b.averageRating - a.averageRating;
    }
    if (sortBy === 'experience') {
      const diff = (b.yearsOfExperience ?? 0) - (a.yearsOfExperience ?? 0);
      return diff !== 0 ? diff : b.averageRating - a.averageRating;
    }
    if (sortBy === 'fee') {
      const diff = a.visitFee - b.visitFee;
      return diff !== 0 ? diff : b.averageRating - a.averageRating;
    }
    if (sortBy === 'available') {
      if (a.isAvailableToday !== b.isAvailableToday) return a.isAvailableToday ? -1 : 1;
      return b.averageRating - a.averageRating;
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    // 'rating'
    const ratingDiff = b.averageRating - a.averageRating;
    return ratingDiff !== 0 ? ratingDiff : b.reviewCount - a.reviewCount;
  });

  return directory;
}

export async function getPublicDoctorProfileById(idOrUserId: string): Promise<DoctorDirectoryItem | null> {
  const doctor = await db.query.doctorProfiles.findFirst({
    where: and(
      or(
        eq(doctorProfiles.id, idOrUserId),
        eq(doctorProfiles.userId, idOrUserId)
      ),
      eq(doctorProfiles.isDemo, false)
    ),
  });
  if (!doctor) return null;

  const [user, settings, qualifications, reviews] = await Promise.all([
    db.query.users.findFirst({
      where: eq(users.id, doctor.userId),
      columns: { id: true, name: true, email: true, image: true, role: true },
    }),
    db.query.doctorSettings.findFirst({
      where: eq(doctorSettings.doctorId, doctor.id),
    }),
    db.query.doctorQualifications.findMany({
      where: eq(doctorQualifications.doctorId, doctor.id),
      orderBy: [desc(doctorQualifications.year)],
    }),
    db.query.doctorReviews.findMany({
      where: inArray(doctorReviews.doctorId, [doctor.id]),
      orderBy: [desc(doctorReviews.createdAt)],
    }),
  ]);
  if (!user || user.role === 'super_admin' || user.role === 'admin') return null;

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayDayName = dayNames[new Date().getDay()];
  const offDay = settings?.offDay || 'Sunday';
  const isAvailableToday = !offDay.toLowerCase().includes(todayDayName.toLowerCase());

  const totalScore = reviews.reduce((sum, r) => sum + r.rating, 0);
  const averageRating = reviews.length > 0 ? Number((totalScore / reviews.length).toFixed(1)) : 5.0;

  const rawName = user?.name || 'Dr. Specialist';
  const formattedName = rawName.startsWith('Dr.') ? rawName : `Dr. ${rawName}`;

  return {
    doctorId: doctor.userId,
    profileId: doctor.id,
    name: formattedName,
    email: user?.email || '',
    image: user?.image || null,
    specialization: doctor.specialization || 'Clinical Specialist',
    licenseNumber: doctor.licenseNumber || 'Verified',
    hospitalAffiliation: doctor.hospitalAffiliation || null,
    dutyStartTime: settings?.dutyStartTime || '08:00',
    dutyEndTime: settings?.dutyEndTime || '17:00',
    offDay,
    visitFee: settings?.visitFee ?? 1500,
    bio: settings?.bio || 'Certified specialist dedicated to evidence-based healthcare.',
    isAvailableToday,
    yearsOfExperience: null,
    previouslyVisited: false,
    visitCount: 0,
    lastVisitedAt: null,
    qualifications: qualifications.map((q) => ({
      id: q.id,
      degree: q.degree,
      institution: q.institution,
      year: q.year,
    })),
    averageRating,
    reviewCount: reviews.length,
    recentReviews: reviews.map((r) => ({
      id: r.id,
      patientName: r.patientName,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    })),
  };
}

export async function listDoctorSpecializationsService(): Promise<string[]> {
  const doctors = await db.query.doctorProfiles.findMany({
    where: and(
      eq(doctorProfiles.verificationStatus, 'verified'),
      eq(doctorProfiles.isDemo, false)
    ),
    columns: { specialization: true, userId: true },
  });
  if (doctors.length === 0) return [];
  const doctorUsers = await db.query.users.findMany({
    where: inArray(users.id, doctors.map((d) => d.userId)),
    columns: { id: true, role: true },
  });
  const allowedUserIds = new Set(
    doctorUsers.filter((u) => u.role !== 'super_admin' && u.role !== 'admin').map((u) => u.id)
  );
  const set = new Set<string>();
  doctors.forEach((d) => {
    if (allowedUserIds.has(d.userId) && d.specialization) set.add(d.specialization.trim());
  });
  return Array.from(set);
}

