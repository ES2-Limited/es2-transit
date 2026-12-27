import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@es2/utils/uuid';
import { type Prisma, PrismaClient } from '../../src/index.js';
import { startDatabase } from './database.js';

let database: Awaited<ReturnType<typeof startDatabase>>;
let prisma: PrismaClient; // connected as app_rw, like the API
let tripId: string;
let bookingId: string;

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
      'prisma', 'migrate', 'diff', '--exit-code',
      '--from-schema-datasource', 'prisma/schema.prisma',
      '--to-schema-datamodel', 'prisma/schema.prisma',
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
        deviceId: uuidv7(),
        staffId: uuidv7(),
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
