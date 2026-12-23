import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { ROLE_KEYS, ROLE_PERMISSIONS } from '@es2/contracts/permissions';

const prisma = new PrismaClient({
  datasourceUrl: process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL,
});

const STATES: Array<{ name: string; code: string }> = [
  { name: 'Abia', code: 'AB' },
  { name: 'Adamawa', code: 'AD' },
  { name: 'Akwa Ibom', code: 'AK' },
  { name: 'Anambra', code: 'AN' },
  { name: 'Bauchi', code: 'BA' },
  { name: 'Bayelsa', code: 'BY' },
  { name: 'Benue', code: 'BE' },
  { name: 'Borno', code: 'BO' },
  { name: 'Cross River', code: 'CR' },
  { name: 'Delta', code: 'DE' },
  { name: 'Ebonyi', code: 'EB' },
  { name: 'Edo', code: 'ED' },
  { name: 'Ekiti', code: 'EK' },
  { name: 'Enugu', code: 'EN' },
  { name: 'Federal Capital Territory', code: 'FC' },
  { name: 'Gombe', code: 'GO' },
  { name: 'Imo', code: 'IM' },
  { name: 'Jigawa', code: 'JI' },
  { name: 'Kaduna', code: 'KD' },
  { name: 'Kano', code: 'KN' },
  { name: 'Katsina', code: 'KT' },
  { name: 'Kebbi', code: 'KE' },
  { name: 'Kogi', code: 'KO' },
  { name: 'Kwara', code: 'KW' },
  { name: 'Lagos', code: 'LA' },
  { name: 'Nasarawa', code: 'NA' },
  { name: 'Niger', code: 'NI' },
  { name: 'Ogun', code: 'OG' },
  { name: 'Ondo', code: 'ON' },
  { name: 'Osun', code: 'OS' },
  { name: 'Oyo', code: 'OY' },
  { name: 'Plateau', code: 'PL' },
  { name: 'Rivers', code: 'RI' },
  { name: 'Sokoto', code: 'SO' },
  { name: 'Taraba', code: 'TA' },
  { name: 'Yobe', code: 'YO' },
  { name: 'Zamfara', code: 'ZA' },
];

async function main() {
  // 1. States (36 + FCT)
  const stateIds = new Map<string, string>();
  for (const s of STATES) {
    const state = await prisma.state.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: { id: randomUUID(), name: s.name, code: s.code },
    });
    stateIds.set(s.code, state.id);
  }

  // 2. Sample terminals
  const lagosId = stateIds.get('LA');
  const fctId = stateIds.get('FC');
  const riversId = stateIds.get('RI');
  if (!lagosId || !fctId || !riversId) {
    throw new Error('Expected core states to exist after seeding.');
  }

  const terminals = [
    {
      code: 'LOS-JBW',
      name: 'Lagos — Jibowu Terminal',
      stateId: lagosId,
      address: 'Jibowu, Yaba, Lagos',
    },
    {
      code: 'ABJ-UTK',
      name: 'Abuja — Utako Terminal',
      stateId: fctId,
      address: 'Utako District, Abuja',
    },
    {
      code: 'PHC-WOT',
      name: 'Port Harcourt — Waterlines Terminal',
      stateId: riversId,
      address: 'Aba Road, Port Harcourt',
    },
  ];
  for (const t of terminals) {
    await prisma.terminal.upsert({
      where: { code: t.code },
      update: { name: t.name, address: t.address },
      create: { id: randomUUID(), ...t },
    });
  }

  // 3. Vehicle classes & seat layouts
  const classes = [
    { key: 'MINIBUS_14', name: '14-Seat Minibus', capacity: 14, rows: 5, cols: 4 },
    { key: 'EXEC_SHUTTLE', name: '18-Seat Executive Shuttle', capacity: 18, rows: 6, cols: 4 },
    { key: 'LUXURY_COACH', name: '49-Seat Luxury Coach', capacity: 49, rows: 13, cols: 5 },
  ];

  for (const c of classes) {
    const vc = await prisma.vehicleClass.upsert({
      where: { key: c.key },
      update: { name: c.name },
      create: { id: randomUUID(), key: c.key, name: c.name },
    });

    const existingLayout = await prisma.seatLayout.findFirst({
      where: { vehicleClassId: vc.id, name: c.name },
    });
    if (!existingLayout) {
      await prisma.seatLayout.create({
        data: {
          id: randomUUID(),
          name: c.name,
          vehicleClassId: vc.id,
          capacity: c.capacity,
          grid: {
            rows: c.rows,
            cols: c.cols,
            cells: [],
          },
        },
      });
    }
  }

  // 4. Default roles & permissions
  const roleMap = new Map<string, string>();
  for (const key of ROLE_KEYS) {
    const role = await prisma.role.upsert({
      where: { key },
      update: {},
      create: {
        id: randomUUID(),
        key,
        name: key.replace(/_/g, ' '),
        isSystem: true,
      },
    });
    roleMap.set(key, role.id);

    for (const permission of ROLE_PERMISSIONS[key]) {
      await prisma.rolePermission.upsert({
        where: { roleId_permission: { roleId: role.id, permission } },
        update: {},
        create: { roleId: role.id, permission },
      });
    }
  }

  // 5. Super admin from env
  const adminEmail = process.env.SEED_SUPERADMIN_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.SEED_SUPERADMIN_PASSWORD ?? 'change-me';
  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });

  const superAdmin = await prisma.staffUser.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      id: randomUUID(),
      email: adminEmail,
      fullName: 'ES2 Super Admin',
      passwordHash,
      isActive: true,
    },
  });

  const superAdminRoleId = roleMap.get('SUPER_ADMIN');
  if (superAdminRoleId) {
    await prisma.staffRole.upsert({
      where: { staffId_roleId: { staffId: superAdmin.id, roleId: superAdminRoleId } },
      update: {},
      create: { staffId: superAdmin.id, roleId: superAdminRoleId },
    });
  }

  // 6. Default booking policy (version 1)
  await prisma.bookingPolicy.upsert({
    where: { version: 1 },
    update: {},
    create: {
      id: randomUUID(),
      version: 1,
      holdMinutes: 10,
      onlineCutoffMinutes: 60,
      rescheduleMinHours: 12,
      rescheduleFeeKobo: 0,
      refundTiers: [
        { minHoursBefore: 24, percent: 90 },
        { minHoursBefore: 6, percent: 50 },
        { minHoursBefore: 0, percent: 0 },
      ],
      refundApprovalThresholdKobo: 5000000,
      childMaxAge: 11,
      reminderOffsetsMinutes: [720, 120],
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    process.stderr.write(`Seed failed: ${String(error)}\n`);
    await prisma.$disconnect();
    process.exit(1);
  });
