import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { ROLE_KEYS, ROLE_PERMISSIONS } from '@es2/contracts/permissions';
import { uuidv7 } from '@es2/utils/uuid';
import { SAMPLE_LAYOUTS, buildGrid } from './seat-layouts.js';

// Connects as app_rw (DATABASE_URL): seeding needs no more access than the app has.
const prisma = new PrismaClient();

function superAdminCredentials(): { email: string; password: string } {
  const email = process.env.SEED_SUPERADMIN_EMAIL;
  const password = process.env.SEED_SUPERADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Set SEED_SUPERADMIN_EMAIL and SEED_SUPERADMIN_PASSWORD before seeding.');
  }
  if (process.env.APP_ENV !== 'local' && password === 'change-me') {
    throw new Error('SEED_SUPERADMIN_PASSWORD must be changed outside APP_ENV=local.');
  }
  return { email, password };
}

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
  const admin = superAdminCredentials(); // fail before writing anything

  // 1. States (36 + FCT)
  const stateIds = new Map<string, string>();
  for (const s of STATES) {
    const state = await prisma.state.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: { id: uuidv7(), name: s.name, code: s.code },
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
      create: { id: uuidv7(), ...t },
    });
  }

  // 3. Vehicle classes & seat layouts
  for (const c of SAMPLE_LAYOUTS) {
    const vc = await prisma.vehicleClass.upsert({
      where: { key: c.key },
      update: { name: c.name },
      create: { id: uuidv7(), key: c.key, name: c.name },
    });

    const existingLayout = await prisma.seatLayout.findFirst({
      where: { vehicleClassId: vc.id, name: c.name },
    });
    if (!existingLayout) {
      await prisma.seatLayout.create({
        data: {
          id: uuidv7(),
          name: c.name,
          vehicleClassId: vc.id,
          capacity: c.capacity,
          grid: { ...buildGrid(c.plan) },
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
        id: uuidv7(),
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
  const passwordHash = await argon2.hash(admin.password, { type: argon2.argon2id });

  const superAdmin = await prisma.staffUser.upsert({
    where: { email: admin.email },
    update: {},
    create: {
      id: uuidv7(),
      email: admin.email,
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
      id: uuidv7(),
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
