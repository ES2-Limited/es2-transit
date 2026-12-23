import { z } from 'zod';

export const PERMISSIONS = [
  'station.read',
  'booking.counter.create',
  'gate.scan',
  'luggage.create',
  'trip.dispatch',
  'trip.arrive',
  'trip.expense.create',
  'shift.manage',
  'shift.approve',
  'trip.read',
  'trip.cancel',
  'schedule.manage',
  'fare.manage',
  'fleet.manage',
  'network.manage',
  'booking.read',
  'refund.request',
  'refund.approve',
  'ledger.read',
  'report.read',
  'staff.manage',
  'device.manage',
  'settings.manage',
  'audit.read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PermissionSchema = z.enum(PERMISSIONS);

export const ROLE_KEYS = [
  'TICKETING_CLERK',
  'GATE_MARSHAL',
  'TERMINAL_SUPERVISOR',
  'OPS_MANAGER',
  'ACCOUNTANT',
  'SUPER_ADMIN',
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_PERMISSIONS: Record<RoleKey, readonly Permission[]> = {
  TICKETING_CLERK: [
    'station.read',
    'booking.counter.create',
    'luggage.create',
    'shift.manage',
  ],
  GATE_MARSHAL: ['station.read', 'gate.scan', 'luggage.create'],
  TERMINAL_SUPERVISOR: [
    'station.read',
    'booking.counter.create',
    'gate.scan',
    'luggage.create',
    'shift.manage',
    'trip.dispatch',
    'trip.arrive',
    'trip.expense.create',
    'shift.approve',
    'device.manage',
  ],
  OPS_MANAGER: [
    'trip.read',
    'trip.cancel',
    'schedule.manage',
    'fare.manage',
    'fleet.manage',
    'network.manage',
    'booking.read',
    'refund.request',
    'report.read',
  ],
  ACCOUNTANT: [
    'booking.read',
    'refund.request',
    'refund.approve',
    'ledger.read',
    'report.read',
  ],
  SUPER_ADMIN: PERMISSIONS,
};
