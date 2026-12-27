import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@es2/utils/uuid';
import { type Prisma, PrismaClient } from '../../src/index.js';
import { startDatabase } from './database.js';

let database: Awaited<ReturnType<typeof startDatabase>>;
let prisma: PrismaClient; // connected as app_rw, like the API
let tripId: string;
let bookingId: string;
let staffId: string;
let deviceId: string;

const BYTES = Buffer.from('synthetic');

function ticket(seatNo: string): Prisma.TicketUncheckedCreateInput {
  const id = uuidv7();
  return {
    id,
    reference: id,
    bookingId,
    tripId,
    seatNo,
    priceKobo: 1_000_000,
    passengerName: 'Test Passenger',
    phoneEnc: BYTES,
    phoneHash: 'hash',
    phoneLast4: '0000',
    nokNameEnc: BYTES,
    nokPhoneEnc: BYTES,
    qrTokenId: id,
  };
}

function ledger(debitKobo: bigint, creditKobo: bigint) {
  return prisma.ledgerTransaction.create({
    data: {
      id: uuidv7(),
      kind: 'SALE',
      refType: 'booking',
      refId: bookingId,
      entries: {
        create: [
          { id: uuidv7(), account: 'CASH_ON_HAND', side: 'DEBIT', amountKobo: debitKobo },
          { id: uuidv7(), account: 'TICKET_REVENUE', side: 'CREDIT', amountKobo: creditKobo },
        ],
      },
    },
  });
}

beforeAll(async () => {
  database = await startDatabase();
  database.run(['prisma', 'migrate', 'deploy']);
  database.run(['tsx', 'prisma/seed.ts']);
  prisma = new PrismaClient({ datasourceUrl: database.url, log: [] });

  const [origin, destination] = await prisma.terminal.findMany({ take: 2 });
  const layout = await prisma.seatLayout.findFirstOrThrow();
  if (!origin || !destination) throw new Error('Seed did not create terminals');
  staffId = (await prisma.staffUser.findFirstOrThrow()).id;
  const device = await prisma.device.create({
    data: { id: uuidv7(), terminalId: origin.id, label: 'Test device', registeredBy: staffId },
  });
  deviceId = device.id;
  const route = await prisma.route.create({
    data: {
      id: uuidv7(),
      code: 'TEST',
      originTerminalId: origin.id,
      destinationTerminalId: destination.id,
      durationMinutes: 600,
    },
  });
  const trip = await prisma.trip.create({
    data: {
      id: uuidv7(),
      reference: 'T-TEST',
      routeId: route.id,
      vehicleClassId: layout.vehicleClassId,
      seatLayoutId: layout.id,
      serviceDate: new Date('2027-01-05T00:00:00Z'),
      departureAt: new Date('2027-01-05T05:30:00Z'),
      arrivalEta: new Date('2027-01-05T15:30:00Z'),
      capacity: layout.capacity,
    },
  });
  tripId = trip.id;
  const booking = await prisma.booking.create({
    data: {
      id: uuidv7(),
      reference: 'ES2-TEST',
      channel: 'WEB',
      status: 'CONFIRMED',
      tripId,
      contactPhoneHash: 'hash',
      contactPhoneEnc: BYTES,
      fareTier: 'STANDARD',
      subtotalKobo: 1_000_000,
      totalKobo: 1_000_000,
      policyVersion: 1,
    },
  });
  bookingId = booking.id;
});

afterAll(async () => {
  await prisma?.$disconnect();
  await database?.stop();
});

describe('migrations and seed', () => {
  it('leave no drift between the migrations and schema.prisma', () => {
    // Exits non-zero, and so throws, if the next migration would change anything.
    database.run([
      'prisma',
      'migrate',
      'diff',
      '--exit-code',
      '--from-schema-datasource',
      'prisma/schema.prisma',
      '--to-schema-datamodel',
      'prisma/schema.prisma',
    ]);
  });

  it('can be seeded twice without duplicates', async () => {
    database.run(['tsx', 'prisma/seed.ts']);
    expect(await prisma.state.count()).toBe(37);
    expect(await prisma.seatLayout.count()).toBe(3);
    expect(await prisma.staffUser.count()).toBe(1);
  });

  it('refuses the placeholder admin password outside local', () => {
    expect(() =>
      database.run(['tsx', 'prisma/seed.ts'], {
        APP_ENV: 'production',
        SEED_SUPERADMIN_PASSWORD: 'change-me',
      }),
    ).toThrow(/must be changed/);
  });
});

describe('BR-01: one active ticket per seat', () => {
  it('lets exactly one of 50 parallel inserts win', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 50 }, () => prisma.ticket.create({ data: ticket('1A') })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason).toMatchObject({ code: 'P2002' });
    }
  });

  it('frees the seat once the ticket is cancelled', async () => {
    const first = await prisma.ticket.create({ data: ticket('2A') });
    await prisma.ticket.update({ where: { id: first.id }, data: { status: 'CANCELLED' } });
    await expect(prisma.ticket.create({ data: ticket('2A') })).resolves.toBeDefined();
  });
});

describe('BR-05 / BR-06: append-only tables', () => {
  beforeAll(async () => {
    await ledger(500n, 500n);
    await prisma.auditLog.create({
      data: { id: uuidv7(), actorType: 'SYSTEM', action: 'test', entity: 'test' },
    });
    const boarded = await prisma.ticket.create({ data: ticket('3A') });
    await prisma.gateEvent.create({
      data: {
        id: uuidv7(),
        clientEventId: uuidv7(),
        ticketId: boarded.id,
        tripId,
        action: 'BOARD',
        deviceId,
        staffId,
        occurredAt: new Date(),
      },
    });
  });

  it.each(['ledger_transaction', 'ledger_entry', 'audit_log', 'gate_event'])(
    '%s rejects UPDATE, DELETE and TRUNCATE',
    async (table) => {
      await expect(prisma.$executeRawUnsafe(`UPDATE ${table} SET id = id`)).rejects.toThrow(
        /append-only/,
      );
      await expect(prisma.$executeRawUnsafe(`DELETE FROM ${table}`)).rejects.toThrow(/append-only/);
      await expect(prisma.$executeRawUnsafe(`TRUNCATE ${table} CASCADE`)).rejects.toThrow(
        /permission denied/,
      );
    },
  );

  it('rejects an unbalanced ledger transaction and keeps none of it', async () => {
    const before = await prisma.ledgerTransaction.count();
    await expect(ledger(500n, 499n)).rejects.toThrow(/unbalanced/);
    expect(await prisma.ledgerTransaction.count()).toBe(before);
  });

  it('does not let the app role drop or disable the guards', async () => {
    for (const sql of [
      'DROP TRIGGER ledger_balanced ON ledger_entry',
      'ALTER TABLE ledger_entry DISABLE TRIGGER ALL',
      'DROP INDEX ticket_one_active_per_seat',
    ]) {
      await expect(prisma.$executeRawUnsafe(sql)).rejects.toThrow(/must be owner/);
    }
  });
});

describe('references between tables', () => {
  // Reference-like columns that must not have a foreign key, and why.
  const NOT_FOREIGN_KEYS = [
    // Actor may be a customer or the system; audit rows must never block or fail a change.
    'audit_log.actor_id',
    'audit_log.device_id',
    'audit_log.terminal_id',
    'audit_log.entity_id',
    'audit_log.request_id',
    // Point at different tables depending on the row.
    'ledger_transaction.ref_id',
    'notification.ref_id',
    'outbox_event.aggregate_id',
    // Generated by clients, Redis, the QR signer or payment providers.
    'booking.hold_id',
    'gate_event.client_event_id',
    'refresh_token.family_id',
    'ticket.qr_token_id',
    'webhook_event.event_id',
  ];

  it('every *_id column has a foreign key or a documented reason not to', async () => {
    const rows = await prisma.$queryRaw<Array<{ name: string }>>`
      SELECT c.table_name || '.' || c.column_name AS name
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.column_name LIKE '%\\_id'
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint k
          JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
          WHERE k.contype = 'f' AND k.conrelid = c.table_name::regclass
            AND a.attname = c.column_name
        )`;
    expect(rows.map((row) => row.name).sort()).toEqual([...NOT_FOREIGN_KEYS].sort());
  });

  it('rejects a booking for a trip that does not exist', async () => {
    await expect(
      prisma.booking.update({ where: { id: bookingId }, data: { tripId: uuidv7() } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('refuses to delete a booking that another booking was rescheduled from', async () => {
    const original = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    const copy = (reference: string, rescheduledFromId: string | null) =>
      prisma.booking.create({
        data: { ...original, id: uuidv7(), reference, rescheduledFromId },
      });
    const from = await copy('ES2-FROM', null);
    const to = await copy('ES2-TO', from.id);
    await expect(prisma.booking.delete({ where: { id: from.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
    expect(await prisma.booking.findUnique({ where: { id: to.id } })).toMatchObject({
      rescheduledFromId: from.id,
    });
  });
});
